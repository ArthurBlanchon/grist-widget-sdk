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
//   (dev.gristwidgets.com). The released versions, and every widget built
//   from source at /widgets/<slug>/dev/, a version not released yet served
//   from that build. Never waits, never indexed (`X-Robots-Tag`).
// - unset (`legacy`): today's deploy, until the publication replaces it. A
//   build of `main` waits for the release job and serves only released
//   versions, any other build serves an unreleased one from its source.

export const TARGETS = ["production", "dev"]

/** The dev origin, without a trailing slash (a repository variable in part 5). */
export const DEFAULT_DEV_URL = "https://dev.gristwidgets.com"

/**
 * How a build behaves, from its environment:
 * - `target`: `production`, `dev` or `legacy`;
 * - `buildSource`: each widget built from source at /dev/;
 * - `serveUnreleased`: a declared version widgets-dist lacks is served from that build;
 * - `waitForRelease`: a version widgets-dist lacks is waited for (legacy `main` only);
 * - `failOnUnreleased`: a version widgets-dist lacks fails the build;
 * - `failOnFetchError`: widgets-dist that can't be fetched fails the build,
 *   rather than every released version counted as missing (and, in dev,
 *   served from source under its number);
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
    return { target: raw, buildSource: false, serveUnreleased: false, waitForRelease: false, failOnUnreleased: true, failOnFetchError: true, noindex: false, devUrl }
  }
  if (raw === "dev") {
    return { target: raw, buildSource: true, serveUnreleased: true, waitForRelease: false, failOnUnreleased: false, failOnFetchError: true, noindex: true, devUrl }
  }
  const isMainBuild = env.CF_PAGES_BRANCH ? env.CF_PAGES_BRANCH === "main" : env.GITHUB_REF === "refs/heads/main"
  return {
    target: "legacy",
    buildSource: true,
    serveUnreleased: !isMainBuild,
    waitForRelease: isMainBuild && !env.WIDGETS_DIST_DIR,
    failOnUnreleased: isMainBuild,
    failOnFetchError: isMainBuild,
    noindex: false,
    devUrl,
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
