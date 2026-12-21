import { existsSync, readFileSync } from "node:fs"
import { builtinModules } from "node:module"
import path from "node:path"
import { describe, expect, it } from "vitest"

const root = path.resolve(import.meta.dirname, "..")
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"))

/** The bare specifiers a module and the local modules it imports load. */
function bareImports(file, seen = new Set()) {
  if (seen.has(file)) return []
  seen.add(file)
  const out = []
  for (const [, spec] of readFileSync(file, "utf8").matchAll(/^import\s[^"']*["']([^"']+)["']/gm)) {
    if (spec.startsWith(".")) out.push(...bareImports(path.resolve(path.dirname(file), spec), seen))
    else if (!spec.startsWith("node:") && !builtinModules.includes(spec)) out.push(spec)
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
