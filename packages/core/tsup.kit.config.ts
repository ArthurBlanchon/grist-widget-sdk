import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { defineConfig } from "tsup"

// `grist-widget-sdk/kit`, from the catalog's shared components: one source
// for the package, the catalog's widgets and the shadcn registry. Built after
// the rest (package.json), whose types it reads.
const shared = "../../widgets/_shared"

/** shadcn's components that need nothing more than the kit's own parts do: `grist-widget-sdk/kit/ui/<name>`. */
const ui = ["alert", "badge", "button", "card", "dialog", "input", "native-select", "radio-group", "sheet", "switch", "tabs", "textarea"]

const { dependencies, peerDependencies } = JSON.parse(readFileSync("package.json", "utf8")) as Record<string, Record<string, string>>
const installed = ["grist-widget-sdk", ...Object.keys({ ...dependencies, ...peerDependencies })]

export default defineConfig({
  entry: { kit: `${shared}/kit.ts`, ...Object.fromEntries(ui.map((name) => [`kit/ui/${name}`, `${shared}/ui/${name}.tsx`])) },
  tsconfig: `${shared}/tsconfig.json`,
  format: ["esm"],
  // Where the shared `paths` start from: without it, the types would name files no widget has.
  dts: { compilerOptions: { baseUrl: resolve(shared), ignoreDeprecations: "6.0" } },
  sourcemap: true,
  // The widget's own copy of the SDK, not a second one: they share its state.
  external: ["grist-widget-sdk"],
  // The few icons the parts draw, not the 44 MB they come in (NOTICE).
  noExternal: ["lucide-react"],
  esbuildPlugins: [
    {
      name: "only-what-is-installed",
      setup(build) {
        build.onEnd(({ metafile }) => {
          for (const { imports } of Object.values(metafile?.outputs ?? {})) {
            for (const { path, external } of imports) {
              if (external && !installed.some((name) => path === name || path.startsWith(`${name}/`))) throw new Error(`The kit imports ${path}, which package.json doesn't list.`)
            }
          }
        })
      },
    },
  ],
})
