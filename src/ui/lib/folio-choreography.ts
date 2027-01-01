/**
 * Folio animation choreography — literal port of the approved reference
 * (/workspace/folio-reference/index.html) to strict, DOM-id-free TypeScript.
 *
 * Rules preserved from the reference:
 * - Only transform, opacity, and width are animated via Web Animations API (element.animate).
 * - Never animates left/top.
 * - Commits final inline styles and cancels filling animations to avoid fill conflicts.
 * - Honors `reducedMotion` everywhere (instant end state, semantic tones still applied).
 */

export type FolioTone = 'default' | 'found' | 'ok' | 'fail'
export type FolioEyeMood = 'normal' | 'sleep' | 'droop'

export interface Point {
  x: number
  y: number
}

export interface RectLike {
  left: number
  top: number
  width?: number
  height?: number
}

export type CancelHandle = () => void

export interface ChoreographyHandle {
  cancel: CancelHandle
  finished: Promise<boolean>
}

export interface SpringOptions {
  stiffness?: number
  damping?: number
  mass?: number
  steps?: number
  fallback?: string
  /** Override feature detection (useful for deterministic tests in jsdom). */
  forceLinear?: boolean
}

export interface MotionOptions {
  reducedMotion?: boolean
  speed?: number
  signal?: AbortSignal
}

export interface ArcOptions {
  samples?: number
}

export interface TravelOptions extends MotionOptions {
  eyesEl?: HTMLElement | null
}

export interface SpeakOptions extends MotionOptions {
  cardEl?: HTMLElement | null
  speakingClass?: string
}

export interface UnderlineOptions extends MotionOptions {
  targetWidth?: number
  measureEl?: HTMLElement | null
  extraWidthPx?: number
  actorEl?: HTMLElement | null
  eyesEl?: HTMLElement | null
}

export interface StampOptions extends MotionOptions {
  actorEl?: HTMLElement | null
  visibleClass?: string
}

export interface HappyOptions extends MotionOptions {
  actorEl?: HTMLElement | null
  eyeEls?: readonly HTMLElement[]
  rowStepDelayMs?: number
  /** Selector inside each row to find the badge to pop; defaults to row itself if none matches. */
  badgeSelector?: string
  onRowActivate?: (row: HTMLElement, index: number) => void
}

export interface FailOptions extends MotionOptions {
  actorEl?: HTMLElement | null
  onRowFail?: (row: HTMLElement) => void
}

export interface StepAsideOptions extends MotionOptions {
  eyesEl?: HTMLElement | null
}

export interface SleepOptions extends MotionOptions {
  zzzEl?: HTMLElement | null
}

export interface WakeOptions extends MotionOptions {
  eyeEls?: readonly HTMLElement[]
  zzzEl?: HTMLElement | null
}

export interface ReadOptions extends MotionOptions {
  stepDelayMs?: number
  readingClass?: string
  onCardFocus?: (card: HTMLElement, index: number) => void
}

export interface BreathingOptions extends MotionOptions {
  slow?: boolean
}

export interface BlinkScheduleOptions extends MotionOptions {
  shouldBlink?: () => boolean
  minDelayMs?: number
  maxDelayMs?: number
}

export interface FollowPointerOptions {
  isEnabled?: () => boolean
  reducedMotion?: boolean | (() => boolean)
  target?: Window | Document | HTMLElement
}

/* =========================================================================
   1. SPRING EASING GENERATOR (numerical damped harmonic oscillator -> linear())
   ========================================================================= */

function supportsLinearEasing(): boolean {
  return (
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('animation-timing-function', 'linear(0, 1)')
  )
}

/**
 * Numerically integrates a damped spring (x'' = -k(x - 1) - c*v) and
 * formats it as a CSS linear(...) easing string (with cubic-bezier fallback).
 */
