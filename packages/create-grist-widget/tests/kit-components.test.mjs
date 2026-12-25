// `@/components/ui/<name>` in a widget's build: the widget's own file as Vite
// finds it, the kit's when there is none (kitComponentsPlugin).
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

import { createServer } from "vite"
import { afterAll, beforeAll, expect, it } from "vitest"

import { kitComponentsPlugin } from "../src/vite.mjs"

const dir = realpathSync(mkdtempSync(path.join(tmpdir(), "kit-components-")))
const files = {
  "src/components/ui/use-toast.ts": "",
  "src/components/ui/chart/index.tsx": "",
  "src/components/ui/button.tsx": "",
  "node_modules/grist-widget-sdk/package.json": JSON.stringify({ name: "grist-widget-sdk", exports: { "./kit/ui/*": "./ui/*.js" } }),
  "node_modules/grist-widget-sdk/ui/button.js": "",
  "node_modules/grist-widget-sdk/ui/badge.js": "",
}
let server

beforeAll(async () => {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
    writeFileSync(path.join(dir, file), text)
  }
  server = await createServer({ root: dir, configFile: false, logLevel: "silent", optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, ws: false }, plugins: [kitComponentsPlugin(dir)], resolve: { alias: { "@": path.join(dir, "src") } } })
})
afterAll(async () => {
  await server.close()
  rmSync(dir, { recursive: true, force: true })
})

const found = async (name) => path.relative(dir, (await server.environments.client.pluginContainer.resolveId(`@/components/ui/${name}`, path.join(dir, "src/App.tsx"))).id)

it("takes the widget's own file, whatever Vite takes it from, then the kit's, and says when there is neither", async () => {
  expect(await found("button")).toBe("src/components/ui/button.tsx")
  expect(await found("use-toast")).toBe("src/components/ui/use-toast.ts")
  expect(await found("chart")).toBe("src/components/ui/chart/index.tsx")
  expect(await found("badge")).toBe("node_modules/grist-widget-sdk/ui/badge.js")
  await expect(found("sidebar")).rejects.toThrow("pnpm exec shadcn add sidebar")
})

it("knows the widget's folder from the path Windows gives", async () => {
  const resolve = async (id) => (id.startsWith("grist-widget-sdk/") ? { id } : null)
  expect(await kitComponentsPlugin("C:\\w").resolveId.call({ resolve }, "C:\\w\\src/components/ui/badge")).toEqual({ id: "grist-widget-sdk/kit/ui/badge" })
})
