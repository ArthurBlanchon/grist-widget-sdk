// create-grist-widget verify-release <version url> [--channel <url>]... [--version <x.y.z>] [--wait <s>]
//
// Checks a release as people get it, once deployed (ADR 0026, decision 1):
//   - the version's folder answers, its index.html and every file it
//     references (scripts, styles, icons) on the same site;
//   - each channel (/latest/, /v<major>/) serves the very same index.html: a
//     build's file names carry their content's hash, so the same page is the
//     same build;
//   - with --version, the folder's release metadata (release.json for a
//     catalog widget, showcase-meta.json for a widget repository's) names it.
// GitHub Pages and the CDN take a while to serve a new deploy: each check is
// tried again until --wait seconds have passed (default 300).
//
// Exit code 0 when all holds, 1 when something doesn't, 2 for a usage error.

const SEMVER = /^\d+\.\d+\.\d+$/

export function verifyArgs(argv) {
  const out = { release: null, channels: [], version: null, wait: 300 }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === "--channel") out.channels.push(argv[++i])
    else if (a === "--version") out.version = argv[++i]
    else if (a === "--wait") out.wait = Number(argv[++i])
    else if (a.startsWith("--")) throw new Error(`verify-release: unknown option ${a}`)
    else if (out.release) throw new Error(`verify-release: one version URL, not ${a} too`)
    else out.release = a
  }
  for (const url of [out.release, ...out.channels]) {
    let u
    try {
      u = new URL(url ?? "")
    } catch {
      throw new Error(`verify-release: not a URL: ${JSON.stringify(url ?? "")}`)
    }
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error(`verify-release: an http(s) URL, not ${url}`)
  }
  if (out.version !== null && !SEMVER.test(out.version)) throw new Error(`verify-release: --version takes x.y.z, not ${out.version}`)
  if (!Number.isFinite(out.wait) || out.wait < 0) throw new Error("verify-release: --wait takes a number of seconds")
  return out
}

/** `url` as a folder: with its trailing slash. */
export const folder = (url) => (url.endsWith("/") ? url : `${url}/`)

/**
 * The same-site files an index.html references (src and href), as absolute
 * URLs: what the page needs to load. Data URLs, other sites and anchors are
 * left out.
 */
export function referencedFiles(html, pageUrl) {
  const base = new URL(pageUrl)
  const out = new Set()
  for (const m of html.matchAll(/\b(?:src|href)\s*=\s*["']([^"'#]+)["']/gi)) {
    const ref = m[1].trim()
    if (!ref || ref.startsWith("data:") || ref.startsWith("mailto:")) continue
    let u
    try {
      u = new URL(ref, base)
    } catch {
      continue
    }
    if (u.origin === base.origin) out.add(u.href)
  }
  return [...out].sort()
}

/** What is wrong with the release, as lines: none when it is served as it should. */
export async function releaseProblems({ release, channels, version }, fetchImpl = fetch) {
  const get = async (url) => {
    try {
      const r = await fetchImpl(url, { cache: "no-store", redirect: "follow" })
      return { status: r.status, text: r.ok ? await r.text() : "" }
    } catch (e) {
      return { status: 0, text: "", error: String(e?.message ?? e) }
    }
  }
  const problems = []
  const page = folder(release)
  const index = await get(`${page}index.html`)
  if (index.status !== 200) return [`${page}index.html: ${index.error ?? `HTTP ${index.status}`}`]
  for (const file of referencedFiles(index.text, page)) {
    const r = await fetchImpl(file, { method: "HEAD", cache: "no-store" }).catch(() => null)
    if (!r || r.status !== 200) problems.push(`${file}: ${r ? `HTTP ${r.status}` : "unreachable"}`)
  }
  for (const channel of channels) {
    const c = await get(`${folder(channel)}index.html`)
    if (c.status !== 200) problems.push(`${folder(channel)}index.html: ${c.error ?? `HTTP ${c.status}`}`)
    else if (c.text !== index.text) problems.push(`${folder(channel)}: serves another build than ${page}`)
  }
  if (version) {
    let named = null
    for (const meta of ["release.json", "showcase-meta.json"]) {
      const m = await get(`${page}${meta}`)
      if (m.status !== 200) continue
      try {
        named = JSON.parse(m.text).version ?? null
      } catch {
        named = null
      }
      if (named) break
    }
    if (!named) problems.push(`${page}: no release.json or showcase-meta.json naming its version`)
    else if (named !== version) problems.push(`${page}: its release metadata names ${named}, not ${version}`)
  }
  return problems
}

/** The command: tries until the release is served or --wait runs out, and returns the exit code. */
export async function runVerifyRelease(argv, { fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => Date.now() } = {}) {
  let args
  try {
    args = verifyArgs(argv)
  } catch (e) {
    console.error(String(e?.message ?? e))
    return 2
  }
  if (!args.release) {
    console.error("Usage: create-grist-widget verify-release <version url> [--channel <url>]... [--version <x.y.z>] [--wait <s>]")
    return 2
  }
  const deadline = now() + args.wait * 1000
  let problems
  for (;;) {
    problems = await releaseProblems(args, fetchImpl)
    if (!problems.length || now() >= deadline) break
    await sleep(Math.min(15_000, Math.max(0, deadline - now())))
  }
  if (problems.length) {
    console.error(`${folder(args.release)}: not served as it should be${args.wait ? ` after ${args.wait} s` : ""}:`)
    for (const p of problems) console.error(`  ${p}`)
    return 1
  }
  console.log(`${folder(args.release)}: served${args.version ? `, version ${args.version}` : ""}${args.channels.length ? `, and the same build on ${args.channels.map(folder).join(", ")}` : ""}.`)
  return 0
}
