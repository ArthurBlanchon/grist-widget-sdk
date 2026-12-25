// The lint rules of a Grist widget: the catalog's widgets and a widget made
// from the template check the same ones. A widget's oxlint.config.ts
// re-exports this from "create-grist-widget/oxlint".
import { fileURLToPath } from "node:url"

export default {
  plugins: ["typescript", "react", "oxc"],
  // The rules of its own: `grist/...`.
  jsPlugins: [fileURLToPath(new URL("oxlint-rules.mjs", import.meta.url))],
  env: { browser: true, es2022: true },
  ignorePatterns: ["dist"],
  // Oxlint's own selection: code that is wrong or useless, React's hooks and
  // compiler rules included. Below, what it leaves out.
  categories: { correctness: "error" },
  rules: {
    "no-array-constructor": "error",
    "no-case-declarations": "error",
    "no-empty": "error",
    "no-fallthrough": "error",
    "no-prototype-builtins": "error",
    "no-regex-spaces": "error",
    "no-unexpected-multiline": "error",
    "no-useless-assignment": "error",
    "no-var": "error",
    "prefer-const": "error",
    "prefer-rest-params": "error",
    "prefer-spread": "error",
    "preserve-caught-error": "error",
    "typescript/ban-ts-comment": "error",
    "typescript/no-empty-object-type": "error",
    "typescript/no-explicit-any": "error",
    "typescript/no-namespace": "error",
    "typescript/no-require-imports": "error",
    "typescript/no-unnecessary-type-constraint": "error",
    "typescript/no-unsafe-function-type": "error",
    "react/rules-of-hooks": "error",
    "react/exhaustive-deps": "warn",
    "react/incompatible-library": "warn",
    "react/unsupported-syntax": "warn",
    "no-restricted-globals": [
      "error",
      { name: "grist", message: "Read Grist through grist-widget-sdk (widget.useGrist()), never the grist global." },
    ],
    "grist/no-html": "error",
    "grist/http-url": "error",
    "grist/own-http-url": "error",
    "grist/no-hand-parsing": "error",
  },
}
