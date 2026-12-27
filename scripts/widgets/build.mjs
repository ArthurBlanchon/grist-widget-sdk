#!/usr/bin/env node
// Every catalog widget in one build, so that they share their files: what
// release.mjs publishes.
//
//   node scripts/widgets/build.mjs [<out>]
//
//   <out>/a/                       the scripts, styles and fonts, each named by its content
//   <out>/<slug>/v0/index.html     a widget's page, which names the files it needs; v0 is its address for good, whatever the version (ADR 0038)
//   <out>/<slug>/v0/saved.json     the page a document can hold, made of the same files (create-grist-widget's src/saved.mjs)
//   <out>/<slug>/v0/licenses.json, THIRD-PARTY-NOTICES.txt    for the files this page needs
//   <out>/<slug>/v0/…              what the widget's public/ holds
//
// Without <out>, each widget's part goes in its own dist/, its page with the
// files of a/ it loads: what `pnpm e2e:grist` reads.
//
// What is a widget's own (its name, version, access and way to be saved) is
// written in its page, never in a script: a new version renames no file, so
// nobody downloads one again for it.
import { createHash } from "node:crypto"
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { parseCspExtra, specCsp } from "../../packages/create-grist-widget/src/csp.mjs"
import { PLUGIN_API_FILE, shippedPluginApi } from "../../packages/create-grist-widget/src/plugin-api.mjs"
import { savedPage, savedWhen, specAccess } from "../../packages/create-grist-widget/src/saved.mjs"
import { cspPlugin, licencesPlugin, pluginApiPlugin } from "../../packages/create-grist-widget/src/vite.mjs"
import { widgetViteConfig } from "../../widgets/_shared/vite.ts"
import { ADDRESS, declaredVersions } from "./dist.mjs"

const WIDGETS_DIR = fileURLToPath(new URL("../../widgets", import.meta.url))

const sha256 = (data, encoding) => createHash("sha256").update(data).digest(encoding)

/**
 * The shared files. A library or our own code goes in one that most pages load
 * when at least 4 widgets use it: with 2, the chart's saved page grew by 11 %
 * with code it doesn't run, instead of 4. Libraries are apart from our code,
 * whose every change would rename Mermaid's files otherwise. The theme is alone
 * for the same reason: a script's name follows that of the style sheet it
 * brings, and one class added to one widget changes the sheet of all.
 */