export function createSpringEasing({
  stiffness = 280,
  damping = 18,
  mass = 1,
  steps = 36,
  fallback = 'cubic-bezier(0.22, 1.25, 0.36, 1)',
  forceLinear,
}: SpringOptions = {}): string {
  const useLinear = forceLinear ?? supportsLinearEasing()
  if (!useLinear) return fallback

  const dt = 0.002
  let x = 0
  let v = 0
  const raw: number[] = [0]

  // Simulate up to 2.5s or until settled
  let settledCount = 0
  for (let t = dt; t <= 2.5; t += dt) {
    const force = -stiffness * (x - 1) - damping * v
    const a = force / mass
    v += a * dt
    x += v * dt
    raw.push(x)

    if (Math.abs(1 - x) < 0.001 && Math.abs(v) < 0.005) {
      settledCount++
      if (settledCount > 25) break
    } else {
      settledCount = 0
    }
  }

  const samples: number[] = []
  for (let i = 0; i <= steps; i++) {
    const idx = Math.min(raw.length - 1, Math.round((i / steps) * (raw.length - 1)))
    const val = i === 0 ? 0 : i === steps ? 1 : Number(raw[idx]!.toFixed(4))
    samples.push(val)
  }
  return `linear(${samples.join(', ')})`
}

export const SPRING_BOUNCE: string = createSpringEasing({ stiffness: 320, damping: 16, mass: 1 })
export const SPRING_SNAPPY: string = createSpringEasing({ stiffness: 420, damping: 24, mass: 1 })
export const SPRING_GENTLE: string = createSpringEasing({
  stiffness: 190,
  damping: 22,
  mass: 1,
  fallback: 'cubic-bezier(0.22, 1, 0.36, 1)',
})

/* =========================================================================
   2. LOW-LEVEL HELPERS (track manager, timing, tone/eyes, glance, blink)
   ========================================================================= */

const activeAnims = new WeakMap<HTMLElement, Animation>()

function scaled(ms: number, speed = 1): number {
  const safeSpeed = speed > 0 ? speed : 1
  return Math.max(1, Math.round(ms / safeSpeed))
}

function waitMs(ms: number, speed = 1, signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted) return Promise.resolve(false)
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer)
      resolve(false)
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve(!signal?.aborted)
    }, scaled(ms, speed))
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function resolveActorEl(el: HTMLElement | null | undefined, explicit?: HTMLElement | null): HTMLElement | null {
  if (explicit) return explicit
  if (!el) return null
  if (el.hasAttribute('data-folio-actor')) return el
  return el.closest<HTMLElement>('[data-folio-actor]')
}

function toPointFromRect(from: RectLike | Point): Point {
  if ('left' in from && 'top' in from) {
    return { x: from.left, y: from.top }
  }
  return { x: from.x, y: from.y }
}

export function cancelElementAnimation(el: HTMLElement | null | undefined): void {
  if (!el) return
  const anim = activeAnims.get(el)
  if (anim) {
    anim.cancel()
    activeAnims.delete(el)
  }
}

/**
 * Runs a WAAPI animation on an element's track, commits the final transform on
 * completion, and cancels the filling animation so inline transforms stay clean.
 */
async function runTrackAnim(
  el: HTMLElement,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
  finalTransform?: string,
  signal?: AbortSignal,
): Promise<boolean> {
  if (signal?.aborted) return false
  cancelElementAnimation(el)

  const anim = el.animate(keyframes, { ...options, fill: 'forwards' })
  activeAnims.set(el, anim)

  const onAbort = () => {
    if (activeAnims.get(el) === anim) {
      activeAnims.delete(el)
    }
    anim.cancel()
  }
  signal?.addEventListener('abort', onAbort, { once: true })

  try {
    await anim.finished
  } catch {
    signal?.removeEventListener('abort', onAbort)
    return false
  }

  signal?.removeEventListener('abort', onAbort)

  if (activeAnims.get(el) === anim) {
    if (finalTransform !== undefined) {
      el.style.transform = finalTransform
    }
    anim.cancel()
    activeAnims.delete(el)
  }
  return !signal?.aborted
}

export function setTone(actorEl: HTMLElement | null | undefined, tone: FolioTone): void {
  if (!actorEl) return
  actorEl.dataset.tone = tone
}

export function setEyeMood(actorEl: HTMLElement | null | undefined, mood: FolioEyeMood): void {
  if (!actorEl) return
  actorEl.dataset.eyes = mood
}

export function setPositionImmediate(actorEl: HTMLElement, pt: Point): Point {
  cancelElementAnimation(actorEl)
  const rounded = { x: Math.round(pt.x), y: Math.round(pt.y) }
  actorEl.style.transform = `translate3d(${rounded.x}px, ${rounded.y}px, 0)`
  return rounded
}

export function glance(eyesEl: HTMLElement | null | undefined, dx: number, dy: number): void {
  if (!eyesEl) return
  eyesEl.style.transform = `translate3d(${dx}px, ${dy}px, 0)`
}

