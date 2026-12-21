/**
 * The Vite (and Vitest) configuration of a catalog widget: the build every
 * widget made with create-grist-widget gets (its src/vite.mjs: React and
 * Tailwind, the CSP, the plugin API shipped with the build, the licences),
 * with what only the catalog's widgets share. A widget's vite.config.ts is
 * one line onto this file.
 */
import path from "node:path"

import { widgetViteConfig as widgetBuild, type WidgetViteConfig } from "../../packages/create-grist-widget/src/vite.mjs"

const shared = import.meta.dirname

export function widgetViteConfig(widgetDir: string): WidgetViteConfig {
  const config = widgetBuild(widgetDir)
  return {
    ...config,
    resolve: {
      ...config.resolve,
      alias: {
        ...config.resolve.alias,
        "@shared": shared,
        // Mermaid's ELK layout engine is EPL-2.0 or GPL-3.0, off the allow
        // list: a stub that refuses, so no widget ships it (Mermaid diagram
        // locks its layout to Dagre).
        "elkjs/lib/elk.bundled.js": path.join(shared, "lib", "no-elk.ts"),
      },
    },
  }
}
