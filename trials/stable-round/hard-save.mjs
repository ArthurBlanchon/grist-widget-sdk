// The three widgets of the difficult document, each saved in it from its settings: every copy at this address goes with it
import { browser, open, docs, held, change, gearOf, until, state } from "./lib.mjs"
const bare = (h) => { const { __columns, ...o } = h.widgetOptions ?? {}; return JSON.stringify({ ...h, where: 0, widgetOptions: o }) } // a saved chart notes its columns under __columns (#582)
const all = docs.get(), b = await browser(), each = async (l) => { const out = []; for (const d of l) out.push(await held(d)); return out } // Grist answers ten requests of a document at a time
for (const [slug, n] of [["kanban-board", "hard-kchoice"], ["gantt", "hard-gall"], ["chart-builder", "hard-cText"]]) { if (process.argv[2] && slug !== process.argv[2]) continue; const same = Object.values(all).filter((d) => d.slug === slug && d.docId === all[n].docId), before = await each(same); if (slug === "chart-builder") await change(all[n], { access: "full" })
  const { p, f } = await open(b, all[n]); await gearOf(f).click(); await f.getByRole("button", { name: "Enregistrer dans le document" }).click(); await until(async () => (await held(all[n])).where !== "address", 15000, "the save"); await p.context().close()
  const now = await each(same), kept = now.every((h, i) => h.where.startsWith("document") && bare(h) === bare(before[i])); console.log(slug, same.length, "pages →", [...new Set(now.map((h) => h.where))].join(), kept ? "with their columns, settings and access" : "BAD " + JSON.stringify(now), await state(all[n].docId)) }
await b.close(); process.exit(0)
