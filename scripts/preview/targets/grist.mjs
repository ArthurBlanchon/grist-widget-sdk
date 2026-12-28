// pnpm preview <widget> --target grist [--doc <the document's URL>] [--once]
//
// GRIST_PREVIEW_DOC: the document's URL, for an environment that has one.
//
// The widget in a real Grist document (1.7.22 at least): each build is
// written in the document, wherever the widget already is on a page, and
// every tab that has the document open shows it. Its mapping, settings and
// access stay. For a widget a document can hold (`saved:` in its SPEC.md),
// and a document made for this: its history is cut to the last ten
// actions, as each build adds about 0.7 MB to it.
//
// GRIST_API_KEY: the key of an owner of the document. Without one, the
// requests go with none, for an environment whose proxy adds it.

import { execFile } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { parseArgs } from "node:util"

import { savedWhen } from "../../../packages/create-grist-widget/src/saved.mjs"
import { previewSite, ROOT, widgetDir } from "../preview.mjs"

export async function run(argv) {
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: { doc: { type: "string" }, once: { type: "boolean", default: false } } })
  const slug = positionals[0]
  if (!savedWhen(widgetDir(slug))) stop(`${slug} opens at its address only (no \`saved:\` in its SPEC.md): preview it with another target`)
  // https://host/doc/<id>, https://host/<id>/<name>/p/2, with /o/<team> before it or not.
  const doc = values.doc || process.env.GRIST_PREVIEW_DOC || stop("give the document's URL, with --doc or in GRIST_PREVIEW_DOC")
  const { origin, pathname } = new URL(doc)
  const [, id] = /^(?:\/o\/[^/]+)?(?:\/doc)?\/([^/]+)/.exec(pathname) ?? stop(`${doc} is no document's URL`)
  const out = join(ROOT, ".preview", `${slug}-in-grist`)
  const body = join(out, "request.json")

  // curl goes through the proxy where there is one, which Node's fetch doesn't. The key is given on its input: a command can be read by others.
  const api = (path, content) =>
    new Promise((done, failed) => {
      if (content) writeFileSync(body, JSON.stringify(content))
      const args = ["-sS", "--max-time", "60", "-K", "-", "-w", "\n%{http_code}", ...(content ? ["-H", "Content-Type: application/json", "--data-binary", `@${body}`] : []), `${origin}/api/docs/${id}/${path}`]
      const curl = execFile("curl", args, { maxBuffer: 64 << 20 }, (error, answer, said) => {
        const [, text, code] = /^([^]*)\n(\d+)$/.exec(answer) ?? []
        if (error || !/^2/.test(code)) return failed(new Error(error ? said.trim() : `Grist answered ${code}: ${text.slice(0, 300)}`))
        try {
          done(JSON.parse(text))
        } catch {
          failed(new Error(`${origin} answered with a page, not as Grist's API does: is the key right?`))
        }
      })
      curl.stdin.end(process.env.GRIST_API_KEY ? `header = "Authorization: Bearer ${process.env.GRIST_API_KEY}"\n` : "")
    })

  /** The widget's places in the document, at its address or held already (as the SDK saves it, not a page someone wrote), without the pages held, which are heavy. */
  const places = async () => {
    const sections = "select id, parentId, parentKey, json_remove(options, '$.html') as options from _grist_Views_section where json_valid(options) and (parentKey = 'custom' or (parentKey = 'creator' and instr(options, 'data-saved=')))"
    const { records } = await api(`sql?q=${encodeURIComponent(sections)}`)
    return records.flatMap(({ fields: { id, parentId, parentKey, options } }) => {
      const view = JSON.parse(JSON.parse(options).customView || "{}")
      const address = view.url || view.widgetDef?.url
      // Its address, on whichever site: …/gantt/v0/.
      const [folder] = new RegExp(`^https?://[^?#]*/${slug}/(v?\\d[^/?#]*|latest|dev)(?=[/?#]|$)`).exec(address) ?? []
      return folder ? [{ id, page: `${doc.replace(/(\/p\/[^/?#]*)?\/?([?#].*)?$/, "")}/p/${parentId}`, held: parentKey === "creator", address: `${folder}/`, options: JSON.parse(options) }] : []
    })
  }

  const write = async (html) => {
    const started = Date.now()
    const found = await places()
    if (!found.length) throw new Error(`no ${slug} in this document: add the widget to a page first, from its address`)
    const opened = found.filter(({ held }) => !held).length
    if (opened) console.log(`${opened} of the document's ${found.length} ${slug} opened its address: the document now holds the widget instead. "About this widget", in its settings, goes back.`)
    // One request each: Grist takes 1 MB at most.
    for (const { id, address, options } of found) {
      // Filled in as the SDK's save does, but an hour ago, or the widget says at each build that it was just saved.
      const page = html.replace("https://site.invalid", new URL(address).origin).replace('data-saved=""', () => `data-saved="${address} ${started - 3_600_000}"`)
      await api("apply", [["UpdateRecord", "_grist_Views_section", id, { parentKey: "creator", options: JSON.stringify({ ...options, html: page }) }]])
    }
    console.log(`written in ${((Date.now() - started) / 1000).toFixed(1)} s, ${Math.round(html.length / 1024)} KB: ${[...new Set(found.map(({ page }) => page))].join(", ")}`)
    await api("states/remove", { keep: 10 })
  }

  // One write at a time, the latest build last; a refusal is said, and the next build tried.
  let wanted = null
  let running = false
  const onBuild = async () => {
    wanted = JSON.parse(readFileSync(join(out, "widget/saved.json"), "utf8")).html
    if (running) return
    running = true
    while (wanted) {
      const html = wanted
      wanted = null
      await write(html).catch((error) => {
        console.error(error.message)
        if (values.once) process.exitCode = 1
      })
    }
    running = false
  }
  // An older Grist shows a table in the place of a page it holds: `locked` came with 1.7.22 (the SDK's canHold).
  await api("sql?q=select%20locked%20from%20_grist_Tables%20limit%201").catch((error) => stop(/no such column/.test(error.message) ? "this needs Grist 1.7.22 or later" : error.message))
  console.log("Each build cuts the document's history to its last ten actions, for good.")
  await previewSite(slug, { out, demo: false, watch: !values.once, reload: false, onBuild })
  if (!values.once) console.log(`${slug}: rebuilt on each save; Ctrl-C stops`)
}

function stop(why) {
  console.error(`pnpm preview --target grist: ${why}`)
  process.exit(2)
}
