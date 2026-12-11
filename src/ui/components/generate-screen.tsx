import { Check, Clock, Copy, FileText } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { diffCounts, diffLines } from '../../core/diff-lines'
import {
  exportItemCount,
  itemsForExport,
  markerInExportItem,
  renderExportFile,
  type ExportDoc,
  type ExportItem,
} from '../../core/render-export'
import { MissingContextNotice } from '@/components/notices'
import { ApiError, apiFetch } from '@/lib/api'
import { missingContext } from '@/lib/format'
import type { BoardData, BoardItem } from '@/lib/types'

const DOCS: ExportDoc[] = ['agents', 'constitution', 'brief']

const DOC_LABEL: Record<ExportDoc, { title: string; path: string; detail: string; tab: string }> = {
  constitution: {
    title: 'Constitution de Spec Kit',
    path: '.specify/memory/constitution.md',
    detail: 'Arquitectura y calidad',
    tab: 'constitution.md',
  },
  brief: {
    title: 'Brief para /speckit.specify',
    path: '.context/brief.md',
    detail: 'Negocio y estructuras',
    tab: 'brief.md',
  },
  agents: {
    title: 'AGENTS.md',
    path: 'AGENTS.md',
    detail: 'Arquitectura y calidad',
    tab: 'AGENTS.md',
  },
}

const SPEC_COMMAND = '/speckit.specify @.context/brief.md'

const card = 'rounded-xl border border-[#e7e7e4] bg-white'
const outlineButton =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#e4e4e1] bg-white px-3 py-2 text-sm font-medium text-[#1a1a1a] hover:bg-stone-50'
const primaryButton =
  'inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#1a1a1a] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#2a2a2a] disabled:cursor-not-allowed disabled:opacity-60'

type ExportFiles = Record<ExportDoc, string | null>

const EMPTY_FILES: ExportFiles = { agents: null, constitution: null, brief: null }

