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
  startBreathing,
  stepAside,
  wake,
} from '@/lib/folio-choreography'
import { folioReducer, initialFolioState, type FolioEvent, type FolioState } from '@/lib/folio-machine'
import { useUi } from '@/lib/language'

const IDLE_MS = 20_000
const CALM_MS = 1500

type FolioContextValue = {
  state: FolioState
  dispatch: Dispatch<FolioEvent>
  readBoard: () => void
}

const FolioContext = createContext<FolioContextValue>({
  state: initialFolioState,
  dispatch: () => undefined,
  readBoard: () => undefined,
})

export function useFolio() {
  return useContext(FolioContext)
}

function homePoint(): { x: number; y: number } | null {
  const anchor = document.querySelector<HTMLElement>('[data-folio-anchor="home"]')
  if (!anchor) return null
  const rect = anchor.getBoundingClientRect()
  return { x: rect.left, y: rect.top }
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
  const [actor, setActor] = useState<HTMLDivElement | null>(null)
  const [manualRead, setManualRead] = useState(false)
  const loops = useRef<Array<() => void>>([])
  const sleepHandle = useRef<(() => void) | null>(null)
  const wasAside = useRef(false)
  const scanning = state.mode === 'reading' || manualRead
  const found = Boolean(findings && findings.length > 0)
  const isHome = state.anchor === 'home' && (state.mode === 'watching' || state.mode === 'reading' || state.mode === 'sleeping')

  const stopLoops = useCallback(() => {
    for (const stop of loops.current) stop()
    loops.current = []
  }, [])

  const parkHome = useCallback(() => {
    if (!actor) return
    const point = homePoint()
    if (!point) return
    setPositionImmediate(actor, point)
  }, [actor])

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
    parkHome()
    const onResize = () => {
      if (state.anchor === 'home' && (state.mode === 'watching' || state.mode === 'reading' || state.mode === 'sleeping')) parkHome()
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', onResize, true)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onResize, true)
    }
  }, [actor, parkHome, state.anchor, state.mode])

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

  const readBoard = useCallback(() => {
    if (state.mode === 'reading' || manualRead) return
    if (!state.boardRead && state.mode === 'watching' && state.anchor === 'home') {
      dispatch({ type: 'boardOpened', firstTime: true })
      return
    }
    if (state.anchor === 'home' && state.mode === 'watching') setManualRead(true)
  }, [manualRead, state.anchor, state.boardRead, state.mode])

  const value = useMemo(() => ({ state, dispatch, readBoard }), [readBoard, state])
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
