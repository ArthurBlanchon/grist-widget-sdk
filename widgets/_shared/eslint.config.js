// The ESLint configuration of every catalog widget, and of this folder: the
// rules a widget made from the template checks too, and one more that only
// the catalog can keep, because only it has this library.
import base from "../../packages/create-grist-widget/src/eslint.mjs"

// The template's restricted syntax (data never HTML, a computed URL through
// httpUrl()). A later rule of the same name replaces an earlier one's
// options, so the catalog's rule below repeats them.
const restricted = base.map((config) => config.rules?.["no-restricted-syntax"]).findLast(Array.isArray)
if (!restricted) throw new Error("eslint: the widget rules have no no-restricted-syntax to extend")

// A widget's controls are the library's (@shared/ui, @shared/grist): one
// keyboard, focus ring and theme for the whole catalog.
const native = {
  button: "Button (@shared/ui/button), or RowButton (@shared/ui/row-button) for a row, a tile or a cell that is one button",
  input: "Input (@shared/ui/input), Switch, RadioGroup, or a GristField",
  select: "NativeSelect (@shared/ui/native-select)",
  textarea: "Textarea (@shared/ui/textarea)",
  dialog: "Dialog (@shared/ui/dialog) or Sheet (@shared/ui/sheet)",
}

export default [
  ...base,
  {
    files: ["**/src/app/**/*.tsx"],
    // Tests and their doubles draw what they like.
    ignores: ["**/*.test.tsx", "**/testing/**"],
    rules: {
      "no-restricted-syntax": [
        ...restricted,
        ...Object.entries(native).map(([tag, instead]) => ({
          selector: `JSXOpeningElement[name.name='${tag}']`,
          message: `No <${tag}> in a widget: ${instead}.`,
        })),
      ],
    },
  },
]