export function GenerateScreen({ data, onReview }: { data: BoardData; onReview: () => void }) {
  const destinations = data.destinations ?? { speckit: true, agents: true }
  const [checked, setChecked] = useState<Record<ExportDoc, boolean>>({
    constitution: destinations.speckit,
    brief: destinations.speckit,
    agents: destinations.agents,
  })
  const [includeProposed, setIncludeProposed] = useState(false)
  const [tab, setTab] = useState<ExportDoc>('agents')
  const [current, setCurrent] = useState<ExportFiles>(EMPTY_FILES)
  const [writing, setWriting] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let alive = true
    apiFetch<ExportFiles>('/api/exports')
      .then((files) => {
        if (alive) setCurrent(normalizeFiles(files))
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  const items = useMemo(() => data.items.map(toExportItem), [data.items])
  const selected = useMemo(() => itemsForExport(items, includeProposed), [items, includeProposed])
  const pending = useMemo(() => {
    const proposed = includeProposed ? [] : data.items.filter((item) => item.status === 'propuesto').map((item) => item.id)
    const rejected = (data.rejected ?? []).map((item) => item.id)
    return [...proposed, ...rejected].sort((left, right) => left.localeCompare(right))
  }, [data.items, data.rejected, includeProposed])

  const plans = useMemo(() => {
    return Object.fromEntries(
      DOCS.map((doc) => {
        const rendered = renderExportFile(doc, items, current[doc], includeProposed)
        if (!rendered.ok) return [doc, { ok: false as const }]
        const lines = diffLines(current[doc] ?? '', rendered.content)
        return [doc, { ok: true as const, lines, ...diffCounts(lines), count: exportItemCount(doc, selected) }]
      }),
    ) as Record<ExportDoc, { ok: false } | { ok: true; lines: ReturnType<typeof diffLines>; added: number; removed: number; count: number }>
  }, [items, current, includeProposed, selected])

  const selectedDocs = DOCS.filter((doc) => checked[doc])
  const blocked = selectedDocs.some((doc) => !plans[doc].ok) || items.some((item) => markerInExportItem(item) && (includeProposed || item.status === 'confirmado'))
  const active = plans[tab]

  async function writeFiles() {
    if (selectedDocs.length === 0 || writing || blocked) return
    setWriting(true)
    setNotice(null)
    try {
      const result = await apiFetch<{ written: ExportDoc[] }>('/api/exports', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ files: selectedDocs, includeProposed }),
      })
      setCurrent(normalizeFiles(await apiFetch<ExportFiles>('/api/exports')))
      setNotice(
        result.written.length === 0
          ? 'Esos archivos ya estaban al día.'
          : `Listo. Se ${result.written.length === 1 ? 'escribió 1 archivo' : `escribieron ${result.written.length} archivos`}.`,
      )
    } catch (error) {
      setNotice(writeError(error))
    } finally {
      setWriting(false)
    }
  }

  function copyCommand() {
    void navigator.clipboard.writeText(SPEC_COMMAND).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    })
  }

  if (missingContext(data.issues)) {
    return (
      <div>
        <h1 className="text-[28px] font-semibold tracking-tight">Generar archivos</h1>
        <div className="mt-5">
          <MissingContextNotice />
        </div>
      </div>
    )
  }

  const nothingToExport = data.items.length === 0 && (data.rejected ?? []).length === 0

  return (
    <div>
      <h1 className="text-[28px] font-semibold tracking-tight">Generar archivos</h1>
      <p className="mt-1 max-w-3xl text-sm leading-6 text-[#6f6f6d]">
        {includeProposed
          ? 'Se exportan los ítems confirmados y los propuestos.'
          : 'Se exportan solo los ítems confirmados.'}{' '}
        Si un archivo ya existe, premisa muestra las diferencias antes de escribir y solo toca lo que está entre sus marcas.
      </p>

      {nothingToExport ? <p className="mt-4 text-sm text-[#6f6f6d]">Todavía no hay ítems para exportar.</p> : null}

      {pending.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f3e6c4] bg-[#fff8ea] px-4 py-3">
          <p className="flex flex-wrap items-center gap-2 text-sm text-[#1a1a1a]">
            <Clock size={16} className="text-[#c4a15a]" />
            <span>
              {pending.length} {pending.length === 1 ? 'ítem' : 'ítems'} sin confirmar {pending.length === 1 ? 'queda' : 'quedan'} fuera:
            </span>
            {pending.map((id) => (
              <span key={id} className="rounded bg-[#f3f1ea] px-1.5 py-0.5 text-xs font-medium text-[#5c5c5a]">
                {id}
              </span>
            ))}
          </p>
          <button type="button" className={`${outlineButton} shrink-0 bg-white`} onClick={onReview}>
            Revisarlos primero
          </button>
        </div>
      ) : null}

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <section className={`${card} p-4`}>
          <h2 className="font-semibold">Destinos</h2>
          <div className="mt-2 divide-y divide-[#f2f2f0]">
            {(['constitution', 'brief', 'agents'] as const).map((doc) => {
              const plan = plans[doc]
              const label = DOC_LABEL[doc]
              return (
                <button
                  key={doc}
                  type="button"
                  role="checkbox"
                  aria-checked={checked[doc]}
                  className="flex w-full cursor-pointer gap-3 py-3 text-left"
                  onClick={() => setChecked((value) => ({ ...value, [doc]: !value[doc] }))}
                >
                  <Box checked={checked[doc]} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-medium">{label.title}</span>
                      {plan.ok ? <DiffStat added={plan.added} removed={plan.removed} /> : <span className="text-xs text-[#b42318]">marcas rotas</span>}
                    </span>
                    <span className="mt-0.5 block text-xs text-[#8a8a88]">{label.path}</span>
                    <span className="block text-xs text-[#8a8a88]">
                      {label.detail} · {plan.ok ? countLabel(plan.count) : '—'}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
          <div className="border-t border-[#f2f2f0] pt-3">
            <button
              type="button"
              role="switch"
              aria-checked={includeProposed}
              className="flex cursor-pointer items-center gap-3 text-left text-sm text-[#1a1a1a]"
              onClick={() => setIncludeProposed((value) => !value)}
            >
              <span className={`relative h-5 w-9 shrink-0 rounded-full ${includeProposed ? 'bg-[#1a1a1a]' : 'bg-[#d9d9d4]'}`}>
                <span className={`absolute top-0.5 size-4 rounded-full bg-white ${includeProposed ? 'left-4' : 'left-0.5'}`} />
              </span>
              Incluir propuestos
            </button>
          </div>
        </section>

        <section className={`${card} flex min-w-0 flex-col`}>
          <div className="flex items-end gap-5 border-b border-[#e7e7e4] px-4">
            {DOCS.map((doc) => (
              <button
                key={doc}
                type="button"
                className={`cursor-pointer border-b-2 pb-2 pt-3 text-sm ${tab === doc ? 'border-[#1a1a1a] font-medium text-[#1a1a1a]' : 'border-transparent text-[#6f6f6d]'}`}
                onClick={() => setTab(doc)}
              >
                {DOC_LABEL[doc].tab}
              </button>
            ))}
            <span className="mb-2 ml-auto text-xs text-[#8a8a88]">Vista previa de cambios</span>
          </div>
          <div className="max-h-[440px] overflow-auto py-3 font-mono text-[13px] leading-6 text-[#1a1a1a]">
            {active.ok ? (
              active.lines.map((line, index) => (
                <div
                  key={`${line.kind}-${index}`}
                  className={`whitespace-pre px-4 ${line.kind === 'add' ? 'bg-[#e7f6ec]' : line.kind === 'del' ? 'bg-[#fdecec]' : ''}`}
                >
                  {line.kind === 'add' ? '+ ' : line.kind === 'del' ? '- ' : '  '}
                  {line.text === '' ? ' ' : line.text}
                </div>
              ))
            ) : (
              <p className="px-4 text-sm text-[#b42318]">Las marcas de premisa en este archivo están rotas. No se puede escribir.</p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#f2f2f0] px-4 py-3">
            <div>
              {notice ? <p className="mb-1 text-xs text-[#3f3f3d]">{notice}</p> : null}
              <p className="text-xs text-[#8a8a88]">Lo que está fuera de las marcas premisa:start y premisa:end no se toca.</p>
            </div>
            <button type="button" className={`${primaryButton} shrink-0`} disabled={writing || selectedDocs.length === 0 || blocked} onClick={() => void writeFiles()}>
              <FileText size={15} />
              {writing ? 'Escribiendo…' : writeLabel(selectedDocs.length)}
            </button>
          </div>
        </section>
      </div>

      <section className={`${card} mt-4 p-4`}>
        <h2 className="font-semibold">Después de escribir</h2>
        <p className="mt-1 text-sm text-[#6f6f6d]">Haz commit de los archivos y pídele a tu agente que escriba los specs con el brief:</p>
        <div className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-[#1a1a1a] px-4 py-3 text-sm text-white">
          <code className="font-mono">{SPEC_COMMAND}</code>
          <button
            type="button"
            aria-label={copied ? 'Copiado' : 'Copiar comando'}
            className="cursor-pointer rounded-md border border-white/25 p-1.5 text-white hover:bg-white/10"
            onClick={copyCommand}
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
          </button>
        </div>
      </section>
    </div>
  )
}

function Box({ checked }: { checked: boolean }) {
  return (
    <span className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[4px] border ${checked ? 'border-[#1a1a1a] bg-[#1a1a1a] text-white' : 'border-[#c8c8c4] bg-white'}`}>
      {checked ? <Check size={12} strokeWidth={3} /> : null}
    </span>
  )
}

function DiffStat({ added, removed }: { added: number; removed: number }) {
  if (added === 0 && removed === 0) return <span className="text-xs text-[#8a8a88]">al día</span>
  return (
    <span className="shrink-0 text-xs font-medium tabular-nums">
      {added > 0 ? <span className="text-[#1f7a3a]">+{added}</span> : null}
      {added > 0 && removed > 0 ? ' ' : null}
      {removed > 0 ? <span className="text-[#b42318]">-{removed}</span> : null}
    </span>
  )
}

function countLabel(count: number): string {
  return `${count} ${count === 1 ? 'ítem' : 'ítems'}`
}

function writeLabel(count: number): string {
  if (count === 1) return 'Escribir 1 archivo'
  return `Escribir ${count} archivos`
}

function writeError(error: unknown): string {
  if (error instanceof ApiError && error.code === 'missing-context') {
    return 'Este proyecto todavía no tiene .context.'
  }
  if (error instanceof ApiError && error.code === 'invalid-markers') {
    return 'Las marcas de premisa en un archivo están rotas. No se escribió nada.'
  }
  if (error instanceof ApiError && error.code === 'marker-in-content') {
    return 'Un ítem contiene las marcas de premisa. No se escribió nada.'
  }
  return 'No se pudieron escribir los archivos.'
}

function toExportItem(item: BoardItem): ExportItem {
  return {
    id: item.id,
    type: item.type,
    status: item.status,
    title: item.title,
    source: item.source,
    body: item.body ?? '',
    when: item.when,
    then: item.then,
    appliesTo: item.appliesTo,
    flow: item.flow,
    order: item.order,
    related: item.related,
    layer: item.layer,
    kind: item.kind,
    stance: item.stance,
    command: item.command,
    fields: item.fields,
    relations: item.relations,
  }
}

function normalizeFiles(value: ExportFiles): ExportFiles {
  return {
    agents: typeof value?.agents === 'string' ? value.agents : null,
    constitution: typeof value?.constitution === 'string' ? value.constitution : null,
    brief: typeof value?.brief === 'string' ? value.brief : null,
  }
}
