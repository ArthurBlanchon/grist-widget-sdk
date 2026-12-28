// node site.mjs: what a publication serves of the widgets at this commit (build.mjs, dist.mjs, redirects.mjs, headers.mjs, catalog.mjs), and the same files under a next number
import fs from "node:fs"; import path from "node:path"; import { createHash } from "node:crypto"; import { execFileSync } from "node:child_process"
const R = `${import.meta.dirname}/../..`, H = import.meta.dirname, sha = execFileSync("git", ["-C", R, "rev-parse", "HEAD"], { encoding: "utf8" }).trim(), out = `${H}/sites/${sha.slice(0, 8)}`
const { buildWidgets } = await import(R + "/scripts/widgets/build.mjs"), { declaredVersions, versionsList } = await import(R + "/scripts/widgets/dist.mjs"), { gristWidgetList, readWidgets } = await import(R + "/scripts/widgets/catalog.mjs"), { siteHeaders } = await import(R + "/scripts/site/headers.mjs"), { oldAddressPage } = await import(R + "/scripts/site/redirects.mjs")
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true }); process.chdir(R)
await buildWidgets({ outDir: out }); const versions = declaredVersions(R + "/widgets"), ORIGIN = "http://127.0.0.1:8632"
for (const [slug, version] of Object.entries(versions)) { fs.writeFileSync(`${out}/${slug}/versions.json`, versionsList({ version, released: "2026-12-27T00:00:00.000Z" }))
  // The next version: the same files, another number
  const next = version.replace(/\d+$/, (n) => Number(n) + 1), to = `${out}/${slug}/next`; fs.cpSync(`${out}/${slug}/v0`, to, { recursive: true }); const re = (s) => s.replaceAll(`data-version="${version}"`, `data-version="${next}"`), page = `${to}/index.html`; fs.writeFileSync(page, re(fs.readFileSync(page, "utf8")))
  if (fs.existsSync(`${to}/saved.json`)) { const s = JSON.parse(fs.readFileSync(`${to}/saved.json`, "utf8")), html = re(s.html); if (html === s.html) throw new Error("no number in " + slug); fs.writeFileSync(`${to}/saved.json`, JSON.stringify({ version: next, sha256: createHash("sha256").update(html).digest("hex"), html })) }
  fs.writeFileSync(`${out}/${slug}/next.json`, versionsList({ version: next, released: "2027-01-10T00:00:00.000Z" })) }
fs.writeFileSync(`${out}/grist-widgets.json`, JSON.stringify(gristWidgetList(readWidgets(), ORIGIN))); fs.writeFileSync(`${out}/_headers`, siteHeaders()); fs.writeFileSync(`${out}/old-address.html`, oldAddressPage())
fs.writeFileSync(`${H}/site.json`, JSON.stringify({ sha, dir: out, versions })); console.log(sha, JSON.stringify(versions))
