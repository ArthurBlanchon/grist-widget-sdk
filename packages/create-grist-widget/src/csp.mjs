// A widget's Content Security Policy (plan to 0.8.0 §3, M4): a
// <meta> the build writes into its page (vite.mjs), from a strict
// base and what the widget's spec adds (its front matter's `csp:`).
//
// The base: scripts from the widget's own files only, Grist's plugin API
// included: each build ships its own copy of it (plugin-api.mjs),
// not docs.getgrist.com's, which Grist may redeploy at any time (it once
// served a development build that runs on eval, which this policy refuses);
// styles its own and inline (React's style attributes); images, fonts,
// media and frames its own, data: and blob: (files it fetched and shows);
// no plugin object, no base change, no form posting.
//
// A spec adds sources to some directives, e.g.
//   csp: connect-src https://basemaps.cartocdn.com https://*.basemaps.cartocdn.com
// with several directives separated by ";". `grist` stands for the
// document's own Grist server, which no build can know: it allows every
// http(s) origin until the widget narrows it to that server as it starts
// (packages/core/src/app/lock-network.tsx, which looks for these two
// words), and is connect-src's only wildcard (bare https: and http: are
// refused there). Scripts, eval and inline scripts can't be added.
// ADR 0016.

/** Grist's plugin API as a widget's source page loads it, for `pnpm dev`; a build replaces it (plugin-api.mjs). */
export const PLUGIN_API_URL = "https://docs.getgrist.com/grist-plugin-api.js"

export const BASE = {
  "default-src": ["'self'"],
  "script-src": ["'self'"],
  "style-src": ["'self'", "'unsafe-inline'"],
  "img-src": ["'self'", "data:", "blob:"],
  "font-src": ["'self'", "data:"],
  "media-src": ["'self'", "blob:"],
  "connect-src": ["'self'"],
  "worker-src": ["'self'", "blob:"],
  "frame-src": ["'self'", "blob:"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'none'"],
}

/** The directives a spec may add to. */
export const EXTENDABLE = ["connect-src", "img-src", "font-src", "media-src", "frame-src", "style-src", "object-src"]

const SOURCE = /^(https:\/\/(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?|https:|http:|data:|blob:|grist)$/

/** A spec's `csp:` value as `{ directive: [sources] }`, or problems. */
export function parseCspExtra(value) {
  const extra = {}
  const problems = []
  for (const part of String(value ?? "").split(";").map((p) => p.trim()).filter(Boolean)) {
    const [directive, ...sources] = part.split(/\s+/)
    if (!EXTENDABLE.includes(directive)) {
      problems.push(`csp: ${directive} can't be extended (only ${EXTENDABLE.join(", ")})`)
      continue
    }
    for (const s of sources) {
      if (!SOURCE.test(s)) problems.push(`csp: ${directive} ${s} isn't an https host, a scheme or grist`)
      else if (directive === "connect-src" && (s === "https:" || s === "http:")) {
        problems.push(`csp: connect-src ${s} would let the widget send data anywhere: name the hosts, or grist`)
      }
    }
    if (!sources.length) problems.push(`csp: ${directive} adds nothing`)
    extra[directive] = [...(extra[directive] ?? []), ...sources]
  }
  return { extra, problems }
}

/** The policy's text: the base with the spec's additions (`grist` → any http(s) origin). */
export function widgetCsp(extra = {}) {
  const policy = Object.fromEntries(Object.entries(BASE).map(([k, v]) => [k, [...v]]))
  for (const [directive, sources] of Object.entries(extra)) {
    const list = policy[directive]
    if (directive === "object-src") list.splice(0, list.length)
    for (const s of sources.flatMap((x) => (x === "grist" ? ["https:", "http:"] : [x]))) if (!list.includes(s)) list.push(s)
  }
  return Object.entries(policy)
    .map(([k, v]) => `${k} ${v.join(" ")}`)
    .join("; ")
}

/**
 * The same policy for the widget's page saved in a document (saved.mjs). That
 * page has no file beside it, so nothing comes from 'self': its one inline
 * script is allowed by its hash, and starts the widget's own from blob:.
 * It asks `site` for a newer version.
 */
export function savedCsp(extra, script, site) {
  return widgetCsp(extra)
    .split("; ")
    .map((directive) => {
      const [name, ...sources] = directive.split(" ")
      const left = name === "script-src" ? [`'${script}'`, "blob:"] : sources.filter((s) => s !== "'self'")
      if (name === "connect-src") left.unshift(site)
      return `${name} ${left.join(" ") || "'none'"}`
    })
    .join("; ")
}

/** The value of `key` in a spec's front matter, or "" (the same reading check-widgets makes). */
export function specValue(specText, key) {
  // As an editor on Windows saves it too: a byte order mark, CRLF line ends.
  const text = String(specText).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n")
  const front = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? ""
  for (const line of front.split("\n")) {
    const kv = /^([\w-]+):[ \t]*(.*)$/.exec(line.trim())
    if (kv && kv[1] === key) return kv[2].trim().replace(/^(["'])(.*)\1$/, "$2")
  }
  return ""
}

/** A spec's `csp:`, or "". */
export const specCsp = (specText) => specValue(specText, "csp")
