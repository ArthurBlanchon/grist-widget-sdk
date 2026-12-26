import { useEffect } from "react"

/**
 * Called when the pointer goes out of the widget: what is typed is saved then.
 * Grist takes a widget away as soon as another page of the document is chosen,
 * and what a box sends once it is left is too late.
 */
export function useLeaving(save: () => void): void {
  useEffect(() => {
    const page = document.documentElement
    page.addEventListener("pointerleave", save)
    return () => page.removeEventListener("pointerleave", save)
  })
}
