import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

const badgeVariants = cva(
  "inline-flex h-auto w-fit shrink-0 items-center justify-center gap-1 rounded-none border border-transparent px-1.5 py-0.5 font-sans text-[10px] leading-tight font-bold tracking-[0.08em] whitespace-nowrap uppercase transition-colors outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: "border-ink bg-ink text-paper [a]:hover:bg-brand-strong",
        secondary: "border-rule bg-panel text-ink [a]:hover:bg-muted",
        destructive: "border-brand bg-brand/10 text-brand [a]:hover:bg-brand/20",
        outline: "border-ink bg-transparent text-ink [a]:hover:bg-muted",
        ghost: "hover:bg-muted",
        link: "text-ink underline underline-offset-4 hover:text-brand",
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
