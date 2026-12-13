// create-grist-widget check <widget dir>... : embed each widget's build in a
// real Grist and check it renders (ADR 0026, decision 1: the catalog's check,
// in the CLI, for every widget). The catalog runs it through
// scripts/real-grist/e2e-grist.mjs (`pnpm e2e:grist`), a widget repository
// through `pnpm exec create-grist-widget check`.
//
// For each widget:
//   1. its GRIST_OPTIONS are read off the real module export, loaded through
//      the widget's own Vite config in Node: no source parsing, no
//      per-widget config;
//   2. a document is generated from them in a local Grist (a pinned Docker
//      image, started here unless --grist-url points at one): the widget's
//      demo data (src/app/demo.ts) when it has some, otherwise a table with
//      a typed column per declared column and sample rows; the widget's
//      section with the access it requests, every column mapped, and linked
//      to the table so it has a selected row;
//   3. its `dist/` is served at /<name>/dev/ and opened in Chromium (or
//      Firefox, with --browser firefox);
//   4. it passes when the widget renders past GristBoundary (none of its
//      connecting / unavailable / error / "map your columns" screens left
//      after the timeout) with no uncaught exception. Console errors are
//      reported, not failed on: they include services the widget calls;
//      with --strict-console, an error logged from the widget's own origin
//      fails it (a service's network failure comes from the service's).
//      A screenshot is kept.
//
// It checks the emulator rather than replacing it: a widget that passes
// smokeTestWidget() and fails here is an emulator parity bug.
//
// Options:
//   --build            run `vite build` in the widget first (default: use dist/)
//   --out <dir>        where screenshots go (default ./e2e-grist-output)
//   --grist-url <url>  use a running Grist instead of starting one
//   --keep             leave Grist running and print each document's URL
//   --timeout <s>      seconds to wait for the widget (default 20)
//   --axe              fail on a serious or critical accessibility violation (axe-core, WCAG 2 A and AA)
//   --strict-console   fail on an error the widget logs to the console (the catalog's CI uses it)
//   --themes           also screenshot it with the browser in dark mode (<name>-dark.png)
//   --standard         the standard criteria (plan 0.8 §3): the widget at 320 px and
//                      at 1,280 px without horizontal overflow (<name>-320.png,
//                      <name>-1280.png); a keyboard path (Tab through, Escape, then
//                      axe again with --axe) that reaches a control when there is one;
//                      a section linked to none: it renders, with a linking alert only
//                      if it declares requiredLinking;
//                      the document open read-only (/m/view): it renders, and a
//                      widget asking for full access shows the read-only alert;
//                      and a fresh install driven in Grist's creator panel (see
//                      freshInstall): its access accepted, the mapping screen while
//                      a required column is unmapped, the widget once they are
//                      mapped, and "Open configuration" opening the Settings view
//   --baseline <dir>   the widget's last release, to compare with: a checkout of
//                      the catalog's widgets-dist branch (<name>/<version>/), of a
//                      widget repository's gh-pages branch (v<version>/), or one
//                      released build (its index.html). The newest version found
//                      is opened on the same document and its frame compared with
//                      this build's, pixel by pixel, in each theme screenshotted
//                      (<name>[-dark]-diff.png, the changed pixels in red).
//                      Reported, never failed on (plan 0.8 §3). Chromium only: its
//                      screenshots are compared with the release's in the same browser
//   --browser <name>   chromium (default) or firefox: the browser Grist and the
//                      widget are opened in. Every check but --baseline runs in both
//                      (--standard and --themes are proven in Chromium only)
//
// Needs Docker (unless --grist-url), and Playwright with its Chromium (or Firefox) and
// axe-core installed next to the widget (its devDependencies): they are this
// command's optional peer dependencies, not the CLI's own. The browser path
// can be forced with CHROMIUM_PATH, the Grist image with GRIST_IMAGE;
// CHECK_HEADED=1 opens Firefox headed (under xvfb-run: WebGL2 for a map).

/* global document, location, window, Image -- the functions passed to page.evaluate() run in the widget's page */

import { execFileSync } from "node:child_process"
import { createRequire } from "node:module"
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import http from "node:http"
import path from "node:path"
import { pathToFileURL } from "node:url"

// Grist, the generated document and the declaration: what `demo` runs on too.
import { apiKey, createDocument, GRIST_IMAGE, gristApi, readWidgetExports, startGrist, stopGrist } from "./grist-local.mjs"

export { columnType, documentSpec, GRIST_IMAGE, sampleValue } from "./grist-local.mjs"

/**
 * A package this command needs and the CLI doesn't ship (Playwright,
 * axe-core): resolved from the current directory first, the widget's
 * devDependencies, then from the CLI's own place (the catalog's workspace).
 * Returns its resolved path, or throws with what to install.
 */
export function resolvePeer(name, from = [path.join(process.cwd(), "package.json"), import.meta.url]) {
  for (const base of from) {
    try {
      return createRequire(base).resolve(name)
    } catch {
      // Not there: the next place.
    }
  }
  throw new Error(`check needs ${name}, resolved from the current directory: add it to the widget's devDependencies and run check from there (pnpm add -D playwright axe-core, then pnpm exec playwright install chromium)`)
}

const CONTAINER = "grist-widget-e2e"
const GRIST_PORT = 8585
const EMAIL = "e2e@example.com"

// GristBoundary's screens (packages/core/src/sdk/components/grist-boundary.tsx,
// helpers/grist-boundary-view.ts): still showing one after the timeout fails.
// "The widget stopped working" is the app's screen for a widget that throws (ADR 0019).
const BOUNDARY_TITLES = ["Connecting to Grist", "Open inside Grist", "Something went wrong", "Map your columns", "The widget stopped working"]

/** The browsers check opens Grist in: Playwright's names. */
export const BROWSERS = ["chromium", "firefox"]

