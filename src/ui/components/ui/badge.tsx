import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

const badgeVariants = cva(
  "inline-flex h-6 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-sm border border-transparent px-2 text-xs font-semibold whitespace-nowrap focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a&]:hover:bg-primary/90",
        secondary:
          "bg-secondary text-secondary-foreground [a&]:hover:bg-secondary/90",
        destructive:
          "bg-destructive text-white focus-visible:ring-destructive/20 [a&]:hover:bg-destructive/90",
        outline:
          "border-border text-foreground [a&]:hover:bg-accent [a&]:hover:text-accent-foreground",
        ghost: "[a&]:hover:bg-accent [a&]:hover:text-accent-foreground",
        link: "text-primary underline-offset-4 [a&]:hover:underline",
        id: "bg-muted font-mono text-muted-foreground",
        type: "bg-muted font-mono text-muted-foreground",
        br: "bg-badge-br font-mono text-badge-br-text",
        ar: "bg-badge-ar font-mono text-badge-ar-text",
        dt: "bg-badge-dt font-mono text-badge-dt-text",
        hr: "bg-badge-hr font-mono text-badge-hr-text",
        proposed: "border-border bg-status-proposed-soft text-status-proposed-text",
        error: "border-status-error/35 bg-status-error-soft text-status-error-text",
        confirmed: "border-status-confirmed-border bg-status-confirmed-soft text-status-confirmed-text [&>svg]:size-3",
        stale: "bg-notice text-notice-text",
        new: "border-border bg-card text-muted-foreground",
        must: "bg-foreground text-primary-foreground",
        should: "border-border-strong bg-card text-muted-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
