export function FolioActor({
  isHome,
  label,
  homeLabel,
  onHome,
  actorRef,
}: {
  isHome: boolean
  label: string
  homeLabel: string
  onHome?: () => void
  actorRef: (node: HTMLDivElement | null) => void
}) {
  return (
    <div ref={actorRef} data-folio-actor="" data-tone="default" data-eyes="normal" aria-label={label}>
      <div className="folio-pose">
        <div className="folio-body">
          <div className="folio-eyes">
            <span className="folio-eye" />
            <span className="folio-eye" />
          </div>
        </div>
      </div>
      <span className="folio-zzz" aria-hidden="true">
        z
      </span>
      {isHome ? (
        <button type="button" className="folio-home-hit" onClick={onHome} aria-label={homeLabel} />
      ) : null}
    </div>
  )
}