export function parseArgs(argv) {
  const out = { dirs: [], build: false, out: "grist-check-output", gristUrl: null, keep: false, timeout: 20, axe: false, themes: false, strictConsole: false, standard: false, baseline: null, browser: "chromium" }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === "--build") out.build = true
    else if (a === "--keep") out.keep = true
    else if (a === "--axe") out.axe = true
    else if (a === "--themes") out.themes = true
    else if (a === "--strict-console") out.strictConsole = true
    else if (a === "--standard") out.standard = true
    else if (a === "--out") out.out = argv[++i]
    else if (a === "--baseline") {
      const dir = argv[++i]
      if (!dir || dir.startsWith("--")) throw new Error("--baseline needs a directory: a checkout of widgets-dist or gh-pages, or a released build")
      out.baseline = path.resolve(dir)
    }
    else if (a === "--browser") {
      out.browser = argv[++i]
      if (!BROWSERS.includes(out.browser)) throw new Error(`--browser is ${BROWSERS.join(" or ")}`)
    }
    else if (a === "--grist-url") out.gristUrl = argv[++i]
    else if (a === "--timeout") out.timeout = Number(argv[++i])
    else out.dirs.push(path.resolve(a))
  }
  // The comparison's pixels are Chromium's, on both sides: Firefox draws text
  // and anti-aliasing differently, which would read as a change.
  if (out.baseline && out.browser !== "chromium") throw new Error("--baseline compares Chromium screenshots: run it without --browser firefox")
  return out
}

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png", ".woff2": "font/woff2" }

/**
 * The file of `dist` a request path asks for: the path itself, else the path
 * without its `/<name>/dev` prefix (a build with relative URLs, such as a
 * catalog widget's, asks for /<name>/dev/assets/…), else index.html, so
 * /<name>/dev/ (what older widgets need to render as a widget) loads it.
 */
export function distFile(dist, requestPath) {
  const inside = (f) => {
    const rel = path.relative(dist, f)
    return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel)
  }
  const isFile = (f) => inside(f) && existsSync(f) && !statSync(f).isDirectory()
  const direct = path.join(dist, requestPath)
  if (isFile(direct)) return direct
  const unprefixed = path.join(dist, requestPath.split("/").slice(3).join("/"))
  if (isFile(unprefixed)) return unprefixed
  return path.join(dist, "index.html")
}

/** Serve `dist` (see distFile). */
function serve(dist) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let requestPath
      try {
        requestPath = decodeURIComponent(new URL(req.url, "http://x").pathname)
      } catch {
        res.writeHead(400).end()
        return
      }
      const f = distFile(dist, requestPath)
      res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] ?? "application/octet-stream" })
      createReadStream(f).pipe(res)
    })
    server.listen(0, "127.0.0.1", () => resolve(server))
  })
}

// ---------------------------------------------------------------------------
// One widget
// ---------------------------------------------------------------------------

/** The axe-core violations that fail the check: serious or critical, WCAG 2 A and AA. */
export const failingViolations = (violations) => violations.filter((v) => v.impact === "serious" || v.impact === "critical")

/**
 * Grist's plugin API where a widget built before ADR 0016's amendment loads
 * it, docs.getgrist.com, served from this Grist's own copy so nothing leaves
 * the machine. A catalog widget built now ships its own copy, which the
 * check runs as it is: the file every document gets.
 */
async function servePluginApi(context, gristUrl) {
  await context.route("https://docs.getgrist.com/grist-plugin-api.js", async (route) => {
    const r = await fetch(`${gristUrl}/grist-plugin-api.js`)
    await route.fulfill({ status: 200, contentType: "text/javascript", body: await r.text() })
  })
}

