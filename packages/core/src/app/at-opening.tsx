import { useEffect, useState } from "react"

import { useGristRuntime, useGristState } from "../sdk/use-grist"
import { newerVersions } from "./saved"

/**
 * Whether Grist's token says that this person can only read the document: read
 * here, and kept nowhere. It says so too of someone who can write, in a document
 * that opens as a copy of their own (a template, `/m/fork`): never take from it
 * that the widget is read-only. What a token holds isn't documented: one that
 * can't be read rejects.
 */
async function onlyReads(): Promise<boolean> {
  const { token } = await grist.docApi.getAccessToken!({ readOnly: false })
  return (JSON.parse(atob(token.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/"))) as { readOnly?: unknown }).readOnly === true
}

/** By then the widget has drawn its rows: the look takes nothing from them. */
const DRAWN = 2000

/**
 * A page the document holds asks its site once, when it opens, whether a newer
 * version is out. Only someone who can install it is told. Without full access,
 * Grist doesn't say who that is: a widget that needs none tells everyone. No
 * answer: nothing is said.
 */
export function AtOpening() {
  const connection = useGristRuntime()!
  const { runtime } = connection
  const { grantedAccess, updatesOff } = useGristState(connection)
  const [installs, setInstalls] = useState(false)
  useEffect(() => {
    if (grantedAccess !== "full") return
    onlyReads()
      .catch(() => false)
      .then((only) => setInstalls(!only))
  }, [grantedAccess])
  const tells = !updatesOff && (grantedAccess === "full" ? installs : grantedAccess !== null && runtime.options.requiredAccess !== "full")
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
