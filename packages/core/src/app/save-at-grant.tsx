import { useEffect } from "react"

import { useGristRuntime, useGristState } from "../sdk/use-grist"
import { justGranted, noteClosing, save } from "./saved"

/**
 * Saves the widget in the document when a person has just given it full
 * access, for one whose SPEC.md says `saved: by itself`. Whatever stops the
 * save leaves the widget as it is, at its address, with the button in its
 * settings: a second copy in the document, a file that doesn't come, a write
 * Grist refuses.
 */
export function SaveAtGrant() {
  const connection = useGristRuntime()!
  const { grantedAccess } = useGristState(connection)
  useEffect(() => {
    if (grantedAccess === null) return
    if (grantedAccess === "full") {
      if (justGranted()) save(connection, undefined, true).catch(() => {})
      return
    }
    window.addEventListener("pagehide", noteClosing)
    return () => window.removeEventListener("pagehide", noteClosing)
  }, [connection, grantedAccess])
  return null
}
