// The lint rules of the catalog's widgets, widgets/_shared, the SDK and the
// CLI: Oxlint finds this file from any folder under it. The template (it
// leaves this repository) and apps/www (Next's rules) have their own.
import widget from "./packages/create-grist-widget/src/oxlint.mjs"

// A widget's controls are the library's (@shared/ui, @shared/grist): one
// keyboard, focus ring and theme for the whole catalog.
const native = {
  button: "Button (@shared/ui/button), or RowButton (@shared/ui/row-button) for a row, a tile or a cell that is one button",
  input: "Input (@shared/ui/input), Switch, RadioGroup, or a GristField",
  select: "NativeSelect (@shared/ui/native-select)",
  textarea: "Textarea (@shared/ui/textarea)",
  dialog: "Dialog (@shared/ui/dialog) or Sheet (@shared/ui/sheet)",
}

export default {
  // What a widget made from the template checks too.
  ...widget,
  options: { reportUnusedDisableDirectives: "warn" },
  ignorePatterns: [
    ...widget.ignorePatterns,
    "/scripts",
    // Written by a build or a test run, linted where it comes from.
    "packages/core/tests/docs/.generated",
    "packages/create-grist-widget/template",
    // Grist's plugin API, a copy of grist-static's file (plugin-api.mjs).
    "packages/create-grist-widget/src/plugin-api",
  ],
  overrides: [
    {
      files: ["widgets/*/src/app/**/*.tsx"],
      // Tests and their doubles draw what they like.
      excludeFiles: ["**/*.test.tsx", "**/testing/**"],
      rules: {
        "react/forbid-elements": [
          "error",
          { forbid: Object.entries(native).map(([element, instead]) => ({ element, message: `No <${element}> in a widget: ${instead}.` })) },
        ],
      },
    },
    {
      // The SDK is what the widget rules send to: it reads the grist global
      // and Grist's cells, and defines httpUrl().
      files: ["packages/core/**"],
      rules: { "no-restricted-globals": "off", "grist/http-url": "off", "grist/own-http-url": "off", "grist/no-hand-parsing": "off" },
    },
    {
      // The old reading of a cell. It goes with the last widget that uses it.
      files: ["widgets/_shared/stored.ts", "widgets/_shared/read-only-cell.test.ts", "widgets/_shared/grist/{cell,fields}.{ts,tsx}"],
      rules: { "grist/no-hand-parsing": "off" },
    },
    {
      // Plain JavaScript, which no type check reads. check.mjs passes
      // functions to a page, and demo-page.mjs a script to any browser.
      files: ["packages/create-grist-widget/**"],
      env: { browser: false, node: true },
      globals: { document: "readonly", location: "readonly", window: "readonly", Image: "readonly" },
      rules: { "no-redeclare": "error", "no-undef": "error", "no-var": "off" },
    },
  ],
}
