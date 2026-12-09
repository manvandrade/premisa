import { Check, Copy, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { nextFreeId, type ItemType } from '../../core/next-id'
import { ApiError, apiFetch } from '@/lib/api'
import { Card } from '@/components/ui/card'

const types: ItemType[] = ['BR', 'AR', 'DT', 'HR']
// Bloque 19: cuando exista el skill, el paso 2 vuelve a ofrecer la frase corta «ordena mis notas con premisa».
const hrWhenOptions = ['commit', 'tarea', 'merge'] as const
const kindOptions = ['capa', 'patron'] as const

const labelClass = 'text-[11px] font-medium tracking-wide text-muted uppercase'
const inputClass = 'mt-1 w-full rounded-lg border border-border bg-white px-3 py-2 text-sm outline-none focus:border-foreground'
const primaryClass = 'rounded-lg bg-foreground px-3 py-2 text-sm font-medium text-white disabled:opacity-50'
const secondaryClass = 'inline-flex items-center gap-2 rounded-lg border border-border bg-white px-3 py-2 text-sm'

type FieldRow = { name: string; type: string }

export function AddContext({
  ids,
  onCancel,
  onCreated,
}: {
  ids: string[]
  onCancel: () => void
  onCreated: () => void
}) {
  const [content, setContent] = useState('')
  const [name, setName] = useState('')
  const [savedPath, setSavedPath] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)
  const [promptText, setPromptText] = useState<string | null>(null)
  const previewRef = useRef<HTMLDetailsElement>(null)
  const [manual, setManual] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2000)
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
    setCopied(false)
  }

  async function copyPrompt() {
    if (!savedPath) return
    setNotice(null)
    try {
      const text = promptText ?? (await fetchPrompt(savedPath))
      if (!text) {
        setNotice('No se pudo armar el prompt.')
        return
      }
      setPromptText(text)
      const wrote = await writeClipboard(text)
      if (wrote) setCopied(true)
      else {
        if (previewRef.current) previewRef.current.open = true
        setNotice('No se pudo usar el portapapeles. Copia el prompt desde la vista previa.')
      }
    } catch {
      setNotice('No se pudo armar el prompt.')
    }
  }

  return (
    <main className="min-w-0 flex-1 px-8 py-6">
      <div className="flex items-start justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Agregar contexto</h1>
        <button type="button" className={secondaryClass} onClick={onCancel}>
          Cancelar
        </button>
      </div>
      <div className="mt-6 max-w-xl">
        <Card className="flex flex-col gap-5">
          <p className={labelClass}>Fuente · texto o Markdown</p>
          <label className="block">
            <span className={labelClass}>Pega tus notas, reglas o documentación</span>
            <textarea
              className={`${inputClass} min-h-40 font-mono`}
              value={content}
              placeholder="Pega tus notas…"
              onChange={(event) => {
                setContent(event.target.value)
                clearSavedSource()
              }}
            />
          </label>
          <label className="block">
            <span className={labelClass}>Nombre de la fuente</span>
            <input
              className={inputClass}
              value={name}
              placeholder="notas-coaches.md"
              onChange={(event) => {
                setName(event.target.value)
                clearSavedSource()
              }}
            />
          </label>
          <div>
            <p className="font-medium">Convierte tus notas en ítems</p>
            <p className="mt-1 text-sm text-muted">
              Premisa no trae IA propia: le pide a tu asistente de código (Claude Code, Copilot, Cursor…) que ordene
              tus notas por ti.
            </p>
            <ol className="mt-4 flex flex-col gap-4 text-sm">
              <li>
                <p>1. Guarda tus notas.</p>
                <button type="button" className={`${primaryClass} mt-2`} disabled={saving} onClick={() => void saveSource()}>
                  Guardar notas
                </button>
              </li>
              <li>
                <p>2. Copia este prompt y pégalo en tu asistente de código, abierto en este proyecto.</p>
                <button
                  type="button"
                  className={`${secondaryClass} mt-2 disabled:cursor-not-allowed disabled:opacity-50`}
                  disabled={!savedPath}
                  onClick={() => void copyPrompt()}
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? 'Copiado' : 'Copiar prompt'}
                </button>
                {promptText ? (
                  <details ref={previewRef} className="mt-3">
                    <summary className="cursor-pointer text-sm text-muted">Ver el prompt</summary>
                    <textarea className={`${inputClass} min-h-40 font-mono`} readOnly value={promptText} />
                  </details>
                ) : null}
              </li>
              <li>3. Vuelve al tablero. Lo que encuentre aparece en Por revisar, para que lo apruebes.</li>
            </ol>
          </div>
          {notice ? (
            <p role="status" className="text-sm">
              {notice}
            </p>
          ) : null}
          <div className="border-t border-border pt-4">
            <button type="button" className={secondaryClass} onClick={() => setManual((open) => !open)}>
              <Plus size={14} />
              Agregar ítem a mano
            </button>
          </div>
          {manual ? <ManualItem ids={ids} onCreated={onCreated} /> : null}
        </Card>
      </div>
    </main>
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
    <div className="flex flex-col gap-3 border-t border-border pt-4">
      <p className="font-medium">Nuevo ítem</p>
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
        <button
          type="button"
          className={secondaryClass}
          onClick={() => setFields([...fields, { name: '', type: '' }])}
        >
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
    item.when = input.when
    item.then = input.thenValue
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
