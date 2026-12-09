import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { BoardData, ItemIssue, ItemRow } from '@/lib/types'

const typeLabels: Record<ItemRow['type'], string> = {
  BR: 'Reglas de negocio',
  AR: 'Arquitectura',
  DT: 'Estructuras de datos',
  HR: 'Reglas de calidad',
}

export function Board({
  data,
  error,
  loading,
  confirmError,
  pendingId,
  onConfirm,
}: {
  data: BoardData | null
  error: string | null
  loading: boolean
  confirmError: string | null
  pendingId: string | null
  onConfirm: (id: string) => void
}) {
  return (
    <main className="min-w-0 flex-1 px-8 py-6">
      <h1 className="text-2xl font-semibold tracking-tight">Tablero del proyecto</h1>
      <p className="mt-1 text-sm text-muted">Contexto leído desde .context</p>
      <div className="mt-6">
        {error ? <ErrorNotice message={error} /> : null}
        {!error && loading ? <p className="text-sm text-muted">Cargando contexto…</p> : null}
        {!error && data ? (
          <BoardContent data={data} confirmError={confirmError} pendingId={pendingId} onConfirm={onConfirm} />
        ) : null}
      </div>
    </main>
  )
}

function BoardContent({
  data,
  confirmError,
  pendingId,
  onConfirm,
}: {
  data: BoardData
  confirmError: string | null
  pendingId: string | null
  onConfirm: (id: string) => void
}) {
  if (data.issues.some((issue) => issue.code === 'missing-context')) {
    return (
      <section role="alert" className="rounded-xl border border-warning/40 bg-card px-4 py-6">
        <p className="font-medium">Este proyecto aún no tiene .context/. Corre premisa init para crearlo.</p>
      </section>
    )
  }

  const total = data.summary.byStatus.propuesto + data.summary.byStatus.confirmado
  return (
    <div className="flex flex-col gap-6">
      <section className="grid gap-3 sm:grid-cols-3" aria-label="Conteos">
        <CountCard label="Ítems de contexto" value={total} />
        <CountCard label="Confirmados" value={data.summary.byStatus.confirmado} />
        <CountCard label="Por revisar" value={data.summary.byStatus.propuesto} />
      </section>
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Conteos por tipo">
        {(Object.keys(typeLabels) as ItemRow['type'][]).map((type) => (
          <CountCard key={type} label={`${type} · ${typeLabels[type]}`} value={data.summary.byType[type]} />
        ))}
      </section>
      {data.issues.length > 0 ? <IssueNotice issues={data.issues} /> : null}
      {confirmError ? (
        <p role="alert" className="text-sm text-warning">
          {confirmError}
        </p>
      ) : null}
      <Card className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ID</TableHead>
              <TableHead>Título</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Fuente</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Acción</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-muted">
                  No hay ítems en .context/items.
                </TableCell>
              </TableRow>
            ) : (
              data.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-medium">{item.id}</TableCell>
                  <TableCell>{item.title}</TableCell>
                  <TableCell>{item.type}</TableCell>
                  <TableCell className="break-all text-muted">{item.source}</TableCell>
                  <TableCell>
                    <Badge variant={item.status === 'propuesto' ? 'review' : 'confirmed'}>
                      {item.status === 'propuesto' ? 'Por revisar' : 'Confirmado'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {item.status === 'propuesto' ? (
                      <button
                        type="button"
                        className="rounded-lg bg-foreground px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                        disabled={pendingId === item.id}
                        onClick={() => onConfirm(item.id)}
                      >
                        Confirmar
                      </button>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  )
}

function CountCard({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <p className="text-xs leading-snug break-words tracking-wide text-muted uppercase">{label}</p>
      <p className="mt-2 text-3xl font-semibold tabular-nums">{value}</p>
    </Card>
  )
}

function IssueNotice({ issues }: { issues: ItemIssue[] }) {
  const files = new Set(issues.map((issue) => issue.file))
  const count = files.size
  const title =
    count === 1
      ? '1 archivo con problemas, corre premisa check'
      : `${count} archivos con problemas, corre premisa check`
  return (
    <section role="alert" className="rounded-xl border border-warning/30 bg-card px-4 py-3">
      <p className="font-medium text-warning">{title}</p>
      <ul className="mt-2 space-y-1 text-sm">
        {issues.map((issue) => (
          <li key={`${issue.file}:${issue.line}:${issue.code}`}>
            <span className="font-medium">{issue.file}</span>
            {`: ${issue.message}`}
          </li>
        ))}
      </ul>
    </section>
  )
}

function ErrorNotice({ message }: { message: string }) {
  return (
    <section role="alert" className="rounded-xl border border-warning/40 bg-card px-4 py-6">
      <p className="font-medium">No se pudo leer el contexto</p>
      <p className="mt-1 text-sm text-muted">{message}</p>
    </section>
  )
}
