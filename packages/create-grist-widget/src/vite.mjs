/**
 * The Vite (and Vitest) configuration of a widget: React and Tailwind, the
 * widget's Content Security Policy (csp.mjs), Grist's plugin API shipped
 * with the build (plugin-api.mjs), the licences of what the build ships, and
 * the page a document can hold (saved.mjs).
 * A widget made from the template imports it as create-grist-widget/vite;
 * the catalog's widgets build with it too (widgets/_shared/vite.ts adds what
 * only they share), so a build setting changes once, for both.
 *
 * Plain JavaScript, with its types in vite.d.mts: a widget's Vite
 * configuration loads it from node_modules, where no TypeScript is compiled.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"

import { parseCspExtra, PLUGIN_API_URL, specCsp, widgetCsp } from "./csp.mjs"
import { PLUGIN_API_FILE, shippedPluginApi } from "./plugin-api.mjs"
import { savedPlugin, savedWhen, specAccess } from "./saved.mjs"

/**
 * A package's licence, as its package.json states it (SPDX). A package that
 * states none (khroma) is read from its licence file, MIT or ISC by their
 * text; anything else is "Unknown", which the check refuses.
 */
function licenceOf(pkg, dir) {
  if (typeof pkg.license === "string") return pkg.license
  if (pkg.license && typeof pkg.license === "object" && "type" in pkg.license) return String(pkg.license.type)
  if (Array.isArray(pkg.licenses)) {
    return pkg.licenses.map((l) => l.type ?? "Unknown").join(" OR ")
  }
  for (const file of ["LICENSE", "license", "LICENSE.md", "license.md", "LICENSE.txt"]) {
    if (!existsSync(path.join(dir, file))) continue
    const text = readFileSync(path.join(dir, file), "utf8")
    if (/Permission is hereby granted, free of charge/.test(text)) return "MIT"
    if (/Permission to use, copy, modify, and\/or distribute this software for any/.test(text)) return "ISC"
  }
  return "Unknown"
}

/** The folder of package `name` as Node would find it from `fromDir`, or null. */
function packageDir(name, fromDir) {
  for (let dir = fromDir; ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, "node_modules", name)
    if (existsSync(path.join(candidate, "package.json"))) return candidate
    if (path.dirname(dir) === dir) return null
  }
}

/** A package's name from a bare specifier ("@scope/pkg/file.css" → "@scope/pkg"), or null for a path. */
function packageName(specifier) {
  if (/^[./]|^[a-z]+:/i.test(specifier)) return null
  const parts = specifier.split("/")
  return specifier.startsWith("@") ? `${parts[0]}/${parts[1]}` : parts[0]
}

/** The licence and notice files a package ships: their text, as its licence asks to keep with copies. */
function noticeText(dir) {
  const files = readdirSync(dir, { withFileTypes: true })
    .filter((f) => f.isFile() && /^(licen[cs]e|copying|notice)(\.|-|$)/i.test(f.name))
    .map((f) => f.name)
    .sort()
  return files.map((f) => readFileSync(path.join(dir, f), "utf8").trim()).join("\n\n")
}

/**
 * A third-party file the build adds itself, outside the module graph (the plugin API).
 * @typedef {{ name: string, version: string, license: string, notice: string }} ThirdParty
 */

/**
 * Two files, for every third-party package whose code the build ships:
 * - dist/licenses.json: name, version and licence (SPDX), which
 *   `check-widgets --sizes` checks against the allow list (ADR 0015);
 * - dist/THIRD-PARTY-NOTICES.txt: the same, with each package's licence and
 *   NOTICE files, the copyright notices its licence asks to keep with copies.
 *
 * Shipped means what the output holds: the modules the chunks render, the
 * assets' source files (a font), and the packages the widget's CSS
 * `@import`s (Tailwind, tw-animate-css, shadcn's CSS), which Tailwind
 * inlines. A build tool's licence is not the widget's. grist-widget-sdk is
 * always listed, from npm or from this workspace: its NOTICE says whose
 * code it adapts. Not listed: the workspace's other packages (MIT, this
 * repository's), and code a package vendors in its own files, which is
 * that package's to declare.
 */
