import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { createRequire } from "node:module"

import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import type { Plugin } from "vite"
import type { ViteUserConfig } from "vitest/config"

import { PLUGIN_API_FILE, pinnedPluginApi, shippedPluginApi } from "../create-grist-widget/src/plugin-api.mjs"
import { licencesPlugin } from "../create-grist-widget/src/vite.mjs"

const here = import.meta.dirname
const shared = join(here, "../../widgets/_shared")
const { version } = JSON.parse(readFileSync(join(here, "../core/package.json"), "utf8")) as { version: string }

const sha384 = (bytes: string | Uint8Array) => `sha384-${createHash("sha384").update(bytes).digest("base64")}`

const SHEETS = 64
function sheetOf(name: string): number {
  let sum = 0
  for (const letter of name) sum = (sum * 31 + letter.charCodeAt(0)) % 65521
  return sum % 64
}

/** `virtual:icons`: every icon of Lucide, under its present and former names, in sheets a page loads one by one. */
function icons(): Plugin {
  const sheets = Array.from({ length: SHEETS }, () => ({}) as Record<string, unknown>)
  return {
    name: "kit-icons",
    async buildStart() {
      const main = createRequire(join(here, "package.json")).resolve("lucide-react")
      const folder = join(dirname(main), "../esm")
      const index = readFileSync(join(folder, "lucide-react.mjs"), "utf8")
      for (const [, names, file] of index.matchAll(/export \{([^}]*)\} from '(\.\/icons\/[^']+)'/g)) {
        const { __iconData: icon } = (await import(join(folder, file!))) as { __iconData?: { node: unknown } }
        for (const [, name] of names!.matchAll(/default as (\w+)/g)) if (icon && !/^Lucide|Icon$/.test(name!)) sheets[sheetOf(name!)]![name!] = icon.node
      }
    },
    resolveId: (id) => (id.startsWith("virtual:icons") ? `\0${id}` : undefined),
    load(id) {
      if (id === "\0virtual:icons") return `export ${sheetOf.toString()}\nexport const sheets = [${sheets.map((_, i) => `() => import("virtual:icons/${i}")`).join(", ")}]`
      const sheet = /^\0virtual:icons\/(\d+)$/.exec(id)?.[1]
      return sheet && `export default ${JSON.stringify(sheets[Number(sheet)])}`
    },
  }
}

/**
 * What `kit.js` says of the other files, Grist's plugin API included, and the
 * start page, which has the address and the hash of `kit.js`: the page trusts
 * one file, which answers for the others.
 */
function seal(): Plugin {
  return {
    name: "kit-seal",
    // On the files as they are written: Vite still changes them in its own last steps.
    async writeBundle({ dir }, bundle) {
      const at = (file: string) => join(dir!, file)
      const chunks = Object.values(bundle).filter((file) => file.type === "chunk")
      const start = chunks.find((chunk) => chunk.name === "start")!
      const needs = new Set(start.imports)
      for (const file of needs) for (const more of chunks.find(({ fileName }) => fileName === file)!.imports) needs.add(more)
      const kit = chunks.find((chunk) => chunk.name === "kit")!
      if (kit.imports.length) throw new Error(`kit.js imports ${kit.imports.join(", ")}: the browser would load them before it knows what they must be.`)

      writeFileSync(at(PLUGIN_API_FILE), (await shippedPluginApi()).bytes)
      const names = [PLUGIN_API_FILE, ...chunks.filter((chunk) => chunk !== kit).map(({ fileName }) => fileName)].sort()
      const hashes = Object.fromEntries(names.map((file) => [file, sha384(readFileSync(at(file)))]))
      const files = JSON.stringify({ start: start.fileName, needs: [...needs], pluginApi: PLUGIN_API_FILE, hashes })
      const code = readFileSync(at("kit.js"), "utf8").replace(/(["'`])@@FILES@@\1/, () => JSON.stringify(files))
      writeFileSync(at("kit.js"), code)
      const page = readFileSync(join(here, "start.html"), "utf8")
      writeFileSync(at("start.html"), page.replaceAll("{{version}}", version).replace("{{integrity}}", sha384(code)))
    },
  }
}

export default {
  base: "./",
  plugins: [icons(), react(), tailwindcss(), licencesPlugin(() => [pinnedPluginApi()]), seal()],
  resolve: {
    alias: [
      // The theme's font is for a widget outside Grist; in Grist, it has Grist's.
      { find: /^@fontsource-variable\/geist$/, replacement: join(here, "src/no-font.css") },
      { find: "@shared", replacement: shared },
    ],
    dedupe: ["react", "react-dom"],
  },
  build: {
    target: "es2022",
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: { kit: join(here, "src/kit.ts"), start: join(here, "src/start.ts") },
      // What a file exports is what another imports by its address: the build doesn't see it.
      preserveEntrySignatures: "strict",
      output: { entryFileNames: ({ name }) => (name === "kit" ? "kit.js" : "c/[name]-[hash].js"), chunkFileNames: "c/[name]-[hash].js" },
    },
  },
  // The compiler reads the theme's sheets, which Vitest empties without this.
  test: { environment: "jsdom", css: true },
} satisfies ViteUserConfig
