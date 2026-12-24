// Tailwind writes a class only if it reads the file that uses it. A widget's
// build reads the widget's own folder, and here what theme.css names with
// @source: a shared component outside those paths ships without its styles.
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { expect, it } from "vitest"

const shared = import.meta.dirname

function components(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name)
    if (entry.isDirectory()) return entry.name === "node_modules" ? [] : components(file)
    return /\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name) ? [path.relative(shared, file)] : []
  })
}

it("theme.css reads every shared component, so its classes reach each widget's styles", () => {
  const sources = [...readFileSync(path.join(shared, "theme.css"), "utf8").matchAll(/^@source "\.\/([^"]+)";/gm)].map((m) => m[1]!)
  const read = (file: string) =>
    sources.some((source) => (source.endsWith("*.tsx") ? path.dirname(file) === path.dirname(source) : file.startsWith(`${source}/`)))
  expect(components(shared).filter((file) => !read(file))).toEqual([])
})
