import type { ReactNode } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

export const checkboxClass = 'size-4 shrink-0 cursor-pointer accent-gray-900 disabled:cursor-not-allowed disabled:opacity-40'

/** Single-choice filter on shadcn's ToggleGroup. Clicking the active option keeps it selected. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { value: T; label: string; count?: number }[]
  onChange: (value: T) => void
}) {
  return (
    <ToggleGroup
      type="single"
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next as T)
      }}
      spacing={0.5}
      className="flex-wrap rounded-lg bg-gray-100 p-1"
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          className="h-9 cursor-pointer rounded-md px-3 font-normal text-gray-600 hover:bg-transparent hover:text-gray-900 data-[state=on]:bg-white data-[state=on]:font-medium data-[state=on]:text-gray-900 data-[state=on]:shadow-sm"
        >
          {option.label}
          {option.count !== undefined ? <span className="text-xs text-gray-400">{option.count}</span> : null}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** Light grey strip shown inside a panel while rows are selected. */
export function SelectionStrip({ children, actions }: { children: ReactNode; actions: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-y border-gray-100 bg-gray-50 px-4 py-2">
      <p className="text-sm font-medium text-gray-900" aria-live="polite">
        {children}
      </p>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  )
}

export function AmberNotice({ icon, children, actions }: { icon: ReactNode; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-notice-border bg-notice px-4 py-3 text-sm text-gray-900">
      <span className="shrink-0 text-notice-icon">{icon}</span>
      <div className="min-w-0 flex-1">{children}</div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  )
}
