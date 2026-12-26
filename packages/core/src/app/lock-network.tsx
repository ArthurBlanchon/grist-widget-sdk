import { useEffect } from "react"

import { useGristRuntime, useGristState } from "../sdk/use-grist"

/** What the build writes for `connect-src grist`: it can't know the document's Grist (create-grist-widget's src/csp.mjs). */
const ANY_SERVER = "https: http:"

/**
 * Holds the page's requests to the document's Grist, and to what else its
 * policy names: a second policy, which can only narrow the first and stays
 * until the page closes. So only where the files are known to come from the
 * address Grist gives with its token, the origin of the Grist page around the
 * widget, and where a policy can name it: a browser drops an IPv6 address or a
 * host with an underscore, and would refuse Grist itself.
 */
export async function lockNetwork(): Promise<void> {
  const policy = document.querySelector<HTMLMetaElement>('meta[http-equiv="Content-Security-Policy"]')?.content
  const connect = policy?.split("; ").find((directive) => directive.startsWith("connect-src"))
  if (!connect?.includes(ANY_SERVER)) return
  // Grist's own messages say where its page is, in every browser and from a document too.
  const page = new Promise<string>((found) => {
    window.addEventListener("message", function hear(event) {
      if (event.source !== window.parent) return
      window.removeEventListener("message", hear)
      found(event.origin)
    })
  })
  const { origin } = new URL((await grist.docApi.getAccessToken!({ readOnly: true })).baseUrl)
  if (origin !== (await page) || !/^https?:\/\/[a-z0-9.-]+(:\d+)?$/.test(origin)) return
  const lock = document.createElement("meta")
  lock.httpEquiv = "Content-Security-Policy"
  lock.content = connect.replace(ANY_SERVER, origin)
  document.head.append(lock)
}

export function LockNetwork() {
  const { grantedAccess } = useGristState(useGristRuntime()!)
  useEffect(() => {
    // Grist gives its address with full access only, and opens the page again when that changes.
    if (grantedAccess === "full") lockNetwork().catch(() => {})
  }, [grantedAccess])
  return null
}
