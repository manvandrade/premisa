import { MoreHorizontal } from 'lucide-react'
import type { ReactNode, SyntheticEvent } from 'react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

export type RowMenuEntry = { label: string; icon?: ReactNode; onSelect: () => void; disabled?: boolean } | 'separator'

// Rows are clickable; the menu is portaled but React events still bubble to the row.
const stop = (event: SyntheticEvent) => event.stopPropagation()

/** "⋯" row actions on shadcn's DropdownMenu: arrows move, Escape closes and focus returns to the button. */
export function RowMenu({ label, entries }: { label: string; entries: RowMenuEntry[] }) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-touch" aria-label={label} className="text-gray-600 data-[state=open]:bg-gray-100" onClick={stop}>
          <MoreHorizontal className="size-[18px]" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" aria-label={label} className="min-w-52 rounded-xl p-1.5" onClick={stop}>
        {entries.map((entry, index) =>
          entry === 'separator' ? (
            <DropdownMenuSeparator key={`separator-${index}`} />
          ) : (
            <DropdownMenuItem key={entry.label} disabled={entry.disabled} className="h-11 cursor-pointer rounded-lg px-3" onSelect={entry.onSelect}>
              {entry.icon}
              {entry.label}
            </DropdownMenuItem>
          ),
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
