import { describe, expect, it } from 'vitest'
import {
  canTravel,
  FOLIO_MODES,
  folioReducer,
  initialFolioState,
  isFolioMode,
  type FolioEvent,
  type FolioState,
} from '../src/ui/lib/folio-machine'

function reduce(state: FolioState, ...events: FolioEvent[]): FolioState {
  return events.reduce(folioReducer, state)
}

function at(partial: Partial<FolioState>): FolioState {
  return { ...initialFolioState, ...partial }
}

describe('Folio reducer', () => {
  it('starts at home in watching; home is a location, not a mode', () => {
    expect(initialFolioState).toMatchObject({ anchor: 'home', mode: 'watching' })
    expect(FOLIO_MODES).not.toContain('home')
    expect(isFolioMode('home')).toBe(false)
    expect(isFolioMode('watching')).toBe(true)
  })

  it('reads the board only the first time in the session', () => {
    const first = folioReducer(initialFolioState, { type: 'boardOpened', firstTime: true })
    expect(first).toMatchObject({ anchor: 'home', mode: 'reading', boardRead: true })
    const done = folioReducer(first, { type: 'readDone' })
    expect(done).toMatchObject({ anchor: 'home', mode: 'watching', boardRead: true })
    const again = folioReducer(done, { type: 'boardOpened', firstTime: true })
    expect(again.mode).toBe('watching')
    const later = folioReducer(initialFolioState, { type: 'boardOpened', firstTime: false })
    expect(later.mode).toBe('watching')
    expect(later.boardRead).toBe(false)
  })

  it('travels to the card and speaks on arrival', () => {
    const flying = folioReducer(initialFolioState, { type: 'findingShown', source: false })
    expect(flying).toMatchObject({
      mode: 'traveling',
      destination: 'card',
      arriveMode: 'speaking',
      findingOpen: true,
    })
    expect(folioReducer(flying, { type: 'arrived' })).toMatchObject({
      anchor: 'card',
      mode: 'speaking',
      destination: null,
    })
  })

  it('underlines a source-line finding, then travels to the card to speak', () => {
    const toSource = folioReducer(initialFolioState, { type: 'findingShown', source: true })
    expect(toSource).toMatchObject({ mode: 'traveling', destination: 'source-line', arriveMode: 'underlining' })
    const marking = folioReducer(toSource, { type: 'arrived' })
    expect(marking).toMatchObject({ anchor: 'source-line', mode: 'underlining' })
    const toCard = folioReducer(marking, { type: 'underlineDone' })
    expect(toCard).toMatchObject({ mode: 'traveling', destination: 'card', arriveMode: 'speaking' })
    expect(folioReducer(toCard, { type: 'arrived' })).toMatchObject({ anchor: 'card', mode: 'speaking' })
  })

  it('returns home when the finding leaves the screen', () => {
    const speaking = at({ anchor: 'card', mode: 'speaking', findingOpen: true })
    const leaving = folioReducer(speaking, { type: 'findingHidden' })
    expect(leaving).toMatchObject({ mode: 'traveling', destination: 'home', arriveMode: 'watching', findingOpen: false })
    expect(folioReducer(leaving, { type: 'arrived' })).toMatchObject({ anchor: 'home', mode: 'watching' })
  })

  it('stamps on the card after confirm from speaking, then follows the next finding or goes home', () => {
    const speaking = at({ anchor: 'card', mode: 'speaking', findingOpen: true })
    const stamp = folioReducer(speaking, { type: 'confirm' })
    expect(stamp).toMatchObject({ anchor: 'card', mode: 'stamping' })

    const next = folioReducer(stamp, { type: 'stampDone', nextFinding: true, nextSource: false })
    expect(next).toMatchObject({ anchor: 'card', mode: 'speaking', findingOpen: true })

    const nextSource = folioReducer(stamp, { type: 'stampDone', nextFinding: true, nextSource: true })
    expect(nextSource).toMatchObject({ mode: 'traveling', destination: 'source-line', arriveMode: 'underlining' })

    const home = folioReducer(stamp, { type: 'stampDone', nextFinding: false })
    expect(home).toMatchObject({ mode: 'traveling', destination: 'home', arriveMode: 'watching', findingOpen: false })
  })

  it('steps aside from every awake mode and cancels a trip in flight', () => {
    const awake: FolioState[] = [
      at({ mode: 'watching' }),
      at({ mode: 'reading', boardRead: true }),
      at({ mode: 'traveling', destination: 'card', arriveMode: 'speaking', findingOpen: true }),
      at({ anchor: 'card', mode: 'speaking', findingOpen: true }),
      at({ anchor: 'source-line', mode: 'underlining', findingOpen: true }),
      at({ anchor: 'card', mode: 'stamping', findingOpen: true }),
      at({ anchor: 'generate', mode: 'happy' }),
    ]
    for (const state of awake) {
      const aside = folioReducer(state, { type: 'userBusy' })
      expect(aside.mode).toBe('steppedAside')
      expect(aside.destination).toBeNull()
      expect(canTravel(aside)).toBe(false)
    }
    const cancelled = folioReducer(
      at({ mode: 'traveling', destination: 'card', arriveMode: 'speaking', anchor: 'home' }),
      { type: 'userBusy' },
    )
    expect(cancelled).toMatchObject({ anchor: 'home', mode: 'steppedAside', destination: null })
  })

  it('does not travel while stepped aside, even if a finding is shown', () => {
    const aside = at({ mode: 'steppedAside', findingOpen: true })
    expect(folioReducer(aside, { type: 'findingShown', source: false })).toMatchObject({
      mode: 'steppedAside',
      findingOpen: true,
    })
    expect(folioReducer(aside, { type: 'goToAnchor', anchor: 'card', arriveMode: 'speaking' }).mode).toBe('steppedAside')
  })

  it('after 1.5 s of calm, returns to the card and speaks if the finding is still open', () => {
    const aside = at({ anchor: 'home', mode: 'steppedAside', findingOpen: true })
    const calm = folioReducer(aside, { type: 'calm' })
    expect(calm).toMatchObject({ mode: 'traveling', destination: 'card', arriveMode: 'speaking' })
    expect(folioReducer(calm, { type: 'arrived' })).toMatchObject({ anchor: 'card', mode: 'speaking' })
  })

  it('after 1.5 s of calm, stays home watching if the finding is gone', () => {
    const aside = at({ anchor: 'home', mode: 'steppedAside', findingOpen: false })
    expect(folioReducer(aside, { type: 'calm' })).toMatchObject({ anchor: 'home', mode: 'watching' })
  })

  it('sleeps after idle at home and wakes on interaction; speaking does not sleep', () => {
    expect(folioReducer(initialFolioState, { type: 'idle' })).toMatchObject({ anchor: 'home', mode: 'sleeping' })
    expect(folioReducer(at({ mode: 'sleeping' }), { type: 'wake' })).toMatchObject({ mode: 'watching' })
    const speaking = at({ anchor: 'card', mode: 'speaking', findingOpen: true })
    expect(folioReducer(speaking, { type: 'idle' })).toEqual(speaking)
  })

  it('accompanies generate, celebrates success, and returns home', () => {
    const flying = folioReducer(initialFolioState, { type: 'generateStarted' })
    expect(flying).toMatchObject({ mode: 'traveling', destination: 'generate', arriveMode: 'watching' })
    const there = folioReducer(flying, { type: 'arrived' })
    expect(there).toMatchObject({ anchor: 'generate', mode: 'watching' })
    const happy = folioReducer(there, { type: 'generateFinished' })
    expect(happy).toMatchObject({ anchor: 'generate', mode: 'happy' })
    const leaving = folioReducer(happy, { type: 'happyDone' })
    expect(leaving).toMatchObject({ mode: 'traveling', destination: 'home', arriveMode: 'watching' })
  })

  it('generateFailed returns home without happy, and only during accompaniment', () => {
    const flying = at({ mode: 'traveling', destination: 'generate', arriveMode: 'watching' })
    expect(folioReducer(flying, { type: 'generateFailed' })).toMatchObject({
      anchor: 'home',
      mode: 'watching',
      destination: null,
    })
    const accompanying = at({ anchor: 'generate', mode: 'watching' })
    expect(folioReducer(accompanying, { type: 'generateFailed' })).toMatchObject({
      anchor: 'home',
      mode: 'watching',
    })
    const happy = at({ anchor: 'generate', mode: 'happy' })
    expect(folioReducer(happy, { type: 'generateFailed' })).toEqual(happy)
    expect(folioReducer(initialFolioState, { type: 'generateFailed' })).toEqual(initialFolioState)
  })

  it('with reduced motion, changes anchor and mode without traveling', () => {
    const reduced = at({ reducedMotion: true })
    const shown = folioReducer(reduced, { type: 'findingShown', source: false })
    expect(shown).toMatchObject({ anchor: 'card', mode: 'speaking' })
    expect(shown.mode).not.toBe('traveling')
    const source = folioReducer(reduced, { type: 'findingShown', source: true })
    expect(source).toMatchObject({ anchor: 'source-line', mode: 'underlining' })
    const aside = folioReducer(shown, { type: 'userBusy' })
    const calm = folioReducer({ ...aside, findingOpen: true, reducedMotion: true }, { type: 'calm' })
    expect(calm).toMatchObject({ anchor: 'card', mode: 'speaking' })
  })
})
