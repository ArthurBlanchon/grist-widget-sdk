// Which columns and lanes of a good card's menu can be chosen, and which columns take a new card
import { browser, open, docs, sleep } from "./lib.mjs"
const b = await browser()
for (const n of process.argv.slice(2)) { const { p, f } = await open(b, docs.get()[`hard-${n}`], { visitor: true, locale: "en-US", w: 2600, h: 5200 }); const it = f.locator(`[data-slot=card][aria-label*="cas 1,"]`).first(); await it.click({ position: { x: 60, y: 30 } }); await sleep(400)
  const o = await f.getByRole("combobox", { name: /^Move/ }).locator("option").evaluateAll((l) => l.map((x) => `${x.textContent.replace(/\n/g, "⏎")}${x.disabled ? " (off)" : ""}`)); console.log(n, "menu:", o.join(", ")); console.log("   add:", (await f.getByRole("button", { name: /^Add/ }).evaluateAll((l) => l.map((x) => `${x.getAttribute("aria-label") ?? x.textContent}${x.disabled || x.getAttribute("aria-disabled") === "true" ? " (off)" : ""}`))).join(", ").replace(/\n/g, "⏎")); await p.context().close() }
process.exit(0)
