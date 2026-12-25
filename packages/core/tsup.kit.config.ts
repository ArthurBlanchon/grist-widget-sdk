import { resolve } from "node:path"

import { defineConfig } from "tsup"

// `grist-widget-sdk/kit`, from the catalog's shared components: one source
// for the package, the catalog's widgets and the shadcn registry. Built after
// the rest (package.json), whose types it reads.
const shared = "../../widgets/_shared"

/** shadcn's components that need nothing more than the kit's own parts do: `grist-widget-sdk/kit/ui/<name>`. */
const ui = ["alert", "badge", "button", "card", "chart", "dialog", "input", "native-select", "radio-group", "sheet", "switch", "tabs", "textarea"]

/** Built into the kit: the few icons the parts draw, not the 44 MB they come in (NOTICE). */
const builtIn = ["lucide-react"]

export default defineConfig({
  entry: { kit: `${shared}/kit.ts`, "kit/settings": `${shared}/kit-settings.ts`, ...Object.fromEntries(ui.map((name) => [`kit/ui/${name}`, `${shared}/ui/${name}.tsx`])) },
  tsconfig: `${shared}/tsconfig.json`,
  format: ["esm"],
  // Where the shared `paths` start from: without it, the types would name files no widget has.
  dts: { compilerOptions: { baseUrl: resolve(shared), ignoreDeprecations: "6.0" } },
  sourcemap: true,
  // The widget's own copy of the SDK, not a second one: they share its state.
  external: ["grist-widget-sdk"],
  noExternal: builtIn,
  esbuildPlugins: [
    {
      // tsup imports what package.json lists, and copies anything else into the kit, without its licence.
      name: "nothing-else-built-in",
      setup(build) {
        build.onEnd(({ metafile }) => {
          for (const file of Object.keys(metafile!.inputs)) {
            const [, name] = /.*node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(file) ?? []
            if (name && !builtIn.includes(name)) throw new Error(`The kit imports ${name}, which package.json doesn't list.`)
          }
        })
      },
    },
  ],
})
