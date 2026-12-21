import { existsSync, readFileSync } from "node:fs"
import { builtinModules } from "node:module"
import path from "node:path"
import { ESLint } from "eslint"
import { describe, expect, it } from "vitest"

import widgetLint from "../src/eslint.mjs"

const root = path.resolve(import.meta.dirname, "..")
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"))

/** The package of a bare specifier: "eslint/config" is eslint's, "@eslint/js" its own. */
const packageOf = (spec) => spec.split("/").slice(0, spec.startsWith("@") ? 2 : 1).join("/")

/** The packages a module and the local modules it imports load. */
function bareImports(file, seen = new Set()) {
  if (seen.has(file)) return []
  seen.add(file)
  const out = []
  for (const [, spec] of readFileSync(file, "utf8").matchAll(/^import\s[^"']*["']([^"']+)["']/gm)) {
    if (spec.startsWith(".")) out.push(...bareImports(path.resolve(path.dirname(file), spec), seen))
    else if (!spec.startsWith("node:") && !builtinModules.includes(spec)) out.push(packageOf(spec))
  }
  return out
}

describe("create-grist-widget/vite, the build a widget's vite.config.ts imports", () => {
  it("is an entry point of the package, with its types", () => {
    const entry = pkg.exports["./vite"]
    expect(existsSync(path.join(root, entry.default))).toBe(true)
    expect(existsSync(path.join(root, entry.types))).toBe(true)
    // The files the CLI's commands read by path (the template's package.json among them).
    expect(pkg.exports["./package.json"]).toBe("./package.json")
  })

  it("imports only what the package declares: under pnpm, a widget's own dependency isn't the CLI's to import", () => {
    // A devDependency resolves here, in the workspace, and nowhere else: only
    // the smoke that installs the packed CLI would notice (on main).
    const declared = new Set([...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.peerDependencies ?? {})])
    const imports = bareImports(path.join(root, pkg.exports["./vite"].default))
    expect(imports.sort()).toEqual(["@tailwindcss/vite", "@vitejs/plugin-react"])
    for (const name of imports) expect(declared, name).toContain(name)
    // Optional: `npm create grist-widget` installs the CLI alone, without a build tool.
    for (const name of [...imports, "vite"]) expect(pkg.peerDependenciesMeta[name], name).toEqual({ optional: true })
  })
})

describe("create-grist-widget/eslint, the rules a widget's eslint.config.js re-exports", () => {
  it("is an entry point of the package, importing only optional peers", () => {
    const entry = path.join(root, pkg.exports["./eslint"])
    expect(existsSync(entry)).toBe(true)
    const imports = [...new Set(bareImports(entry))].sort()
    expect(imports).toEqual(["@eslint/js", "eslint", "eslint-plugin-react-hooks", "globals", "typescript-eslint"])
    // A widget lists them itself (the template does): the CLI installs alone, without a linter.
    for (const name of imports) {
      expect(pkg.peerDependencies, name).toHaveProperty(name)
      expect(pkg.peerDependenciesMeta[name], name).toEqual({ optional: true })
    }
  })

  const eslint = new ESLint({ cwd: root, overrideConfigFile: true, overrideConfig: widgetLint })
  /** The messages linting a widget's component gives. */
  const lint = async (code) => {
    const [result] = await eslint.lintText(code, { filePath: path.join(root, "src", "app", "app.tsx") })
    return result.messages.map((m) => `${m.ruleId}: ${m.message}`)
  }

  it("accepts what a widget writes: a literal link, a link from data through httpUrl(), a component's data prop", async () => {
    const code = `
      import { httpUrl } from "grist-widget-sdk"
      export function App({ url, rows, Chart }: { url: string; rows: number[]; Chart: (p: { data: number[] }) => null }) {
        return (
          <>
            <a href="https://example.com">a</a>
            <a href={httpUrl(url)}>b</a>
            <Chart data={rows} />
          </>
        )
      }
    `
    expect(await lint(code)).toEqual([])
  })

  it("accepts a URL the widget made itself, on a line that says why", async () => {
    const code = `
      export function Preview({ blobUrl, name }: { blobUrl: string; name: string }) {
        // eslint-disable-next-line no-restricted-syntax -- a blob: URL of the attachment this widget fetched
        return <img src={blobUrl} alt={name} />
      }
    `
    expect(await lint(code)).toEqual([])
  })

  it.each([
    ["the grist global", "export const n = () => grist.docApi", "no-restricted-globals"],
    ["data rendered as HTML", "export const A = ({ h }: { h: string }) => <p dangerouslySetInnerHTML={{ __html: h }} />", "no dangerouslySetInnerHTML"],
    ["eval", "export const n = (s: string) => eval(s)", "No eval"],
    ["a link straight from data", "export const A = ({ u }: { u: string }) => <a href={u}>a</a>", "goes through httpUrl()"],
    ["an image source built from data", "export const A = ({ u }: { u: string }) => <img src={`${u}?w=1`} alt='' />", "goes through httpUrl()"],
    ["srcDoc", "export const A = ({ h }: { h: string }) => <iframe srcDoc={h} />", "no srcDoc"],
    ["a local httpUrl", "export const httpUrl = (u: string) => u", "import it, don't declare one"],
    ["a hook called conditionally", "import { useState } from 'react'\nexport function A({ on }: { on: boolean }) { if (on) useState(0); return null }", "react-hooks/rules-of-hooks"],
  ])("refuses %s", async (_name, code, expected) => {
    const messages = await lint(code)
    expect(messages.join("\n")).toContain(expected)
  })
})
