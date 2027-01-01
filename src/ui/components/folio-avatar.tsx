import { useUi } from '@/lib/language'

export type FolioMood = 'idle' | 'found' | 'ok'

export function FolioAvatar({
  size,
  mood,
  label,
}: {
  size: 28 | 32
  mood: FolioMood
  label: string
}) {
  const eyeY = mood === 'found' ? 11 : 13
  const border =
    mood === 'found' ? 'var(--folio-found)' : mood === 'ok' ? 'var(--folio-ok)' : 'var(--folio-border)'

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role="img"
      aria-label={label}
      className="shrink-0"
    >
      <rect x="1.5" y="1.5" width="29" height="29" rx="8" fill="var(--folio-face)" stroke={border} strokeWidth="2" />
      <ellipse cx="11.5" cy={eyeY} rx="2.2" ry="4.2" fill="var(--folio-eye)" />
      <ellipse cx="20.5" cy={eyeY} rx="2.2" ry="4.2" fill="var(--folio-eye)" />
    </svg>
  )
}

export function folioMood(findings: readonly { level: string }[] | undefined): FolioMood {
  if (!findings || findings.length === 0) return 'idle'
  return 'found'
}

export function FolioHomeButton({
  findings,
  onClick,
}: {
  findings: readonly { level: string }[] | undefined
  onClick: () => void
}) {
  const { t } = useUi()
  const mood = folioMood(findings)
  const label = t(mood === 'found' ? 'folio.state.found' : 'folio.state.idle')
  return (
    <button type="button" className="rounded-lg p-0.5" onClick={onClick} aria-label={label}>
      <FolioAvatar size={28} mood={mood} label={label} />
    </button>
  )
}
