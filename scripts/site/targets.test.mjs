import assert from "node:assert/strict"
import { test } from "node:test"

import { siteHeaders, headersFor } from "./headers.mjs"
import { DEFAULT_DEV_URL, devPointerPage, siteTarget } from "./targets.mjs"

test("production serves only released widgets, builds none from source, and fails on an unreleased version", () => {
  const t = siteTarget({ SITE_TARGET: "production", GITHUB_REF: "refs/heads/main" })
  assert.deepEqual(t, { target: "production", buildSource: false, serveUnreleased: false, failOnUnreleased: true, noindex: false, devUrl: DEFAULT_DEV_URL })
})

test("dev, and a build with no target, build every widget from source, serve an unreleased version from it, and aren't indexed", () => {
  const t = siteTarget({ SITE_TARGET: "dev", CF_PAGES_BRANCH: "main", DEV_URL: "https://dev.example.org/" })
  assert.deepEqual(t, { target: "dev", buildSource: true, serveUnreleased: true, failOnUnreleased: false, noindex: true, devUrl: "https://dev.example.org" })
  assert.deepEqual(siteTarget({ CF_PAGES_BRANCH: "main", GITHUB_REF: "refs/heads/main" }), { ...t, devUrl: DEFAULT_DEV_URL })
})

test("a target or a dev URL the build can't read stops it", () => {
  assert.throws(() => siteTarget({ SITE_TARGET: "prod" }), /SITE_TARGET is "prod"/)
  assert.throws(() => siteTarget({ SITE_TARGET: "production", DEV_URL: "http://dev.example.org" }), /DEV_URL/)
  assert.throws(() => siteTarget({ SITE_TARGET: "production", DEV_URL: "javascript:alert(1)" }), /DEV_URL/)
  const notOrigins = ["http://x.org", "x.org", "https://x.org/docs", "https://a@x.org", "https://x.org\\evil", "https://x.org//", "https://x:y", "https://X.org"]
  for (const value of notOrigins) {
    assert.throws(() => siteTarget({ SITE_TARGET: "production", WWW_CANONICAL_ORIGIN: value }), /SITE_URL/, value)
  }
  for (const value of ["https://widgets.example.org/", " https://widgets.example.org:8443 "]) {
    assert.equal(siteTarget({ SITE_TARGET: "production", WWW_CANONICAL_ORIGIN: value }).target, "production", value)
  }
  // Only production uses it: another build ignores a DEV_URL some other tool exported.
  assert.equal(siteTarget({ DEV_URL: "http://localhost:5173" }).target, "dev")
})

test("production's /dev/ page links to dev without sending the frame there", () => {
  const page = devPointerPage("https://dev.example.org", "kanban-board")
  assert.match(page, /href="https:\/\/dev\.example\.org\/widgets\/kanban-board\/dev\/" target="_blank"/)
  assert.doesNotMatch(page, /http-equiv="refresh"|location/)
  assert.match(page, /<meta name="robots" content="noindex">/)
  // And to the widget's page, which gives a released version's install URL.
  assert.match(page, /<a href="\.\.\/" target="_blank"/)
  assert.match(devPointerPage('https://x.org/"><script>', "a"), /&quot;&gt;&lt;script&gt;/)
})

test("dev's headers ask every response not to be indexed; production's don't", () => {
  assert.equal(headersFor(siteHeaders({ noindex: true }), "/docs/").get("x-robots-tag"), "noindex")
  assert.equal(headersFor(siteHeaders({ noindex: true }), "/widgets/kanban-board/v0/").get("x-robots-tag"), "noindex")
  assert.equal(headersFor(siteHeaders(), "/docs/").get("x-robots-tag"), undefined)
  assert.equal(siteHeaders(), siteHeaders({ noindex: false }))
})
