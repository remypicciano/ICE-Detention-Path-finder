import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-none border border-ink bg-transparent px-3 py-2 font-sans text-[11px] leading-tight font-bold tracking-[0.08em] whitespace-nowrap uppercase transition-colors outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
  {
    variants: {
      variant: {
        default: "border-ink bg-ink text-paper hover:border-brand-strong hover:bg-brand-strong hover:text-white",
        outline: "border-ink bg-transparent text-ink hover:bg-ink hover:text-paper",
        secondary: "border-ink bg-panel text-ink hover:bg-ink hover:text-paper",
        ghost: "border-transparent bg-transparent text-ink hover:bg-ink/5",
        destructive: "border-brand bg-brand text-white hover:border-brand-strong hover:bg-brand-strong",
        link: "border-transparent bg-transparent px-0 py-0 text-ink normal-case tracking-normal underline underline-offset-4 hover:text-brand",
      },
      size: {
        default: "min-h-9",
        xs: "min-h-6 px-2 text-[10px]",
        sm: "min-h-8 px-2.5 text-[10px]",
        lg: "min-h-10 px-4 text-xs",
        icon: "size-9 p-0",
        "icon-xs": "size-6 p-0",
        "icon-sm": "size-8 p-0",
        "icon-lg": "size-10 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