const GROUPS = [
  { name: "theme", test: /\/theme\.css$/, priority: 4 },
  { name: "libs", test: /\/node_modules\/(\.pnpm\/)?(react@|react-dom|react\/|scheduler|@base-ui|@floating-ui|clsx|tailwind-merge|class-variance|lucide|reselect|tabbable|use-sync)/, minShareCount: 4, priority: 3 },
  { name: "lib", test: /\/node_modules\//, entriesAware: true, priority: 2 },
  { name: "kit", test: /\/packages\/core\/dist\/|\/_shared\//, minShareCount: 4, priority: 1 },
]
/** A shared file's name without the list of what loads it, which Rolldown adds. */
const named = (extension) => ({ name = "", names }) => `a/${(names?.[0] ?? name).split("~")[0].replace(/\.\w+$/, "")}-[hash]${extension}`

/** Everything `first` leads to, itself included. */
function reach(first, next) {
  const seen = new Set([first])
  for (const at of seen) for (const to of next(at)) seen.add(to)
  return seen
}

/** Builds the widgets of `widgetsDir` in `outDir`, beside what is already there. Resolves with `{ slug: files }`, the files of a/ each page loads, at once or later. */
export async function buildWidgets({ outDir, widgetsDir = WIDGETS_DIR }) {
  const { build } = await import(createRequire(join(WIDGETS_DIR, "_shared/package.json")).resolve("vite"))
  const pluginApi = await shippedPluginApi()
  const apiFile = `a/${PLUGIN_API_FILE.replace(/\.js$/, "")}-${sha256(pluginApi.bytes, "hex").slice(0, 8)}.js`
  const pages = Object.entries(declaredVersions(widgetsDir)).map(([slug, version]) => {
    const dir = join(widgetsDir, slug)
    if (savedWhen(dir) && existsSync(join(dir, "public"))) throw new Error(`${dir}/SPEC.md: saved: a page in a document can't fetch what public/ holds`)
    return { slug, version, dir, folder: `${slug}/${ADDRESS}/`, id: join(dir, ADDRESS, "index.html").replace(/\\/g, "/") }
  })
  const { plugins, resolve: { alias, dedupe }, build: options } = widgetViteConfig(pages[0].dir)
  delete alias["@"] // A widget's own folder: the catalog's don't use it.

  const onPage = (name) => `document.documentElement.dataset.${name}`
  /** A widget's index.html, as its own build has it, with what the scripts read on it. */
  function source({ slug, version, dir }) {
    const html = readFileSync(join(dir, "index.html"), "utf8")
      .replace("<html ", `<html data-widget="${slug}" data-version="${version}" data-access="${specAccess(dir)}" data-saves="${savedWhen(dir)}" `)
      .replace('src="/src/', `src="/${slug}/src/`)
    return cspPlugin(dir).transformIndexHtml.handler(html)
  }

  const shared = {
    name: "catalog:widgets",
    resolveId: (id) => (pages.some((p) => p.id === id) ? id : null),
    load(id) {
      const page = pages.find((p) => p.id === id)
      return page ? source(page) : null
    },
    transformIndexHtml: {
      order: "post",
      handler: (html, { filename }) => pluginApiPlugin(filename).transformIndexHtml.handler(html).replace(`./${PLUGIN_API_FILE}`, `../../${apiFile}`),
    },
    generateBundle(options, bundle) {
      // An asset's sources are named from the widgets' folder, and licencesPlugin reads them from where the command runs.
      const part = (file) => (file.type === "chunk" ? file : { type: file.type, originalFileNames: file.originalFileNames.map((name) => resolve(widgetsDir, name)) })
      this.emitFile({ type: "asset", fileName: apiFile, source: pluginApi.bytes })
      for (const page of pages) {
        const entry = Object.values(bundle).find((f) => f.isEntry && f.facadeModuleId === page.id)
        page.files = [...reach(entry.fileName, (name) => {
          const { imports = [], dynamicImports = [], viteMetadata } = bundle[name]
          return [...imports, ...dynamicImports, ...(viteMetadata?.importedCss ?? []), ...(viteMetadata?.importedAssets ?? [])]
        })]
        const modules = reach(page.id, (id) => {
          const { importedIds = [], dynamicallyImportedIds = [] } = this.getModuleInfo(id) ?? {}
          return [...importedIds, ...dynamicallyImportedIds]
        })
        // The same two files as the widget's own build writes, for this page's part.
        const licences = licencesPlugin(() => [pluginApi])
        licences.configResolved({ root: page.dir })
        licences.generateBundle.call(
          { getModuleIds: () => modules, emitFile: (file) => this.emitFile({ ...file, fileName: page.folder + file.fileName }) },
          options,
          Object.fromEntries(page.files.map((name) => [name, part(bundle[name])]))
        )
      }
    },
    // Once everything is written, so a saved page holds the bytes the address serves.
    writeBundle(_options, bundle) {
      const text = (name) => String(bundle[name].type === "chunk" ? bundle[name].code : Buffer.from(bundle[name].source))
      for (const page of pages) {
        // Vite leaves out a script that only brings a style sheet, and one that only imports others: the page names those.
        page.files = page.files.filter((name) => bundle[name])
        const { version, dir, folder, files } = page
        if (existsSync(join(dir, "public"))) cpSync(join(dir, "public"), join(outDir, folder), { recursive: true })
        if (!savedWhen(dir)) continue
        const own = {
          ...Object.fromEntries(files.map((name) => [name, text(name)])),
          "index.html": text(`${folder}index.html`).replaceAll("../../a/", "./a/").replace(`./${apiFile}`, `./${PLUGIN_API_FILE}`),
          [PLUGIN_API_FILE]: text(apiFile),
          "THIRD-PARTY-NOTICES.txt": text(`${folder}THIRD-PARTY-NOTICES.txt`),
        }
        const html = savedPage(own, parseCspExtra(specCsp(readFileSync(join(dir, "SPEC.md"), "utf8"))).extra)
        writeFileSync(join(outDir, folder, "saved.json"), JSON.stringify({ version, sha256: sha256(html, "hex"), html }))
      }
    },
  }

  await build({
    configFile: false,
    root: widgetsDir,
    base: "./",
    logLevel: "warn",
    plugins: [...plugins.flat(Infinity).filter((p) => p && !p.name.startsWith("grist-widgets:")), shared],
    define: {
      __WIDGET_SLUG__: onPage("widget"),
      __WIDGET_VERSION__: onPage("version"),
      __WIDGET_ACCESS__: onPage("access"),
      __WIDGET_SAVED__: onPage("saves"),
      __CREATE_GRIST_WIDGET_VERSION__: "null",
    },
    resolve: { alias, dedupe },
    build: {
      ...options,
      outDir,
      emptyOutDir: false,
      rollupOptions: {
        input: Object.fromEntries(pages.map((p) => [p.slug, p.id])),
        output: { codeSplitting: { groups: GROUPS }, entryFileNames: named(".js"), chunkFileNames: named(".js"), assetFileNames: named("[extname]") },
      },
    },
  })
  return Object.fromEntries(pages.map(({ slug, files }) => [slug, [...files, apiFile].sort()]))
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = process.argv[2] ? resolve(process.argv[2]) : mkdtempSync(join(tmpdir(), "grist-widgets-"))
  const widgets = await buildWidgets({ outDir: out })
  console.log(`${Object.keys(widgets).length} widgets, ${new Set(Object.values(widgets).flat()).size} files between them`)
  if (!process.argv[2]) {
    for (const [slug, files] of Object.entries(widgets)) {
      const dist = join(WIDGETS_DIR, slug, "dist")
      rmSync(dist, { recursive: true, force: true })
      cpSync(join(out, slug, ADDRESS), dist, { recursive: true })
      for (const file of files) cpSync(join(out, file), join(dist, file))
    }
    rmSync(out, { recursive: true })
  }
}
