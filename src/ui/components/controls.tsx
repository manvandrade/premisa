import type { ReactNode } from 'react'

/** 44 px buttons, same palette as the rest of the screens. */
export const button44 =
  'inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-900 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50'
export const primary44 =
  'inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-gray-900 px-4 text-sm font-medium text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50'
export const iconButton44 =
  'inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-900 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40'
export const checkboxClass = 'size-4 shrink-0 cursor-pointer accent-gray-900 disabled:cursor-not-allowed disabled:opacity-40'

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
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-0.5 rounded-lg bg-gray-100 p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          className={`h-9 cursor-pointer rounded-md px-3 text-sm ${
            value === option.value ? 'bg-white font-medium text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
          }`}
          onClick={() => onChange(option.value)}
        >
          {option.label}
          {option.count !== undefined ? <span className="ml-1 text-xs text-gray-400">{option.count}</span> : null}
        </button>
      ))}
    </div>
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
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#f1d58a] bg-[#fdf8e6] px-4 py-3 text-sm text-gray-900">
      <span className="shrink-0 text-[#9a6b12]">{icon}</span>
      <div className="min-w-0 flex-1">{children}</div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  )
}