/** Wait until the widget's frame renders past GristBoundary: its state and the frame. */
async function waitRendered(page, origin, timeout) {
  let state = "no widget frame"
  let found = null
  const deadline = Date.now() + timeout * 1000
  while (Date.now() < deadline) {
    const frame = page.frames().find((f) => f.url().startsWith(origin))
    if (frame) {
      found = frame
      state = await frame
        .evaluate((titles) => {
          for (const h of document.querySelectorAll('[role="status"] h2, [role="alert"] h2')) {
            if (titles.includes(h.textContent.trim())) return `stuck on "${h.textContent.trim()}"`
          }
          const body = document.body
          return body && (body.innerText.trim() || body.querySelector("canvas, svg, img, input, button")) ? "rendered" : "blank"
        }, BOUNDARY_TITLES)
        .catch(() => "loading")
      if (state === "rendered") break
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  return { state, frame: found }
}

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/
const bySemver = (a, b) => {
  const pa = SEMVER.exec(a).slice(1).map(Number)
  const pb = SEMVER.exec(b).slice(1).map(Number)
  return pa[0] - pb[0] || pa[1] - pb[1] || pa[2] - pb[2]
}

/** The x.y.z directories of `dir` named `${prefix}x.y.z` that hold a build: the versions, oldest first. */
function versionsIn(dir, prefix) {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name.startsWith(prefix) && SEMVER.test(e.name.slice(prefix.length)) && existsSync(path.join(dir, e.name, "index.html")))
    .map((e) => e.name.slice(prefix.length))
    .sort(bySemver)
}

/**
 * The newest released build of `slug` in `baseline`: `{ version, dir }`, or
 * null. `baseline` is a checkout of the catalog's widgets-dist
 * (<slug>/<version>/), of a widget repository's gh-pages (v<version>/), or
 * one released build (index.html, its version from showcase-meta.json or
 * release.json when it has one).
 */
export function releasedBuild(baseline, slug) {
  const catalog = versionsIn(path.join(baseline, slug), "").at(-1)
  if (catalog) return { version: catalog, dir: path.join(baseline, slug, catalog) }
  const pages = versionsIn(baseline, "v").at(-1)
  if (pages) return { version: pages, dir: path.join(baseline, `v${pages}`) }
  if (existsSync(path.join(baseline, "index.html"))) {
    for (const meta of ["showcase-meta.json", "release.json"]) {
      try {
        const { version } = JSON.parse(readFileSync(path.join(baseline, meta), "utf8"))
        if (SEMVER.test(version ?? "")) return { version, dir: baseline }
      } catch {
        // No such file, or not one of ours: the next one.
      }
    }
    return { version: "the baseline", dir: baseline }
  }
  return null
}

/**
 * A screenshot of the widget's frame alone, in Grist's page, to `file`, with
 * animations stopped and the caret hidden; false if the frame isn't there or
 * can't be captured (never thrown: the comparison is reported, not failed on).
 */
async function frameShot(page, origin, file) {
  try {
    for (const el of await page.$$("iframe")) {
      if ((await el.getAttribute("src"))?.startsWith(origin)) {
        await el.screenshot({ path: file, animations: "disabled", caret: "hide", timeout: 15_000 })
        return true
      }
    }
  } catch {
    // Reported by the caller as a frame that couldn't be captured.
  }
  return false
}

/** The instant both builds' pages are shown at: a widget that shows "today" draws the same day in both. */
export const COMPARISON_CLOCK = new Date("2026-03-16T10:00:00Z")

/**
 * How much of `before` (a PNG) `after` changes: the share of pixels whose
 * colour moved by more than `tolerance` on a channel (anti-aliasing stays
 * under it), and a copy of `after`, faded, with those pixels in red, written
 * to `diffFile`. Compared in the browser's canvas: no image library.
 */
export async function compareShots(browser, before, after, diffFile, tolerance = 40) {
  const page = await browser.newPage()
  try {
    const url = (f) => `data:image/png;base64,${readFileSync(f).toString("base64")}`
    const out = await page.evaluate(
      async ({ a, b, tolerance }) => {
        const load = (src) => new Promise((resolve, reject) => Object.assign(new Image(), { onload() { resolve(this) }, onerror: reject, src }))
        const [ia, ib] = await Promise.all([load(a), load(b)])
        if (ia.width !== ib.width || ia.height !== ib.height) return { changed: 1, resized: `${ia.width}×${ia.height} → ${ib.width}×${ib.height}`, diff: null }
        const pixels = (img) => {
          const c = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height })
          const ctx = c.getContext("2d")
          ctx.drawImage(img, 0, 0)
          return { c, ctx, data: ctx.getImageData(0, 0, img.width, img.height) }
        }
        const pa = pixels(ia)
        const pb = pixels(ib)
        const d = pb.data.data
        let n = 0
        for (let i = 0; i < d.length; i += 4) {
          const moved = Math.max(Math.abs(d[i] - pa.data.data[i]), Math.abs(d[i + 1] - pa.data.data[i + 1]), Math.abs(d[i + 2] - pa.data.data[i + 2]))
          if (moved > tolerance) {
            n++
            d[i] = 255
            d[i + 1] = 0
            d[i + 2] = 0
          } else {
            for (let k = 0; k < 3; k++) d[i + k] = 255 - (255 - d[i + k]) / 4
          }
          d[i + 3] = 255
        }
        pb.ctx.putImageData(pb.data, 0, 0)
        return { changed: n / (d.length / 4), pixels: n, resized: null, diff: pb.c.toDataURL("image/png") }
      },
      { a: url(before), b: url(after), tolerance },
    )
    if (out.diff) writeFileSync(diffFile, Buffer.from(out.diff.split(",")[1], "base64"))
    return { changed: out.changed, pixels: out.pixels ?? null, resized: out.resized, diff: out.diff ? diffFile : null }
  } finally {
    await page.close()
  }
}

/** The widget's frame element in Grist's page, pinned at `width` (a side panel at 320, a full page at 1,280). */
async function pinWidth(page, origin, width) {
  const found = await page.evaluate(
    ({ origin, width }) => {
      const el = [...document.querySelectorAll("iframe")].find((f) => f.src.startsWith(origin))
      if (!el) return false
      Object.assign(el.style, { position: "fixed", left: "0", top: "0", width: `${width}px`, height: "640px", zIndex: "2147483647", background: "white" })
      return true
    },
    { origin, width },
  )
  await page.waitForTimeout(800)
  return found
}

/** How far the widget's page scrolls sideways (0: it fits). */
const overflow = (frame) => frame.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth))

/** axe on the widget's frame: the failing violations' ids, and every violation as text. */
async function runAxe(frame) {
  // Evaluated through Playwright's protocol, not added as a <script>: a
  // widget's Content Security Policy refuses inline scripts, as it should,
  // and stays in force for the rest of the check.
  if (!(await frame.evaluate(() => Boolean(globalThis.axe)))) await frame.evaluate(readFileSync(resolvePeer("axe-core/axe.min.js"), "utf8"))
  const { violations } = await frame.evaluate(() => globalThis.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] } }))
  return {
    lines: violations.flatMap((v) => [
      `${v.impact}: ${v.id} (${v.nodes.length}): ${v.help}`,
      ...v.nodes.slice(0, 3).map((n) => `  at ${n.target.join(" ")}: ${(n.failureSummary ?? "").replace(/\s+/g, " ").slice(0, 240)}`),
    ]),
    failing: failingViolations(violations).map((v) => v.id),
  }
}

/**
 * The keyboard path: Tab from the start of the widget's page through its
 * controls (at most 40 steps, until focus comes back round), then Escape.
 * Returns the controls reached, and whether Tab got stuck in a loop.
 */

/** Whether the widget's page shows a control (a link, a button, a field, a tabindex). */
const hasControl = (frame) =>
  frame.evaluate(() =>
    [...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])')].some((el) => {
      const r = el.getBoundingClientRect()
      return r.width > 0 && r.height > 0 && !el.disabled
    }),
  )