export function glanceToward(eyesEl: HTMLElement | null | undefined, dx: number, dy: number, mag = 3.2): void {
  if (!eyesEl) return
  const len = Math.hypot(dx, dy) || 1
  glance(eyesEl, (dx / len) * mag, (dy / len) * mag)
}

export function resetGlance(eyesEl: HTMLElement | null | undefined): void {
  if (!eyesEl) return
  eyesEl.style.transform = 'translate3d(0px, 0px, 0)'
}

export function startBreathing(poseEl: HTMLElement, opts: BreathingOptions = {}): CancelHandle {
  const { slow = false, reducedMotion = false } = opts
  cancelElementAnimation(poseEl)
  poseEl.style.transform = 'scale(1)'
  if (reducedMotion) {
    return () => {
      cancelElementAnimation(poseEl)
    }
  }
  const anim = poseEl.animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(1.03)' }, { transform: 'scale(1)' }],
    {
      duration: slow ? 5000 : 3000,
      iterations: Infinity,
      easing: 'ease-in-out',
    },
  )
  activeAnims.set(poseEl, anim)
  return () => {
    if (activeAnims.get(poseEl) === anim) {
      activeAnims.delete(poseEl)
    }
    anim.cancel()
  }
}

export function blinkOnce(
  actorEl: HTMLElement | null | undefined,
  eyeEls: readonly HTMLElement[],
  opts: MotionOptions = {},
): void {
  const { reducedMotion = false, speed = 1 } = opts
  if (reducedMotion || actorEl?.dataset.eyes === 'sleep') return
  for (const eye of eyeEls) {
    eye.animate(
      [{ transform: 'scaleY(1)' }, { transform: 'scaleY(0.1)', offset: 0.45 }, { transform: 'scaleY(1)' }],
      {
        duration: scaled(120, speed),
        easing: 'ease-in-out',
      },
    )
  }
}

export function scheduleBlink(
  actorEl: HTMLElement,
  eyeEls: readonly HTMLElement[],
  opts: BlinkScheduleOptions = {},
): CancelHandle {
  const { reducedMotion = false, speed = 1, shouldBlink = () => true, minDelayMs = 4000, maxDelayMs = 7000 } = opts
  let timer: ReturnType<typeof setTimeout> | null = null
  let stopped = false

  const next = () => {
    if (stopped) return
    const delay = minDelayMs + Math.random() * Math.max(0, maxDelayMs - minDelayMs)
    timer = setTimeout(() => {
      if (stopped) return
      if (shouldBlink()) {
        blinkOnce(actorEl, eyeEls, { reducedMotion, speed })
      }
      next()
    }, delay)
  }

  if (!reducedMotion) {
    next()
  }

  return () => {
    stopped = true
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }
}

export function followPointer(
  actorEl: HTMLElement,
  eyesEl: HTMLElement,
  opts: FollowPointerOptions = {},
): CancelHandle {
  const { isEnabled = () => true, reducedMotion = false, target = typeof window !== 'undefined' ? window : undefined } = opts
  if (!target) return () => {}

  const onMove = (event: Event) => {
    const isReduced = typeof reducedMotion === 'function' ? reducedMotion() : reducedMotion
    if (isReduced || !isEnabled() || actorEl.dataset.eyes === 'sleep') return
    const e = event as PointerEvent
    const rect = actorEl.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    const dx = e.clientX - cx
    const dy = e.clientY - cy
    const len = Math.hypot(dx, dy) || 1
    const strength = Math.min(2, len / 120)
    eyesEl.style.transform = `translate3d(${(dx / len) * strength}px, ${(dy / len) * strength}px, 0)`
  }

  target.addEventListener('pointermove', onMove)
  return () => {
    target.removeEventListener('pointermove', onMove)
  }
}

/* =========================================================================
   3. CORE CHOREOGRAPHY FUNCTIONS (literal port of reference section 4)
   ========================================================================= */

/**
 * Pure quadratic Bezier arc keyframes generator used by `travel()`.
 * Default SAMPLES = 20 (returns 21 keyframes: i = 0..20).
 */
