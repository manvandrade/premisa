import { ChevronDown, GripVertical, Plus, X } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { MissingContextNotice } from '@/components/notices'
import { ApiError, apiFetch } from '@/lib/api'
import { missingContext } from '@/lib/format'
import type { BoardData, Destinations, IdPrefixes, ItemType } from '@/lib/types'

const prefixLabels: { type: ItemType; label: string }[] = [
  { type: 'BR', label: 'Reglas de negocio' },
  { type: 'AR', label: 'Arquitectura' },
  { type: 'DT', label: 'Estructuras de datos' },
  { type: 'HR', label: 'Reglas de calidad' },
]

const defaultPrefixes: IdPrefixes = { BR: 'BR', AR: 'AR', DT: 'DT', HR: 'HR' }

const languages = [{ value: 'es', label: 'Español' }]

export function SettingsScreen({ data, onSaved }: { data: BoardData; onSaved: () => void }) {
  const [name, setName] = useState(data.project)
  const [language, setLanguage] = useState(data.language === 'es' || !data.language ? 'es' : data.language)
  const [layers, setLayers] = useState(() => data.layers.map((name, index) => ({ id: `${index}-${name}`, name })))
  const [destinations, setDestinations] = useState<Destinations>(data.destinations ?? { speckit: true, agents: true })
  const [prefixes, setPrefixes] = useState<IdPrefixes>(data.idPrefixes ?? defaultPrefixes)
  const dragIndex = useRef<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const languageOptions = languages.some((option) => option.value === language) ? languages : [...languages, { value: language, label: language }]

  async function save() {
    setSaving(true)
    setError(null)
    try {
      await apiFetch('/api/config', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, language, layers: layers.map((layer) => layer.name), destinations, idPrefixes: prefixes }),
      })
      onSaved()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo guardar la configuración.')
    } finally {
      setSaving(false)
    }
  }

  function moveLayer(from: number, to: number) {
    if (from === to) return
    setLayers((current) => {
      const next = [...current]
      const [layer] = next.splice(from, 1)
      if (layer === undefined) return current
      next.splice(to, 0, layer)
      return next
    })
  }

  if (missingContext(data.issues)) {
    return (
      <div>
        <h1 className="text-[28px] font-semibold tracking-tight text-[#1a1a1a]">Ajustes</h1>
        <div className="mt-5">
          <MissingContextNotice />
        </div>
      </div>
    )
  }

  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-xl">
          <h1 className="text-[28px] font-semibold tracking-tight text-[#1a1a1a]">Ajustes</h1>
          <p className="mt-1 text-sm leading-6 text-[#6f6f6d]">
            Todo se guarda en .context/config.yml, dentro de tu repo. Los cambios se revisan en un PR como cualquier archivo.
          </p>
        </div>
        <button type="button" className={primaryButton} disabled={saving} onClick={() => void save()}>
          Guardar cambios
        </button>
      </header>
      {error ? <p className="mt-3 text-sm text-[#8a5a12]">{error}</p> : null}

      <section className="mt-6 divide-y divide-[#efefec] rounded-xl border border-[#e7e7e4] bg-white">
        <Row label="Nombre del proyecto" hint="Aparece en el tablero y en los archivos generados.">
          <input
            className="h-10 w-full rounded-lg border border-[#e4e4e1] bg-white px-3 text-sm text-[#1a1a1a] outline-none focus:border-[#1a1a1a]"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Row>

        <Row label="Idioma de salida" hint="Idioma en que se escriben los archivos generados.">
          <span className="relative block">
            <select
              className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-[#e4e4e1] bg-white pr-9 pl-3 text-sm text-[#1a1a1a] outline-none focus:border-[#1a1a1a]"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
            >
              {languageOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <ChevronDown size={16} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[#8a8a88]" />
          </span>
        </Row>

        <Row label="Capas de arquitectura" hint="Arrastra para cambiar el orden. La vista de Arquitectura dibuja una franja por capa." align="start">
          <div className="flex flex-col gap-2">
            {layers.length === 0 ? <p className="text-sm text-[#6f6f6d]">Todavía no hay capas.</p> : null}
            {layers.map((layer, index) => (
              <div
                key={layer.id}
                className="flex items-center gap-2 rounded-lg border border-[#e4e4e1] bg-white px-2.5 py-2"
                draggable
                onDragStart={() => {
                  dragIndex.current = index
                }}
                onDragOver={(event) => {
                  event.preventDefault()
                  const from = dragIndex.current
                  if (from === null || from === index) return
                  moveLayer(from, index)
                  dragIndex.current = index
                }}
                onDragEnd={() => {
                  dragIndex.current = null
                }}
              >
                <GripVertical size={16} className="shrink-0 cursor-grab text-[#b0b0ab]" />
                <span className="w-4 shrink-0 text-sm text-[#8a8a88]">{index + 1}</span>
                <input
                  className="min-w-0 flex-1 bg-transparent text-sm text-[#1a1a1a] outline-none"
                  value={layer.name}
                  aria-label={`Capa ${index + 1}`}
                  onChange={(event) =>
                    setLayers((current) => current.map((item) => (item.id === layer.id ? { ...item, name: event.target.value } : item)))
                  }
                />
                <button
                  type="button"
                  className="grid size-6 shrink-0 cursor-pointer place-items-center text-[#8a8a88] hover:text-[#1a1a1a]"
                  aria-label={`Quitar ${layer.name}`}
                  onClick={() => setLayers((current) => current.filter((item) => item.id !== layer.id))}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
            <button
              type="button"
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#d5d5d1] py-2.5 text-sm text-[#8a8a88] hover:bg-[#fafaf8]"
              onClick={() => setLayers((current) => [...current, { id: `new-${current.length}-${Date.now()}`, name: 'Nueva capa' }])}
            >
              <Plus size={14} />
              Agregar capa
            </button>
          </div>
        </Row>

        <Row label="Prefijos de ID" hint="Los IDs nuevos usan este prefijo. Los que ya existen no cambian." align="start">
          <div className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
            {prefixLabels.map((prefix) => (
              <label key={prefix.type} className="flex items-center gap-3 text-sm text-[#1a1a1a]">
                <span className="min-w-0">{prefix.label}</span>
                <input
                  value={prefixes[prefix.type]}
                  aria-label={`Prefijo de ${prefix.label}`}
                  spellCheck={false}
                  maxLength={4}
                  className="w-16 shrink-0 rounded-md border border-[#e4e4e1] bg-white px-2.5 py-1 text-sm font-medium uppercase outline-none focus:border-[#c8c8c4]"
                  onChange={(event) => {
                    const value = event.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4)
                    setPrefixes((current) => ({ ...current, [prefix.type]: value }))
                  }}
                />
              </label>
            ))}
          </div>
        </Row>

        <Row label="Destinos" hint="Archivos que premisa puede escribir al generar." align="start">
          <div className="flex flex-col gap-3">
            <Toggle label="Spec Kit (constitution y brief)" on={destinations.speckit} onChange={(speckit) => setDestinations((current) => ({ ...current, speckit }))} />
            <Toggle label="AGENTS.md" on={destinations.agents} onChange={(agents) => setDestinations((current) => ({ ...current, agents }))} />
          </div>
        </Row>
      </section>
    </div>
  )
}

function Row({ label, hint, align = 'center', children }: { label: string; hint: string; align?: 'center' | 'start'; children: ReactNode }) {
  return (
    <div className={`grid gap-x-10 gap-y-3 px-5 py-5 md:grid-cols-[minmax(220px,1fr)_minmax(300px,440px)] ${align === 'start' ? 'md:items-start' : 'md:items-center'}`}>
      <div>
        <p className="text-sm font-medium text-[#1a1a1a]">{label}</p>
        <p className="mt-0.5 text-xs leading-5 text-[#8a8a88]">{hint}</p>
      </div>
      {children}
    </div>
  )
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (value: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="flex cursor-pointer items-center gap-3 text-left text-sm text-[#1a1a1a]" onClick={() => onChange(!on)}>
      <span className={`relative h-5 w-9 shrink-0 rounded-full ${on ? 'bg-[#1a1a1a]' : 'bg-[#d9d9d4]'}`}>
        <span className={`absolute top-0.5 size-4 rounded-full bg-white ${on ? 'left-4' : 'left-0.5'}`} />
      </span>
      {label}
    </button>
  )
}

const primaryButton = 'cursor-pointer rounded-lg bg-[#1a1a1a] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#2a2a2a] disabled:opacity-60'
