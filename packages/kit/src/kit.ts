/**
 * `kit.js`: the kit for a page without a build, and the one file its page
 * names and trusts, by its hash. Alone, it imports nothing: it closes the
 * page to other servers and says what every other file must be, then only
 * loads the first of them (start.ts).
 */

/** Written by the build (vite.config.ts), once it knows its files. */
type Files = { start: string; needs: string[]; pluginApi: string; hashes: Record<string, string> }
const FILES = "@@FILES@@"

/** The kit's folder. */
const here = new URL(/* @vite-ignore */ ".", import.meta.url).href
const at = (file: string) => new URL(file, here).href

/** The Grist the page is in: a widget kept in the document has its address as its base; another, as its parent. */
function gristOrigin(): string {
  if (location.protocol === "about:") return new URL(document.baseURI).origin
  const parent = location.ancestorOrigins?.[0] ?? document.referrer
  return new URL(parent || document.baseURI).origin
}

/**
 * The page reaches the kit's folder, its Grist, and no other server. A policy
 * added to a page only ever narrows it: the widget's code can't take it back.
 * It doesn't stop the page from leaving for another address
 * (`location.href`): no policy does (ADR 0016).
 */
function lock(hashes: Files["hashes"]): void {
  // First, since the policy allows no script written in the page. A file that was changed is refused.
  const map = document.createElement("script")
  map.type = "importmap"
  map.textContent = JSON.stringify({ integrity: Object.fromEntries(Object.entries(hashes).map(([file, hash]) => [at(file), hash])) })

  const grist = gristOrigin()
  const policy = document.createElement("meta")
  policy.httpEquiv = "Content-Security-Policy"
  policy.content = [
    "default-src 'none'",
    `script-src ${here} blob:`,
    "style-src 'unsafe-inline'",
    `img-src data: blob: ${grist}`,
    "font-src data:",
    "media-src blob:",
    `connect-src ${grist}`,
    "frame-src blob:",
    // Chrome's viewer for a PDF of the document, which some versions count as an object.
    "object-src blob:",
    "form-action 'none'",
  ].join("; ")
  document.head.append(map, policy)
}

/** What went wrong, in the page: whoever writes a widget here may not see a console. */
function say(error: unknown): void {
  const message = document.createElement("p")
  message.setAttribute("role", "alert")
  message.textContent = error instanceof Error ? error.message : String(error)
  document.body.append(message)
  console.error(error)
}

try {
  const { start, needs, pluginApi, hashes } = JSON.parse(FILES) as Files
  lock(hashes)
  for (const file of needs) document.head.append(Object.assign(document.createElement("link"), { rel: "modulepreload", href: at(file) }))
  const kit = (await import(/* @vite-ignore */ at(start))) as typeof import("./start")
  await kit.start({ src: at(pluginApi), integrity: hashes[pluginApi]! })
} catch (error) {
  say(error)
}
