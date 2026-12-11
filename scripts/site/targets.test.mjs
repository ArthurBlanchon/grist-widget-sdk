import assert from "node:assert/strict"
import { test } from "node:test"

import { siteHeaders, headersFor } from "./headers.mjs"
import { DEFAULT_DEV_URL, devPointerPage, siteTarget } from "./targets.mjs"

test("production serves only released widgets, builds none from source, and fails on an unreleased version", () => {
  const t = siteTarget({ SITE_TARGET: "production", GITHUB_REF: "refs/heads/main" })
  assert.deepEqual(t, { target: "production", buildSource: false, serveUnreleased: false, waitForRelease: false, failOnUnreleased: true, failOnFetchError: true, noindex: false, devUrl: DEFAULT_DEV_URL })
})

test("dev builds every widget from source, serves an unreleased version from it, never waits, and isn't indexed", () => {
  const t = siteTarget({ SITE_TARGET: "dev", CF_PAGES_BRANCH: "main", DEV_URL: "https://dev.example.org/" })
  assert.deepEqual(t, { target: "dev", buildSource: true, serveUnreleased: true, waitForRelease: false, failOnUnreleased: false, failOnFetchError: true, noindex: true, devUrl: "https://dev.example.org" })
})

test("unset keeps today's deploy: main waits and serves only released versions, any other build its source", () => {
  assert.deepEqual(siteTarget({ CF_PAGES_BRANCH: "main" }), { target: "legacy", buildSource: true, serveUnreleased: false, waitForRelease: true, failOnUnreleased: true, failOnFetchError: true, noindex: false, devUrl: DEFAULT_DEV_URL })
  assert.equal(siteTarget({ GITHUB_REF: "refs/heads/main", WIDGETS_DIST_DIR: "/tmp/d" }).waitForRelease, false)
  const preview = siteTarget({ CF_PAGES_BRANCH: "claude/x", GITHUB_REF: "refs/heads/main" })
  assert.equal(preview.serveUnreleased, true)
  assert.equal(preview.failOnUnreleased, false)
  assert.equal(preview.failOnFetchError, false)
  assert.equal(siteTarget({}).serveUnreleased, true)
})

test("a target or a dev URL the build can't read stops it", () => {
  assert.throws(() => siteTarget({ SITE_TARGET: "prod" }), /SITE_TARGET is "prod"/)
  assert.throws(() => siteTarget({ SITE_TARGET: "production", DEV_URL: "http://dev.example.org" }), /DEV_URL/)
  assert.throws(() => siteTarget({ SITE_TARGET: "production", DEV_URL: "javascript:alert(1)" }), /DEV_URL/)
  // Only production uses it: another build ignores a DEV_URL some other tool exported.
  assert.equal(siteTarget({ DEV_URL: "http://localhost:5173" }).target, "legacy")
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
