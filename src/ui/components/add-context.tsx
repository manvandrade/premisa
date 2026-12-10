import { Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { nextFreeId, type ItemType } from '../../core/next-id'
import { ApiError, apiFetch } from '@/lib/api'
import type { BoardItem } from '@/lib/types'

const types: ItemType[] = ['BR', 'AR', 'DT', 'HR']
const phrase = 'ordena mis notas con premisa'
const sampleNotes = `## Reservas
Cada socio reserva clases desde la app.
Una reserva guarda el socio, la clase y su estado:
confirmada, en espera o cancelada.

Si la clase está llena, el socio queda en lista de espera.
Si cancela con menos de 2 horas, se le descuenta la clase.`

const outcomes: { type: ItemType; title: string; detail: string }[] = [
  { type: 'BR', title: 'Reglas de negocio', detail: 'Si pasa algo, entonces qué hacer' },
  { type: 'AR', title: 'Arquitectura', detail: 'Capas y patrones a usar o evitar' },
  { type: 'DT', title: 'Estructuras de datos', detail: 'Entidades, campos y relaciones' },
  { type: 'HR', title: 'Reglas de calidad', detail: 'Comandos que deben pasar y cuándo' },
]
const hrWhenOptions = ['commit', 'tarea', 'merge'] as const
const kindOptions = ['capa', 'patron'] as const

const labelClass = 'text-[11px] font-medium tracking-[0.12em] text-muted uppercase'
const inputClass = 'mt-1.5 w-full rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-foreground'
const primaryClass = 'cursor-pointer rounded-lg bg-neutral-950 px-3 py-2 text-sm font-medium text-white disabled:opacity-50'
const secondaryClass = 'inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-white px-3 py-2 text-sm hover:bg-stone-50'

type FieldRow = { name: string; type: string }
type Copied = 'phrase' | 'prompt' | null

export function AddContext({
  items,
  onCreated,
  onReview,
  onSettings,
}: {
  items: BoardItem[]
  onCreated: () => void
  onReview: () => void
  onSettings: () => void
}) {
  const ids = items.map((item) => item.id)
  const [mode, setMode] = useState<'agent' | 'manual'>('agent')
  const [content, setContent] = useState(sampleNotes)
  const [name, setName] = useState('notas-reservas')
  const [savedPath, setSavedPath] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState<Copied>(null)
  const [promptText, setPromptText] = useState<string | null>(null)

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(null), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])

  async function saveSource() {
    const trimmed = name.trim()
    if (trimmed.length === 0) {
      setNotice('Indica el nombre de la fuente.')
      return
    }
    if (content.trim().length === 0) {
      setNotice('Pega las notas antes de guardar.')
      return
    }
    setSaving(true)
    setNotice(null)
    try {
      const saved = await apiFetch<{ name: string; path: string }>('/api/sources', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: trimmed, content }),
      })
      setSavedPath(saved.path)
      setNotice(`Fuente guardada como ${saved.name}.`)
      try {
        setPromptText(await fetchPrompt(saved.path))
      } catch {
        setNotice(`Fuente guardada como ${saved.name}. No se pudo armar el prompt.`)
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setNotice(`Ya existe una fuente llamada ${sourceSlug(error, trimmed)}. Usa otro nombre.`)
      } else if (error instanceof ApiError && (error.status === 400 || error.status === 413)) {
        setNotice(error.message)
      } else {
        setNotice('No se pudo guardar la fuente.')
      }
    } finally {
      setSaving(false)
    }
  }

  function clearSavedSource() {
    setSavedPath(null)
    setPromptText(null)
    setCopied(null)
  }

  async function copyPhrase() {
    setNotice(null)
    const wrote = await writeClipboard(phrase)
    if (wrote) setCopied('phrase')
    else setNotice('No se pudo usar el portapapeles.')
  }

  async function copyPrompt() {
    if (!savedPath) {
      setNotice('Guarda las notas antes de copiar las instrucciones.')
      return
    }
    setNotice(null)
    try {
      const text = promptText ?? (await fetchPrompt(savedPath))
      if (!text) {
        setNotice('No se pudo armar el prompt.')
        return
      }
      setPromptText(text)
      const wrote = await writeClipboard(text)
      if (wrote) setCopied('prompt')
      else setNotice('No se pudo usar el portapapeles.')
    } catch {
      setNotice('No se pudo armar el prompt.')
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-xl">
          <h1 className="text-[28px] font-semibold tracking-tight text-[#1a1a1a]">Agregar contexto</h1>
          <p className="mt-2 text-sm leading-5 text-[#6f6f6d]">
            Pega notas en texto o Markdown. Tu agente las convierte en ítems propuestos y tú decides cuáles confirmar.
          </p>
        </div>
        <div className="inline-flex rounded-lg bg-[#eceae6] p-1 text-sm">
          <button
            type="button"
            className={`cursor-pointer rounded-md px-3 py-1.5 ${mode === 'agent' ? 'bg-white font-medium text-[#1a1a1a] shadow-[0_1px_1px_rgba(0,0,0,0.06)]' : 'text-[#6f6f6d]'}`}
            onClick={() => setMode('agent')}
          >
            Con tu agente
          </button>
          <button
            type="button"
            className={`cursor-pointer rounded-md px-3 py-1.5 ${mode === 'manual' ? 'bg-white font-medium text-[#1a1a1a] shadow-[0_1px_1px_rgba(0,0,0,0.06)]' : 'text-[#6f6f6d]'}`}
            onClick={() => setMode('manual')}
          >
            A mano
          </button>
        </div>
      </div>
      <div className="mt-6 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex flex-col gap-4">
          {mode === 'agent' ? (
            <AgentFlow
              name={name}
              content={content}
              saving={saving}
              copied={copied}
              notice={notice}
              onName={(value) => {
                setName(value)
                clearSavedSource()
              }}
              onContent={(value) => {
                setContent(value)
                clearSavedSource()
              }}
              onSave={() => void saveSource()}
              onCopyPhrase={() => void copyPhrase()}
              onCopyPrompt={() => void copyPrompt()}
              onReview={onReview}
              onSettings={onSettings}
            />
          ) : (
            <section className="rounded-xl border border-[#e7e7e4] bg-white p-5">
              <h2 className="text-base font-semibold text-[#1a1a1a]">Nuevo ítem</h2>
              <ManualItem ids={ids} onCreated={onCreated} />
            </section>
          )}
        </div>
        <Outcomes />
      </div>
    </div>
  )
}

