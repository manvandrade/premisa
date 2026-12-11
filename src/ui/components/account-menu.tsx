import { CircleUser, Copy, Search, Settings } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ScreenName } from '@/components/sidebar'
import { accountCase } from '@/lib/account'
import type { Reviewer } from '@/lib/types'

export function AccountMenu({
  reviewer,
  loaded,
  onNavigate,
  onSearch,
}: {
  reviewer: Reviewer | null
  loaded: boolean
  onNavigate: (screen: ScreenName) => void
  onSearch: () => void
}) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const state = accountCase(reviewer, loaded)

  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function close() {
    setOpen(false)
  }

  function search() {
    close()
    onSearch()
  }

  function openSettings() {
    close()
    onNavigate('settings')
  }

  async function copyEmail(email: string) {
    const copiedEmail = await writeClipboard(email)
    if (!copiedEmail) return
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        className="grid size-9 cursor-pointer place-items-center rounded-lg border border-border bg-white text-gray-600 hover:border-gray-300"
        aria-expanded={open}
        aria-controls="account-menu"
        aria-label="Cuenta"
        onClick={() => setOpen((current) => !current)}
      >
        <CircleUser size={16} />
      </button>
      {open ? (
        <div
          id="account-menu"
          role="dialog"
          aria-label="Cuenta"
          className="absolute top-[calc(100%+8px)] right-0 z-30 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-gray-200 bg-white p-3 shadow-[0_12px_32px_rgba(0,0,0,0.08)]"
        >
          <AccountBody state={state} copied={copied} onSearch={search} onSettings={openSettings} onCopy={copyEmail} />
        </div>
      ) : null}
    </div>
  )
}

async function writeClipboard(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    const field = document.createElement('textarea')
    field.value = value
    field.setAttribute('readonly', '')
    field.style.position = 'fixed'
    field.style.left = '-9999px'
    document.body.append(field)
    field.select()
    const ok = document.execCommand('copy')
    field.remove()
    return ok
  }
}

function AccountBody({
  state,
  copied,
  onSearch,
  onSettings,
  onCopy,
}: {
  state: ReturnType<typeof accountCase>
  copied: boolean
  onSearch: () => void
  onSettings: () => void
  onCopy: (email: string) => void
}) {
  const name = state.kind === 'named' ? state.name : null
  const email = state.kind === 'named' ? state.email : null

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gray-100 text-[13px] font-semibold text-gray-900">
          {name ? name.charAt(0).toLocaleUpperCase('es') : <CircleUser size={16} />}
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[13px] font-semibold text-gray-900">
            {state.kind === 'unloaded' ? 'Sesión local' : (name ?? 'Sin nombre en git')}
          </span>
          <span className="block truncate text-[11px] text-gray-400">
            {state.kind === 'unloaded' ? 'En esta máquina' : (email ?? 'Quién usa Premisa')}
          </span>
        </span>
      </div>
      {state.kind === 'named' ? (
        <p className="text-[12px] leading-5 text-gray-500">Este nombre es user.name de git en esta máquina.</p>
      ) : null}
      {state.kind === 'anonymous' ? (
        <p className="text-[12px] leading-5 text-gray-500">Sin user.name, la actividad no dice quién hizo el cambio.</p>
      ) : null}
      <div className="flex flex-col gap-1">
        <Action icon={Search} label="Buscar" hint="⌘K" onClick={onSearch} />
        {state.kind !== 'unloaded' ? <Action icon={Settings} label="Ajustes" onClick={onSettings} /> : null}
        {email ? <Action icon={Copy} label={copied ? 'Correo copiado' : 'Copiar correo'} onClick={() => onCopy(email)} /> : null}
      </div>
    </div>
  )
}

function Action({
  icon: Icon,
  label,
  hint,
  onClick,
}: {
  icon: typeof Search
  label: string
  hint?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] text-gray-900 hover:bg-gray-200"
      onClick={onClick}
    >
      <Icon size={15} strokeWidth={2} className="shrink-0" />
      <span className="min-w-0 flex-1">{label}</span>
      {hint ? <span className="text-[11px] text-gray-400">{hint}</span> : null}
    </button>
  )
}
