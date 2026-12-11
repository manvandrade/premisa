import { useRef, useState } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

/**
 * Text cut with "…" (truncate or line-clamp). The full text shows in a tooltip,
 * only when it is actually cut. Screen readers always get the whole text.
 */
export function TruncatedText({ text, className, as: Tag = 'span' }: { text: string; className: string; as?: 'span' | 'p' | 'code' }) {
  const ref = useRef<HTMLElement>(null)
  const [open, setOpen] = useState(false)
  const cut = () => {
    const element = ref.current
    return Boolean(element && (element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1))
  }
  return (
    <Tooltip open={open} onOpenChange={(next) => setOpen(next && cut())}>
      <TooltipTrigger asChild>
        <Tag ref={ref as never} className={className}>
          {text}
        </Tag>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs break-words">{text}</TooltipContent>
    </Tooltip>
  )
}