async function keyboardPath(page, frame) {
  await frame.evaluate(() => {
    document.activeElement?.blur?.()
    window.focus()
  })
  // Each element focused is marked: the walk stops when focus comes back to
  // one already reached (round, or a trap), whatever its label.
  const reached = []
  let trapped = false
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab")
    const here = await frame.evaluate((step) => {
      const el = document.activeElement
      if (!el || el === document.body) return null
      const seen = el.getAttribute("data-e2e-tab")
      if (seen !== null) return { again: Number(seen) }
      el.setAttribute("data-e2e-tab", String(step))
      const name = el.getAttribute("aria-label") || el.textContent?.trim().slice(0, 40) || el.getAttribute("name") || ""
      return { label: `${el.tagName.toLowerCase()}${name ? ` "${name}"` : ""}` }
    }, reached.length)
    if (!here) continue
    if ("again" in here) {
      // The same element again: Tab moves within it (a date field's parts).
      if (here.again === reached.length - 1) continue
      // Back to the first: round. To another one before: stuck in a loop.
      trapped = here.again !== 0
      break
    }
    reached.push(here.label)
  }
  await page.keyboard.press("Escape")
  await frame.evaluate(() => document.querySelectorAll("[data-e2e-tab]").forEach((el) => el.removeAttribute("data-e2e-tab")))
  return { reached, trapped }
}

/**
 * A console message's text, with each Error it logged spelled out (name,
 * message, the start of its stack): Firefox gives a logged Error's text as a
 * bare "Error".
 */
async function consoleText(m) {
  const errors = await Promise.all(
    m.args().map((h) => h.evaluate((v) => (v instanceof Error ? `${v.name}: ${v.message} ${String(v.stack ?? "").split("\n").slice(0, 3).join(" ← ")}` : null)).catch(() => null)),
  )
  const spelled = errors.filter(Boolean)
  return (spelled.length ? `${m.text().slice(0, 120)} (${spelled.join("; ")})` : m.text()).slice(0, 600)
}

