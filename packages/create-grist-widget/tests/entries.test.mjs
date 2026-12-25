import { spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { builtinModules } from "node:module"
import path from "node:path"
import { describe, expect, it } from "vitest"

const root = path.resolve(import.meta.dirname, "..")
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"))

/** The package of a bare specifier: "vite/client" is vite's, "@tailwindcss/vite" its own. */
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

describe("create-grist-widget/oxlint, the rules a widget's oxlint.config.ts re-exports", () => {
  it("is an entry point of the package, with its types, importing no package", () => {
    const entry = pkg.exports["./oxlint"]
    expect(existsSync(path.join(root, entry.types))).toBe(true)
    expect(bareImports(path.join(root, entry.default))).toEqual([])
    // A widget lists the linter itself (the template does): the CLI installs alone, without one.
    expect(pkg.peerDependencies).toHaveProperty("oxlint")
    expect(pkg.peerDependenciesMeta.oxlint).toEqual({ optional: true })
  })

  /** What linting a widget's component gives, with the configuration file the template has. */
  const lint = (code) => {
    const dir = mkdtempSync(path.join(root, "tests", "lint-"))
    try {
      writeFileSync(path.join(dir, "oxlint.config.ts"), readFileSync(path.join(root, "../../templates/grist-widget-template-vite/oxlint.config.ts")))
      writeFileSync(path.join(dir, "app.tsx"), code)
      const { stdout, stderr } = spawnSync(path.join(root, "node_modules/.bin/oxlint"), ["--format", "json"], { cwd: dir, encoding: "utf8" })
      if (!stdout.startsWith("{")) throw new Error(stdout + stderr)
      return JSON.parse(stdout).diagnostics.map((d) => `${d.code}: ${d.message}`)
    } finally {
      rmSync(dir, { recursive: true })
    }
  }

  it("accepts what a widget writes: a literal link, a link from data through httpUrl(), a component's data prop", () => {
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
    expect(lint(code)).toEqual([])
  })

  it("accepts a URL the widget made itself, on a line that says why", () => {
    const code = `
      export function Preview({ blobUrl, name }: { blobUrl: string; name: string }) {
        // oxlint-disable-next-line grist/http-url -- a blob: URL of the attachment this widget fetched
        return <img src={blobUrl} alt={name} />
      }
    `
    expect(lint(code)).toEqual([])
  })

  it("accepts a cell used as it was read, and conversions of what isn't one", () => {
    const code = `
      export const total = (rows: { Price: number | null }[]) => rows.reduce((sum, row) => sum + (row.Price ?? 0), 0)
      export const midnight = (row: { Due: string }) => new Date(\`\${row.Due}T00:00\`)
      export const typed = (input: { value: string }) => Number(input.value)
      export const copy = (date: Date) => new Date(date)
      export const largest = () => Number(Number.MAX_SAFE_INTEGER)
      export const first = (items: string[]) => items[0] === "Low"
    `
    expect(lint(code)).toEqual([])
  })

  it.each([
    ["the grist global", "export const n = () => grist.docApi", "never the grist global"],
    ["data rendered as HTML", "export const A = ({ h }: { h: string }) => <p dangerouslySetInnerHTML={{ __html: h }} />", "grist(no-html)"],
    ["srcDoc", "export const A = ({ h }: { h: string }) => <iframe srcDoc={h} />", "grist(no-html)"],
    ["eval", "export const n = (s: string) => eval(s)", "no-eval"],
    ["a link straight from data", "export const A = ({ u }: { u: string }) => <a href={u}>a</a>", "goes through httpUrl()"],
    ["an image source built from data", "export const A = ({ u }: { u: string }) => <img src={`${u}?w=1`} alt='' />", "goes through httpUrl()"],
    ["a local httpUrl", "export const httpUrl = (u: string) => u", "import it, don't declare one"],
    ["an amount converted by hand", "export const n = (row: { Price: unknown }) => Number(row.Price)", "grist(no-hand-parsing)"],
    ["a cell converted by hand", "export const n = (row: { cells: { price: { value: string } } }) => parseFloat(row.cells.price as never)", "grist(no-hand-parsing)"],
    ["an amount that may be missing", "export const n = (w: { mappedRecord?: { price: unknown } }) => Number(w.mappedRecord?.price ?? 0)", "grist(no-hand-parsing)"],
    ["a day read as UTC's", "export const d = (row: { Due: string | null }) => new Date(row.Due!)", "grist(no-hand-parsing)"],
    ["Grist's seconds", "export const d = (seconds: number) => new Date(seconds * 1000)", "grist(no-hand-parsing)"],
    ["Grist's lists", "export const l = (cell: unknown[]) => (cell[0] === 'L' ? cell.slice(1) : cell)", "grist(no-hand-parsing)"],
    [
      "a hook called conditionally",
      "import { useState } from 'react'\nexport function A({ on }: { on: boolean }) { if (on) { const [a] = useState(1); return a } return null }",
      "rules-of-hooks",
    ],
  ])("refuses %s", (_name, code, expected) => {
    expect(lint(code).join("\n")).toContain(expected)
  })
})
