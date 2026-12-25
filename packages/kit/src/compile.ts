/** The widget's code as a browser reads it: JSX and TypeScript as JavaScript, Tailwind classes as CSS. No `eval`. */
import { transform } from "sucrase"
import { compile } from "tailwindcss"

import theme from "@shared/theme.css?raw"
import shadcn from "shadcn/tailwind.css?raw"
import tailwind from "tailwindcss/theme.css?raw"
// By its path: the package gives its sheet to `@import` only.
import animate from "../node_modules/tw-animate-css/dist/tw-animate.css?raw"

/** JavaScript whose imports are calls to `require()`. Its lines are the source's, for an error to name the right one. */
export function compileCode(source: string): string {
  try {
    return transform(source, { transforms: ["typescript", "jsx", "imports"], jsxRuntime: "automatic", production: true }).code
  } catch (error) {
    // sucrase: "Unexpected token (12:5)", when it knows where.
    const message = error instanceof Error ? error.message : String(error)
    const line = Number(/\((\d+):\d+\)$/.exec(message)?.[1])
    throw new Error(`The widget's code has a mistake. ${message}${line ? ` in: ${source.split("\n")[line - 1]?.trim()}` : ""}`, { cause: error })
  }
}

const SHEETS: Record<string, string> = { theme, tailwindcss: tailwind, "tw-animate-css": animate, "shadcn/tailwind.css": shadcn }

/** The CSS of the classes the code writes. Those of the parts are in the kit's own sheet, with the theme. */
export async function compileStyle(source: string): Promise<string> {
  const { build } = await compile('@reference "theme";\n@layer utilities { @tailwind utilities; }', {
    // The theme's font isn't the kit's: a widget has Grist's.
    loadStylesheet: async (id) => ({ base: "", path: id, content: SHEETS[id] ?? "" }),
  })
  return build(source.split(/[\s"'`]+/))
}