async function checkWidget({ browser, gristUrl, api, wsId, widgetDir, outDir, timeout, build, axe, themes, strictConsole, standard, baseline }) {
  const pkg = JSON.parse(readFileSync(path.join(widgetDir, "package.json"), "utf8"))
  // A scoped name (@grist-widgets/kanban-board) keeps its last part: it names a URL path and a file.
  const name = pkg.name.replace(/^@[^/]+\//, "")
  const result = { widget: name, ok: false, reason: "", console: [], screenshot: null, doc: null }
  if (build) execFileSync("node_modules/.bin/vite", ["build"], { cwd: widgetDir, stdio: "inherit" })
  const dist = path.join(widgetDir, "dist")
  if (!existsSync(path.join(dist, "index.html"))) throw new Error(`${widgetDir}/dist is missing: build it, or pass --build`)

  const { options, from, demo, settings } = await readWidgetExports(widgetDir, { demo: true, settings: standard })
  result.optionsFrom = from
  const server = await serve(dist)
  const origin = `http://127.0.0.1:${server.address().port}`
  // The widget's demo data (src/app/demo.ts) when it has some, sample rows otherwise.
  const { docId, viewId } = await createDocument(api, wsId, name, options, `${origin}/${name}/dev/`, demo)
  result.doc = `${gristUrl}/doc/${docId}/p/${viewId}`

  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } })
  // Every Content Security Policy refusal in the widget's frames, the ones
  // that inherit its policy (srcdoc, blob:) included, as a console error the
  // check counts wherever it comes from.
  await context.addInitScript((widgetOrigin) => {
    const own = location.origin === widgetOrigin || location.protocol === "about:" || location.protocol === "blob:"
    if (!own) return
    document.addEventListener("securitypolicyviolation", (e) => {
      console.error(`[csp-violation] ${e.effectiveDirective} refused ${e.blockedURI || "inline"} in ${location.href}`)
    })
  }, origin)
  await servePluginApi(context, gristUrl)
  const uncaught = []
  const consoleReads = []
  try {
    await context.request.get(`${gristUrl}/login`)
    const page = await context.newPage()
    page.on("pageerror", (e) => uncaught.push(String(e).slice(0, 300)))
    page.on("console", (m) => {
      if (m.type() === "error" && ((m.location().url ?? "").startsWith(origin) || m.text().startsWith("[csp-violation]"))) {
        consoleReads.push(consoleText(m).then((t) => result.console.push(t)))
      }
    })
    await page.goto(result.doc)

    const { state, frame } = await waitRendered(page, origin, timeout)
    if (state === "rendered") await page.waitForTimeout(2000) // let late errors surface

    mkdirSync(outDir, { recursive: true })
    result.screenshot = path.join(outDir, `${name}.png`)
    await page.screenshot({ path: result.screenshot })

    let a11y = null
    if (axe && state === "rendered" && frame) {
      const { lines, failing } = await runAxe(frame)
      result.a11y = lines
      if (failing.length) a11y = `accessibility: ${failing.join(", ")}`
    }

    // The standard criteria: narrow and wide, the keyboard path, read-only.
    let standardFailure = null
    if (standard && state === "rendered" && frame) {
      result.standard = []
      // At each width: no overflow, the keyboard path, then axe again.
      for (const width of [320, 1280]) {
        if (!(await pinWidth(page, origin, width))) {
          standardFailure ??= "narrow: the widget's frame wasn't found"
          break
        }
        const shot = path.join(outDir, `${name}-${width}.png`)
        await page.screenshot({ path: shot, clip: { x: 0, y: 0, width: Math.min(width, 1400), height: 640 } })
        const wider = await overflow(frame)
        result.standard.push(`${width} px: ${wider ? `${wider} px wider than the panel` : "fits"} (${shot})`)
        if (wider > 1) standardFailure ??= `narrow: ${wider} px of horizontal overflow at ${width} px`
        const keys = await keyboardPath(page, frame)
        result.standard.push(`keyboard at ${width} px: ${keys.reached.length} controls reached by Tab${keys.trapped ? ", then stuck in a loop" : ""} (${keys.reached.slice(0, 6).join(", ")}${keys.reached.length > 6 ? ", …" : ""})`)
        if (keys.trapped) standardFailure ??= `keyboard: Tab is stuck in a loop at ${width} px`
        else if (keys.reached.length === 0 && (await hasControl(frame))) standardFailure ??= `keyboard: Tab reaches no control at ${width} px`
        if (axe) {
          const after = await runAxe(frame)
          if (after.failing.length) standardFailure ??= `accessibility after the keyboard path at ${width} px: ${after.failing.join(", ")}`
        }
      }

      // Unlinked: the widget in a section that follows no other, and that no
      // section follows, as one added with no "Select by". It renders, and
      // says a link is missing only if it declares it can't work without one.
      const unlinked = await createDocument(api, wsId, `${name} unlinked`, options, `${origin}/${name}/dev/`, demo, { linked: false })
      const loose = await context.newPage()
      await loose.goto(`${gristUrl}/doc/${unlinked.docId}/p/${unlinked.viewId}`)
      const lo = await waitRendered(loose, origin, timeout)
      const kind = options.requiredLinking === "target" ? "section-not-linked" : options.requiredLinking === "source" ? "source-not-wired" : null
      const needsLink = Boolean(kind) && !(options.suppressAlerts ?? []).includes(kind)
      // The alert follows Grist's options, which may come a moment after the
      // first render: wait for it while it is due, watch for it a while if not.
      let linkAlert = false
      let unreadable = null
      if (lo.state === "rendered" && lo.frame) {
        const until = Date.now() + (needsLink ? timeout * 1000 : 3000)
        while (Date.now() < until && !linkAlert) {
          try {
            linkAlert = await lo.frame.evaluate(() => /Widget linking|Liaison du widget/.test(document.body.innerText))
          } catch (e) {
            unreadable = String(e).slice(0, 200)
            break
          }
          if (!linkAlert) await loose.waitForTimeout(250)
        }
      }
      result.standard.push(`unlinked: ${lo.state}, ${unreadable ? `frame unreadable (${unreadable})` : linkAlert ? "says the link is missing" : "no linking alert"}`)
      if (lo.state !== "rendered" && !standardFailure) standardFailure = `unlinked: ${lo.state}`
      else if (unreadable && !standardFailure) standardFailure = `unlinked: the widget's frame couldn't be read: ${unreadable}`
      else if (linkAlert !== needsLink && !standardFailure) {
        standardFailure = needsLink
          ? `unlinked: the widget declares requiredLinking: "${options.requiredLinking}" and doesn't say the link is missing`
          : "unlinked: a linking alert, on a widget that works unlinked (declare requiredLinking if it can't)"
      }
      await loose.close()

      // Read-only: the same document in view mode.
      const view = await context.newPage()
      const viewUncaught = []
      const viewConsole = []
      const viewReads = []
      view.on("pageerror", (e) => viewUncaught.push(String(e).slice(0, 300)))
      view.on("console", (m) => {
        if (m.type() === "error" && ((m.location().url ?? "").startsWith(origin) || m.text().startsWith("[csp-violation]"))) {
          viewReads.push(consoleText(m).then((t) => viewConsole.push(t)))
        }
      })
      await view.goto(result.doc.replace("/p/", "/m/view/p/"))
      const ro = await waitRendered(view, origin, timeout)
      const writes = (options.requiredAccess ?? "read table") === "full"
      const says = ro.frame
        ? await ro.frame.evaluate(() => [...document.querySelectorAll("h2, [role=status]")].some((h) => /Read-only document/.test(h.textContent ?? ""))).catch(() => false)
        : false
      result.standard.push(`read-only: ${ro.state}${writes ? (says ? ", says so" : ", doesn't say so") : ""}`)
      await Promise.all(viewReads)
      if (ro.state !== "rendered" && !standardFailure) standardFailure = `read-only: ${ro.state}`
      else if (viewUncaught.length && !standardFailure) standardFailure = `read-only: uncaught: ${viewUncaught[0]}`
      else if (strictConsole && viewConsole.length && !standardFailure) standardFailure = `read-only: console error: ${viewConsole[0]}`
      else if (writes && !says && !standardFailure) standardFailure = "read-only: the widget writes and doesn't say it can't"
      await view.close()

      // A fresh install, as a person makes it in Grist's own panel.
      const fresh = await freshInstall({ context, gristUrl, api, wsId, name, options, settings, demo, origin, outDir, timeout, strictConsole })
      result.standard.push(...fresh.lines)
      if (fresh.failure && !standardFailure) standardFailure = `fresh install: ${fresh.failure}`
    }

    if (themes && state === "rendered") {
      await page.emulateMedia({ colorScheme: "dark" })
      await page.reload()
      const dark = await waitRendered(page, origin, timeout)
      await page.waitForTimeout(1000)
      result.darkScreenshot = path.join(outDir, `${name}-dark.png`)
      await page.screenshot({ path: result.darkScreenshot })
      result.darkApplied = dark.frame
        ? await dark.frame.evaluate(() => document.documentElement.classList.contains("dark")).catch(() => false)
        : false
    }

    // The last release on a document made the same way, compared: reported, never failed on.
    if (baseline) {
      result.visual =
        state === "rendered"
          ? await compareWithRelease({
              browser,
              gristUrl,
              api,
              wsId,
              name,
              options,
              demo,
              baseline,
              current: { origin, doc: result.doc },
              themes: themes ? ["light", "dark"] : ["light"],
              outDir,
              timeout,
            }).catch((e) => ({ note: `not compared: ${String(e?.message ?? e).slice(0, 200)}` }))
          : { note: `not compared: this build didn't render (${state})` }
    }

    await Promise.all(consoleReads)
    if (state !== "rendered") result.reason = state
    else if (uncaught.length) result.reason = `uncaught: ${uncaught[0]}`
    else if (strictConsole && result.console.length) result.reason = `console error: ${result.console[0]}`
    else if (a11y) result.reason = a11y
    else if (standardFailure) result.reason = standardFailure
    else result.ok = true
  } finally {
    await context.close()
    server.close()
  }
  return result
}

/** A CSS class selector for Grist's test id `id` (a declared column's name is part of some). */
const testIdSelector = (id) => `.test-${id.replace(/[^\w-]/g, (c) => `\\${c}`)}`

