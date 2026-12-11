import { Check, X } from 'lucide-react'
import { toast } from 'sonner'

export const UNDO_MS = 8000

/**
 * "<ID> confirmado · Deshacer" toast with a countdown bar. `onUndo` restores the
 * previous state; the toast closes as soon as it is pressed.
 */
export function showUndoToast({ ids, verb, onUndo }: { ids: readonly string[]; verb: string; onUndo: () => void }) {
  toast.custom(
    (id) => (
      <div className="group relative w-[360px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg">
        <div className="flex items-center gap-3 py-3 pr-3 pl-4">
          <Check size={16} className="shrink-0 text-gray-900" aria-hidden />
          <p className="min-w-0 flex-1 text-sm text-gray-900">
            {ids.length === 1 ? (
              <>
                <span className="mr-1.5 inline-block rounded bg-gray-100 px-1.5 py-0.5 font-mono text-xs font-medium text-gray-600">{ids[0]}</span>
                {verb}
              </>
            ) : (
              `${ids.length} ítems ${pluralVerb(verb)}`
            )}
          </p>
          <button
            type="button"
            className="inline-flex h-11 shrink-0 cursor-pointer items-center rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-900 hover:bg-gray-50"
            onClick={() => {
              toast.dismiss(id)
              onUndo()
            }}
          >
            Deshacer
          </button>
          <button
            type="button"
            aria-label="Cerrar aviso"
            className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100"
            onClick={() => toast.dismiss(id)}
          >
            <X size={16} />
          </button>
        </div>
        <div className="h-1 bg-gray-100" aria-hidden>
          <div
            className="h-full origin-left bg-gray-900 group-hover:[animation-play-state:paused]"
            style={{ animation: `premisa-countdown ${UNDO_MS}ms linear forwards` }}
          />
        </div>
      </div>
    ),
    { duration: UNDO_MS },
  )
}

function pluralVerb(verb: string): string {
  if (verb === 'volvió a revisión') return 'volvieron a revisión'
  return verb.endsWith('o') ? `${verb}s` : verb
}