export function arcKeyframes(from: Point, to: Point, opts: ArcOptions = {}): Keyframe[] {
  const SAMPLES = opts.samples ?? 20
  const dx = to.x - from.x
  const dy = to.y - from.y
  const dist = Math.hypot(dx, dy)

  const midX = (from.x + to.x) / 2
  const midY = (from.y + to.y) / 2
  const arcLift = Math.min(200, Math.max(85, dist * 0.36))
  const ctrlX = midX
  const ctrlY = Math.max(6, midY - arcLift)
  const tiltDir = dx === 0 ? 1 : Math.sign(dx)

  const frames: Keyframe[] = []
  for (let i = 0; i <= SAMPLES; i++) {
    const t = i / SAMPLES
    const inv = 1 - t
    const x = inv * inv * from.x + 2 * inv * t * ctrlX + t * t * to.x
    const y = inv * inv * from.y + 2 * inv * t * ctrlY + t * t * to.y

    // Tilt peaks at ±10deg mid-flight
    const tilt = tiltDir * 10 * Math.sin(t * Math.PI)

    // Takeoff stretch smoothly relaxes to 1,1
    const stretch = Math.max(0, 1 - t * 2.4)
    const sx = 1 - 0.08 * stretch
    const sy = 1 + 0.13 * stretch

    frames.push({
      transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${tilt.toFixed(2)}deg) scaleX(${sx.toFixed(3)}) scaleY(${sy.toFixed(3)})`,
      offset: t,
    })
  }
  return frames
}

export function arcFlightDuration(from: Point, to: Point): number {
  const dist = Math.hypot(to.x - from.x, to.y - from.y)
  return Math.min(700, Math.max(500, 500 + (dist / 900) * 200))
}

/**
 * travel():
 * Anticipation squash (~90ms) -> takeoff stretch -> quadratic Bezier ARC (21 frames)
 * with directional tilt (±10deg) -> 500-700ms scaled by distance ->
 * landing squash (scaleY 0.8) + spring overshoot settle (260ms SPRING_BOUNCE).
 */
export async function travel(
  actorEl: HTMLElement,
  poseEl: HTMLElement,
  fromRect: RectLike | Point,
  toPoint: Point,
  opts: TravelOptions = {},
): Promise<boolean> {
  const { reducedMotion = false, speed = 1, signal, eyesEl } = opts
  const from = toPointFromRect(fromRect)
  const dx = toPoint.x - from.x
  const dy = toPoint.y - from.y
  const dist = Math.hypot(dx, dy)

  if (dist < 2) {
    setPositionImmediate(actorEl, toPoint)
    return !signal?.aborted
  }

  if (reducedMotion) {
    setPositionImmediate(actorEl, toPoint)
    return !signal?.aborted
  }

  // Pause breathing during flight
  cancelElementAnimation(poseEl)
  poseEl.style.transform = 'scale(1)'

  // 1. Eyes glance toward destination before takeoff
  glanceToward(eyesEl, dx, dy, 3.5)

  // 2. Anticipation squash (~90ms)
  const ok1 = await runTrackAnim(
    actorEl,
    [
      { transform: `translate3d(${from.x}px, ${from.y}px, 0) scaleX(1) scaleY(1)` },
      { transform: `translate3d(${from.x}px, ${from.y + 3}px, 0) scaleX(1.1) scaleY(0.85)` },
    ],
    { duration: scaled(90, speed), easing: 'ease-out' },
    undefined,
    signal,
  )
  if (!ok1) return false

  // 3. Quadratic Bezier ARC path (20 samples -> 21 keyframes)
  const flightDuration = arcFlightDuration(from, toPoint)
  const frames = arcKeyframes(from, toPoint)

  const ok2 = await runTrackAnim(
    actorEl,
    frames,
    { duration: scaled(flightDuration, speed), easing: 'cubic-bezier(0.28, 0.04, 0.24, 1)' },
    undefined,
    signal,
  )
  if (!ok2) return false

  // 4. Landing squash (scaleY 0.8) + spring overshoot settle
  const ok3 = await runTrackAnim(
    actorEl,
    [
      { transform: `translate3d(${toPoint.x}px, ${toPoint.y}px, 0) scaleX(1) scaleY(1)`, offset: 0 },
      { transform: `translate3d(${toPoint.x}px, ${toPoint.y + 4}px, 0) scaleX(1.16) scaleY(0.8)`, offset: 0.3 },
      { transform: `translate3d(${toPoint.x}px, ${toPoint.y}px, 0) scaleX(1) scaleY(1)`, offset: 1 },
    ],
    { duration: scaled(260, speed), easing: SPRING_BOUNCE },
    `translate3d(${Math.round(toPoint.x)}px, ${Math.round(toPoint.y)}px, 0)`,
    signal,
  )
  if (!ok3) return false

  resetGlance(eyesEl)
  return true
}

/**
 * speak():
 * Orange border tone (`found`), hop on arrival (260ms SPRING_SNAPPY),
 * then continuous sway loop (±3deg, 1600ms alternate).
 */
export function speak(actorEl: HTMLElement, poseEl: HTMLElement, opts: SpeakOptions = {}): ChoreographyHandle {
  const { reducedMotion = false, speed = 1, signal, cardEl, speakingClass = 'is-speaking' } = opts
  setTone(actorEl, 'found')
  cardEl?.classList.add(speakingClass)

  let cancelled = false
  let swayAnim: Animation | null = null

  const cancel = () => {
    cancelled = true
    if (swayAnim) {
      if (activeAnims.get(poseEl) === swayAnim) activeAnims.delete(poseEl)
      swayAnim.cancel()
      swayAnim = null
    }
    cancelElementAnimation(poseEl)
    poseEl.style.transform = 'scale(1)'
  }

  if (reducedMotion) {
    poseEl.style.transform = 'scale(1)'
    return { cancel, finished: Promise.resolve(!signal?.aborted) }
  }

  const finished = (async () => {
    const ok = await runTrackAnim(
      poseEl,
      [
        { transform: 'translateY(0px) scale(1)' },
        { transform: 'translateY(-10px) scaleX(0.94) scaleY(1.08)', offset: 0.4 },
        { transform: 'translateY(0px) scale(1)' },
      ],
      { duration: scaled(260, speed), easing: SPRING_SNAPPY },
      'scale(1)',
      signal,
    )
    if (!ok || cancelled || signal?.aborted) return false

    swayAnim = poseEl.animate([{ transform: 'rotate(-3deg)' }, { transform: 'rotate(3deg)' }], {
      duration: scaled(1600, speed),
      iterations: Infinity,
      direction: 'alternate',
      easing: 'ease-in-out',
    })
    activeAnims.set(poseEl, swayAnim)
    return true
  })()

  return { cancel, finished }
}

/**
 * underline():
 * Sweep orange highlighter left -> right (~500ms) and keep its final width.
 */
export async function underline(highlightEl: HTMLElement, opts: UnderlineOptions = {}): Promise<boolean> {
  const {
    reducedMotion = false,
    speed = 1,
    signal,
    targetWidth,
    measureEl,
    extraWidthPx = 6,
    actorEl,
    eyesEl,
  } = opts

  if (actorEl) setTone(actorEl, 'found')
  if (eyesEl) glance(eyesEl, 3.5, 0)

  const measured =
    targetWidth ??
    Math.ceil(((measureEl ?? highlightEl.parentElement)?.getBoundingClientRect().width ?? 0) + extraWidthPx)
  const finalWidth = `${Math.max(0, measured)}px`

  highlightEl.style.width = '0px'

  if (reducedMotion) {
    highlightEl.style.width = finalWidth
    return !signal?.aborted
  }

  const ok = await runTrackAnim(
    highlightEl,
    [{ width: '0px' }, { width: finalWidth }],
    { duration: scaled(500, speed), easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    undefined,
    signal,
  )
  if (!ok) return false

  highlightEl.style.width = finalWidth
  return true
}

/**
 * stamp():
 * Strong squash (scaleY 0.6, 190ms) -> impact WHOLE BODY GREEN (`data-tone="ok"`) ->
 * tag rotates/scales in (340ms SPRING_BOUNCE) while Folio rebounds (300ms SPRING_BOUNCE).
 */
export async function stamp(
  poseEl: HTMLElement,
  tagEl: HTMLElement | null,
  opts: StampOptions = {},
): Promise<boolean> {
  const { reducedMotion = false, speed = 1, signal, visibleClass = 'is-visible' } = opts
  const actorEl = resolveActorEl(poseEl, opts.actorEl)

  if (!reducedMotion) {
    const okDown = await runTrackAnim(
      poseEl,
      [
        { transform: 'translateY(0px) scaleX(1) scaleY(1)' },
        { transform: 'translateY(-14px) scaleX(0.92) scaleY(1.12)', offset: 0.35 },
        { transform: 'translateY(6px) scaleX(1.28) scaleY(0.6)', offset: 1 },
      ],
      { duration: scaled(190, speed), easing: 'ease-in' },
      undefined,
      signal,
    )
    if (!okDown) return false
  }

  // Impact: WHOLE BODY GREEN + stamp badge visible
  setTone(actorEl, 'ok')
  tagEl?.classList.add(visibleClass)

  if (reducedMotion) {
    poseEl.style.transform = 'scale(1)'
    if (tagEl) tagEl.style.transform = 'scale(1) rotate(-4deg)'
    return !signal?.aborted
  }

  const tasks: Promise<boolean>[] = []

  if (tagEl) {
    tasks.push(
      runTrackAnim(
        tagEl,
        [
          { opacity: 0, transform: 'scale(1.75) rotate(-16deg)' },
          { opacity: 1, transform: 'scale(1) rotate(-4deg)' },
        ],
        { duration: scaled(340, speed), easing: SPRING_BOUNCE },
        'scale(1) rotate(-4deg)',
        signal,
      ),
    )
  }

  tasks.push(
    runTrackAnim(
      poseEl,
      [
        { transform: 'translateY(6px) scaleX(1.28) scaleY(0.6)' },
        { transform: 'translateY(-6px) scaleX(0.94) scaleY(1.12)', offset: 0.45 },
        { transform: 'translateY(0px) scaleX(1) scaleY(1)' },
      ],
      { duration: scaled(300, speed), easing: SPRING_BOUNCE },
      'scale(1)',
      signal,
    ),
  )

  const results = await Promise.all(tasks)
  return results.every(Boolean)
}

/**
 * happy():
 * Pop each row's badge in sequence (~250ms apart) while eyes track down the list,
 * then WHOLE BODY GREEN (`data-tone="ok"`), jump + 360° spin (560ms SPRING_SNAPPY),
 * and double blink.
 */
export async function happy(
  poseEl: HTMLElement,
  eyesEl: HTMLElement | null,
  rowEls: readonly HTMLElement[],
  opts: HappyOptions = {},
): Promise<boolean> {
  const {
    reducedMotion = false,
    speed = 1,
    signal,
    eyeEls,
    rowStepDelayMs = 250,
    badgeSelector = '[data-folio-row-badge], .file-status',
    onRowActivate,
  } = opts
  const actorEl = resolveActorEl(poseEl, opts.actorEl)
  const resolvedEyes =
    eyeEls ?? (eyesEl ? Array.from(eyesEl.querySelectorAll<HTMLElement>('.folio-eye')) : [])

  const count = rowEls.length
  for (let i = 0; i < count; i++) {
    if (signal?.aborted) return false
    const row = rowEls[i]!
    const eyeY = count <= 1 ? 0 : -3.2 + (i / (count - 1)) * 6.4
    glance(eyesEl, -3.2, Number(eyeY.toFixed(2)))
    onRowActivate?.(row, i)

    const badge = row.querySelector<HTMLElement>(badgeSelector) ?? row
    if (!reducedMotion) {
      badge.animate(
        [{ transform: 'scale(0.35)' }, { transform: 'scale(1.25)', offset: 0.55 }, { transform: 'scale(1)' }],
        { duration: scaled(220, speed), easing: SPRING_SNAPPY },
      )
      const okWait = await waitMs(rowStepDelayMs, speed, signal)
      if (!okWait) return false
    }
  }

  // Celebration: WHOLE BODY GREEN + jump + 360° spin + double blink
  resetGlance(eyesEl)
  setTone(actorEl, 'ok')

  if (reducedMotion) {
    poseEl.style.transform = 'scale(1)'
    return !signal?.aborted
  }

  const ok = await runTrackAnim(
    poseEl,
    [
      { transform: 'translateY(0px) rotate(0deg) scale(1)', offset: 0 },
      { transform: 'translateY(-30px) rotate(180deg) scale(1.08)', offset: 0.45 },
      { transform: 'translateY(0px) rotate(360deg) scale(1)', offset: 1 },
    ],
    { duration: scaled(560, speed), easing: SPRING_SNAPPY },
    'scale(1)',
    signal,
  )
  if (!ok) return false

  blinkOnce(actorEl, resolvedEyes, { reducedMotion, speed })
  if (!(await waitMs(180, speed, signal))) return false
  blinkOnce(actorEl, resolvedEyes, { reducedMotion, speed })
  return true
}

/**
 * fail():
 * WHOLE BODY RED (`data-tone="fail"`), drooping eyes (`data-eyes="droop"`),
 * short horizontal shake (380ms ease-in-out).
 */
export async function fail(
  poseEl: HTMLElement,
  eyesEl: HTMLElement | null,
  rowEl: HTMLElement | null,
  opts: FailOptions = {},
): Promise<boolean> {
  const { reducedMotion = false, speed = 1, signal, onRowFail } = opts
  const actorEl = resolveActorEl(poseEl, opts.actorEl)

  if (rowEl) onRowFail?.(rowEl)
  resetGlance(eyesEl)
  setTone(actorEl, 'fail')
  setEyeMood(actorEl, 'droop')

  if (reducedMotion) {
    poseEl.style.transform = 'scale(1)'
    return !signal?.aborted
  }

  return runTrackAnim(
    poseEl,
    [
      { transform: 'translateX(0px)' },
      { transform: 'translateX(-8px)', offset: 0.16 },
      { transform: 'translateX(8px)', offset: 0.34 },
      { transform: 'translateX(-6px)', offset: 0.52 },
      { transform: 'translateX(6px)', offset: 0.7 },
      { transform: 'translateX(-2px)', offset: 0.86 },
      { transform: 'translateX(0px)' },
    ],
    { duration: scaled(380, speed), easing: 'ease-in-out' },
    'scale(1)',
    signal,
  )
}

/**
 * stepAside():
 * Look down (0, 3.2), shrink pose to 0.8 (280ms SPRING_GENTLE),
 * and slide actor to edgePoint (340ms SPRING_GENTLE).
 */
export async function stepAside(
  actorEl: HTMLElement,
  poseEl: HTMLElement,
  fromPoint: Point,
  edgePoint: Point,
  opts: StepAsideOptions = {},
): Promise<boolean> {
  const { reducedMotion = false, speed = 1, signal, eyesEl } = opts
  cancelElementAnimation(poseEl)
  glance(eyesEl, 0, 3.2)

  if (reducedMotion) {
    poseEl.style.transform = 'scale(0.8)'
    setPositionImmediate(actorEl, edgePoint)
    return !signal?.aborted
  }

  const [okPose, okPos] = await Promise.all([
    runTrackAnim(
      poseEl,
      [{ transform: 'scale(1)' }, { transform: 'scale(0.8)' }],
      { duration: scaled(280, speed), easing: SPRING_GENTLE },
      'scale(0.8)',
      signal,
    ),
    runTrackAnim(
      actorEl,
      [
        { transform: `translate3d(${fromPoint.x}px, ${fromPoint.y}px, 0)` },
        { transform: `translate3d(${edgePoint.x}px, ${edgePoint.y}px, 0)` },
      ],
      { duration: scaled(340, speed), easing: SPRING_GENTLE },
      `translate3d(${Math.round(edgePoint.x)}px, ${Math.round(edgePoint.y)}px, 0)`,
      signal,
    ),
  ])
  return okPose && okPos
}

/**
 * restoreFromStepAside():
 * Smoothly returns from steppedAside back to homePoint and scale(1).
 */
export async function restoreFromStepAside(
  actorEl: HTMLElement,
  poseEl: HTMLElement,
  fromPoint: Point,
  homePoint: Point,
  opts: StepAsideOptions = {},
): Promise<boolean> {
  const { reducedMotion = false, speed = 1, signal, eyesEl } = opts
  resetGlance(eyesEl)

  if (reducedMotion) {
    poseEl.style.transform = 'scale(1)'
    setPositionImmediate(actorEl, homePoint)
    return !signal?.aborted
  }

  const [okPose, okPos] = await Promise.all([
    runTrackAnim(
      poseEl,
      [{ transform: 'scale(0.8)' }, { transform: 'scale(1)' }],
      { duration: scaled(300, speed), easing: SPRING_SNAPPY },
      'scale(1)',
      signal,
    ),
    runTrackAnim(
      actorEl,
      [
        { transform: `translate3d(${fromPoint.x}px, ${fromPoint.y}px, 0)` },
        { transform: `translate3d(${homePoint.x}px, ${homePoint.y}px, 0)` },
      ],
      { duration: scaled(340, speed), easing: SPRING_GENTLE },
      `translate3d(${Math.round(homePoint.x)}px, ${Math.round(homePoint.y)}px, 0)`,
      signal,
    ),
  ])
  return okPose && okPos
}

/**
 * sleep():
 * Thin visible oval eyes (`data-eyes="sleep"`), slower breathing (5000ms),
 * and gentle floating "z" indicator (1700ms infinite).
 */
export function sleep(
  actorEl: HTMLElement,
  poseEl: HTMLElement,
  eyesEl: HTMLElement | null,
  opts: SleepOptions = {},
): CancelHandle {
  const { reducedMotion = false, speed = 1, zzzEl } = opts
  resetGlance(eyesEl)
  setEyeMood(actorEl, 'sleep')
  const stopBreathing = startBreathing(poseEl, { slow: true, reducedMotion })

  let zzzAnim: Animation | null = null
  if (zzzEl) {
    cancelElementAnimation(zzzEl)
    if (!reducedMotion) {
      zzzAnim = zzzEl.animate(
        [
          { opacity: 0, transform: 'translate(4px, 6px) scale(0.75)' },
          { opacity: 0.95, transform: 'translate(-2px, -1px) scale(1.05)', offset: 0.45 },
          { opacity: 0, transform: 'translate(-8px, -8px) scale(1.2)' },
        ],
        {
          duration: scaled(1700, speed),
          iterations: Infinity,
          easing: 'ease-out',
        },
      )
      activeAnims.set(zzzEl, zzzAnim)
    } else {
      zzzEl.style.opacity = '0.85'
    }
  }

  return () => {
    stopBreathing()
    if (zzzEl) {
      if (zzzAnim && activeAnims.get(zzzEl) === zzzAnim) activeAnims.delete(zzzEl)
      zzzAnim?.cancel()
      zzzEl.style.opacity = '0'
    }
  }
}

/**
 * wake():
 * Clears sleep "z", restores eyes to normal, startle hop (380ms SPRING_BOUNCE),
 * and single blink.
 */
export async function wake(
  actorEl: HTMLElement,
  poseEl: HTMLElement,
  opts: WakeOptions = {},
): Promise<boolean> {
  const { reducedMotion = false, speed = 1, signal, zzzEl, eyeEls } = opts
  if (zzzEl) {
    cancelElementAnimation(zzzEl)
    zzzEl.style.opacity = '0'
  }
  setEyeMood(actorEl, 'normal')

  if (reducedMotion) {
    poseEl.style.transform = 'scale(1)'
    return !signal?.aborted
  }

  const ok = await runTrackAnim(
    poseEl,
    [
      { transform: 'translateY(0px) scale(1)' },
      { transform: 'translateY(-16px) scaleX(0.9) scaleY(1.16)', offset: 0.35 },
      { transform: 'translateY(3px) scaleX(1.12) scaleY(0.86)', offset: 0.7 },
      { transform: 'translateY(0px) scale(1)' },
    ],
    { duration: scaled(380, speed), easing: SPRING_BOUNCE },
    'scale(1)',
    signal,
  )
  if (!ok) return false

  const resolvedEyes = eyeEls ?? Array.from(actorEl.querySelectorAll<HTMLElement>('.folio-eye'))
  blinkOnce(actorEl, resolvedEyes, { reducedMotion, speed })
  return true
}

/**
 * read():
 * Eyes scan left -> right across `cardEls` (-3.6 to +3.6, y = 2.2) at 420ms per card,
 * toggling `readingClass` on the active card, then resetting glance.
 */
export async function read(
  eyesEl: HTMLElement,
  cardEls: readonly HTMLElement[],
  opts: ReadOptions = {},
): Promise<boolean> {
  const { reducedMotion = false, speed = 1, signal, stepDelayMs = 420, readingClass = 'is-reading', onCardFocus } = opts
  const count = cardEls.length
  if (count === 0) return !signal?.aborted

  if (reducedMotion) {
    resetGlance(eyesEl)
    return !signal?.aborted
  }

  for (let i = 0; i < count; i++) {
    if (signal?.aborted) {
      cardEls.forEach((c) => c.classList.remove(readingClass))
      return false
    }
    const scanX = count === 1 ? 0 : Number((-3.6 + (i / (count - 1)) * 7.2).toFixed(2))
    cardEls.forEach((c, idx) => c.classList.toggle(readingClass, idx === i))
    glance(eyesEl, scanX, 2.2)
    onCardFocus?.(cardEls[i]!, i)
    if (!(await waitMs(stepDelayMs, speed, signal))) {
      cardEls.forEach((c) => c.classList.remove(readingClass))
      return false
    }
  }

  cardEls.forEach((c) => c.classList.remove(readingClass))
  resetGlance(eyesEl)
  return true
}
