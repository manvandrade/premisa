import { Check, Copy, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { nextFreeId, type ItemType } from '../../core/next-id'
import { ApiError, apiFetch } from '@/lib/api'
import type { BoardItem, IdPrefixes } from '@/lib/types'

const types: ItemType[] = ['BR', 'AR', 'DT', 'HR']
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
const hintClass = 'mt-1 block text-xs text-[#8a8a88]'
const inputClass = 'mt-1.5 w-full rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-foreground'
const primaryClass = 'cursor-pointer rounded-lg bg-neutral-950 px-3 py-2 text-sm font-medium text-white disabled:opacity-50'
const secondaryClass = 'inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-white px-3 py-2 text-sm hover:bg-stone-50'

type FieldRow = { name: string; type: string }
export function AddContext({
  items,
  onCreated,
  onReview,
}: {
  items: BoardItem[]
  onCreated: () => void
  onReview: () => void
}) {
  const ids = items.map((item) => item.id)
  const [mode, setMode] = useState<'agent' | 'manual'>('agent')
  const [content, setContent] = useState(sampleNotes)
  const [name, setName] = useState('notas-reservas')
  const [savedPath, setSavedPath] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [agentNotice, setAgentNotice] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)
  const [promptText, setPromptText] = useState<string | null>(null)
  const [ready, setReady] = useState<boolean | null>(null)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  useEffect(() => {
    let cancel = false
    const load = async () => {
      try {
        await apiFetch('/api/config')
        if (!cancel) setReady(true)
      } catch (error) {
        if (cancel) return
        setReady(!(error instanceof ApiError && error.message.startsWith('Config not found')))
      }
    }
    void load()
    return () => {
      cancel = true
    }
  }, [])

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])

  async function saveSource() {
    setSaving(true)
    setNotice(null)
    setAgentNotice(null)
    const saved = await postSource(name, content)
    if (!saved.ok) {
      setNotice(saved.message)
      setSaving(false)
      return
    }
    setSavedPath(saved.path)
    setNotice(`Fuente guardada como ${saved.name}.`)
    try {
      setPromptText(await fetchPrompt(saved.path))
    } catch {
      setNotice(`Fuente guardada como ${saved.name}. No se pudo armar el prompt.`)
    } finally {
      setSaving(false)
    }
  }

  async function createFolder() {
    setCreating(true)
    setCreateError(null)
    try {
      await apiFetch('/api/context', { method: 'POST' })
      setReady(true)
    } catch (error) {
      setCreateError(error instanceof ApiError ? error.message : 'No se pudo crear la carpeta.')
    } finally {
      setCreating(false)
    }
  }

  function clearSavedSource() {
    setSavedPath(null)
    setPromptText(null)
    setCopied(false)
  }

  async function copyPrompt() {
    if (!savedPath) {
      setAgentNotice('Guarda las notas antes de copiar las instrucciones.')
      return
    }
    setAgentNotice(null)
    try {
      const text = promptText ?? (await fetchPrompt(savedPath))
      if (!text) {
        setAgentNotice('No se pudo armar el prompt.')
        return
      }
      setPromptText(text)
      const wrote = await writeClipboard(text)
      if (wrote) setCopied(true)
      else setAgentNotice('No se pudo usar el portapapeles.')
    } catch {
      setAgentNotice('No se pudo armar el prompt.')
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
          {ready === null ? null : ready === false ? (
            <section className="rounded-xl border border-[#e7e7e4] bg-white p-5">
              <p className="text-sm text-[#1a1a1a]">Este proyecto todavía no tiene .context.</p>
              <button type="button" className={`${primaryClass} mt-4`} disabled={creating} onClick={() => void createFolder()}>
                Crear carpeta
              </button>
              {createError ? (
                <p role="status" className="mt-3 text-sm text-[#3f3f3d]">
                  {createError}
                </p>
              ) : null}
            </section>
          ) : mode === 'agent' ? (
            <AgentFlow
              name={name}
              content={content}
              saving={saving}
              copied={copied}
              notice={notice}
              agentNotice={agentNotice}
              onName={(value) => {
                setName(value)
                clearSavedSource()
              }}
              onContent={(value) => {
                setContent(value)
                clearSavedSource()
              }}
              onSave={() => void saveSource()}
              onCopyPrompt={() => void copyPrompt()}
              onReview={onReview}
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
  agentNotice,
  onName,
  onContent,
  onSave,
  onCopyPrompt,
  onReview,
}: {
  name: string
  content: string
  saving: boolean
  copied: boolean
  notice: string | null
  agentNotice: string | null
  onName: (value: string) => void
  onContent: (value: string) => void
  onSave: () => void
  onCopyPrompt: () => void
  onReview: () => void
}) {
  return (
    <>
      <section className="rounded-xl border border-[#e7e7e4] bg-white p-5">
        <StepTitle number="1" title="Pega tus notas" />
        <NoteEditor name={name} content={content} saving={saving} notice={notice} onName={onName} onContent={onContent} onSave={onSave} />
      </section>

      <section className="rounded-xl border border-[#e7e7e4] bg-white p-5">
        <StepTitle number="2" title="Pásalas a tu agente" />
        <p className="mt-4 text-sm text-[#3f3f3d]">Con las notas ya guardadas, copia las instrucciones y pégalas en el chat del agente.</p>
        <button type="button" className={`${secondaryClass} mt-3`} onClick={onCopyPrompt}>
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? 'Copiado' : 'Copiar prompt'}
        </button>
        {agentNotice ? (
          <p role="status" className="mt-3 text-sm text-[#3f3f3d]">
            {agentNotice}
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

const defaultPrefixes: IdPrefixes = { BR: 'BR', AR: 'AR', DT: 'DT', HR: 'HR' }

function ManualItem({ ids, onCreated }: { ids: string[]; onCreated: () => void }) {
  const [sources, setSources] = useState<string[] | null>(null)
  const [layers, setLayers] = useState<string[]>([])
  const [prefixes, setPrefixes] = useState<IdPrefixes>(defaultPrefixes)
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
  const [addingNote, setAddingNote] = useState(false)
  const [noteName, setNoteName] = useState('')
  const [noteContent, setNoteContent] = useState('')
  const [noteNotice, setNoteNotice] = useState<string | null>(null)
  const [noteSaving, setNoteSaving] = useState(false)

  useEffect(() => {
    let cancel = false
    const load = async () => {
      try {
        const [sourcesBody, configBody] = await Promise.all([
          apiFetch<{ sources: string[] }>('/api/sources'),
          apiFetch<{ layers: string[]; idPrefixes?: IdPrefixes }>('/api/config'),
        ])
        if (cancel) return
        setSources(sourcesBody.sources)
        setLayers(configBody.layers)
        if (configBody.idPrefixes) setPrefixes(configBody.idPrefixes)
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
    const next = nextFreeId(ids, type, prefixes[type])
    setId(next.ok ? next.id : '')
    if (!next.ok) setError('No quedan ids libres para este tipo.')
  }, [ids, type, idEdited, prefixes])

  async function createItem() {
    const payload = itemPayload(prefixes, {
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

  async function saveNote() {
    setNoteSaving(true)
    setNoteNotice(null)
    const saved = await postSource(noteName, noteContent)
    if (!saved.ok) {
      setNoteNotice(saved.message)
      setNoteSaving(false)
      return
    }
    const wasEmpty = (sources ?? []).length === 0
    setSources((current) => [...(current ?? []), saved.name].sort())
    setSource(saved.name)
    if (wasEmpty) setLine('1')
    setAddingNote(false)
    setNoteName('')
    setNoteContent('')
    setNoteNotice(null)
    setNoteSaving(false)
  }

  if (sources === null) return null

  if (sources.length === 0) {
    return (
      <NoteEditor
        name={noteName}
        content={noteContent}
        saving={noteSaving}
        notice={noteNotice}
        onName={setNoteName}
        onContent={setNoteContent}
        onSave={() => void saveNote()}
      />
    )
  }

  return (
    <div className="mt-4 flex flex-col gap-3">
      <p className="text-sm text-muted">Queda por revisar. Los campos opcionales se completan en el archivo.</p>
      {loadError ? <p className="text-sm text-warning">{loadError}</p> : null}
      <label className="block">
        <span className={labelClass}>Tipo</span>
        <span className={hintClass}>BR reglas, AR arquitectura, DT datos, HR calidad.</span>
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
        <span className={hintClass}>Se propone solo. Cámbialo únicamente si quieres otro número.</span>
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
        <span className={hintClass}>La nota ya guardada de donde sale esta idea.</span>
        <select className={inputClass} value={source} onChange={(event) => setSource(event.target.value)}>
          {sources.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
      {addingNote ? (
        <NoteEditor
          name={noteName}
          content={noteContent}
          saving={noteSaving}
          notice={noteNotice}
          onName={setNoteName}
          onContent={setNoteContent}
          onSave={() => void saveNote()}
        />
      ) : (
        <button type="button" className={secondaryClass} onClick={() => setAddingNote(true)}>
          Nueva nota
        </button>
      )}
      <label className="block">
        <span className={labelClass}>Línea</span>
        <span className={hintClass}>El renglón de esa nota donde está escrita la idea.</span>
        <input className={inputClass} inputMode="numeric" value={line} onChange={(event) => setLine(event.target.value)} />
      </label>
      {type === 'BR' ? (
        <>
          <Field label="When" hint="La situación. Por ejemplo: falta un dato obligatorio." value={when} onChange={setWhen} />
          <Field label="Then" hint="Qué hay que hacer en esa situación." value={thenValue} onChange={setThenValue} />
        </>
      ) : null}
      {type === 'AR' ? (
        <>
          <label className="block">
            <span className={labelClass}>Capa</span>
            <span className={hintClass}>En qué capa vive. Si no aplica, indica un kind.</span>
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
            <span className={hintClass}>capa o patron. Hace falta una capa o un kind.</span>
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
      {type === 'DT' ? <p className="text-xs text-[#8a8a88]">Cada fila es un dato: su nombre y qué guarda.</p> : null}
      {type === 'DT'
        ? fields.map((field, index) => (
            <div key={index} className={`grid gap-2 ${fields.length > 1 ? 'sm:grid-cols-[1fr_1fr_auto]' : 'sm:grid-cols-2'}`}>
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
              {fields.length > 1 ? (
                <button
                  type="button"
                  className="grid size-9 shrink-0 cursor-pointer place-items-center self-end text-[#8a8a88] hover:text-[#1a1a1a]"
                  aria-label={field.name.trim() ? `Quitar ${field.name}` : `Quitar campo ${index + 1}`}
                  onClick={() => setFields(fields.filter((_, fieldIndex) => fieldIndex !== index))}
                >
                  <X size={14} />
                </button>
              ) : null}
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
          <Field label="Command" hint="El comando que tiene que pasar. Por ejemplo: npm test." value={command} onChange={setCommand} />
          <label className="block">
            <span className={labelClass}>When</span>
            <span className={hintClass}>Cuándo se corre: al commit, en la tarea o al merge.</span>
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

function NoteEditor({
  name,
  content,
  saving,
  notice,
  onName,
  onContent,
  onSave,
}: {
  name: string
  content: string
  saving: boolean
  notice: string | null
  onName: (value: string) => void
  onContent: (value: string) => void
  onSave: () => void
}) {
  return (
    <div className="mt-4">
      <label className="block">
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
      <button type="button" className={`${primaryClass} mt-4`} disabled={saving} onClick={onSave}>
        Guardar notas
      </button>
      {notice ? (
        <p role="status" className="mt-3 text-sm text-[#3f3f3d]">
          {notice}
        </p>
      ) : null}
    </div>
  )
}

function Field({ label, hint, value, onChange }: { label: string; hint?: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      {hint ? <span className={hintClass}>{hint}</span> : null}
      <input className={inputClass} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}

function replaceField(fields: FieldRow[], index: number, next: FieldRow): FieldRow[] {
  return fields.map((field, fieldIndex) => (fieldIndex === index ? next : field))
}

function itemPayload(prefixes: IdPrefixes, input: {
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
  const code = prefixes[input.type]
  if (!new RegExp(`^(?:${input.type}|${code})-\\d{3}$`).test(input.id)) return `El id tiene que ser como ${code}-004.`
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

async function postSource(name: string, content: string): Promise<{ ok: true; name: string; path: string } | { ok: false; message: string }> {
  const trimmed = name.trim()
  if (trimmed.length === 0) return { ok: false, message: 'Indica el nombre de la fuente.' }
  if (content.trim().length === 0) return { ok: false, message: 'Pega las notas antes de guardar.' }
  try {
    const saved = await apiFetch<{ name: string; path: string }>('/api/sources', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: trimmed, content }),
    })
    return { ok: true, name: saved.name, path: saved.path }
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      return { ok: false, message: `Ya existe una fuente llamada ${sourceSlug(error, trimmed)}. Usa otro nombre.` }
    }
    if (error instanceof ApiError && (error.status === 400 || error.status === 413)) return { ok: false, message: error.message }
    return { ok: false, message: 'No se pudo guardar la fuente.' }
  }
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
