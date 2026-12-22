import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ArrowRight, Check, type LucideIcon } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { TruncatedText } from '@/components/truncated-text'
import { useUi } from '@/lib/language'

/**
 * Body of a board card that can take the height of its row partner instead of setting it.
 * When `fitted`, on wide screens the content scrolls inside, with a fade and a link to the
 * full view while something is hidden. On narrow screens it always keeps its natural height.
 */
export function FittedPreview({
  fitted,
  stretch = false,
  moreLabel,
  onOpen,
  onMeasure,
  children,
}: {
  fitted: boolean
  /** Let the content grow to fill the card when it is shorter than the row. */
  stretch?: boolean
  moreLabel: string
  onOpen: () => void
  /** Natural height of the content, for the row to decide which card yields. */
  onMeasure?: (height: number) => void
  children: ReactNode
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const report = useRef(onMeasure)
  report.current = onMeasure
  const [overflow, setOverflow] = useState({ clipped: false, atEnd: true })

  useLayoutEffect(() => {
    const element = scroller.current
    const inner = content.current
    if (!element || !inner) return
    const measure = () => {
      const clipped = fitted && element.scrollHeight > element.clientHeight + 1
      setOverflow({ clipped, atEnd: !clipped || element.scrollTop + element.clientHeight >= element.scrollHeight - 4 })
      report.current?.(inner.offsetHeight)
    }
    measure()
    element.addEventListener('scroll', measure, { passive: true })
    if (typeof ResizeObserver === 'undefined') return () => element.removeEventListener('scroll', measure)
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    observer.observe(inner)
    return () => {
      element.removeEventListener('scroll', measure)
      observer.disconnect()
    }
  }, [fitted])

  return (
    <>
      <div className={`relative flex flex-1 flex-col ${fitted ? 'lg:min-h-60' : ''}`}>
        <div
          ref={scroller}
          className={`flex flex-1 flex-col ${fitted ? 'lg:absolute lg:inset-0 lg:overflow-y-auto lg:overscroll-contain' : ''}`}
        >
          <div ref={content} className={stretch ? 'flex flex-1 flex-col' : ''}>
            {children}
          </div>
        </div>
        {overflow.clipped && !overflow.atEnd ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-white to-transparent" aria-hidden="true" />
        ) : null}
      </div>
      {overflow.clipped ? (
        <Button variant="link" size="auto" className="mt-3 gap-1 self-start text-gray-900 underline-offset-2" onClick={onOpen}>
          {moreLabel}
          <ArrowRight size={14} aria-hidden="true" />
        </Button>
      ) : null}
    </>
  )
}

/** A titled group of rows inside a board card: icon, uppercase label and count. */
export function PreviewSection({
  icon: Icon,
  label,
  hint,
  count,
  tone = 'neutral',
  className = '',
  bodyRef,
  bodyClassName = '',
  after,
  children,
}: {
  icon: LucideIcon
  label: string
  /** Optional second line under the label, e.g. when the rule runs. */
  hint?: string
  count: number
  tone?: 'neutral' | 'positive' | 'negative'
  className?: string
  /** Scroll container of the rows, for callers that cap its height. */
  bodyRef?: Ref<HTMLDivElement>
  bodyClassName?: string
  /** Rendered after the rows, inside the card (fades, "show more" buttons). */
  after?: ReactNode
  children: ReactNode
}) {
  const iconTone = tone === 'positive' ? 'text-success' : tone === 'negative' ? 'text-negative' : 'text-gray-500'
  return (
    <Card asChild className={`flex min-w-0 shrink-0 flex-col overflow-hidden ${className}`}><section>
      <header className="flex items-center gap-2 border-b border-gray-100 bg-gray-50 px-3 py-2">
        <Icon size={14} className={`shrink-0 ${iconTone} ${hint ? 'self-start mt-0.5' : ''}`} aria-hidden="true" />
        <div className="min-w-0">
          <h4 className="text-xs font-semibold tracking-wide text-gray-700 uppercase">{label}</h4>
          {hint ? <p className="mt-0.5 truncate text-[11px] text-gray-400">{hint}</p> : null}
        </div>
        <span className="ml-auto grid min-w-5 place-items-center rounded-full bg-gray-100 px-1.5 text-[11px] font-semibold text-gray-600">
          {count}
        </span>
      </header>
      <div ref={bodyRef} className={bodyClassName}>
        <ul className="divide-y divide-gray-100">{children}</ul>
      </div>
      {after}
    </section></Card>
  )
}

/** One row of a PreviewSection: status, title clamped to two lines and an optional mono detail. */
export function PreviewRow({
  proposed,
  title,
  label,
  detail,
  id,
  onOpen,
  className = '',
}: {
  proposed: boolean
  title: string
  label: string
  detail?: string | null
  /** Shown at the right edge (full views; the board card leaves it out). */
  id?: string
  /** Makes the whole row a button. */
  onOpen?: () => void
  className?: string
}) {
  const body = (
    <>
      <RuleStatus proposed={proposed} />
      <div className="min-w-0 flex-1">
        <TruncatedText as="p" text={label} className="line-clamp-2 text-[13px] leading-[18px] font-medium text-gray-900" />
        {title !== label ? <span className="sr-only">{title}</span> : null}
        {detail ? (
          <TruncatedText as="code" text={detail} className="mt-1 block truncate font-mono text-[11px] text-gray-400" />
        ) : null}
      </div>
      {id ? <span className="shrink-0 font-mono text-[11px] leading-[18px] text-gray-400">{id}</span> : null}
    </>
  )
  return (
    <li className={className}>
      {onOpen ? (
        <Button variant="surface" size="auto" className="flex w-full items-start gap-2.5 rounded-none px-3 py-2.5 hover:bg-gray-50" onClick={onOpen}>
          {body}
        </Button>
      ) : (
        <div className="flex gap-2.5 px-3 py-2.5">{body}</div>
      )}
    </li>
  )
}

function RuleStatus({ proposed }: { proposed: boolean }) {
  const { t } = useUi()
  return proposed ? (
    <span
      className="mt-[3px] size-3 shrink-0 rounded-full border border-dashed border-status-proposed-border bg-status-proposed-soft"
      aria-label={t('status.toReview')}
      title={t('status.toReview')}
    />
  ) : (
    <span className="mt-[3px] grid size-3 shrink-0 place-items-center rounded-full bg-status-confirmed" aria-label={t('status.confirmedFeminine')} title={t('status.confirmedFeminine')}>
      <Check size={8} strokeWidth={3} className="text-white" />
    </span>
  )
}
