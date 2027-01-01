import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type Dispatch, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { FolioActor } from '@/components/folio-actor'
import {
  followPointer,
  read,
  restoreFromStepAside,
  scheduleBlink,
  setEyeMood,
  setPositionImmediate,
  setTone,
  sleep,
  speak,
  stamp,
  startBreathing,
  stepAside,
  travel,
  underline,
  wake,
  type ChoreographyHandle,
} from '@/lib/folio-choreography'
import { folioReducer, initialFolioState, type FolioAnchor, type FolioEvent, type FolioState } from '@/lib/folio-machine'
import { useUi } from '@/lib/language'

const IDLE_MS = 20_000
const CALM_MS = 1500

type FolioContextValue = {
  state: FolioState
  dispatch: Dispatch<FolioEvent>
  readBoard: () => void
  waitForStamp: () => Promise<void>
  getState: () => FolioState
  mounted: boolean
}

const FolioContext = createContext<FolioContextValue>({
  state: initialFolioState,
  dispatch: () => undefined,
  readBoard: () => undefined,
  waitForStamp: async () => undefined,
  getState: () => initialFolioState,
  mounted: false,
})

export function useFolio() {
  return useContext(FolioContext)
}

function pointOf(selector: string): { x: number; y: number } | null {
  const anchor = document.querySelector<HTMLElement>(selector)
  if (!anchor) return null
  const rect = anchor.getBoundingClientRect()
  return { x: rect.left, y: rect.top }
}

function homePoint(): { x: number; y: number } | null {
  return pointOf('[data-folio-anchor="home"]')
}

function anchorPoint(anchor: FolioAnchor): { x: number; y: number } | null {
  if (anchor === 'home') return homePoint()
  if (anchor === 'card') return pointOf('[data-folio-anchor="card"]')
  if (anchor === 'source-line') {
    return pointOf('[data-folio-source-anchor="focus"]') ?? pointOf('[data-folio-source-line="focus"]')
  }
  if (anchor === 'generate') return pointOf('[data-folio-anchor="generate"]')
  return null
}

async function waitForPoint(anchor: FolioAnchor, signal: AbortSignal): Promise<{ x: number; y: number } | null> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const point = anchorPoint(anchor)
    if (point) return point
    await new Promise((resolve) => window.setTimeout(resolve, 50))
    if (signal.aborted) return null
  }
  return anchorPoint(anchor)
}

async function waitForSelector(selector: string, signal: AbortSignal): Promise<{ x: number; y: number } | null> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const point = pointOf(selector)
    if (point) return point
    await new Promise((resolve) => window.setTimeout(resolve, 50))
    if (signal.aborted) return null
  }
  return pointOf(selector)
}

async function waitForBoardCards(signal: AbortSignal): Promise<HTMLElement[]> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const cards = [...document.querySelectorAll<HTMLElement>('[data-board-card]')]
    if (cards.length > 0) return cards
    await new Promise((resolve) => window.setTimeout(resolve, 50))
    if (signal.aborted) return []
  }
  return [...document.querySelectorAll<HTMLElement>('[data-board-card]')]
}