/** @param {() => ThirdParty[]} [added] */
export function licencesPlugin(added = () => []) {
  let root = ""
  return {
    name: "grist-widgets:licences",
    apply: "build",
    configResolved(config) {
      root = config.root
    },
    generateBundle(_options, bundle) {
      const sdk = packageDir("grist-widget-sdk", root)
      const dirs = new Set(sdk ? [sdk] : [])
      const addFile = (id) => {
        const file = id.replace(/\\/g, "/").replace(/\?.*$/, "")
        const at = file.lastIndexOf("/node_modules/")
        if (at === -1) return
        const name = packageName(file.slice(at + "/node_modules/".length))
        if (name) dirs.add(path.join(file.slice(0, at), "node_modules", name))
      }
      for (const output of Object.values(bundle)) {
        if (output.type === "chunk") {
          for (const [id, info] of Object.entries(output.modules)) if (info.renderedLength > 0) addFile(id)
        } else {
          for (const file of output.originalFileNames ?? []) addFile(path.resolve(file))
        }
      }
      // The packages the widget's own CSS imports: Tailwind inlines them.
      for (const id of this.getModuleIds()) {
        const file = id.replace(/\?.*$/, "")
        if (!file.endsWith(".css") || file.includes("/node_modules/") || !existsSync(file)) continue
        for (const m of readFileSync(file, "utf8").matchAll(/@import\s+(?:url\()?["']([^"']+)["']/g)) {
          const name = packageName(m[1])
          const dir = name && packageDir(name, path.dirname(file))
          if (dir) dirs.add(dir)
        }
      }
      const list = [...dirs]
        .filter((dir) => existsSync(path.join(dir, "package.json")))
        .map((dir) => {
          const pkg = JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8"))
          return { dir, name: String(pkg.name ?? path.basename(dir)), version: String(pkg.version ?? ""), license: licenceOf(pkg, dir) }
        })
        .sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version))
      const unique = list.filter((p, i) => i === 0 || p.name !== list[i - 1].name || p.version !== list[i - 1].version)
      unique.push(...added())
      unique.sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version))
      this.emitFile({
        type: "asset",
        fileName: "licenses.json",
        source: `${JSON.stringify(unique.map(({ name, version, license }) => ({ name, version, license })), null, 2)}\n`,
      })
      const notices = unique.map(({ dir, name, version, license, notice }) => {
        const text = dir ? noticeText(dir) : (notice ?? "")
        return `${name}@${version} (${license})\n\n${text || `No licence file in the package; its package.json says ${license}.`}`
      })
      this.emitFile({
        type: "asset",
        fileName: "THIRD-PARTY-NOTICES.txt",
        source: `Third-party software in this widget, with the licence and notice files each ships.\n\n${notices.join(`\n\n${"-".repeat(72)}\n\n`)}\n`,
      })
    },
  }
}

/**
 * The widget's Content Security Policy, as a <meta> at the top of its built
 * page (csp.mjs): the strict base, with what its SPEC.md's `csp:`
 * front matter adds. Builds only: the dev server injects inline scripts.
 */
/** @param {string} widgetDir */
export function cspPlugin(widgetDir) {
  return {
    name: "grist-widgets:csp",
    apply: "build",
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        const spec = path.join(widgetDir, "SPEC.md")
        const { extra, problems } = parseCspExtra(existsSync(spec) ? specCsp(readFileSync(spec, "utf8")) : "")
        if (problems.length) throw new Error(`${spec}: ${problems.join("; ")}`)
        const meta = `<meta http-equiv="Content-Security-Policy" content="${widgetCsp(extra).replace(/"/g, "&quot;")}" />`
        // Right after <meta charset>, which must stay early; before every script.
        const charset = /<meta charset="[^"]*"\s*\/?>/i
        if (!charset.test(html)) throw new Error(`${widgetDir}/index.html: no <meta charset> to put the policy after`)
        return html.replace(charset, (m) => `${m}\n    ${meta}`)
      },
    },
  }
}

/**
 * Grist's plugin API, shipped with the widget (plugin-api.mjs): the
 * build writes the pinned file, minified, next to the page, as
 * PLUGIN_API_FILE, and points the page's docs.getgrist.com script at it.
 * The source page keeps docs.getgrist.com's for `pnpm dev`; a build without
 * that tag fails.
 */
