export const FOLIO_ANCHORS = ['home', 'card', 'source-line', 'generate'] as const
export type FolioAnchor = (typeof FOLIO_ANCHORS)[number]

export const FOLIO_MODES = [
  'watching',
  'reading',
  'traveling',
  'speaking',
  'underlining',
  'stamping',
  'steppedAside',
  'sleeping',
  'happy',
] as const
export type FolioMode = (typeof FOLIO_MODES)[number]

export type FolioState = {
  anchor: FolioAnchor
  mode: FolioMode
  destination: FolioAnchor | null
  arriveMode: FolioMode | null
  reducedMotion: boolean
  boardRead: boolean
  findingOpen: boolean
}

export type FolioEvent =
  | { type: 'setReducedMotion'; value: boolean }
  | { type: 'boardOpened'; firstTime: boolean }
  | { type: 'readDone' }
  | { type: 'findingShown'; source: boolean }
  | { type: 'findingHidden' }
  | { type: 'underlineDone' }
  | { type: 'generateStarted' }
  | { type: 'generateFinished' }
  | { type: 'generateFailed' }
  | { type: 'confirm' }
  | { type: 'stampDone'; nextFinding: boolean; nextSource?: boolean }
  | { type: 'userBusy' }
  | { type: 'calm' }
  | { type: 'idle' }
  | { type: 'wake' }
  | { type: 'arrived' }
  | { type: 'happyDone' }
  | { type: 'goToAnchor'; anchor: FolioAnchor; arriveMode: FolioMode }

export const initialFolioState: FolioState = {
  anchor: 'home',
  mode: 'watching',
  destination: null,
  arriveMode: null,
  reducedMotion: false,
  boardRead: false,
  findingOpen: false,
}

const AWAKE: ReadonlySet<FolioMode> = new Set([
  'watching',
  'reading',
  'traveling',
  'speaking',
  'underlining',
  'stamping',
  'happy',
])

export function isFolioMode(value: string): value is FolioMode {
  return (FOLIO_MODES as readonly string[]).includes(value)
}

export function canTravel(state: FolioState): boolean {
  return state.mode !== 'steppedAside' && state.mode !== 'sleeping'
}

function travel(state: FolioState, anchor: FolioAnchor, arriveMode: FolioMode): FolioState {
  if (!canTravel(state)) return state
  if (state.reducedMotion || (state.anchor === anchor && state.mode !== 'traveling')) {
    return { ...state, anchor, mode: arriveMode, destination: null, arriveMode: null }
  }
  return { ...state, mode: 'traveling', destination: anchor, arriveMode }
}

function accompanying(state: FolioState): boolean {
  return state.anchor === 'generate' || state.destination === 'generate'
}

export function folioReducer(state: FolioState, event: FolioEvent): FolioState {
  switch (event.type) {
    case 'setReducedMotion':
      return { ...state, reducedMotion: event.value }
    case 'boardOpened': {
      if (!event.firstTime || state.boardRead) return state
      if (state.mode !== 'watching' || state.anchor !== 'home') return { ...state, boardRead: true }
      return { ...state, mode: 'reading', boardRead: true }
    }
    case 'readDone':
      return state.mode === 'reading' ? { ...state, mode: 'watching' } : state
    case 'findingShown': {
      const next = { ...state, findingOpen: true }
      if (!canTravel(next)) return next
      if (event.source) return travel(next, 'source-line', 'underlining')
      return travel(next, 'card', 'speaking')
    }
    case 'findingHidden': {
      const next = { ...state, findingOpen: false }
      if (next.mode === 'speaking' || next.mode === 'underlining' || next.mode === 'stamping') {
        return travel(next, 'home', 'watching')
      }
      if (next.mode === 'traveling' && (next.destination === 'card' || next.destination === 'source-line')) {
        return travel(next, 'home', 'watching')
      }
      return next
    }
    case 'underlineDone':
      return state.mode === 'underlining' ? travel(state, 'card', 'speaking') : state
    case 'generateStarted':
      return travel({ ...state, findingOpen: false }, 'generate', 'watching')
    case 'generateFinished':
      if (state.anchor === 'generate' || (state.mode === 'traveling' && state.destination === 'generate')) {
        return { ...state, anchor: 'generate', mode: 'happy', destination: null, arriveMode: null }
      }
      return state
    case 'generateFailed':
      if (!accompanying(state) || state.mode === 'happy') return state
      return { ...state, anchor: 'home', mode: 'watching', destination: null, arriveMode: null }
    case 'confirm':
      if (state.mode === 'speaking') return { ...state, anchor: 'card', mode: 'stamping' }
      if (state.mode === 'watching' || state.mode === 'reading') return { ...state, mode: 'stamping' }
      return state
    case 'stampDone': {
      if (state.mode !== 'stamping') return state
      if (event.nextFinding) {
        const next = { ...state, findingOpen: true }
        if (event.nextSource) return travel(next, 'source-line', 'underlining')
        return { ...next, anchor: 'card', mode: 'speaking', destination: null, arriveMode: null }
      }
      return travel({ ...state, findingOpen: false }, 'home', 'watching')
    }
    case 'userBusy': {
      if (!AWAKE.has(state.mode)) return state
      return {
        ...state,
        anchor: 'home',
        mode: 'steppedAside',
        destination: null,
        arriveMode: null,
      }
    }
    case 'calm': {
      if (state.mode !== 'steppedAside') return state
      const ready = { ...state, mode: 'watching' as const, anchor: 'home' as const }
      if (state.findingOpen) return travel(ready, 'card', 'speaking')
      return ready
    }
    case 'idle':
      if (state.mode === 'speaking') return state
      if (state.mode === 'watching' && state.anchor === 'home') return { ...state, mode: 'sleeping' }
      return state
    case 'wake':
      return state.mode === 'sleeping' ? { ...state, mode: 'watching' } : state
    case 'arrived': {
      if (state.mode !== 'traveling' || !state.destination || !state.arriveMode) return state
      return {
        ...state,
        anchor: state.destination,
        mode: state.arriveMode,
        destination: null,
        arriveMode: null,
      }
    }
    case 'happyDone':
      return state.mode === 'happy' ? travel(state, 'home', 'watching') : state
    case 'goToAnchor':
      return travel(state, event.anchor, event.arriveMode)
    default:
      return state
  }
}