function prefersReducedMotion(): boolean {
  if (typeof HTMLElement === 'undefined' || typeof HTMLElement.prototype.animate !== 'function') return true
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function FolioProvider({
  findings,
  onFolio,
  children,
}: {
  findings?: readonly { level: string }[]
  onFolio?: () => void
  children: ReactNode
}) {
  const { t } = useUi()
  const [state, dispatch] = useReducer(folioReducer, initialFolioState)
  const stateRef = useRef(state)
  stateRef.current = state
  const [actor, setActor] = useState<HTMLDivElement | null>(null)
  const [manualRead, setManualRead] = useState(false)
  const loops = useRef<Array<() => void>>([])
  const sleepHandle = useRef<(() => void) | null>(null)
  const speakHandle = useRef<ChoreographyHandle | null>(null)
  const stampWaiters = useRef<Array<() => void>>([])
  const wasStamping = useRef(false)
  const wasAside = useRef(false)
  const scanning = state.mode === 'reading' || manualRead
  const found = Boolean(findings && findings.length > 0)
  const isHome = state.anchor === 'home' && (state.mode === 'watching' || state.mode === 'reading' || state.mode === 'sleeping')

  const parkAnchor = useCallback(
    (anchor: FolioAnchor) => {
      if (!actor) return
      const point = anchorPoint(anchor)
      if (!point) return
      setPositionImmediate(actor, point)
    },
    [actor],
  )

  const stopLoops = useCallback(() => {
    for (const stop of loops.current) stop()
    loops.current = []
  }, [])

  useEffect(() => {
    dispatch({ type: 'setReducedMotion', value: prefersReducedMotion() })
    if (typeof window.matchMedia !== 'function') return
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => dispatch({ type: 'setReducedMotion', value: media.matches })
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    if (!actor) return
    if (state.mode !== 'traveling' && state.mode !== 'stamping') parkAnchor(state.anchor)
    const onResize = () => {
      if (state.mode === 'traveling' || state.mode === 'stamping') return
      parkAnchor(state.anchor)
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', onResize, true)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onResize, true)
    }
  }, [actor, parkAnchor, state.anchor, state.mode])

  useEffect(() => {
    if (!actor) return
    setTone(actor, found ? 'found' : 'default')
  }, [actor, found])

  useEffect(() => {
    if (!actor) return
    const pose = actor.querySelector<HTMLElement>('.folio-pose')
    const eyes = actor.querySelector<HTMLElement>('.folio-eyes')
    const eyeEls = [...actor.querySelectorAll<HTMLElement>('.folio-eye')]
    const zzz = actor.querySelector<HTMLElement>('.folio-zzz')
    if (!pose || !eyes) return

    stopLoops()
    sleepHandle.current?.()
    sleepHandle.current = null

    if (state.mode === 'sleeping') {
      setEyeMood(actor, 'sleep')
      sleepHandle.current = sleep(actor, pose, eyes, { zzzEl: zzz, reducedMotion: state.reducedMotion })
      return () => {
        sleepHandle.current?.()
        sleepHandle.current = null
      }
    }

    if (state.mode === 'watching' && state.anchor === 'home' && !manualRead) {
      setEyeMood(actor, 'normal')
      loops.current.push(startBreathing(pose, { reducedMotion: state.reducedMotion }))
      loops.current.push(scheduleBlink(actor, eyeEls, { reducedMotion: state.reducedMotion }))
      loops.current.push(followPointer(actor, eyes, { reducedMotion: state.reducedMotion }))
    }

    return () => stopLoops()
  }, [actor, manualRead, state.anchor, state.mode, state.reducedMotion, stopLoops])

  useEffect(() => {
    if (!actor || !scanning) return
    const eyes = actor.querySelector<HTMLElement>('.folio-eyes')
    if (!eyes) return
    const controller = new AbortController()
    let cancelled = false

    const run = async () => {
      const cards = await waitForBoardCards(controller.signal)
      if (cancelled || controller.signal.aborted) return
      await read(eyes, cards, { reducedMotion: state.reducedMotion, signal: controller.signal })
      if (cancelled || controller.signal.aborted) return
      if (state.mode === 'reading') dispatch({ type: 'readDone' })
      setManualRead(false)
    }

    void run()
    return () => {
      cancelled = true
      controller.abort()
      document.querySelectorAll('[data-board-card].is-reading').forEach((card) => card.classList.remove('is-reading'))
    }
  }, [actor, scanning, state.mode, state.reducedMotion])

  useEffect(() => {
    if (!actor) return
    const pose = actor.querySelector<HTMLElement>('.folio-pose')
    const eyes = actor.querySelector<HTMLElement>('.folio-eyes')
    if (!pose) return

    if (state.mode === 'steppedAside') {
      const home = homePoint()
      if (!home) return
      wasAside.current = true
      void stepAside(actor, pose, home, { x: Math.max(8, home.x - 56), y: home.y }, { eyesEl: eyes, reducedMotion: state.reducedMotion })
      return
    }

    if (wasAside.current && state.mode === 'watching' && state.anchor === 'home') {
      const home = homePoint()
      if (!home) return
      wasAside.current = false
      void restoreFromStepAside(actor, pose, { x: Math.max(8, home.x - 56), y: home.y }, home, { eyesEl: eyes, reducedMotion: state.reducedMotion })
    }
  }, [actor, state.anchor, state.mode, state.reducedMotion])

  useEffect(() => {
    let idleTimer = 0
    let calmTimer = 0
    const bump = () => {
      window.clearTimeout(idleTimer)
      window.clearTimeout(calmTimer)
      if (state.mode === 'sleeping') {
        const pose = actor?.querySelector<HTMLElement>('.folio-pose')
        const zzz = actor?.querySelector<HTMLElement>('.folio-zzz')
        if (actor && pose) void wake(actor, pose, { zzzEl: zzz, reducedMotion: state.reducedMotion })
        dispatch({ type: 'wake' })
      }
      if (state.mode === 'steppedAside') {
        calmTimer = window.setTimeout(() => dispatch({ type: 'calm' }), CALM_MS)
      }
      idleTimer = window.setTimeout(() => dispatch({ type: 'idle' }), IDLE_MS)
    }
    const onBusy = (event: Event) => {
      const target = event.target
      if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable="true"]')) {
        dispatch({ type: 'userBusy' })
      }
      bump()
    }
    bump()
    window.addEventListener('pointerdown', onBusy)
    window.addEventListener('keydown', onBusy)
    return () => {
      window.clearTimeout(idleTimer)
      window.clearTimeout(calmTimer)
      window.removeEventListener('pointerdown', onBusy)
      window.removeEventListener('keydown', onBusy)
    }
  }, [actor, state.mode, state.reducedMotion])

  useEffect(() => {
    if (!actor || state.mode !== 'traveling' || !state.destination) return
    const pose = actor.querySelector<HTMLElement>('.folio-pose')
    const eyes = actor.querySelector<HTMLElement>('.folio-eyes')
    if (!pose) return
    const controller = new AbortController()
    let cancelled = false

    const run = async () => {
      const to = await waitForPoint(state.destination!, controller.signal)
      if (cancelled || controller.signal.aborted || !to) return
      const ok = await travel(actor, pose, actor.getBoundingClientRect(), to, {
        eyesEl: eyes,
        reducedMotion: state.reducedMotion,
        signal: controller.signal,
      })
      if (cancelled || controller.signal.aborted || !ok) return
      dispatch({ type: 'arrived' })
    }

    void run()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [actor, state.destination, state.mode, state.reducedMotion])

  useEffect(() => {
    if (!actor || state.mode !== 'speaking') return
    const pose = actor.querySelector<HTMLElement>('.folio-pose')
    if (!pose) return
    const cardEl = document.querySelector<HTMLElement>('[data-folio-speech-row]')
    speakHandle.current?.cancel()
    speakHandle.current = speak(actor, pose, {
      cardEl,
      speakingClass: 'folio-speech-active',
      reducedMotion: state.reducedMotion,
    })
    return () => {
      speakHandle.current?.cancel()
      speakHandle.current = null
      cardEl?.classList.remove('folio-speech-active')
    }
  }, [actor, state.mode, state.reducedMotion])

  useEffect(() => {
    if (!actor || state.mode !== 'underlining') return
    const eyes = actor.querySelector<HTMLElement>('.folio-eyes')
    const highlightEl = document.querySelector<HTMLElement>('[data-folio-highlight]')
    const measureEl = document.querySelector<HTMLElement>('[data-folio-highlight-measure]')
    const controller = new AbortController()
    let cancelled = false

    const run = async () => {
      if (highlightEl) {
        await underline(highlightEl, {
          measureEl,
          actorEl: actor,
          eyesEl: eyes,
          reducedMotion: state.reducedMotion,
          signal: controller.signal,
        })
      }
      if (cancelled || controller.signal.aborted) return
      dispatch({ type: 'underlineDone' })
    }

    void run()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [actor, state.mode, state.reducedMotion])

  useEffect(() => {
    if (!actor || state.mode !== 'stamping') return
    const pose = actor.querySelector<HTMLElement>('.folio-pose')
    if (!pose) return
    const controller = new AbortController()
    let cancelled = false

    const run = async () => {
      const stampPoint = (await waitForSelector('[data-folio-stamp-anchor]', controller.signal)) ?? anchorPoint('card')
      if (stampPoint) {
        await travel(actor, pose, actor.getBoundingClientRect(), stampPoint, {
          eyesEl: actor.querySelector<HTMLElement>('.folio-eyes'),
          reducedMotion: state.reducedMotion,
          signal: controller.signal,
        })
      }
      if (cancelled || controller.signal.aborted) return
      const tagEl = document.querySelector<HTMLElement>('[data-folio-stamp-tag]')
      await stamp(pose, tagEl, { actorEl: actor, reducedMotion: state.reducedMotion, signal: controller.signal })
      if (cancelled || controller.signal.aborted) return
      dispatch({ type: 'stampDone', nextFinding: false })
    }

    void run()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [actor, state.mode, state.reducedMotion])

  useEffect(() => {
    if (state.mode === 'stamping') {
      wasStamping.current = true
      return
    }
    if (!wasStamping.current) return
    wasStamping.current = false
    const waiters = stampWaiters.current.splice(0)
    for (const waiter of waiters) waiter()
  }, [state.mode])

  const waitForStamp = useCallback(() => {
    return new Promise<void>((resolve) => {
      let settled = false
      const finish = () => {
        if (settled) return
        settled = true
        resolve()
      }
      stampWaiters.current.push(finish)
      window.setTimeout(() => {
        if (!wasStamping.current && stateRef.current.mode !== 'stamping') finish()
      }, 400)
      window.setTimeout(finish, 8000)
    })
  }, [])

  const getState = useCallback(() => stateRef.current, [])

  const readBoard = useCallback(() => {
    if (state.mode === 'reading' || manualRead) return
    if (!state.boardRead && state.mode === 'watching' && state.anchor === 'home') {
      dispatch({ type: 'boardOpened', firstTime: true })
      return
    }
    if (state.anchor === 'home' && state.mode === 'watching') setManualRead(true)
  }, [manualRead, state.anchor, state.boardRead, state.mode])

  const value = useMemo(
    () => ({ state, dispatch, readBoard, waitForStamp, getState, mounted: true }),
    [getState, readBoard, state, waitForStamp],
  )
  const moodLabel = t(found ? 'folio.state.found' : 'folio.state.idle')

  return (
    <FolioContext.Provider value={value}>
      {children}
      {typeof document !== 'undefined'
        ? createPortal(
            <FolioActor
              actorRef={setActor}
              isHome={isHome}
              label={moodLabel}
              homeLabel={t('folio.home')}
              onHome={onFolio}
            />,
            document.body,
          )
        : null}
    </FolioContext.Provider>
  )
}
