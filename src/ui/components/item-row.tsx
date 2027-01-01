import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Interactive list row: 12×16 padding, 12 px gap, 8 px radius. */
export function ItemRow({
  className,
  children,
  ...props
}: ComponentProps<'button'> & { children: ReactNode }) {
  return (
    <button
      type="button"
      className={cn(
        'flex w-full items-center gap-3 rounded-md px-4 py-3 text-left text-sm text-foreground hover:bg-surface-subtle focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}
