import { Button as ButtonPrimitive } from "@base-ui/react/button"

import { cn } from "@shared/lib/utils"

/**
 * A row of a list, a tile or a table's cell that is one button: its content
 * is laid out by the caller, and it takes the theme's hover and focus. For
 * a button that looks like one, `Button`.
 */
function RowButton({ className, ...props }: ButtonPrimitive.Props) {
  return (
    <ButtonPrimitive
      data-slot="row-button"
      className={cn(
        "flex w-full text-left outline-none select-none hover:bg-accent focus-visible:bg-accent disabled:pointer-events-none disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

export { RowButton }
