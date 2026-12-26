import { useEffect, useState } from "react"

import { useGristRuntime, useGristState } from "../sdk/use-grist"
import { newerVersions } from "./saved"

/**
 * Whether this person can only read the document. Grist says it in the address
 * it opens a widget at, so not to a page the document holds. The token it
 * gives for its API says it too: read here, and kept nowhere. What a token
 * holds isn't documented: one that can't be read rejects.
 */
export async function onlyReads(): Promise<boolean> {
  const { token } = await grist.docApi.getAccessToken!({ readOnly: false })
  return (JSON.parse(atob(token.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/"))) as { readOnly?: unknown }).readOnly === true
}

/** By then the widget has drawn its rows: the look takes nothing from them. */
const DRAWN = 2000

/**
 * What a page the document holds asks once, when it opens: Grist, whether this
 * person can only read, then the widget's site, whether a newer version is out.
 * Only someone who can install it is told. Without full access, Grist doesn't
 * say who that is: a widget that needs none tells everyone. No answer: nothing
 * is said.
 */
export function AtOpening() {
  const connection = useGristRuntime()!
  const { runtime } = connection
  const { grantedAccess, readOnly, updatesOff } = useGristState(connection)
  const [asked, setAsked] = useState(false)
  useEffect(() => {
    if (grantedAccess !== "full") return
    onlyReads()
      .then((only) => (only ? runtime.update({ readOnly: true }) : undefined))
      .catch(() => {})
      .finally(() => setAsked(true))
  }, [runtime, grantedAccess])
  const tells = !readOnly && !updatesOff && (grantedAccess === "full" ? asked : grantedAccess !== null && runtime.options.requiredAccess !== "full")
  useEffect(() => {
    if (!tells) return
    const look = setTimeout(() => {
      newerVersions(false).then(
        (offers) => (offers.length ? runtime.update({ offers }) : undefined),
        () => {}
      )
    }, DRAWN)
    return () => clearTimeout(look)
  }, [runtime, tells])
  return null
}
