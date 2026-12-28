import { sleep, controls } from "./lib.mjs"
export const describe = (slug, f) => f.evaluate((slug) => {
  const T = (e) => (e?.textContent ?? "").replace(/\s+/g, " ").trim(), css = (e, k) => getComputedStyle(e)[k], out = { alerts: [...document.querySelectorAll("[role=alert],[role=status]")].map(T).filter(Boolean) }
  if (slug === "kanban-board") {
    out.header = T(document.querySelector("header")).slice(0, 60)
    out.columns = [...document.querySelectorAll("section")].map((s) => { const cards = [...s.querySelectorAll("[data-slot=card]")], dot = s.querySelector("[data-slot=column-dot]"), badges = [...s.querySelectorAll("header [data-slot=badge]")]
      return `${s.getAttribute("aria-label")} | ${badges.map((x) => T(x) + (/destructive/.test(x.className) ? "!" : "")).join(" ")} | ${cards.length ? cards.map((c) => T(c.querySelector(".font-medium")) || T(c)).join(", ") : s.querySelector("ul") ? "(empty)" : "(folded)"} | dot ${dot ? css(dot, "backgroundColor") : "-"} | ground ${css(s, "backgroundColor")}` })
    out.lanes = [...document.querySelectorAll("h2,h3")].map(T).filter((x) => /^Couloir/.test(x)); out.heads = [...document.querySelectorAll("header h2, header h3")].map((h) => T(h.closest("header"))).slice(0, 8)
    out.cards = Object.fromEntries([...document.querySelectorAll("[data-slot=card]")].map((c) => [c.getAttribute("aria-label")?.split(",")[0] ?? T(c), [c.getAttribute("aria-label"), T(c), css(c.querySelector("[data-slot=card-colour]") ?? c, "backgroundColor")]]))
  } else if (slug === "gantt") {
    out.header = T(document.querySelector("header")).slice(0, 120); out.scale = [...document.querySelectorAll("[aria-pressed]")].map((b) => `${b.getAttribute("aria-label") ?? T(b)}=${b.getAttribute("aria-pressed")}`)
    const g = document.querySelector(".gantt"); out.scroll = g && [Math.round(g.scrollLeft), g.scrollWidth, g.clientWidth]; out.rows = g && [...g.querySelectorAll("p, [role=button], button")].filter((e) => { const r = e.getBoundingClientRect(); return r.left < g.getBoundingClientRect().left + 300 && r.width && !e.closest("[style*='left']") }).map(T).slice(0, 20)
    const seen = new Set(); out.bars = [...document.querySelectorAll(".gantt [style*='width'][style*='left']")].filter((e) => /absolute/.test(e.className) && T(e)).map((e) => { const inner = [...e.querySelectorAll("*")].find((x) => css(x, "backgroundColor") !== "rgba(0, 0, 0, 0)"); return `${T(e).replace(/(\d.*)$/, "")} | w ${Math.round(parseFloat(e.style.width))} | ${inner ? css(inner, "backgroundColor") : "-"} | ${e.querySelector("[aria-label*=' – '],[aria-label*=',']")?.getAttribute("aria-label") ?? ""}` }).filter((x) => !seen.has(x) && seen.add(x))
  } else {
    const c = document.querySelector("[data-slot=chart][data-kind],[data-kind]"); out.kind = c?.dataset.kind; out.table = [...document.querySelectorAll("table tr")].map((r) => [...r.children].map(T).join(" | ")); out.legend = [...document.querySelectorAll("ul li, .recharts-legend-wrapper .flex.items-center")].map(T).filter(Boolean)
    out.marks = [...document.querySelectorAll(".recharts-bar-rectangle path,.recharts-pie-sector path,.recharts-line-curve,.recharts-area-area")].map((e) => css(e, e.matches(".recharts-line-curve") ? "stroke" : "fill")).join(" ")
    out.pressed = [...document.querySelectorAll("[aria-pressed=true]")].map((e) => e.getAttribute("aria-label") ?? T(e)).slice(0, 4)
  }
  return out
}, slug)
/** Opens the first card or bar's panel, and gives its fields in order, which can be edited; closed without saving. */
export async function panel(slug, p, f) {
  if (slug === "chart-builder") return null
  if (slug === "kanban-board") { const c = f.locator("[data-slot=card]", { hasText: "Peinture" }).first(); await c.click({ position: { x: 60, y: 40 } }); await sleep(400); await c.dblclick({ position: { x: 60, y: 40 } }) } else await f.locator(".gantt").getByText("Chauffage").first().click({ force: true })
  await sleep(1000); const dialog = f.locator("[role=dialog],aside").first(); if (!(await dialog.count())) return null
  const fields = await dialog.evaluate((d) => [...d.querySelectorAll("label,legend,dt,[data-slot=label]")].map((l) => { const c = l.htmlFor ? document.getElementById(l.htmlFor) : l.querySelector("input,select,textarea"); return `${l.textContent.trim()}${c ? `=${c.type === "checkbox" ? c.checked : (c.value ?? c.getAttribute("aria-checked") ?? "")}${c.disabled || c.readOnly ? " (locked)" : ""}` : ""}` }))
  await p.keyboard.press("Escape"); await sleep(400); return fields
}
export async function settings(slug, p, f) { const g = f.getByRole("button", { name: /^(Réglages|Paramètres)/ }).first(); if (!(await g.count())) return null; await g.click(); await sleep(900); const c = (await controls(f)).filter((x) => /^(select|switch|input|checkbox|combobox|radio)|=true$/.test(x)); const back = f.getByRole("button", { name: /(Revenir au|Back to) widget|^Fermer$/ }).first(); if (await back.count()) await back.click(); await sleep(400); return c }
