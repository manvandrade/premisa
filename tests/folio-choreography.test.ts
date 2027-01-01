// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import golden from './fixtures/folio-golden.json'
import {
  SPRING_BOUNCE,
  SPRING_GENTLE,
  SPRING_SNAPPY,
  arcFlightDuration,
  arcKeyframes,
  blinkOnce,
  createSpringEasing,
  fail,
  happy,
  read,
  sleep,
  speak,
  stamp,
  startBreathing,
  stepAside,
  travel,
  underline,
  wake,
} from '../src/ui/lib/folio-choreography'

interface RecordedCall {
  el: HTMLElement
  keyframes: Keyframe[]
  options: KeyframeAnimationOptions
  cancel: ReturnType<typeof vi.fn>
  resolveFinished: () => void
  rejectFinished: (reason?: unknown) => void
}

function createDeferred() {
  let resolve!: () => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<void>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function installAnimateMock({ autoResolve = true }: { autoResolve?: boolean } = {}) {
  const calls: RecordedCall[] = []

  const spy = vi.fn(function (
    this: HTMLElement,
    keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
    options?: number | KeyframeAnimationOptions,
  ): Animation {
    const deferred = createDeferred()
    const cancel = vi.fn()
    const normalizedOptions: KeyframeAnimationOptions =
      typeof options === 'number' ? { duration: options } : (options ?? {})

    const record: RecordedCall = {
      el: this,
      keyframes: Array.isArray(keyframes) ? keyframes : [],
      options: normalizedOptions,
      cancel,
      resolveFinished: deferred.resolve,
      rejectFinished: deferred.reject,
    }
    calls.push(record)

    if (autoResolve) {
      deferred.resolve()
    }

    return {
      finished: deferred.promise as unknown as Promise<Animation>,
      cancel,
    } as unknown as Animation
  })

  Object.defineProperty(HTMLElement.prototype, 'animate', {
    configurable: true,
    writable: true,
    value: spy,
  })

  return { calls, spy }
}

function createFolioDom() {
  const actorEl = document.createElement('div')
  actorEl.setAttribute('data-folio-actor', '')
  actorEl.dataset.tone = 'default'
  actorEl.dataset.eyes = 'normal'

  const poseEl = document.createElement('div')
  poseEl.className = 'folio-pose'

  const bodyEl = document.createElement('div')
  bodyEl.className = 'folio-body'

  const eyesEl = document.createElement('div')
  eyesEl.className = 'folio-eyes'

  const leftEye = document.createElement('span')
  leftEye.className = 'folio-eye'
  const rightEye = document.createElement('span')
  rightEye.className = 'folio-eye'
  eyesEl.append(leftEye, rightEye)

  const zzzEl = document.createElement('span')
  zzzEl.className = 'folio-zzz'
  zzzEl.textContent = 'z'

  bodyEl.append(eyesEl)
  poseEl.append(bodyEl)
  actorEl.append(poseEl, zzzEl)
  document.body.append(actorEl)

  return { actorEl, poseEl, bodyEl, eyesEl, eyeEls: [leftEye, rightEye], zzzEl }
}

function parseTranslateY(transform: string): number {
  const m = transform.match(/translate3d\(([-\d.]+)px,\s*([-\d.]+)px,\s*0\)/)
  if (!m) throw new Error(`Missing translate3d in transform: ${transform}`)
  return Number(m[2])
}

const resolvedSprings: Record<string, string> = {
  SPRING_BOUNCE,
  SPRING_SNAPPY,
  SPRING_GENTLE,
}

describe('folio-choreography', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('spring easings match reference golden', () => {
    it('generates byte-identical linear() spring easings when linear() is enabled', () => {
      expect(createSpringEasing({ stiffness: 320, damping: 16, mass: 1, forceLinear: true })).toBe(
        golden.springs.SPRING_BOUNCE,
      )
      expect(createSpringEasing({ stiffness: 420, damping: 24, mass: 1, forceLinear: true })).toBe(
        golden.springs.SPRING_SNAPPY,
      )
      expect(
        createSpringEasing({
          stiffness: 190,
          damping: 22,
          mass: 1,
          fallback: 'cubic-bezier(0.22, 1, 0.36, 1)',
          forceLinear: true,
        }),
      ).toBe(golden.springs.SPRING_GENTLE)
    })

    it('falls back to exact cubic-bezier strings when linear() is unsupported', () => {
      expect(createSpringEasing({ stiffness: 320, damping: 16, mass: 1, forceLinear: false })).toBe(
        golden.springFallbacks.SPRING_BOUNCE,
      )
      expect(
        createSpringEasing({
          stiffness: 190,
          damping: 22,
          mass: 1,
          fallback: 'cubic-bezier(0.22, 1, 0.36, 1)',
          forceLinear: false,
        }),
      ).toBe(golden.springFallbacks.SPRING_GENTLE)
    })
  })

  describe('arcKeyframes', () => {
    it('returns 21 frames with midpoint above the straight line and matches golden', () => {
      const { from, to, keyframes, flightDuration } = golden.arcCanonical
      const frames = arcKeyframes(from, to)

      expect(frames).toHaveLength(21)
      expect(frames).toEqual(keyframes)
      expect(arcFlightDuration(from, to)).toBeCloseTo(flightDuration, 6)

      // Midpoint (index 10, t = 0.5) must arc ABOVE the straight line (smaller y in screen coordinates)
      const linearMidY = (from.y + to.y) / 2
      const midY = parseTranslateY(String(frames[10]!.transform))
      expect(midY).toBeLessThan(linearMidY - 40)
    })
  })

  describe('travel', () => {
    it('resolves only after each phase animation.finished settles and matches golden', async () => {
      const { calls } = installAnimateMock({ autoResolve: false })
      const { actorEl, poseEl, eyesEl } = createFolioDom()
      const { from, to, keyframes, flightDuration, easing } = golden.arcCanonical

      let settled = false
      const promise = travel(actorEl, poseEl, from, to, { eyesEl }).then((res) => {
        settled = true
        return res
      })

      // Phase 1: anticipation squash
      expect(calls).toHaveLength(1)
      expect(settled).toBe(false)
      expect(calls[0]!.keyframes).toEqual(golden.animations.travelAnticipation.keyframes)
      expect(calls[0]!.options.duration).toBe(golden.animations.travelAnticipation.duration)
      expect(calls[0]!.options.easing).toBe(golden.animations.travelAnticipation.easing)

      calls[0]!.resolveFinished()
      await Promise.resolve()
      await Promise.resolve()

      // Phase 2: Bezier arc
      expect(calls).toHaveLength(2)
      expect(settled).toBe(false)
      expect(calls[0]!.cancel).toHaveBeenCalledTimes(1)
      expect(calls[1]!.keyframes).toEqual(keyframes)
      expect(calls[1]!.options.duration).toBe(Math.round(flightDuration))
      expect(calls[1]!.options.easing).toBe(easing)

      calls[1]!.resolveFinished()
      await Promise.resolve()
      await Promise.resolve()

      // Phase 3: landing squash + spring settle
      expect(calls).toHaveLength(3)
      expect(settled).toBe(false)
      expect(calls[2]!.keyframes).toEqual(golden.animations.travelLanding.keyframes)
      expect(calls[2]!.options.duration).toBe(golden.animations.travelLanding.duration)
      expect(calls[2]!.options.easing).toBe(resolvedSprings[golden.animations.travelLanding.easingKey])

      calls[2]!.resolveFinished()
      const result = await promise

      expect(settled).toBe(true)
      expect(result).toBe(true)
      expect(calls[2]!.cancel).toHaveBeenCalledTimes(1)
      expect(actorEl.style.transform).toMatch(/^translate3d\(120px, 380px, 0(?:px)?\)$/)
    })
  })

  describe('choreography golden parity & semantic tones', () => {
    it('speak sets data-tone="found" and runs hop + sway matching golden', async () => {
      const { calls } = installAnimateMock()
      const { actorEl, poseEl } = createFolioDom()

      const handle = speak(actorEl, poseEl)
      const ok = await handle.finished

      expect(ok).toBe(true)
      expect(actorEl.dataset.tone).toBe('found')
      expect(calls).toHaveLength(2)
      expect(calls[0]!.keyframes).toEqual(golden.animations.speakHop.keyframes)
      expect(calls[0]!.options.duration).toBe(golden.animations.speakHop.duration)
      expect(calls[0]!.options.easing).toBe(resolvedSprings[golden.animations.speakHop.easingKey])
      expect(calls[1]!.keyframes).toEqual(golden.animations.speakSway.keyframes)
      expect(calls[1]!.options.duration).toBe(golden.animations.speakSway.duration)
      expect(calls[1]!.options.iterations).toBe(Infinity)
      expect(calls[1]!.options.direction).toBe(golden.animations.speakSway.direction)

      handle.cancel()
      expect(calls[1]!.cancel).toHaveBeenCalledTimes(1)
    })

    it('underline sweeps width from 0px to targetWidth and preserves final width', async () => {
      const { calls } = installAnimateMock()
      const { actorEl, eyesEl } = createFolioDom()
      const highlightEl = document.createElement('span')

      const ok = await underline(highlightEl, { targetWidth: 280, actorEl, eyesEl })

      expect(ok).toBe(true)
      expect(actorEl.dataset.tone).toBe('found')
      expect(calls).toHaveLength(1)
      expect(calls[0]!.keyframes).toEqual([{ width: '0px' }, { width: '280px' }])
      expect(calls[0]!.options.duration).toBe(golden.animations.underline.duration)
      expect(calls[0]!.options.easing).toBe(golden.animations.underline.easing)
      expect(highlightEl.style.width).toBe('280px')
    })

    it('stamp sets data-tone="ok" and runs squash, badge entrance, and rebound matching golden', async () => {
      const { calls } = installAnimateMock()
      const { actorEl, poseEl } = createFolioDom()
      const tagEl = document.createElement('span')

      const ok = await stamp(poseEl, tagEl)

      expect(ok).toBe(true)
      expect(actorEl.dataset.tone).toBe('ok')
      expect(tagEl.classList.contains('is-visible')).toBe(true)
      expect(calls).toHaveLength(3)
      expect(calls[0]!.keyframes).toEqual(golden.animations.stampDown.keyframes)
      expect(calls[0]!.options.duration).toBe(golden.animations.stampDown.duration)
      expect(calls[1]!.keyframes).toEqual(golden.animations.stampBadge.keyframes)
      expect(calls[1]!.options.duration).toBe(golden.animations.stampBadge.duration)
      expect(calls[1]!.options.easing).toBe(resolvedSprings[golden.animations.stampBadge.easingKey])
      expect(calls[2]!.keyframes).toEqual(golden.animations.stampRebound.keyframes)
      expect(calls[2]!.options.duration).toBe(golden.animations.stampRebound.duration)
    })

    it('happy pops rows in sequence, sets data-tone="ok", and runs spin + double blink', async () => {
      vi.useFakeTimers()
      const { calls } = installAnimateMock()
      const { actorEl, poseEl, eyesEl } = createFolioDom()
      const rows = [0, 1, 2].map(() => {
        const row = document.createElement('div')
        const badge = document.createElement('span')
        badge.setAttribute('data-folio-row-badge', '')
        row.append(badge)
        return row
      })

      const promise = happy(poseEl, eyesEl, rows)
      await vi.runAllTimersAsync()
      const ok = await promise

      expect(ok).toBe(true)
      expect(actorEl.dataset.tone).toBe('ok')
      // 3 badge pops + 1 spin + 2*2 eye blinks = 8 animate calls
      expect(calls).toHaveLength(8)
      expect(calls[0]!.keyframes).toEqual(golden.animations.happyBadgePop.keyframes)
      expect(calls[0]!.options.duration).toBe(golden.animations.happyBadgePop.duration)
      expect(calls[3]!.keyframes).toEqual(golden.animations.happySpin.keyframes)
      expect(calls[3]!.options.duration).toBe(golden.animations.happySpin.duration)
      expect(calls[4]!.keyframes).toEqual(golden.animations.blink.keyframes)
    })

    it('fail sets data-tone="fail", data-eyes="droop", and shakes matching golden', async () => {
      const { calls } = installAnimateMock()
      const { actorEl, poseEl, eyesEl } = createFolioDom()
      const row = document.createElement('div')

      const ok = await fail(poseEl, eyesEl, row)

      expect(ok).toBe(true)
      expect(actorEl.dataset.tone).toBe('fail')
      expect(actorEl.dataset.eyes).toBe('droop')
      expect(calls).toHaveLength(1)
      expect(calls[0]!.keyframes).toEqual(golden.animations.failShake.keyframes)
      expect(calls[0]!.options.duration).toBe(golden.animations.failShake.duration)
      expect(calls[0]!.options.easing).toBe(golden.animations.failShake.easing)
    })

    it('stepAside, sleep, wake, startBreathing match golden keyframes and durations', async () => {
      const { calls } = installAnimateMock()
      const { actorEl, poseEl, eyesEl, zzzEl } = createFolioDom()

      await stepAside(actorEl, poseEl, { x: 100, y: 10 }, { x: 140, y: 14 }, { eyesEl })
      expect(calls[0]!.keyframes).toEqual(golden.animations.stepAsideShrink.keyframes)
      expect(calls[0]!.options.duration).toBe(golden.animations.stepAsideShrink.duration)
      expect(calls[1]!.options.duration).toBe(golden.animations.stepAsideSlide.duration)

      const stopSleep = sleep(actorEl, poseEl, eyesEl, { zzzEl })
      expect(actorEl.dataset.eyes).toBe('sleep')
      expect(calls[2]!.options.duration).toBe(golden.animations.breathing.durationSlow)
      expect(calls[3]!.keyframes).toEqual(golden.animations.sleepZzz.keyframes)
      expect(calls[3]!.options.duration).toBe(golden.animations.sleepZzz.duration)
      stopSleep()

      await wake(actorEl, poseEl, { zzzEl })
      expect(actorEl.dataset.eyes).toBe('normal')
      expect(calls[4]!.keyframes).toEqual(golden.animations.wakeHop.keyframes)
      expect(calls[4]!.options.duration).toBe(golden.animations.wakeHop.duration)

      const stopBreath = startBreathing(poseEl)
      expect(calls[7]!.keyframes).toEqual(golden.animations.breathing.keyframes)
      expect(calls[7]!.options.duration).toBe(golden.animations.breathing.durationNormal)
      stopBreath()
    })
  })

  describe('reducedMotion', () => {
    it('never calls element.animate while still applying tones and final states', async () => {
      const { spy } = installAnimateMock()
      const { actorEl, poseEl, eyesEl, eyeEls, zzzEl } = createFolioDom()
      const highlightEl = document.createElement('span')
      const tagEl = document.createElement('span')
      const rows = [document.createElement('div'), document.createElement('div')]

      await travel(actorEl, poseEl, { x: 0, y: 0 }, { x: 200, y: 150 }, { reducedMotion: true })
      expect(actorEl.style.transform).toMatch(/^translate3d\(200px, 150px, 0(?:px)?\)$/)

      const sp = speak(actorEl, poseEl, { reducedMotion: true })
      await sp.finished
      expect(actorEl.dataset.tone).toBe('found')

      await underline(highlightEl, { targetWidth: 190, reducedMotion: true })
      expect(highlightEl.style.width).toBe('190px')

      await stamp(poseEl, tagEl, { reducedMotion: true })
      expect(actorEl.dataset.tone).toBe('ok')
      expect(tagEl.classList.contains('is-visible')).toBe(true)

      await happy(poseEl, eyesEl, rows, { reducedMotion: true })
      expect(actorEl.dataset.tone).toBe('ok')

      await fail(poseEl, eyesEl, rows[0]!, { reducedMotion: true })
      expect(actorEl.dataset.tone).toBe('fail')
      expect(actorEl.dataset.eyes).toBe('droop')

      await stepAside(actorEl, poseEl, { x: 10, y: 10 }, { x: 50, y: 14 }, { reducedMotion: true })
      expect(poseEl.style.transform).toBe('scale(0.8)')

      const stopSleep = sleep(actorEl, poseEl, eyesEl, { zzzEl, reducedMotion: true })
      expect(actorEl.dataset.eyes).toBe('sleep')
      expect(zzzEl.style.opacity).toBe('0.85')
      stopSleep()

      await wake(actorEl, poseEl, { zzzEl, reducedMotion: true })
      expect(actorEl.dataset.eyes).toBe('normal')

      await read(eyesEl, rows, { reducedMotion: true })
      startBreathing(poseEl, { reducedMotion: true })
      blinkOnce(actorEl, eyeEls, { reducedMotion: true })

      expect(spy).not.toHaveBeenCalled()
    })
  })
})
