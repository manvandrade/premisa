import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { GripVertical, Plus, X } from 'lucide-react'
import { Textarea } from '@/components/ui/textarea'
import { useRef, useState, type ReactNode } from 'react'
import { MissingContextNotice } from '@/components/notices'
import { defaultRegistry } from '../../core/adapters'
import { configuredDestinations } from '../../core/export-registry'
import { configPath } from '../../core/paths'
import { showSuccessToast } from '@/components/undo-toast'
import { ApiError, apiFetch } from '@/lib/api'
import { missingContext } from '@/lib/format'
import type { BoardData, Destinations, IdPrefixes, ItemType } from '@/lib/types'

const prefixLabels: { type: ItemType; label: string }[] = [
  { type: 'BR', label: 'Reglas de negocio' },
  { type: 'AR', label: 'Arquitectura' },
  { type: 'DT', label: 'Estructuras de datos' },
  { type: 'HR', label: 'Reglas de calidad' },
]

/** Destinations come from the export registry, already in destination order. */
const destinationOptions = defaultRegistry.destinations.map((destination) => ({ key: destination.id, label: destination.label, detail: destination.detail }))

const defaultPrefixes: IdPrefixes = { BR: 'BR', AR: 'AR', DT: 'DT', HR: 'HR' }

const languages = [{ value: 'es', label: 'Español' }]

export function SettingsScreen({ data, onSaved }: { data: BoardData; onSaved: () => void }) {
  const [name, setName] = useState(data.project)
  const [product, setProduct] = useState(data.product ?? '')
  const [language, setLanguage] = useState(data.language === 'es' || !data.language ? 'es' : data.language)
  const [layers, setLayers] = useState(() => data.layers.map((name, index) => ({ id: `${index}-${name}`, name })))
  const [destinations, setDestinations] = useState<Destinations>(() => configuredDestinations({ destinations: data.destinations }, defaultRegistry))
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
        body: JSON.stringify({ name, product, language, layers: layers.map((layer) => layer.name), destinations, idPrefixes: prefixes }),
      })
      onSaved()
      showSuccessToast('Ajustes guardados')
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
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px] text-gray-900">Ajustes</h1>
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
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px] text-gray-900">Ajustes</h1>
          <p className="mt-1 text-sm leading-6 text-gray-500">
            Todo se guarda en {configPath()}, dentro de tu repo. Los cambios se revisan en un PR como cualquier archivo.
          </p>
        </div>
        <Button  disabled={saving} onClick={() => void save()}>
          Guardar cambios
        </Button>
      </header>
      {error ? <p className="mt-3 text-sm text-warning-text">{error}</p> : null}

      <Card asChild className="mt-6 divide-y divide-gray-100"><section>
        <Row label="Nombre del proyecto" hint="Aparece en el tablero y en los archivos generados.">
          <Input aria-label="Nombre del proyecto" value={name} onChange={(event) => setName(event.target.value)} />
        </Row>

        <Row label="Producto" hint="Qué es y para quién. Abre el brief que lee tu agente antes de escribir specs." align="start">
          <Textarea
            aria-label="Producto"
            rows={3}
            maxLength={4000}
            placeholder="Ej.: App de reservas de Box Hyrox. Los socios reservan clases y los coaches gestionan los cupos."
            value={product}
            onChange={(event) => setProduct(event.target.value)}
          />
        </Row>

        <Row label="Idioma de salida" hint="Idioma en que se escriben los archivos generados.">
          <Select value={language} onValueChange={setLanguage}>
            <SelectTrigger aria-label="Idioma de salida" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {languageOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>

        <Row label="Capas de arquitectura" hint="Arrastra para cambiar el orden. La vista de Arquitectura dibuja una franja por capa." align="start">
          <div className="flex flex-col gap-2">
            {layers.length === 0 ? <p className="text-sm text-gray-500">Todavía no hay capas.</p> : null}
            {layers.map((layer, index) => (
              <div
                key={layer.id}
                className="group flex items-center gap-1.5"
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
                <GripVertical size={16} className="shrink-0 cursor-grab text-gray-400" />
                <span className="w-4 shrink-0 text-right text-sm text-gray-400 tabular-nums">{index + 1}</span>
                <Input
                  className="ml-1 flex-1"
                  value={layer.name}
                  aria-label={`Capa ${index + 1}`}
                  onChange={(event) =>
                    setLayers((current) => current.map((item) => (item.id === layer.id ? { ...item, name: event.target.value } : item)))
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="text-gray-400 hover:text-gray-900"
                  aria-label={`Quitar ${layer.name}`}
                  onClick={() => setLayers((current) => current.filter((item) => item.id !== layer.id))}
                >
                  <X />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              className="border-dashed text-gray-500"
              onClick={() => setLayers((current) => [...current, { id: `new-${current.length}-${Date.now()}`, name: 'Nueva capa' }])}
            >
              <Plus />
              Agregar capa
            </Button>
          </div>
        </Row>

        <Row label="Prefijos de ID" hint="Los IDs nuevos usan este prefijo. Los que ya existen no cambian." align="start">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {prefixLabels.map((prefix) => {
              const inputId = `prefix-${prefix.type}`
              const value = prefixes[prefix.type]
              return (
                <div key={prefix.type} className="flex flex-col gap-1.5">
                  <Label htmlFor={inputId} className="font-normal text-gray-700">
                    {prefix.label}
                  </Label>
                  <Input
                    id={inputId}
                    value={value}
                    spellCheck={false}
                    maxLength={4}
                    className="font-mono font-medium uppercase"
                    onChange={(event) => {
                      const next = event.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4)
                      setPrefixes((current) => ({ ...current, [prefix.type]: next }))
                    }}
                  />
                  <p className="text-xs text-gray-400">
                    Ej.: <span className="font-mono">{value || '—'}-001</span>
                  </p>
                </div>
              )
            })}
          </div>
        </Row>

        <Row label="Destinos" hint="Archivos que premisa puede escribir al generar." align="start">
          <div className="flex flex-col divide-y divide-gray-100 rounded-lg border border-gray-200">
            {destinationOptions.map((option) => (
              <Destination
                key={option.key}
                id={`destination-${option.key}`}
                label={option.label}
                detail={option.detail}
                checked={destinations[option.key] !== false}
                onChange={(value) => setDestinations((current) => ({ ...current, [option.key]: value }))}
              />
            ))}
          </div>
        </Row>
      </section></Card>
    </div>
  )
}

function Row({ label, hint, align = 'center', children }: { label: string; hint: string; align?: 'center' | 'start'; children: ReactNode }) {
  return (
    <div className={`grid gap-x-10 gap-y-3 px-5 py-5 md:grid-cols-[minmax(220px,1fr)_minmax(300px,440px)] ${align === 'start' ? 'md:items-start' : 'md:items-center'}`}>
      <div>
        <p className="text-sm font-medium text-gray-900">{label}</p>
        <p className="mt-0.5 text-xs leading-5 text-gray-400">{hint}</p>
      </div>
      {children}
    </div>
  )
}

function Destination({ id, label, detail, checked, onChange }: { id: string; label: string; detail: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-4 px-3.5 py-3">
      <Label htmlFor={id} className="flex-col items-start gap-1 font-normal">
        <span className="font-medium text-gray-900">{label}</span>
        <span className="text-xs leading-5 text-gray-400">{detail}</span>
      </Label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  )
}