/**
 * Close what Grist shows a new user over its page (a tip, a card, the
 * welcome tour): it would take the clicks meant for the panel.
 */
async function dismissGristPopups(page) {
  for (let i = 0; i < 10; i++) {
    const close = page.locator(".test-behavioral-prompt-dismiss, .test-popup-close-button, .test-onboarding-close").first()
    if (!(await close.isVisible().catch(() => false))) return
    await close.click({ timeout: 2000 }).catch(() => {})
    await page.waitForTimeout(300)
  }
}

/** The SDK's screen in the widget's frame right now: `stuck on "<title>"`, "rendered", "blank", or "no widget frame". */
async function frameScreen(page, origin) {
  const frame = page.frames().find((f) => f.url().startsWith(origin))
  if (!frame) return "no widget frame"
  return frame
    .evaluate((titles) => {
      for (const h of document.querySelectorAll('[role="status"] h2, [role="alert"] h2')) {
        if (titles.includes(h.textContent.trim())) return `stuck on "${h.textContent.trim()}"`
      }
      return document.body?.textContent.trim() ? "rendered" : "blank"
    }, BOUNDARY_TITLES)
    .catch(() => "loading")
}

/**
 * The fresh install: the widget on a page of its own, as a person has just
 * added it (no access, no mapping, no options, nothing linked; see
 * createDocument). Driven through Grist's creator panel as a person does:
 *   1. the access the widget asks for, accepted in the panel;
 *   2. with a required column unmapped, Grist's "Some required columns
 *      aren't mapped" over the widget, and the SDK's mapping screen in it;
 *   3. each required column mapped in the panel's pickers: the widget renders;
 *   4. Grist's "Open configuration", there when the widget exports Settings
 *      (or declares hasCustomOptions), clicked: the SDK's Settings view opens.
 * Returns the lines to print, and the first failure.
 */
async function freshInstall({ context, gristUrl, api, wsId, name, options, settings, demo, origin, outDir, timeout, strictConsole }) {
  const lines = []
  const doc = await createDocument(api, wsId, `${name} fresh`, options, `${origin}/${name}/dev/`, demo, { fresh: true })
  const page = await context.newPage()
  const uncaught = []
  const consoleErrors = []
  const consoleReads = []
  page.on("pageerror", (e) => uncaught.push(String(e).slice(0, 300)))
  page.on("console", (m) => {
    if (m.type() === "error" && ((m.location().url ?? "").startsWith(origin) || m.text().startsWith("[csp-violation]"))) {
      consoleReads.push(consoleText(m).then((t) => consoleErrors.push(t)))
    }
  })
  const fail = (failure) => ({ lines, failure })
  // What the pass was doing, for a failure's message.
  let step = "the document"
  try {
    await page.goto(`${gristUrl}/doc/${doc.docId}/p/${doc.viewId}`)
    // The panel is there, open or collapsed (then 0 px wide: attached, not visible).
    step = "the document's page"
    await page.locator(".test-right-panel").waitFor({ state: "attached", timeout: timeout * 1000 })
    await dismissGristPopups(page)
    step = "the creator panel"

    // The creator panel, on the widget's own settings.
    const panel = page.locator(".test-right-panel")
    const box = await panel.boundingBox()
    if (!box || box.width < 100) await page.locator(".test-right-opener").click()
    await page.locator(".test-right-panel[data-fully-expanded]").waitFor({ timeout: 5000 }).catch(() => {})
    await dismissGristPopups(page)
    await page.locator(".test-right-tab-pagewidget").click()
    await page.locator(".test-config-widget").first().click()

    // 1. The access it asks for.
    step = "the access request"
    const asks = (options.requiredAccess ?? "read table") !== "none"
    if (asks) {
      const accept = page.locator(".test-config-widget-access-accept")
      try {
        await accept.waitFor({ timeout: timeout * 1000 })
      } catch {
        return fail(`Grist didn't ask for the widget's access (${options.requiredAccess ?? "read table"})`)
      }
      await accept.click()
      lines.push(`fresh install: access "${options.requiredAccess ?? "read table"}" accepted in the panel`)
    }

    // 2. The mapping screen, while a required column is unmapped.
    const declared = (options.columns ?? []).map((c) => (typeof c === "string" ? { name: c } : c))
    const required = declared.filter((c) => !c.optional)
    if (required.length) {
      const overlay = page.locator(".test-custom-widget-not-mapped")
      const shown = await overlay.waitFor({ state: "visible", timeout: timeout * 1000 }).then(() => true, () => false)
      let screen = "no widget frame"
      const until = Date.now() + timeout * 1000
      while (Date.now() < until) {
        screen = await frameScreen(page, origin)
        if (screen === 'stuck on "Map your columns"') break
        await page.waitForTimeout(500)
      }
      lines.push(`fresh install, unmapped: ${shown ? "Grist says required columns aren't mapped" : "no notice from Grist"}; the widget's frame ${screen === 'stuck on "Map your columns"' ? "shows the mapping screen" : `is ${screen}`}`)
      if (!shown) return fail("Grist doesn't say the widget's required columns aren't mapped")
      if (screen !== 'stuck on "Map your columns"') return fail(`the widget doesn't show the SDK's mapping screen while unmapped (${screen})`)
    }

    // 3. Each required column mapped in the panel's pickers.
    step = "the column pickers"
    for (const c of required) {
      const cols = [doc.mapping[c.name] ?? []].flat()
      if (!cols.length) return fail(`no column of the document to map ${c.name} to`)
      for (const col of cols) {
        await dismissGristPopups(page)
        if (c.allowMultiple) await page.locator(testIdSelector(`config-widget-add-column-for-${c.name}`)).click()
        else await page.locator(`${testIdSelector(`config-widget-mapping-for-${c.name}`)} .test-select-open`).click()
        const escaped = col.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        const item = page.locator(".grist-floating-menu li").filter({ hasText: new RegExp(`^\\s*${escaped}\\s*$`) }).first()
        try {
          await item.click({ timeout: 5000 })
        } catch {
          const offered = await page.locator(".grist-floating-menu li").allInnerTexts().catch(() => [])
          return fail(`the panel's picker for ${c.name} doesn't offer ${col} (it offers: ${offered.join(", ") || "nothing"})`)
        }
        await page.waitForTimeout(300)
      }
    }
    if (required.length) lines.push(`fresh install: ${required.map((c) => `${c.name} → ${[doc.mapping[c.name]].flat().join(", ")}`).join("; ")} mapped in the panel`)
    // From here on the widget is installed: what it logs counts.
    await Promise.all(consoleReads)
    consoleErrors.length = 0
    const { state, frame } = await waitRendered(page, origin, timeout)
    lines.push(`fresh install, mapped: ${state}`)
    if (state !== "rendered" || !frame) return fail(`once mapped in the panel: ${state}`)
    await page.waitForTimeout(1500)
    await page.screenshot({ path: path.join(outDir, `${name}-fresh.png`) })

    // 4. Grist's "Open configuration".
    step = '"Open configuration"'
    const expected = options.hasCustomOptions ?? settings === true
    const open = page.locator(".test-config-widget-open-configuration")
    const offered = await open.waitFor({ timeout: expected ? 5000 : 1000 }).then(() => true, () => false)
    if (!offered) {
      lines.push(`fresh install: no "Open configuration"${settings === null ? " (whether it exports Settings is unknown: its entry point doesn't load in Node)" : ""}`)
      if (expected) return fail(`Grist shows no "Open configuration" for a widget that ${settings ? "exports Settings" : "declares hasCustomOptions"}`)
    } else {
      await dismissGristPopups(page)
      await open.click()
      const viewOpen = await frame
        .locator('[role="dialog"][aria-modal="true"] h2')
        .first()
        .waitFor({ timeout: timeout * 1000 })
        .then(() => true, () => false)
      if (viewOpen) await page.screenshot({ path: path.join(outDir, `${name}-fresh-settings.png`) })
      lines.push(`fresh install: "Open configuration" clicked: ${viewOpen ? "the Settings view opens" : "no Settings view"}`)
      // A widget with hasCustomOptions and no Settings shows its own configuration: reported.
      if (!viewOpen && settings !== false) return fail(`"Open configuration" clicked, and the SDK's Settings view doesn't open`)
    }
    if (uncaught.length) return fail(`uncaught: ${uncaught[0]}`)
    await Promise.all(consoleReads)
    if (strictConsole && consoleErrors.length) return fail(`console error: ${consoleErrors[0]}`)
    return { lines, failure: null }
  } catch (e) {
    // Where it stopped: the page's text, and a screenshot.
    await page.screenshot({ path: path.join(outDir, `${name}-fresh-failed.png`) }).catch(() => {})
    const seen = await page
      .evaluate(() => document.body?.innerText.replace(/\s+/g, " ").trim().slice(0, 240))
      .catch(() => "unreadable")
    return fail(`at ${step}: ${String(e?.message ?? e).split("\n")[0].slice(0, 200)} (the page shows: ${seen || "nothing"})`)
  } finally {
    await page.close()
  }
}

