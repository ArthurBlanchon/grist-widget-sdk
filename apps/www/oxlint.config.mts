// The site's lint rules: a widget's, and those of Next and of accessibility.
import widget from "../../packages/create-grist-widget/src/oxlint.mjs"

export default {
  ...widget,
  plugins: [...widget.plugins, "nextjs", "jsx-a11y"],
  ignorePatterns: [".next", ".source", ".generated", "out", "next-env.d.ts"],
  rules: {
    ...widget.rules,
    // Its links are the site's own, not a document's.
    "grist/http-url": "off",
    "react/display-name": "error",
    "react/jsx-no-comment-textnodes": "error",
    "react/no-unescaped-entities": "error",
    "react/require-render-return": "error",
  },
}