/** @param {string} widgetDir */
export function pluginApiPlugin(widgetDir) {
  let shipped = null
  return {
    name: "grist-widgets:plugin-api",
    apply: "build",
    async buildStart() {
      shipped = await shippedPluginApi()
    },
    transformIndexHtml: {
      // After Vite's own pass, which leaves an outside script as it is.
      order: "post",
      handler(html) {
        const tag = `<script src="${PLUGIN_API_URL}"></script>`
        if (!html.includes(tag)) throw new Error(`${widgetDir}/index.html: no ${tag} to replace with ${PLUGIN_API_FILE}`)
        return html.replace(tag, `<script src="./${PLUGIN_API_FILE}"></script>`)
      },
    },
    generateBundle() {
      if (!shipped) throw new Error("the plugin API wasn't loaded")
      this.emitFile({ type: "asset", fileName: PLUGIN_API_FILE, source: shipped.bytes })
    },
    thirdParty: () => (shipped ? [{ name: shipped.name, version: shipped.version, license: shipped.license, notice: shipped.notice }] : []),
  }
}

/**
 * shadcn's components, `@/components/ui/<name>`: the widget's own file, or
 * the kit's (grist-widget-sdk/kit/ui/<name>) for one it hasn't added. So a
 * page written on the kit builds here unchanged, and `shadcn add` is only for
 * a component to change, or one the kit doesn't have.
 */
/** @param {string} widgetDir */
export function kitComponentsPlugin(widgetDir) {
  const own = `${path.join(widgetDir, "src/components/ui").replace(/\\/g, "/")}/`
  return {
    name: "grist-widgets:kit-components",
    enforce: "pre",
    async resolveId(id, importer) {
      // "@" is the widget's src/ by now: Vite's aliases come first.
      const file = id.replace(/\\/g, "/")
      const name = file.startsWith(own) ? file.slice(own.length) : ""
      if (!/^[\w-]+$/.test(name)) return null
      const mine = await this.resolve(id, importer, { skipSelf: true })
      if (mine) return mine
      const kit = await this.resolve(`grist-widget-sdk/kit/ui/${name}`, importer).catch(() => null)
      if (!kit) throw new Error(`@/components/ui/${name} is neither in src/components/ui/ nor in grist-widget-sdk/kit: add it with \`pnpm exec shadcn add ${name}\`.`)
      return kit
    },
  }
}

/** @param {string} widgetDir */
export function widgetViteConfig(widgetDir) {
  const pluginApi = pluginApiPlugin(widgetDir)
  const pkg = JSON.parse(readFileSync(path.join(widgetDir, "package.json"), "utf8"))
  return {
    // Relative URLs: a released version works at any path, on both origins.
    base: "./",
    plugins: [kitComponentsPlugin(widgetDir), react(), tailwindcss(), pluginApi, licencesPlugin(pluginApi.thirdParty), cspPlugin(widgetDir), savedPlugin(widgetDir)],
    // The widget's folder name and version, for a "Report a problem" link.
    define: {
      __WIDGET_SLUG__: JSON.stringify(path.basename(widgetDir)),
      __WIDGET_VERSION__: JSON.stringify(pkg.version),
      // How it is saved in a document (saved.mjs), for grist-widget-sdk/app: "" drops that code from the build.
      __WIDGET_SAVED__: JSON.stringify(savedWhen(widgetDir)),
      // One that only reads can take the document's theme, not give it: its build drops that code.
      __WIDGET_ACCESS__: JSON.stringify(specAccess(widgetDir)),
      // The create-grist-widget version the widget's template files are from
      // (src/vite-env.d.ts declares it); null where there is none.
      __CREATE_GRIST_WIDGET_VERSION__: JSON.stringify(pkg.createGristWidgetVersion ?? null),
    },
    resolve: {
      alias: {
        "@": path.join(widgetDir, "src"),
      },
      // One React for the widget and the components it shares.
      dedupe: ["react", "react-dom"],
    },
    // It is for a hint to load files early, known to every browser since 2023: an older one loads the same files.
    build: { modulePreload: { polyfill: false } },
    test: {
      environment: "jsdom",
      root: widgetDir,
    },
  }
}
