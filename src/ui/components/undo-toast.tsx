import { Check, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import { IdPill } from '@/components/item-badges'
import { Button } from '@/components/ui/button'
import { getActiveLanguage, uiT } from '@/i18n'

export const UNDO_MS = 8000

export type UndoVerb = 'confirmed' | 'sentBack' | 'discarded'

/**
 * "<ID> confirmado · Deshacer" toast with a countdown bar. `onUndo` restores the
 * previous state; the toast closes as soon as it is pressed.
 */
export function showUndoToast({ ids, verb, onUndo }: { ids: readonly string[]; verb: UndoVerb; onUndo: () => void }) {
  const lang = getActiveLanguage()
  const label = ids.length === 1 ? uiT(lang, verbKey(verb, false)) : uiT(lang, 'toast.itemsVerb', { count: ids.length, verb: uiT(lang, verbKey(verb, true)) })
  toast.custom(
    (id) => (
      <ToastFrame id={id} iconClassName={verb === 'confirmed' ? 'text-status-confirmed' : 'text-status-proposed-text'} duration={UNDO_MS}
        action={
          <Button
            variant="outline"
            size="touch"
            className="shrink-0"
            onClick={() => {
              toast.dismiss(id)
              onUndo()
            }}
          >
            {uiT(lang, 'toast.undo')}
          </Button>
        }
      >
        {ids.length === 1 ? (
          <>
            <IdPill id={ids[0]} className="mr-1.5" />
            {label}
          </>
        ) : (
          label
        )}
      </ToastFrame>
    ),
    { duration: UNDO_MS },
  )
}

const NOTICE_MS = 4000

/** Same look as the undo toast, without the undo action (e.g. "Ajustes guardados"). */
export function showSuccessToast(message: ReactNode) {
  toast.custom(
    (id) => (
      <ToastFrame id={id} iconClassName="text-status-confirmed" duration={NOTICE_MS}>
        {message}
      </ToastFrame>
    ),
    { duration: NOTICE_MS },
  )
}

function ToastFrame({
  id,
  iconClassName,
  duration,
  action,
  children,
}: {
  id: string | number
  iconClassName: string
  duration: number
  action?: ReactNode
  children: ReactNode
}) {
  const lang = getActiveLanguage()
  return (
    <div className="group relative w-[360px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-lg">
      <div className="flex items-center gap-3 py-3 pr-3 pl-4">
        <Check size={16} className={`shrink-0 ${iconClassName}`} aria-hidden />
        <p className="min-w-0 flex-1 text-sm text-gray-900">{children}</p>
        {action}
        <Button variant="ghost" size="icon-touch" aria-label={uiT(lang, 'toast.close')} className="shrink-0 text-muted-foreground" onClick={() => toast.dismiss(id)}>
          <X size={16} />
        </Button>
      </div>
      <div className="h-1 bg-gray-100" aria-hidden>
        <div
          className="h-full origin-left bg-gray-900 group-hover:[animation-play-state:paused]"
          style={{ animation: `premisa-countdown ${duration}ms linear forwards` }}
        />
      </div>
    </div>
  )
}

function verbKey(verb: UndoVerb, many: boolean) {
  if (verb === 'confirmed') return many ? 'toast.confirmedMany' : 'toast.confirmed'
  if (verb === 'sentBack') return many ? 'toast.sentBackMany' : 'toast.sentBack'
  return many ? 'toast.discardedMany' : 'toast.discarded'
}
