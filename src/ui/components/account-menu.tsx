import { CircleUser, Copy, Search, Settings } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { ScreenName } from '@/components/sidebar'
import { accountCase } from '@/lib/account'
import { useUi } from '@/lib/language'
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
  const { t, lang } = useUi()
  const [copied, setCopied] = useState(false)
  const searchNext = useRef(false)
  const state = accountCase(reviewer, loaded)
  const name = state.kind === 'named' ? state.name : null
  const email = state.kind === 'named' ? state.email : null

  async function copyEmail(value: string) {
    if (!(await writeClipboard(value))) return
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon" aria-label={t('account.label')} className="text-gray-600">
          <CircleUser />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-72 max-w-[calc(100vw-2rem)] rounded-xl p-2"
        onCloseAutoFocus={(event) => {
          // "Buscar" moves focus to the search field instead of back to this button.
          if (!searchNext.current) return
          event.preventDefault()
          searchNext.current = false
          onSearch()
        }}
      >
        <DropdownMenuLabel className="flex items-center gap-2.5 px-1.5 py-1.5 font-normal">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gray-100 text-[13px] font-semibold text-gray-900">
            {name ? name.charAt(0).toLocaleUpperCase(lang) : <CircleUser size={16} />}
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[13px] font-semibold text-gray-900">
              {state.kind === 'unloaded' ? t('account.local') : (name ?? t('account.unnamed'))}
            </span>
            <span className="block truncate text-[11px] text-gray-400">
              {state.kind === 'unloaded' ? t('account.machine') : (email ?? t('account.who'))}
            </span>
          </span>
        </DropdownMenuLabel>
        {state.kind === 'named' ? <p className="px-1.5 pb-1.5 text-[12px] leading-5 text-gray-500">{t('account.gitName')}</p> : null}
        {state.kind === 'anonymous' ? (
          <p className="px-1.5 pb-1.5 text-[12px] leading-5 text-gray-500">{t('account.noGitName')}</p>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem className="cursor-pointer" onSelect={() => (searchNext.current = true)}>
          <Search />
          {t('account.search')}
          <DropdownMenuShortcut>⌘K</DropdownMenuShortcut>
        </DropdownMenuItem>
        {state.kind !== 'unloaded' ? (
          <DropdownMenuItem className="cursor-pointer" onSelect={() => onNavigate('settings')}>
            <Settings />
            {t('nav.settings')}
          </DropdownMenuItem>
        ) : null}
        {email ? (
          <DropdownMenuItem
            className="cursor-pointer"
            onSelect={(event) => {
              // Stay open so the "copiado" confirmation is visible.
              event.preventDefault()
              void copyEmail(email)
            }}
          >
            <Copy />
            {copied ? t('account.copiedEmail') : t('account.copyEmail')}
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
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
