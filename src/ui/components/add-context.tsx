import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Segmented } from '@/components/controls'
import { Check, Copy, X } from 'lucide-react'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { nextFreeId, type ItemType } from '../../core/next-id'
import { itemsPath, PROJECT_DIR, sourcesPath } from '../../core/paths'
import { parseScopeInput, SEVERITIES } from '../../core/severity'
import { ApiError, apiFetch } from '@/lib/api'
import { kindLabel, severityLabelFor, typeTitle, uiDictionaries, whenLabel } from '@/i18n'
import { useUi } from '@/lib/language'
import type { BoardItem, IdPrefixes } from '@/lib/types'

const types: ItemType[] = ['BR', 'AR', 'DT', 'HR']
const hrWhenOptions = ['commit', 'tarea', 'merge'] as const
const kindOptions = ['capa', 'patron'] as const

const labelClass = 'text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase'
const hintClass = 'mt-1 block text-xs text-gray-400'
const controlClass = 'mt-1.5 w-full bg-white'
/** Radix Select has no empty value: this stands for «none» (Sin capa, Sin kind, sin severidad). */
const EMPTY_OPTION = '__none__'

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
  const { t, lang } = useUi()
  const ids = items.map((item) => item.id)
  const [mode, setMode] = useState<'agent' | 'manual'>('agent')
  const [content, setContent] = useState(() => t('add.sampleNotes'))
  const [name, setName] = useState(() => t('add.defaultName'))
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

  useEffect(() => {
    setName((current) => (current === uiDictionaries.es['add.defaultName'] || current === uiDictionaries.en['add.defaultName'] ? t('add.defaultName') : current))
    setContent((current) => (current === uiDictionaries.es['add.sampleNotes'] || current === uiDictionaries.en['add.sampleNotes'] ? t('add.sampleNotes') : current))
  }, [lang, t])

  async function saveSource() {
    setSaving(true)
    setNotice(null)
    setAgentNotice(null)
    const saved = await postSource(name, content, t)
    if (!saved.ok) {
      setNotice(saved.message)
      setSaving(false)
      return
    }
    setSavedPath(saved.path)
    setNotice(t('add.saved', { name: saved.name }))
    try {
      setPromptText(await fetchPrompt(saved.path))
    } catch {
      setNotice(t('add.savedNoPrompt', { name: saved.name }))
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
      setCreateError(t('add.createFolderError'))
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
      setAgentNotice(t('add.saveFirst'))
      return
    }
    setAgentNotice(null)
    try {
      const text = promptText ?? (await fetchPrompt(savedPath))
      if (!text) {
        setAgentNotice(t('add.promptError'))
        return
      }
      setPromptText(text)
      const wrote = await writeClipboard(text)
      if (wrote) setCopied(true)
      else setAgentNotice(t('add.clipboard'))
    } catch {
      setAgentNotice(t('add.promptError'))
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-xl">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px] text-gray-900">{t('add.title')}</h1>
          <p className="mt-2 text-sm leading-5 text-gray-500">
            {t('add.lead')}
          </p>
        </div>
        <Segmented
          label={t('add.how')}
          value={mode}
          options={[
            { value: 'agent', label: t('add.withAgent') },
            { value: 'manual', label: t('add.manual') },
          ]}
          onChange={setMode}
        />
      </div>
      <div className="mt-6 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-4">
          {ready === null ? null : ready === false ? (
            <Card asChild className="p-5"><section>
              <p className="text-sm text-gray-900">{t('project.missing', { dir: PROJECT_DIR })}</p>
              <Button className="mt-4" disabled={creating} onClick={() => void createFolder()}>
                {t('add.createFolder')}
              </Button>
              {createError ? (
                <p role="status" className="mt-3 text-sm text-gray-700">
                  {createError}
                </p>
              ) : null}
            </section></Card>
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
            <Card asChild className="p-5"><section>
              <h2 className="text-base font-semibold text-gray-900">{t('add.newItem')}</h2>
              <ManualItem ids={ids} onCreated={onCreated} />
            </section></Card>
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
  const { t } = useUi()
  return (
    <>
      <Card asChild className="p-5"><section>
        <StepTitle number="1" title={t('add.step1')} />
        <NoteEditor name={name} content={content} saving={saving} notice={notice} onName={onName} onContent={onContent} onSave={onSave} />
      </section></Card>

      <Card asChild className="p-5"><section>
        <StepTitle number="2" title={t('add.step2')} />
        <p className="mt-4 text-sm text-gray-700">{t('add.step2Body')}</p>
        <Button variant="outline" className="mt-3" onClick={onCopyPrompt}>
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? t('item.copied') : t('add.copyPrompt')}
        </Button>
        {agentNotice ? (
          <p role="status" className="mt-3 text-sm text-gray-700">
            {agentNotice}
          </p>
        ) : null}
      </section></Card>

      <Card asChild className="p-5"><section>
        <StepTitle number="3" title={t('add.step3')} />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-start gap-2 text-sm text-gray-700">
            <span className="mt-1.5 size-2 shrink-0 rounded-full bg-status-proposed" />
            <span>
              {t('add.waiting', { path: itemsPath() })}
            </span>
          </p>
          <Button variant="outline" onClick={onReview}>
            {t('add.goReview')}
          </Button>
        </div>
      </section></Card>
    </>
  )
}

function StepTitle({ number, title }: { number: string; title: string }) {
  return (
    <h2 className="flex items-center gap-2 text-base font-semibold text-gray-900">
      <span className="grid size-6 place-items-center rounded-full bg-gray-900 text-xs font-medium text-white">{number}</span>
      {title}
    </h2>
  )
}

function Outcomes() {
  const { t, lang } = useUi()
  return (
    <Card asChild className="p-5"><aside>
      <h2 className="text-base font-semibold text-gray-900">{t('add.outcomes')}</h2>
      <ul className="mt-3 divide-y divide-gray-100">
        {types.map((type) => (
          <li key={type} className="flex items-start gap-3 py-3">
            <span className="mt-0.5 grid h-5 min-w-7 place-items-center rounded-md bg-gray-100 px-1 text-[10px] font-semibold text-gray-600">
              {type}
            </span>
            <span>
              <span className="block text-sm font-semibold text-gray-900">{typeTitle(lang, type)}</span>
              <span className="block text-sm text-gray-400">{t(type === 'BR' ? 'add.outcome.BR' : type === 'AR' ? 'add.outcome.AR' : type === 'DT' ? 'add.outcome.DT' : 'add.outcome.HR')}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs leading-5 text-gray-400">
        {t('add.noAi')}
      </p>
    </aside></Card>
  )
}

const defaultPrefixes: IdPrefixes = { BR: 'BR', AR: 'AR', DT: 'DT', HR: 'HR' }

function ManualItem({ ids, onCreated }: { ids: string[]; onCreated: () => void }) {
  const { t, lang } = useUi()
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
  const [severity, setSeverity] = useState('')
  const [scope, setScope] = useState('')
  const [origin, setOrigin] = useState('')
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
        if (!cancel) setLoadError(t('add.sourcesError'))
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
    if (!next.ok) setError(t('add.noIds'))
  }, [ids, type, idEdited, prefixes])

  async function createItem() {
    const payload = itemPayload(prefixes, t, {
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
      severity,
      scope,
      origin: origin.trim(),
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
      setSeverity('')
      setScope('')
      setOrigin('')
      setIdEdited(false)
      setCreated(body.id ?? id.trim())
      onCreated()
    } catch (error) {
      setError(error instanceof ApiError ? itemError(error.code, t) : t('add.createError'))
    } finally {
      setSaving(false)
    }
  }

  async function saveNote() {
    setNoteSaving(true)
    setNoteNotice(null)
    const saved = await postSource(noteName, noteContent, t)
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
      <p className="text-sm text-muted-foreground">{t('add.pendingHint')}</p>
      {loadError ? <p className="text-sm text-warning">{loadError}</p> : null}
      <SelectField
        label={t('add.type')}
        hint={t('add.typeHint')}
        value={type}
        options={types.map((option) => ({ value: option, label: option }))}
        onChange={(value) => {
          setType(value as ItemType)
          setIdEdited(false)
          setCreated(null)
          setError(null)
        }}
      />
      <Field
        label={t('add.id')}
        hint={t('add.idHint')}
        value={id}
        onChange={(value) => {
          setId(value)
          setIdEdited(true)
        }}
      />
      <Field label={t('add.itemTitle')} value={title} onChange={setTitle} />
      <SelectField
        label={t('add.source')}
        hint={t('add.sourceHint')}
        value={source}
        options={sources.map((option) => ({ value: option, label: option }))}
        onChange={setSource}
      />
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
        <Button variant="outline" onClick={() => setAddingNote(true)}>
          {t('add.newNote')}
        </Button>
      )}
      <Field label={t('add.line')} hint={t('add.lineHint')} value={line} inputMode="numeric" onChange={setLine} />
      {type === 'BR' ? (
        <>
          <Field label={t('add.when')} hint={t('add.whenHint')} value={when} onChange={setWhen} />
          <Field label={t('add.then')} hint={t('add.thenHint')} value={thenValue} onChange={setThenValue} />
        </>
      ) : null}
      {type === 'AR' ? (
        <>
          <SelectField
            label={t('add.layer')}
            hint={t('add.layerHint')}
            value={layer}
            options={[{ value: '', label: t('add.noLayer') }, ...layers.map((option) => ({ value: option, label: option }))]}
            onChange={setLayer}
          />
          <SelectField
            label={t('add.kind')}
            hint={t('add.kindHint')}
            value={kind}
            options={[{ value: '', label: t('add.noKind') }, ...kindOptions.map((option) => ({ value: option, label: `${kindLabel(lang, option)} (${option})` }))]}
            onChange={setKind}
          />
        </>
      ) : null}
      {type === 'DT' ? <p className="text-xs text-gray-400">{t('add.fieldsHint')}</p> : null}
      {type === 'DT'
        ? fields.map((field, index) => (
            <div key={index} className={`grid min-w-0 gap-2 ${fields.length > 1 ? 'sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]' : 'sm:grid-cols-2'}`}>
              <Field
                label={t('add.field')}
                value={field.name}
                onChange={(value) => setFields(replaceField(fields, index, { ...field, name: value }))}
              />
              <Field
                label={t('add.fieldType')}
                value={field.type}
                onChange={(value) => setFields(replaceField(fields, index, { ...field, type: value }))}
              />
              {fields.length > 1 ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="self-end text-gray-400 hover:text-gray-900"
                  aria-label={field.name.trim() ? t('add.removeField', { name: field.name }) : t('add.removeFieldN', { n: index + 1 })}
                  onClick={() => setFields(fields.filter((_, fieldIndex) => fieldIndex !== index))}
                >
                  <X size={14} />
                </Button>
              ) : null}
            </div>
          ))
        : null}
      {type === 'DT' ? (
        <Button variant="outline" onClick={() => setFields([...fields, { name: '', type: '' }])}>
          {t('add.addField')}
        </Button>
      ) : null}
      {type === 'HR' ? (
        <>
          <Field label={t('add.command')} hint={t('add.commandHint')} value={command} onChange={setCommand} />
          <SelectField
            label={t('add.hrWhen')}
            hint={t('add.hrWhenHint')}
            value={hrWhen}
            options={hrWhenOptions.map((option) => ({ value: option, label: `${whenLabel(lang, option)} (${option})` }))}
            onChange={(value) => setHrWhen(value as (typeof hrWhenOptions)[number])}
          />
        </>
      ) : null}
      <SelectField
        label={t('add.severity')}
        hint={t('add.severityHint')}
        value={severity}
        options={[
          { value: '', label: t('add.severityUnset', { label: severityLabelFor('should', lang) }) },
          ...SEVERITIES.map((option) => ({ value: option, label: `${severityLabelFor(option, lang)} (${option})` })),
        ]}
        onChange={setSeverity}
      />
      <Field label={t('add.scope')} hint={t('add.scopeHint')} value={scope} onChange={setScope} />
      <Field label={t('add.origin')} hint={t('add.originHint')} value={origin} onChange={setOrigin} />
      {created ? (
        <p role="status" className="text-sm">
          {t('add.created', { id: created })}
        </p>
      ) : null}
      {error ? (
        <p role="status" className="text-sm text-warning">
          {error}
        </p>
      ) : null}
      <Button  disabled={saving} onClick={() => void createItem()}>
        {t('add.create')}
      </Button>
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
  const { t } = useUi()
  const nameId = useId()
  const notesId = useId()
  return (
    <div className="mt-4">
      <Label htmlFor={nameId} className="font-normal text-gray-700">
        {t('add.sourceName')}
      </Label>
      {/* Input with fixed prefix and suffix: the border and focus ring move to the wrapper. */}
      <div className="mt-1.5 flex items-center rounded-md border border-input bg-white px-3 shadow-xs transition-[color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
        <span className="shrink-0 text-sm text-gray-400">{sourcesPath()}/</span>
        <Input
          id={nameId}
          className="h-9 min-w-0 flex-1 rounded-none border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
          value={name}
          spellCheck={false}
          onChange={(event) => onName(event.target.value.replace(/\.md$/i, ''))}
        />
        <span className="shrink-0 text-sm text-gray-400">.md</span>
      </div>
      <Label htmlFor={notesId} className="mt-4 font-normal text-gray-700">
        {t('add.notes')}
      </Label>
      <Textarea id={notesId} className="mt-1.5 min-h-52 bg-white leading-6" value={content} onChange={(event) => onContent(event.target.value)} />
      <Button className="mt-4" disabled={saving} onClick={onSave}>
        {t('add.saveNotes')}
      </Button>
      {notice ? (
        <p role="status" className="mt-3 text-sm text-gray-700">
          {notice}
        </p>
      ) : null}
    </div>
  )
}

/** Label, optional hint and the control, tied together by id. */
function FormField({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <Label htmlFor={id} className={labelClass}>
        {label}
      </Label>
      {hint ? <span className={hintClass}>{hint}</span> : null}
      {children}
    </div>
  )
}

function Field({
  label,
  hint,
  value,
  inputMode,
  onChange,
}: {
  label: string
  hint?: string
  value: string
  inputMode?: 'numeric'
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <FormField id={id} label={label} hint={hint}>
      <Input id={id} className={controlClass} inputMode={inputMode} value={value} onChange={(event) => onChange(event.target.value)} />
    </FormField>
  )
}

function SelectField({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string
  hint?: string
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <FormField id={id} label={label} hint={hint}>
      <Select value={value === '' ? EMPTY_OPTION : value} onValueChange={(next) => onChange(next === EMPTY_OPTION ? '' : next)}>
        <SelectTrigger id={id} className={controlClass}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value || EMPTY_OPTION} value={option.value === '' ? EMPTY_OPTION : option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  )
}

function replaceField(fields: FieldRow[], index: number, next: FieldRow): FieldRow[] {
  return fields.map((field, fieldIndex) => (fieldIndex === index ? next : field))
}

function itemPayload(prefixes: IdPrefixes, t: ReturnType<typeof useUi>['t'], input: {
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
  severity: string
  scope: string
  origin: string
}): Record<string, unknown> | string {
  const code = prefixes[input.type]
  if (!new RegExp(`^(?:${input.type}|${code})-\\d{3}$`).test(input.id)) return t('add.idFormat', { example: `${code}-004` })
  if (input.title.length === 0) return t('add.needTitle')
  if (input.source.length === 0) return t('add.needSource')
  if (!/^[1-9]\d*$/.test(input.line)) return t('add.needLine')

  const item: Record<string, unknown> = {
    id: input.id,
    type: input.type,
    title: input.title,
    status: 'propuesto',
    source: `sources/${input.source}#L${input.line}`,
  }
  if (input.severity.length > 0) item.severity = input.severity
  const scope = parseScopeInput(input.scope)
  if (scope !== undefined) item.scope = scope
  if (input.origin.length > 0) item.origin = input.origin

  if (input.type === 'BR') {
    if (input.when.length === 0 || input.thenValue.length === 0) return t('add.needWhenThen')
    if (input.when.length > 0) item.when = input.when
    if (input.thenValue.length > 0) item.then = input.thenValue
  }
  if (input.type === 'AR') {
    if (input.layer.length === 0 && input.kind.length === 0) return t('add.needLayerKind')
    if (input.layer.length > 0) item.layer = input.layer
    if (input.kind.length > 0) item.kind = input.kind
  }
  if (input.type === 'DT') {
    const fields = input.fields
      .map((field) => ({ name: field.name.trim(), type: field.type.trim() }))
      .filter((field) => field.name.length > 0 || field.type.length > 0)
    if (fields.length === 0 || fields.some((field) => field.name.length === 0 || field.type.length === 0)) {
      return t('add.needFields')
    }
    item.fields = fields
  }
  if (input.type === 'HR') {
    if (input.command.length === 0) return t('add.needCommand')
    item.command = input.command
    item.when = input.hrWhen
  }
  return item
}

function itemError(code: string | undefined, t: ReturnType<typeof useUi>['t']): string {
  if (code === 'already-exists') return t('add.exists')
  if (code === 'missing-source') return t('add.missingSource')
  if (code === 'source-line') return t('add.badLine')
  if (code === 'invalid') return t('add.invalid')
  return t('add.createError')
}

async function postSource(name: string, content: string, t: ReturnType<typeof useUi>['t']): Promise<{ ok: true; name: string; path: string } | { ok: false; message: string }> {
  const trimmed = name.trim()
  if (trimmed.length === 0) return { ok: false, message: t('add.needSourceName') }
  if (content.trim().length === 0) return { ok: false, message: t('add.needNotes') }
  try {
    const saved = await apiFetch<{ name: string; path: string }>('/api/sources', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: trimmed, content }),
    })
    return { ok: true, name: saved.name, path: saved.path }
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      return { ok: false, message: t('add.sourceExists', { name: sourceSlug(error, trimmed) }) }
    }
    if (error instanceof ApiError && error.code === 'too-large') return { ok: false, message: t('add.sourceTooLarge') }
    if (error instanceof ApiError && error.code === 'invalid-name') return { ok: false, message: t('add.invalidSourceName') }
    if (error instanceof ApiError && error.code === 'invalid-content') return { ok: false, message: t('add.invalidSourceContent') }
    if (error instanceof ApiError && (error.status === 400 || error.status === 413)) return { ok: false, message: t('add.saveSourceError') }
    return { ok: false, message: t('add.saveSourceError') }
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
