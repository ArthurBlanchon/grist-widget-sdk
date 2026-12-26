import { useEffect, useRef } from "react"

import { deriveColumnMappingStatus } from "../sdk/runtime/derive"
import { useGristRuntime, useGristState } from "../sdk/use-grist"
import { justGranted, noteClosing, save } from "./saved"

/**
 * Saves the widget in the document when a person has just given it the full
 * access it needs, for one whose SPEC.md says `saved: by itself`. Whatever
 * stops the save leaves the widget as it is, at its address, with the button in
 * its settings: a second copy in the document, a file that comes late or not at
 * all, a write Grist refuses.
 *
 * Every browser on the page gets there, not only the one of the person who gave
 * the access, and nothing tells them apart. When another writes first, that
 * person's Undo takes back the access and the page with it, and Grist shows an
 * empty widget until the other's Undo.
 */
export function SaveAtGrant() {
  const connection = useGristRuntime()!
  const { grantedAccess, mappings } = useGristState(connection)
  // The save opens the page again: not while someone chooses its columns.
  const { ok, pending } = deriveColumnMappingStatus(connection.runtime.options.columns, mappings)
  const mapped = ok && !pending
  const granted = useRef(false)
  useEffect(() => {
    // A widget that only reads would lose the access it was just given.
    if (grantedAccess === null || connection.runtime.options.requiredAccess !== "full") return
    if (grantedAccess === "full") {
      granted.current ||= justGranted()
      if (!granted.current || !mapped) return
      granted.current = false
      save(connection, undefined, true).catch(() => {})
      return
    }
    window.addEventListener("pagehide", noteClosing)
    return () => window.removeEventListener("pagehide", noteClosing)
  }, [connection, grantedAccess, mapped])
  return null
}