/**
 * The widget's last released build (see releasedBuild) on a document made as this
 * build's, both screenshotted in each theme in a context of their own, with
 * the clock fixed at COMPARISON_CLOCK, and compared.
 */
async function compareWithRelease({ browser, gristUrl, api, wsId, name, options, demo, baseline, current, themes, outDir, timeout }) {
  const released = releasedBuild(baseline, name)
  if (!released) return { note: "no released version to compare with" }
  const server = await serve(released.dir)
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } })
  try {
    await context.clock.setFixedTime(COMPARISON_CLOCK)
    await servePluginApi(context, gristUrl)
    await context.request.get(`${gristUrl}/login`)
    const origin = `http://127.0.0.1:${server.address().port}`
    const { docId, viewId } = await createDocument(api, wsId, `${name} ${released.version}`, options, `${origin}/${name}/dev/`, demo)
    const builds = { current, released: { origin, doc: `${gristUrl}/doc/${docId}/p/${viewId}` } }
    const out = { version: released.version, themes: [] }
    for (const theme of themes) {
      const suffix = theme === "dark" ? "-dark" : ""
      const shots = {}
      for (const [which, build] of Object.entries(builds)) {
        const page = await context.newPage()
        try {
          await page.emulateMedia({ colorScheme: theme })
          await page.goto(build.doc)
          const { state } = await waitRendered(page, build.origin, timeout)
          if (state !== "rendered") {
            shots.note ??=
              which === "released"
                ? `the released version: ${state} (on this build's document: its columns or demo data may have changed)`
                : `this build: ${state}`
            continue
          }
          await page.waitForTimeout(1500)
          const file = path.join(outDir, `${name}${suffix}-${which}.png`)
          if (await frameShot(page, build.origin, file)) shots[which] = file
          else shots.note ??= `${which === "released" ? "the released version's" : "this build's"} frame couldn't be captured`
        } finally {
          await page.close()
        }
      }
      if (shots.current && shots.released) {
        out.themes.push({ theme, ...(await compareShots(browser, shots.released, shots.current, path.join(outDir, `${name}${suffix}-diff.png`))) })
      } else {
        out.themes.push({ theme, note: shots.note ?? "not captured" })
      }
    }
    return out
  } finally {
    await context.close()
    server.close()
  }
}

/** A share as a percentage, with two significant digits below 1%: a few pixels never read as 0%. */
const percent = (share) => `${share * 100 >= 1 ? (share * 100).toFixed(1) : (share * 100).toPrecision(2)}%`

/** Text for a cell of a Markdown table: a pipe or a backslash escaped, no line break to break the row. */
export const tableCell = (text) => String(text).replace(/[\\|]/g, "\\$&").replace(/\s*\n\s*/g, " ")

