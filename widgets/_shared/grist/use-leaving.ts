import { useEffect, useRef } from "react"

/**
 * Called when the pointer goes out of the widget: what is typed is saved then.
 * Grist takes a widget away as soon as another page of the document is chosen,
 * and what a box sends once it is left is too late.
 */
export function useLeaving(save: () => void) {
  const latest = useRef(save)
  useEffect(() => void (latest.current = save))
  useEffect(() => {
    const root = document.documentElement
    const out = () => latest.current()
    root.addEventListener("pointerleave", out)
    return () => root.removeEventListener("pointerleave", out)
  }, [])
}
