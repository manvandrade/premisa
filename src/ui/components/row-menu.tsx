import { MoreHorizontal } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

export type RowMenuEntry = { label: string; icon?: ReactNode; onSelect: () => void; disabled?: boolean } | 'separator'

/** "⋯" button with an accessible menu: arrows move, Escape closes, Tab leaves. */
export function RowMenu({ label, entries }: { label: string; entries: RowMenuEntry[] }) {
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const first = menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not([disabled])')
    first?.focus()
    function onPointer(event: PointerEvent) {
      const target = event.target as Node
      if (!menuRef.current?.contains(target) && !buttonRef.current?.contains(target)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    return () => document.removeEventListener('pointerdown', onPointer)
  }, [open])

  function close(focusButton: boolean) {
    setOpen(false)
    if (focusButton) buttonRef.current?.focus()
  }

  function onMenuKey(event: React.KeyboardEvent) {
    const items = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ?? [])]
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    if (event.key === 'Escape') {
      event.preventDefault()
      close(true)
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      items[(index + 1) % items.length]?.focus()
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      items[(index - 1 + items.length) % items.length]?.focus()
    } else if (event.key === 'Home') {
      event.preventDefault()
      items[0]?.focus()
    } else if (event.key === 'End') {
      event.preventDefault()
      items.at(-1)?.focus()
    } else if (event.key === 'Tab') {
      close(false)
    }
    event.stopPropagation()
  }

  return (
    <div className="relative inline-block" onClick={(event) => event.stopPropagation()}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className={`inline-flex size-11 cursor-pointer items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 ${
          open ? 'border border-gray-200 bg-gray-100' : ''
        }`}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault()
            setOpen(true)
          }
        }}
      >
        <MoreHorizontal size={18} />
      </button>
      {open ? (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={label}
          className="absolute top-full right-0 z-30 mt-1 min-w-52 rounded-xl border border-gray-200 bg-white p-1.5 shadow-lg"
          onKeyDown={onMenuKey}
        >
          {entries.map((entry, index) =>
            entry === 'separator' ? (
              <div key={`separator-${index}`} role="separator" className="my-1 border-t border-gray-100" />
            ) : (
              <button
                key={entry.label}
                type="button"
                role="menuitem"
                disabled={entry.disabled}
                className="flex h-11 w-full cursor-pointer items-center gap-2 rounded-lg px-3 text-left text-sm text-gray-900 hover:bg-gray-100 focus:bg-gray-100 focus:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                onClick={() => {
                  close(true)
                  entry.onSelect()
                }}
              >
                {entry.icon}
                {entry.label}
              </button>
            ),
          )}
        </div>
      ) : null}
    </div>
  )
}
