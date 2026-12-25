#!/usr/bin/env node
// The catalog's component library (widgets/_shared/grist/) as one shadcn
// registry item, for a widget made from the template:
//
//   pnpm exec shadcn add https://gristwidgets.com/r/grist.json
//
// One item, not one per component: the components share their words, their
// field descriptions and their cell values, so a widget holds them all at
// one version. It carries the Grist components, the files of _shared/ they
// import, the shadcn components they draw with (the catalog's own copies,
// which the template's are too) and the theme tokens the template lacks.
//
// Nothing is listed by hand: the item is what grist/ imports, so a new
// component is in it when it merges. The site's build writes it
// (scripts/build-site.mjs);
//
//   node scripts/widgets/registry.mjs <file>
//
// writes it to try (`shadcn add <file>` takes a path too).

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { dirname, join, posix, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..")
const SHARED = join(repoRoot, "widgets/_shared")
const TEMPLATE = join(repoRoot, "templates/grist-widget-template-vite")

export const REGISTRY_ITEM = "grist"

// shadcn's own layout: `shadcn add` rewrites an import of
// @/registry/<name>/ui|lib|components/… to the widget's aliases, and writes
// each file where its type says.
const BASE = `registry/${REGISTRY_ITEM}`

/** Where a file of _shared/ (a path without its extension) goes in the item; null when the widget has its own. */
export function placeOf(file) {
  // shadcn's cn(): every widget with a components.json has it.
  if (file === "lib/utils") return { specifier: `@/${BASE}/lib/utils`, path: null }
  const [folder, ...rest] = file.split("/")
  if (folder === "ui" && rest.length === 1) return { specifier: `@/${BASE}/ui/${rest[0]}`, path: `${BASE}/ui/${rest[0]}`, type: "registry:ui" }
  if (folder === "grist" && rest.length === 1) {
    return { specifier: `@/${BASE}/components/grist/${rest[0]}`, path: `${BASE}/components/grist/${rest[0]}`, type: "registry:component" }
  }
  // What _shared/ keeps at its root (translations, links, stored values): under lib/grist/, clear of the widget's own lib/.
  if (rest.length === 0) return { specifier: `@/${BASE}/lib/grist/${folder}`, path: `${BASE}/lib/grist/${folder}`, type: "registry:lib" }
  throw new Error(`registry: no place for widgets/_shared/${file} in the item`)
}

const IMPORT = /(\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)(["'])([^"']+)\2/g

/** The file of _shared/ an import names (without extension), or null for a package. */
function sharedFile(specifier, from) {
  if (specifier.startsWith("@shared/")) return specifier.slice("@shared/".length)
  if (specifier.startsWith(".")) return posix.normalize(posix.join(posix.dirname(from), specifier))
  return null
}

/** A package's name, from what is imported of it. */
function packageOf(specifier) {
  const parts = specifier.split("/")
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0]
}

function sourceOf(file, shared) {
  for (const ext of [".tsx", ".ts"]) {
    try {
      return { ext, text: readFileSync(join(shared, file + ext), "utf8") }
    } catch (error) {
      if (error.code !== "ENOENT") throw error
    }
  }
  throw new Error(`registry: widgets/_shared/${file} is imported and is no .ts or .tsx file`)
}

/** `name: value;` declarations of the first `selector { … }` block, in order. */
function declarations(text, selector) {
  const css = `\n${text}`
  const start = css.indexOf(`\n${selector} {`)
  if (start < 0) return new Map()
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("\n}", start))
  return new Map([...body.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
}

/** The `@utility name { … }` blocks, as shadcn's `css`: one level of nesting, which is all the theme uses. */
function utilities(css) {
  const out = {}
  for (const match of css.matchAll(/\n@utility ([\w-]+) \{\n([\s\S]*?)\n\}/g)) {
    const block = {}
    let nested = null
    for (const raw of match[2].split("\n")) {
      const line = raw.trim()
      if (!line) continue
      if (line.endsWith("{")) {
        nested = block[line.slice(0, -1).trim()] = {}
      } else if (line === "}") {
        nested = null
      } else {
        const declaration = /^([\w-]+)\s*:\s*(.+);$/.exec(line)
        if (!declaration) throw new Error(`registry: @utility ${match[1]} has a line this script doesn't read: ${line}`)
        ;(nested ?? block)[declaration[1]] = declaration[2]
      }
    }
    out[`@utility ${match[1]}`] = block
  }
  return out
}

/** The theme tokens the catalog has and the template doesn't, as shadcn's cssVars (names without `--`). */
function themeAdded(theme, templateCss) {
  const added = (selector) => {
    const theirs = declarations(templateCss, selector)
    return Object.fromEntries([...declarations(theme, selector)].filter(([name]) => !theirs.has(name)).map(([name, value]) => [name.slice(2), value]))
  }
  return { theme: added("@theme inline"), light: added(":root"), dark: added(".dark") }
}

/**
 * The registry item: every file of `shared`/grist/ that is no test, and what
 * they import. `templateDir` is the widget it installs into: the theme
 * tokens and the packages it already has are left out.
 */
export function registryItem({ shared = SHARED, templateDir = TEMPLATE } = {}) {
  const files = new Map()
  const packages = new Set()
  const queue = readdirSync(join(shared, "grist"))
    .filter((name) => /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name))
    .sort()
    .map((name) => `grist/${name.replace(/\.tsx?$/, "")}`)

  while (queue.length) {
    const file = queue.shift()
    if (files.has(file)) continue
    const place = placeOf(file)
    if (!place.path) continue
    const { ext, text } = sourceOf(file, shared)
    const content = text.replace(IMPORT, (whole, keyword, quote, specifier) => {
      const target = sharedFile(specifier, file)
      if (target === null) {
        packages.add(packageOf(specifier))
        return whole
      }
      queue.push(target)
      return `${keyword}${quote}${placeOf(target).specifier}${quote}`
    })
    files.set(file, { path: place.path + ext, type: place.type, content })
  }

  const template = JSON.parse(readFileSync(join(templateDir, "package.json"), "utf8"))
  const has = { ...template.dependencies, ...template.devDependencies }
  const theme = readFileSync(join(shared, "theme.css"), "utf8")
  return {
    $schema: "https://ui.shadcn.com/schema/registry-item.json",
    name: REGISTRY_ITEM,
    type: "registry:block",
    title: "Grist components",
    description:
      "The Grist Widgets catalog's components: a field and a cell for each Grist column type, a form, a record panel, a widget's settings and its page frame. For a widget made from the template, on the base-nova style.",
    // What the template lists, a widget made from it has, at the version it chose.
    dependencies: [...packages].filter((name) => !(name in has)).sort(),
    files: [...files.values()].sort((a, b) => a.path.localeCompare(b.path)),
    cssVars: themeAdded(theme, readFileSync(join(templateDir, "src/index.css"), "utf8")),
    css: utilities(theme),
  }
}

/** Writes the item where a site serves its registry: `<dir>/grist.json`. */
export function writeRegistry(dir, options) {
  mkdirSync(dir, { recursive: true })
  const file = join(dir, `${REGISTRY_ITEM}.json`)
  writeFileSync(file, `${JSON.stringify(registryItem(options), null, 2)}\n`)
  return file
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const out = process.argv[2]
  if (!out) {
    console.error("usage: node scripts/widgets/registry.mjs <file>")
    process.exit(2)
  }
  mkdirSync(dirname(resolve(out)), { recursive: true })
  const item = registryItem()
  writeFileSync(out, `${JSON.stringify(item, null, 2)}\n`)
  console.log(`${out}: ${item.files.length} files`)
}
