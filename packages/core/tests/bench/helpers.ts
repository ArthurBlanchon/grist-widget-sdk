import { useRef } from "react"

/** Incremented on every render of the component that calls this hook. */
export function useRenderCount(): number {
  const count = useRef(0)
  /* oxlint-disable react/refs -- counting the renders is what it is for */
  count.current += 1
  return count.current
  /* oxlint-enable react/refs */
}

export async function settle(): Promise<void> {
  await new Promise((r) => setTimeout(r, 0))
}