function AgentFlow({
  name,
  content,
  saving,
  copied,
  notice,
  onName,
  onContent,
  onSave,
  onCopyPhrase,
  onCopyPrompt,
  onReview,
  onSettings,
}: {
  name: string
  content: string
  saving: boolean
  copied: Copied
  notice: string | null
  onName: (value: string) => void
  onContent: (value: string) => void
  onSave: () => void
  onCopyPhrase: () => void
  onCopyPrompt: () => void
  onReview: () => void
  onSettings: () => void
}) {
  return (
    <>
      <section className="rounded-xl border border-[#e7e7e4] bg-white p-5">
        <StepTitle number="1" title="Pega tus notas" />
        <label className="mt-4 block">
          <span className="text-sm text-[#3f3f3d]">Nombre de la fuente</span>
          <span className="mt-1.5 flex items-center rounded-lg border border-[#e4e4e1] bg-white px-3 focus-within:border-[#1a1a1a]">
            <span className="shrink-0 text-sm text-[#8a8a88]">.context/sources/</span>
            <input
              className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-[#1a1a1a] outline-none"
              value={name}
              spellCheck={false}
              onChange={(event) => onName(event.target.value.replace(/\.md$/i, ''))}
            />
            <span className="shrink-0 text-sm text-[#8a8a88]">.md</span>
          </span>
        </label>
        <label className="mt-4 block">
          <span className="text-sm text-[#3f3f3d]">Notas</span>
          <textarea
            className="mt-1.5 min-h-52 w-full rounded-lg border border-[#e4e4e1] px-3 py-2.5 text-sm leading-6 text-[#1a1a1a] outline-none focus:border-[#1a1a1a]"
            value={content}
            onChange={(event) => onContent(event.target.value)}
          />
        </label>
      </section>

      <section className="rounded-xl border border-[#e7e7e4] bg-white p-5">
        <StepTitle number="2" title="Pásalas a tu agente" />
        <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-[#e7e7e4] px-3 py-2.5">
          <p className="flex items-center gap-2 text-sm text-[#1a1a1a]">
            <Check size={15} className="text-[#3f7a32]" />
            Skill de premisa instalado en Claude Code y Copilot
          </p>
          <button type="button" className="shrink-0 cursor-pointer text-sm font-medium text-[#1a1a1a] underline underline-offset-2" onClick={onSettings}>
            Ver en Ajustes
          </button>
        </div>
        <p className="mt-4 text-sm text-[#3f3f3d]">Guarda la fuente y pídele a tu agente:</p>
        <button
          type="button"
          className="mt-2 w-full cursor-pointer rounded-lg bg-[#1a1a1a] px-4 py-3 text-left text-sm font-medium text-white"
          onClick={onCopyPhrase}
        >
          {phrase}
        </button>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" className={primaryClass} disabled={saving} onClick={onSave}>
            Guardar fuente
          </button>
          <button type="button" className={secondaryClass} onClick={onCopyPrompt}>
            {copied === 'prompt' ? <Check size={14} /> : <Copy size={14} />}
            {copied === 'prompt' ? 'Copiado' : 'Copiar prompt'}
          </button>
          <p className="text-sm text-[#8a8a88]">Si tu agente no tiene el skill, pega el prompt a mano.</p>
        </div>
        {notice ? (
          <p role="status" className="mt-3 text-sm text-[#3f3f3d]">
            {notice}
          </p>
        ) : null}
      </section>

      <section className="rounded-xl border border-[#e7e7e4] bg-white p-5">
        <StepTitle number="3" title="Revisa lo que proponga" />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-start gap-2 text-sm text-[#3f3f3d]">
            <span className="mt-1.5 size-2 shrink-0 rounded-full bg-[#e8b031]" />
            <span>
              Esperando archivos nuevos en .context/items/. Aparecerán en Revisión como propuestos.
            </span>
          </p>
          <button type="button" className={secondaryClass} onClick={onReview}>
            Ir a Revisión
          </button>
        </div>
      </section>
    </>
  )
}

function StepTitle({ number, title }: { number: string; title: string }) {
  return (
    <h2 className="flex items-center gap-2 text-base font-semibold text-[#1a1a1a]">
      <span className="grid size-6 place-items-center rounded-full bg-[#1a1a1a] text-xs font-medium text-white">{number}</span>
      {title}
    </h2>
  )
}

function Outcomes() {
  return (
    <aside className="rounded-xl border border-[#e7e7e4] bg-white p-5">
      <h2 className="text-base font-semibold text-[#1a1a1a]">Qué puede salir de tus notas</h2>
      <ul className="mt-3 divide-y divide-[#f0f0ec]">
        {outcomes.map((outcome) => (
          <li key={outcome.type} className="flex items-start gap-3 py-3">
            <span className="mt-0.5 grid h-5 min-w-7 place-items-center rounded-md bg-[#f3f3f1] px-1 text-[10px] font-semibold text-[#5c5c5a]">
              {outcome.type}
            </span>
            <span>
              <span className="block text-sm font-semibold text-[#1a1a1a]">{outcome.title}</span>
              <span className="block text-sm text-[#8a8a88]">{outcome.detail}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs leading-5 text-[#8a8a88]">
        Premisa no usa IA por su cuenta: valida, cuenta y dibuja. Nada sale de tu computador.
      </p>
    </aside>
  )
}

function ManualItem({ ids, onCreated }: { ids: string[]; onCreated: () => void }) {
  const [sources, setSources] = useState<string[]>([])
  const [layers, setLayers] = useState<string[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [type, setType] = useState<ItemType>('BR')
  const [id, setId] = useState('')
  const [idEdited, setIdEdited] = useState(false)
  const [title, setTitle] = useState('')
  const [source, setSource] = useState('')
  const [line, setLine] = useState('1')
  const [when, setWhen] = useState('')
  const [thenValue, setThenValue] = useState('')
  const [layer, setLayer] = useState('')
  const [kind, setKind] = useState('')
  const [fields, setFields] = useState<FieldRow[]>([{ name: '', type: '' }])
  const [command, setCommand] = useState('')
  const [hrWhen, setHrWhen] = useState<(typeof hrWhenOptions)[number]>('commit')
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancel = false
    const load = async () => {
      try {
        const [sourcesBody, configBody] = await Promise.all([
          apiFetch<{ sources: string[] }>('/api/sources'),
          apiFetch<{ layers: string[] }>('/api/config'),
        ])
        if (cancel) return
        setSources(sourcesBody.sources)
        setLayers(configBody.layers)
        setSource((current) => current || sourcesBody.sources[0] || '')
        setLoadError(null)
      } catch {
        if (!cancel) setLoadError('No se pudieron leer las fuentes.')
      }
    }
    void load()
    return () => {
      cancel = true
    }
  }, [])

  useEffect(() => {
    if (idEdited) return
    const next = nextFreeId(ids, type)
    setId(next.ok ? next.id : '')
    if (!next.ok) setError('No quedan ids libres para este tipo.')
  }, [ids, type, idEdited])

  async function createItem() {
    const payload = itemPayload({
      type,
      id: id.trim(),
      title: title.trim(),
      source,
      line: line.trim(),
      when: when.trim(),
      thenValue: thenValue.trim(),
      layer,
      kind,
      fields,
      command: command.trim(),
      hrWhen,
    })
    if (typeof payload === 'string') {
      setError(payload)
      return
    }
    setSaving(true)
    setError(null)
    setCreated(null)
    try {
      const body = await apiFetch<{ id: string }>('/api/items', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      setTitle('')
      setWhen('')
      setThenValue('')
      setCommand('')
      setFields([{ name: '', type: '' }])
      setIdEdited(false)
      setCreated(body.id ?? id.trim())
      onCreated()
    } catch (error) {
      setError(error instanceof ApiError ? itemError(error.code) : 'No se pudo crear el ítem.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-4 flex flex-col gap-3">
      <p className="text-sm text-muted">Queda por revisar. Los campos opcionales se completan en el archivo.</p>
      {loadError ? <p className="text-sm text-warning">{loadError}</p> : null}
      <label className="block">
        <span className={labelClass}>Tipo</span>
        <select
          className={inputClass}
          value={type}
          onChange={(event) => {
            setType(event.target.value as ItemType)
            setIdEdited(false)
            setCreated(null)
            setError(null)
          }}
        >
          {types.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className={labelClass}>Id</span>
        <input
          className={inputClass}
          value={id}
          onChange={(event) => {
            setId(event.target.value)
            setIdEdited(true)
          }}
        />
      </label>
      <label className="block">
        <span className={labelClass}>Título</span>
        <input className={inputClass} value={title} onChange={(event) => setTitle(event.target.value)} />
      </label>
      <label className="block">
        <span className={labelClass}>Fuente</span>
        <select className={inputClass} value={source} onChange={(event) => setSource(event.target.value)}>
          {sources.length === 0 ? <option value="">No hay fuentes guardadas</option> : null}
          {sources.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className={labelClass}>Línea</span>
        <input className={inputClass} inputMode="numeric" value={line} onChange={(event) => setLine(event.target.value)} />
      </label>
      {type === 'BR' ? (
        <>
          <Field label="When" value={when} onChange={setWhen} />
          <Field label="Then" value={thenValue} onChange={setThenValue} />
        </>
      ) : null}
      {type === 'AR' ? (
        <>
          <label className="block">
            <span className={labelClass}>Capa</span>
            <select className={inputClass} value={layer} onChange={(event) => setLayer(event.target.value)}>
              <option value="">Sin capa</option>
              {layers.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={labelClass}>Kind</span>
            <select className={inputClass} value={kind} onChange={(event) => setKind(event.target.value)}>
              <option value="">Sin kind</option>
              {kindOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        </>
      ) : null}
      {type === 'DT'
        ? fields.map((field, index) => (
            <div key={index} className="grid gap-2 sm:grid-cols-2">
              <Field
                label="Campo"
                value={field.name}
                onChange={(value) => setFields(replaceField(fields, index, { ...field, name: value }))}
              />
              <Field
                label="Tipo del campo"
                value={field.type}
                onChange={(value) => setFields(replaceField(fields, index, { ...field, type: value }))}
              />
            </div>
          ))
        : null}
      {type === 'DT' ? (
        <button type="button" className={secondaryClass} onClick={() => setFields([...fields, { name: '', type: '' }])}>
          Agregar campo
        </button>
      ) : null}
      {type === 'HR' ? (
        <>
          <Field label="Command" value={command} onChange={setCommand} />
          <label className="block">
            <span className={labelClass}>When</span>
            <select
              className={inputClass}
              value={hrWhen}
              onChange={(event) => setHrWhen(event.target.value as (typeof hrWhenOptions)[number])}
            >
              {hrWhenOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        </>
      ) : null}
      {created ? (
        <p role="status" className="text-sm">
          Ítem {created} creado. Queda por revisar en el tablero.
        </p>
      ) : null}
      {error ? (
        <p role="status" className="text-sm text-warning">
          {error}
        </p>
      ) : null}
      <button type="button" className={primaryClass} disabled={saving} onClick={() => void createItem()}>
        Crear ítem
      </button>
    </div>
  )
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      <input className={inputClass} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}

function replaceField(fields: FieldRow[], index: number, next: FieldRow): FieldRow[] {
  return fields.map((field, fieldIndex) => (fieldIndex === index ? next : field))
}

function itemPayload(input: {
  type: ItemType
  id: string
  title: string
  source: string
  line: string
  when: string
  thenValue: string
  layer: string
  kind: string
  fields: FieldRow[]
  command: string
  hrWhen: (typeof hrWhenOptions)[number]
}): Record<string, unknown> | string {
  if (!/^(BR|AR|DT|HR)-\d{3}$/.test(input.id)) return 'El id tiene que ser como BR-004.'
  if (input.title.length === 0) return 'Indica el título.'
  if (input.source.length === 0) return 'Elige una fuente guardada.'
  if (!/^[1-9]\d*$/.test(input.line)) return 'La línea tiene que ser un número mayor que cero.'

  const item: Record<string, unknown> = {
    id: input.id,
    type: input.type,
    title: input.title,
    status: 'propuesto',
    source: `sources/${input.source}#L${input.line}`,
  }

  if (input.type === 'BR') {
    if (input.when.length === 0 || input.thenValue.length === 0) return 'When y then son obligatorios.'
    if (input.when.length > 0) item.when = input.when
    if (input.thenValue.length > 0) item.then = input.thenValue
  }
  if (input.type === 'AR') {
    if (input.layer.length === 0 && input.kind.length === 0) return 'Indica una capa o un kind.'
    if (input.layer.length > 0) item.layer = input.layer
    if (input.kind.length > 0) item.kind = input.kind
  }
  if (input.type === 'DT') {
    const fields = input.fields
      .map((field) => ({ name: field.name.trim(), type: field.type.trim() }))
      .filter((field) => field.name.length > 0 || field.type.length > 0)
    if (fields.length === 0 || fields.some((field) => field.name.length === 0 || field.type.length === 0)) {
      return 'Cada campo necesita nombre y tipo.'
    }
    item.fields = fields
  }
  if (input.type === 'HR') {
    if (input.command.length === 0) return 'El comando es obligatorio.'
    item.command = input.command
    item.when = input.hrWhen
  }
  return item
}

function itemError(code: string | undefined): string {
  if (code === 'already-exists') return 'Ese id ya existe.'
  if (code === 'missing-source') return 'La fuente no existe.'
  if (code === 'source-line') return 'La línea no está en la fuente.'
  if (code === 'invalid') return 'El ítem no es válido.'
  return 'No se pudo crear el ítem.'
}

function sourceSlug(error: ApiError, fallback: string): string {
  const body = error.body
  if (body !== null && typeof body === 'object' && 'path' in body && typeof body.path === 'string') {
    const name = body.path.split('/').pop()
    if (name) return name
  }
  return fallback
}

async function fetchPrompt(sourcePath: string): Promise<string> {
  const body = await apiFetch<{ prompt: string }>('/api/prompt', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sourcePath }),
  })
  return body.prompt
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
