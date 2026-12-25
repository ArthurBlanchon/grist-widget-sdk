/**
 * What a widget's code may import, by the name it has in a repository too:
 * the kit, shadcn's components, Lucide's icons, Recharts, date-fns. A page
 * loads the ones its code names.
 */
import * as react from "react"
import * as jsx from "react/jsx-runtime"

import * as kit from "@shared/kit"
import * as settings from "@shared/kit-settings"
import * as utils from "@shared/lib/utils"
import * as sdk from "grist-widget-sdk"
import { sheetOf, sheets } from "virtual:icons"
import { createLucideIcon, type IconNode } from "lucide-react"

import type { Parts } from "./run"

type Load = () => Promise<object>

const UI = "@/components/ui/"
const ICONS = "lucide-react"

/** shadcn's: the catalog's own copy, or this folder's for a component no catalog widget uses. */
const components = Object.fromEntries(
  Object.entries({
    // The map draws tiles from another server, which the page can't reach; the row button is the catalog's.
    ...import.meta.glob<object>(["../../../widgets/_shared/ui/*.tsx", "!**/map.tsx", "!**/row-button.tsx"]),
    ...import.meta.glob<object>("./ui/*.tsx"),
  }).map(([file, load]) => [`${UI}${file.split("/").pop()!.replace(".tsx", "")}`, load]),
)

const PARTS: Record<string, Load> = {
  react: async () => react,
  "react/jsx-runtime": async () => jsx,
  "grist-widget-sdk": async () => sdk,
  "grist-widget-sdk/kit": async () => kit,
  "grist-widget-sdk/kit/settings": async () => settings,
  "@/lib/utils": async () => utils,
  "date-fns": () => import("date-fns"),
  recharts: () => import("recharts"),
  ...components,
}

export async function partsFor(code: string): Promise<Parts> {
  // What sucrase makes of the imports, which the code itself can't have: it is a module, without `require`.
  const names = [...new Set([...code.matchAll(/\brequire\(["']([^"']+)["']\)/g)].map(([, name]) => name!))]
  return Object.fromEntries(await Promise.all(names.map(async (name) => [name, name === ICONS ? await iconsIn(code) : await part(name)] as const)))
}

async function part(name: string): Promise<object> {
  const load = Object.hasOwn(PARTS, name) ? PARTS[name] : undefined
  if (!load) {
    const [ui, others] = [Object.keys(components).map((path) => path.slice(UI.length)), Object.keys(PARTS).filter((path) => !path.startsWith(UI))]
    throw new Error(`"${name}" isn't in the kit. It has ${[...others, ICONS].join(", ")}; and in ${UI}: ${ui.sort().join(", ")}.`)
  }
  return load()
}

/** The icons the code names. All of Lucide is 500 kB: it is cut in sheets, and a page loads those of its icons. */
async function iconsIn(code: string): Promise<object> {
  // `import * as Icons` has a name of its own.
  const all = /var (\w+) = _interopRequireWildcard\(_lucidereact\)/.exec(code)?.[1]
  const names = [...new Set([...code.matchAll(new RegExp(`\\b(?:_lucidereact${all ? `|${all}` : ""})\\.(\\w+)`, "g"))].map(([, name]) => name!))]
  const icons = names.map(async (name) => {
    const own = name.replace(/^Lucide(?=[A-Z])|Icon$/g, "")
    const node = (await sheets[sheetOf(own)]!()).default[own]
    if (!node) throw new Error(`lucide-react has no icon "${name}": see lucide.dev/icons.`)
    return [name, createLucideIcon(own, node as IconNode)] as const
  })
  return Object.fromEntries(await Promise.all(icons))
}
