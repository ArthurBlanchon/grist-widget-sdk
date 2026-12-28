// node set.mjs <name…>: every setting of this version, set in its own screens, then Grist's Save
import { browser, open, use, docs, state, held, sleep, saveSection, openConfiguration } from "./lib.mjs"
const b = await browser()
const btn = (f, name) => f.getByRole("button", { name, exact: true }), tap = async (l) => { await l.first().click({ force: true }); await sleep(450) }
const gear = async (p, f) => { const g = f.getByRole("button", { name: /^(Réglages|Paramètres)/ }).first(); if (await g.count()) await g.click(); else await openConfiguration(p); await sleep(700) }
const limit = async (f, s, n) => { const i = f.getByRole("textbox", { name: `Limite pour ${s}` }); await i.fill(String(n)); await i.press("Enter"); await sleep(450) }
const colour = async (f, s, c) => { await tap(f.getByRole("group", { name: new RegExp(`${s}$`) }).filter({ has: f.getByRole("button", { name: c, exact: true }) }).getByRole("button", { name: c, exact: true })) }
const form = async (f, what) => { const S = (n) => f.getByRole("switch", { name: `Montrer ${n} dans le formulaire de la ${what}` }); await tap(S("Depense")); await tap(S("Rang")); for (let i = 0; i < 3; i++) await tap(btn(f, "Monter Notes")) }
const DO = {
  k010: async (p, f) => { await tap(btn(f, "Déplacer la colonne À planifier vers la gauche")); await tap(btn(f, "Déplacer la colonne À planifier vers la gauche")); await tap(btn(f, "Déplacer la colonne Terminé vers la droite")) },
  k090: async (p, f) => { await tap(btn(f, "Déplacer la colonne En attente vers la gauche")); await tap(btn(f, "Replier Sans statut")); await gear(p, f); await limit(f, "À planifier", 3); await limit(f, "En cours", 5) },
  k150: async (p, f) => { await tap(btn(f, "Déplacer la colonne En attente vers la gauche")); await tap(btn(f, "Replier Terminé")); await gear(p, f); await tap(f.getByRole("switch", { name: "Montrer Sans statut" })); await limit(f, "À planifier", 3); await limit(f, "En cours", 5); await colour(f, "À planifier", "Violet"); await colour(f, "En attente", "Aucune") },
  k170: async (p, f) => { await tap(btn(f, "Déplacer la colonne En attente vers la gauche")); await tap(btn(f, "Replier Terminé")); await gear(p, f); await tap(f.getByRole("switch", { name: "Montrer Sans statut" })); await limit(f, "À planifier", 3); await limit(f, "En cours", 5); await colour(f, "À planifier", "Rose"); await colour(f, "En attente", "Aucune"); await form(f, "carte") },
  g040: async (p, f) => { await gear(p, f); await f.getByRole("combobox").selectOption("monthly"); await tap(btn(f, "Enregistrer")) },
  g070: async (p, f) => { await gear(p, f); await f.getByRole("combobox").first().selectOption("daily"); await sleep(400); await form(f, "tâche") },
  g080: async (p, f) => { await gear(p, f); await f.getByRole("combobox").first().selectOption("monthly"); await sleep(400); await form(f, "tâche") },
  c010: async (p, f) => { await tap(btn(f, "Barres et courbes")); await tap(btn(f, "Moyenne")) },
  c035: async (p, f) => { await tap(btn(f, "Empilé")); await tap(btn(f, "Nombre")) },
  c052: async (p, f) => { await tap(btn(f, "Secteurs")); await tap(btn(f, "Moyenne")) },
}
// 0.18.0 has other settings: a list for the columns, one for the form
const sw = (f, name) => tap(f.getByRole("switch", { name, exact: true })), all = async (f) => { for (let l; (l = f.getByRole("button", { name: /^Afficher les \d/ })), await l.count(); ) await tap(l) }
const form180 = async (f) => { await all(f); await sw(f, "Depense : Affiché"); await sw(f, "Rang : Affiché"); await sw(f, "Equipe : Obligatoire"); await sw(f, "Urgent : Lecture seule"); for (let i = 0; i < 3; i++) await tap(btn(f, "Monter Notes")) }
Object.assign(DO, {
  k180: async (p, f) => { await gear(p, f); await all(f); await sw(f, "Sans statut : Affiché"); await sw(f, "Terminé : Repliée"); await tap(btn(f, "Monter En attente")); for (const [s, n] of [["À planifier", 3], ["En cours", 5]]) { const i = f.getByRole("textbox", { name: `${s} : Limite` }); await i.fill(String(n)); await i.press("Enter"); await sleep(450) } for (const [s, c] of [["À planifier", "Rose"], ["En attente", "Sans couleur"]]) { await tap(btn(f, `${s} : Couleur`)); await tap(f.getByRole("option", { name: c }).or(f.getByRole("menuitemradio", { name: c })).or(f.getByRole("radio", { name: c })).or(btn(f, c))) } await form180(f) },
  g180: async (p, f) => { await gear(p, f); await f.getByRole("combobox", { name: "Échelle par défaut" }).selectOption("monthly"); await sleep(400); await form180(f) },
  c180: async (p, f) => { await gear(p, f); await f.getByRole("combobox", { name: "Graphique" }).selectOption({ label: "Secteurs" }); await sleep(400); await f.getByRole("combobox", { name: "Total" }).selectOption({ label: "Moyenne" }); await sleep(400) },
})
for (const n of process.argv.slice(2)) { const d = docs.get()[n]; await use(d.slug, d.version); const { p, f } = await open(b, d), s0 = await state(d.docId); await DO[n](p, f); const s1 = await state(d.docId); if (/180$/.test(n)) await saveSection(p).catch(() => {}); else await saveSection(p); await sleep(500); console.log(n, d.slug, d.version, s0, "→ set", s1, "→ saved", await state(d.docId), JSON.stringify((await held(d)).widgetOptions), p.said.slice(0, 2)); await p.context().close() }
await b.close(); process.exit(0)
