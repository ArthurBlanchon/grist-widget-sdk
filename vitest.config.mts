// The tests of every widget and of widgets/_shared in one run
// (`pnpm test:widgets`), for a change they all depend on. A worker keeps its
// modules from one file to the next, which halves the work; CI runs each
// widget alone, each file isolated.
import { globSync, readFileSync } from "node:fs"

import { widgetViteConfig } from "./widgets/_shared/vite.ts"

const root = import.meta.dirname
const { test: _, ...shared } = widgetViteConfig(`${root}/widgets/_shared`)
const include = ["widgets/**/*.test.{ts,tsx}"]
const exclude = ["**/node_modules/**", "**/dist/**"]
// A module replaced in one file would stay replaced in the next, and so would the document's language, which the SDK reads once.
const alone = globSync(include, { cwd: root, exclude }).filter((file) => /\bvi\.(doMock|mock)\(|_grist_DocInfo/.test(readFileSync(`${root}/${file}`, "utf8")))

export default {
  ...shared,
  test: {
    environment: "jsdom",
    // Vitest's 5 s, which CI keeps, would time a machine several agents share.
    testTimeout: 20_000,
    projects: [
      { extends: true, test: { name: "shared", isolate: false, include, exclude: [...exclude, ...alone] } },
      { extends: true, test: { name: "isolated", include: alone } },
    ],
  },
}
