import { useState, type ReactNode } from "react"

/** The settings view's buttons whose work takes a while: one at a time, with the last one's failure. */
export function useWork(): { button: (label: ReactNode, work: () => Promise<unknown>, enabled?: boolean) => ReactNode; failure: unknown } {
  const [failure, setFailure] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const button = (label: ReactNode, work: () => Promise<unknown>, enabled = true) => (
    <button
      type="button"
      className="gws-settings-button"
      disabled={busy || !enabled}
      onClick={() => {
        setBusy(true)
        setFailure(null)
        work().catch(setFailure).finally(() => setBusy(false))
      }}
    >
      {label}
    </button>
  )
  return { button, failure }
}

/** A failure's own words. */
export const reason = (failure: unknown) => String((failure as Error)?.message ?? failure)