/** One line on a comparison with the last release, for the log and the job summary. */
export function visualLine(visual) {
  if (!visual) return null
  if (visual.note) return visual.note
  const parts = visual.themes.map((t) =>
    t.note
      ? `${t.theme}: ${t.note}`
      : t.resized
        ? `${t.theme}: resized ${t.resized}`
        : `${t.theme}: ${t.changed === 0 ? "unchanged" : `${t.pixels ?? "some"} pixels changed (${percent(t.changed)})`}`,
  )
  return `against ${visual.version}: ${parts.join(", ")}`
}

// ---------------------------------------------------------------------------

export const CHECK_USAGE =
  "Usage: create-grist-widget check [<widget dir>...] [--build] [--axe] [--themes] [--strict-console] [--standard] [--baseline <dir>] [--browser chromium|firefox] [--out <dir>] [--grist-url <url>] [--keep] [--timeout <s>]\n(no widget dir: the current directory)"

/** The command: checks each widget, prints the results, and returns the exit code. */
export async function runCheck(argv, { usage = CHECK_USAGE } = {}) {
  let args
  try {
    args = parseArgs(argv)
  } catch (e) {
    console.error(String(e?.message ?? e))
    return 2
  }
  if (args.baseline && !existsSync(args.baseline)) {
    console.error(`--baseline: ${args.baseline} doesn't exist (a checkout of widgets-dist or gh-pages, or a released build)`)
    return 2
  }
  if (!args.dirs.length) {
    if (!existsSync(path.join(process.cwd(), "package.json"))) {
      console.error(usage)
      return 2
    }
    args.dirs.push(process.cwd())
  }
  let browserType
  try {
    // Playwright is CommonJS: imported by its path, its exports are under `default`.
    const playwright = await import(pathToFileURL(resolvePeer("playwright")).href)
    browserType = playwright[args.browser] ?? playwright.default?.[args.browser]
    if (!browserType) throw new Error(`check: the playwright found has no ${args.browser}`)
  } catch (e) {
    console.error(String(e?.message ?? e))
    return 2
  }
  // Each widget's build, before anything starts: a missing one is a usage error.
  if (!args.build) {
    const unbuilt = args.dirs.filter((d) => !existsSync(path.join(d, "dist", "index.html")))
    if (unbuilt.length) {
      console.error(`No build in ${unbuilt.map((d) => path.join(d, "dist")).join(", ")}: build it (pnpm build), or pass --build`)
      return 2
    }
  }
  // The browser first: if it can't start, no Grist is left running.
  const browser = await browserType.launch(
    args.browser === "firefox"
      ? // Headless Firefox refuses WebGL without a GPU: a map would fail on the runner and not for its users.
        // CHECK_HEADED=1 opens it headed, for a virtual display (xvfb-run) where headless has no WebGL2.
        { headless: process.env.CHECK_HEADED !== "1", firefoxUserPrefs: { "webgl.force-enabled": true, "webgl.disable-fail-if-major-performance-caveat": true } }
      : process.env.CHROMIUM_PATH
        ? { executablePath: process.env.CHROMIUM_PATH }
        : {},
  )
  let gristUrl
  try {
    gristUrl = args.gristUrl ?? (await startGrist({ container: CONTAINER, port: GRIST_PORT, email: EMAIL }))
  } catch (e) {
    await browser.close()
    throw e
  }
  const results = []
  try {
    const api = gristApi(gristUrl, await apiKey(gristUrl))
    const [ws] = await api("GET", "/api/orgs/current/workspaces")
    for (const widgetDir of args.dirs) {
      try {
        results.push(
          await checkWidget({
            browser,
            gristUrl,
            api,
            wsId: ws.id,
            widgetDir,
            outDir: path.resolve(args.out),
            timeout: args.timeout,
            build: args.build,
            axe: args.axe,
            themes: args.themes,
            strictConsole: args.strictConsole,
            standard: args.standard,
            baseline: args.baseline,
          })
        )
      } catch (e) {
        results.push({ widget: path.basename(widgetDir), ok: false, reason: String(e?.message ?? e) })
      }
    }
  } finally {
    await browser.close()
    if (!args.gristUrl && !args.keep) stopGrist(CONTAINER)
  }

  for (const r of results) {
    console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.widget}${r.ok ? "" : `: ${r.reason}`}`)
    if (r.optionsFrom) console.log(`      Declaration from ${r.optionsFrom}`)
    for (const c of r.console ?? []) console.log(`      console error: ${c}`)
    for (const v of r.a11y ?? []) console.log(`      axe: ${v}`)
    for (const v of r.standard ?? []) console.log(`      ${v}`)
    if (r.screenshot) console.log(`      screenshot: ${r.screenshot}`)
    if (r.darkScreenshot) {
      console.log(`      dark screenshot: ${r.darkScreenshot}${r.darkApplied ? "" : " (Grist did not switch to its dark theme)"}`)
    }
    if (r.visual) console.log(`      visual: ${visualLine(r.visual)}`)
    if (args.keep && r.doc) console.log(`      document: ${r.doc}`)
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    const { appendFileSync } = await import("node:fs")
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `### Real Grist (${GRIST_IMAGE}${args.browser === "chromium" ? "" : `, ${args.browser}`})\n\n| Widget | Result |\n| --- | --- |\n` +
        results.map((r) => `| ${r.widget} | ${r.ok ? "renders" : `**fails:** ${tableCell(r.reason)}`} |`).join("\n") +
        "\n" +
        (args.baseline
          ? "\n### Compared with the last release (reported, not failed on)\n\n| Widget | Pixels |\n| --- | --- |\n" +
            results.map((r) => `| ${r.widget} | ${tableCell(visualLine(r.visual) ?? `not compared: ${r.reason || "no result"}`)} |`).join("\n") +
            "\n\nThe screenshots artifact has each `-diff.png`: the changed pixels in red.\n"
          : "")
    )
  }
  return results.every((r) => r.ok) ? 0 : 1
}
