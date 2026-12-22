import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ChevronDown, X } from 'lucide-react'
import { useState } from 'react'
import type { BoardItem } from '@/lib/types'
import { IdPill } from '@/components/item-badges'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { TruncatedText } from '@/components/truncated-text'
import { useUi } from '@/lib/language'

/**
 * Layers from outside in, one card each, with the items that belong to it.
 * Wide containers put the name beside the items; narrow ones stack them.
 * `collapsible` closes every layer until it is clicked (board card).
 */
export function LayerStack({
  layers,
  items,
  collapsible = false,
  showUnlayered = true,
  onOpenItem,
}: {
  layers: string[]
  items: BoardItem[]
  collapsible?: boolean
  /** Practices with no layer, grouped at the end. The type view lists them in its own table. */
  showUnlayered?: boolean
  onOpenItem?: (id: string) => void
}) {
  const { t } = useUi()
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set())
  const known = new Set(layers)
  const unlayered = showUnlayered ? items.filter((item) => item.stance && (!item.layer || !known.has(item.layer))) : []
  const toggle = (key: string) =>
    setOpen((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  return (
    <div className="@container">
      <ol aria-label={t('layers.aria')}>
        {layers.map((layer, index) => (
          <li key={layer}>
            {index > 0 ? (
              <div className="py-2" aria-hidden="true"></div>
            ) : null}
            <LayerCard
              id={`layer-${layer}`}
              eyebrow={t('layers.n', { n: index + 1 })}
              name={layer}
              items={items.filter((item) => item.layer === layer)}
              collapsible={collapsible}
              open={!collapsible || open.has(layer)}
              onToggle={() => toggle(layer)}
              onOpenItem={onOpenItem}
            />
          </li>
        ))}
      </ol>
      {unlayered.length > 0 ? (
        <div className="mt-4 border-t border-dashed border-gray-200 pt-4">
          <LayerCard
            id="layer-unlayered"
            eyebrow={t('layers.none')}
            name={t('layers.all')}
            items={unlayered}
            collapsible={collapsible}
            open={!collapsible || open.has('__unlayered__')}
            onToggle={() => toggle('__unlayered__')}
            onOpenItem={onOpenItem}
          />
        </div>
      ) : null}
    </div>
  )
}

function LayerCard({
  id,
  eyebrow,
  name,
  items,
  collapsible,
  open,
  onToggle,
  onOpenItem,
}: {
  id: string
  eyebrow: string
  name: string
  items: BoardItem[]
  collapsible: boolean
  open: boolean
  onToggle: () => void
  onOpenItem?: (id: string) => void
}) {
  const { t } = useUi()
  const empty = items.length === 0
  const heading = (
    <span className="flex min-w-0 flex-col">
      <span className="text-xs text-gray-400">{eyebrow}</span>
      <TruncatedText text={name} className="mt-0.5 truncate text-[14px] font-semibold text-gray-900" />
    </span>
  )
  const chips = (
    <ul id={id} className="flex min-w-0 flex-col gap-2 @xl:flex-row @xl:flex-wrap @xl:items-start @xl:gap-2.5">
      {items.map((item) => (
        <li key={item.id} className="min-w-0">
          <LayerChip item={item} onOpen={onOpenItem} />
        </li>
      ))}
    </ul>
  )

  if (collapsible) {
    // Board card: one header row with the count and toggle at the right edge; items open below it.
    return (
      <Card asChild>
      <Collapsible open={open && !empty} onOpenChange={onToggle} disabled={empty}>
        <CollapsibleTrigger className="flex w-full min-w-0 items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-none enabled:cursor-pointer enabled:hover:bg-gray-50 disabled:cursor-default @xl:px-4">
          {heading}
          <span className="ml-auto flex shrink-0 items-center gap-2">
            {empty ? (
              <span className="text-xs text-gray-400">{t('layers.empty')}</span>
            ) : (
              <>
                <span className="grid min-w-5 place-items-center rounded-full bg-gray-100 px-1.5 text-[11px] font-semibold text-gray-600">
                  {items.length}
                </span>
                <ChevronDown size={16} className={`text-gray-400 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
              </>
            )}
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent className="border-t border-gray-100 px-3 py-3 @xl:px-4">{chips}</CollapsibleContent>
      </Collapsible>
      </Card>
    )
  }

  // Type view: a fixed name column so every layer's items start at the same place.
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-gray-100 p-3 @xl:grid @xl:grid-cols-[10rem_minmax(0,1fr)] @xl:items-start @xl:gap-4 @xl:p-4">
      {heading}
      {empty ? <span className="text-sm text-gray-400 @xl:pt-2.5">{t('layers.emptyLayer')}</span> : chips}
    </div>
  )
}

function LayerChip({ item, onOpen }: { item: BoardItem; onOpen?: (id: string) => void }) {
  const { t } = useUi()
  const proposed = item.status === 'propuesto'
  const className =
    'flex w-full max-w-full items-start gap-2.5 rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-left text-sm text-gray-900 @xl:inline-flex @xl:w-auto @xl:items-center @xl:px-3'
  const content = (
    <>
      <IdPill id={item.id} />
      <span className="min-w-0 leading-5 break-words">
        {item.stance === 'evitar' ? (
          <X size={13} className="mr-1 inline align-[-2px] text-negative" aria-label={t('layers.avoid')} />
        ) : null}
        {item.title}
      </span>
    </>
  )
  return onOpen ? (
    <Button variant="surface" size="auto" className={`${className} hover:bg-gray-50`} onClick={() => onOpen(item.id)} title={proposed ? t('status.toReview') : undefined}>
      {content}
    </Button>
  ) : (
    <span className={className} title={proposed ? t('status.toReview') : undefined}>
      {content}
    </span>
  )
}
