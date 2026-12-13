// What a build of the site serves, by its target (ADR 0031, decisions 1
// and 2). Node's built-ins only.
//
// - `production`: what a publication releases, at gristwidgets.com and
//   github.io. Only released widget versions (widgets-dist, with the
//   versions the publication adds); a version the tree declares and the
//   branch doesn't have is an error, never built here. No widget is built
//   from source: each widget's /dev/ is a one-line page saying where dev
//   is, with no redirect, so a document that installed a /dev/ URL is
//   never moved onto dev's code without its owner choosing it.
// - `dev`: what `main` builds, on an origin of its own
//   (dev.gristwidgets.com), and any other build (a preview, a local run:
//   SITE_TARGET unset). The released versions, and every widget built from
//   source at /widgets/<slug>/dev/, a version not released yet served from
//   that build. Never waits, never indexed (`X-Robots-Tag`).

export const TARGETS = ["production", "dev"]

/** The dev origin, without a trailing slash (a repository variable in part 5). */
export const DEFAULT_DEV_URL = "https://dev.gristwidgets.com"

/**
 * How a build behaves, from its environment:
 * - `target`: `production`, or `dev` (SITE_TARGET unset included);
 * - `buildSource`: each widget built from source at /dev/;
 * - `serveUnreleased`: a declared version widgets-dist lacks is served from that build;
 * - `failOnUnreleased`: a version widgets-dist lacks fails the build;
 * - `noindex`: every response asks not to be indexed;
 * - `devUrl`: where dev is, for production's one-line pages.
 */
export function siteTarget(env) {
  const raw = (env.SITE_TARGET ?? "").trim()
  if (raw && !TARGETS.includes(raw)) throw new Error(`SITE_TARGET is ${JSON.stringify(raw)}: expected ${TARGETS.join(" or ")}, or unset`)
  const devUrl = (env.DEV_URL?.trim() || DEFAULT_DEV_URL).replace(/\/+$/, "")
  if (raw === "production") {
    // Only production's /dev/ pages use it.
    if (!/^https:\/\/[^/\s]+(\/[^\s]*)?$/.test(devUrl)) throw new Error(`DEV_URL is ${JSON.stringify(devUrl)}: expected an https URL`)
    // The canonical origin (vars.SITE_URL, publish.yml): every page's canonical link and the
    // catalog's install URLs start with it.
    // Refused unless it is already its own origin, so every reader gets the same value.
    const canonical = env.WWW_CANONICAL_ORIGIN?.trim().replace(/\/$/, "")
    if (canonical && !isHttpsOrigin(canonical)) {
      throw new Error(`SITE_URL (WWW_CANONICAL_ORIGIN) is ${JSON.stringify(canonical)}: expected an https origin, like https://gristwidgets.com`)
    }
    return { target: raw, buildSource: false, serveUnreleased: false, failOnUnreleased: true, noindex: false, devUrl }
  }
  return { target: "dev", buildSource: true, serveUnreleased: true, failOnUnreleased: false, noindex: true, devUrl }
}

/** `https://host[:port]`, lowercase, nothing after: a URL that is its own origin. */
function isHttpsOrigin(value) {
  try {
    const url = new URL(value)
    return url.protocol === "https:" && url.origin === value
  } catch {
    return false
  }
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c])

/** The one-line page at a widget's /dev/ in production: where dev is, without sending the frame there. */
export function devPointerPage(devUrl, slug) {
  const href = escapeHtml(`${devUrl}/widgets/${slug}/dev/`)
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Development build</title>
<style>body{font:14px/1.5 system-ui,sans-serif;margin:1.5rem;color:#333}@media (prefers-color-scheme:dark){body{background:#1a1a1a;color:#ddd}a{color:#8ab4f8}}</style>
</head>
<body><p>This widget's development build is at <a href="${href}" target="_blank" rel="noopener">${href}</a>, for trying on throwaway data only. To use it in a document, install a released version: <a href="../" target="_blank" rel="noopener">the widget's page</a> gives its install URL.</p></body>
</html>
`
}
