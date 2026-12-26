/**
 * Grist's theme as shadcn's variables (ADR 0008).
 *
 * Grist sends each widget its theme: light or dark, and some 500 CSS values
 * by name, an organisation's `custom.css` included. The names aren't a
 * contract: one that is missing leaves the widget's own value. The colours
 * aren't taken as they are either, white on Grist's green being 2.7:1: a
 * colour that carries text, or draws a control, is moved to WCAG AA.
 */

import { ADJUST } from "./pasted-theme"

/** A colour, 0 to 255 a channel. */
export type Rgb = readonly [red: number, green: number, blue: number]
/** Reads a CSS colour as the page would paint it, with its opacity (0 to 1); null when it is none. */
export type ReadColor = (css: string) => { rgb: Rgb; alpha: number } | null

const WHITE: Rgb = [255, 255, 255]
const BLACK: Rgb = [0, 0, 0]
/** WCAG AA: text, and what identifies a control or a chart's mark. */
const TEXT = 4.5
const CONTROL = 3

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG's contrast ratio, 1 to 21. */
export function contrast(a: Rgb, b: Rgb): number {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** `a` with `share` (0 to 1) of `b`. */
const mix = (a: Rgb, b: Rgb, share: number) => a.map((v, i) => Math.round(v + (b[i]! - v) * share)) as unknown as Rgb

/**
 * `color`, moved toward black or white only as far as it takes to reach
 * `ratio` on every surface. A surface may depend on the colour: its own tint.
 */
export function readableOn(surfaces: readonly (Rgb | ((color: Rgb) => Rgb))[], color: Rgb, ratio: number = TEXT): Rgb {
  const worst = (c: Rgb) => Math.min(...surfaces.map((s) => contrast(c, typeof s === "function" ? s(c) : s)))
  const end = worst(WHITE) > worst(BLACK) ? WHITE : BLACK
  for (let share = 0; share < 1; share += 0.02) {
    const moved = mix(color, end, share)
    if (worst(moved) >= ratio) return moved
  }
  return end
}

const hue = ([r, g, b]: Rgb) => Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b)
/** 1 for the same hue, -1 for the opposite one. */
const hueMatch = (a: Rgb, b: Rgb) => Math.cos(hue(a) - hue(b))

type Colors = Record<string, Rgb>
const css = (rgb: Rgb) => `rgb(${rgb.join(" ")})`

/** shadcn's colours from the values Grist sent (`theme.colors`), as Grist has them. Empty when there is nothing to read them from. */
function gristColors(grist: Readonly<Record<string, string>>, read: ReadColor): Colors {
  // An older Grist sends other names: the widget keeps its own theme, whole.
  if (!grist["bg-default"] && !grist.primary) return {}
  /** Grist's colour, else the widget's own, on the page's background when it is see-through. */
  const color = (name: string, own: string, over: Rgb = WHITE): Rgb | null => {
    const found = (grist[name] && read(grist[name])) || read(`var(${own})`)
    return found && mix(over, found.rgb, found.alpha)
  }
  const background = color("bg-default", "--background")
  if (!background) return {}
  const text = color("body", "--foreground", background)
  const dim = color("secondary", "--muted-foreground", background)
  const soft = color("bg-secondary", "--muted", background)
  const brand = color("primary", "--primary", background)
  const line = color("decoration-secondary", "--border", background)
  const input = color("decoration", "--input", background)
  const dark = text !== null && luminance(background) < luminance(text)
  const error = color(dark ? "error-light" : "error", "--destructive", background)
  if (!text || !dim || !soft || !brand || !line || !input || !error) return {}

  // A dark page raises its cards, as Grist's do; a light one keeps them on its background.
  const raised = dark ? mix(background, text, 0.07) : background
  // Grist's selection: its main colour at 15%.
  const accent = mix(background, brand, 0.15)

  // The widget's own chart colours, whose order keeps neighbours apart: read
  // backwards from the one closest to the main colour, which takes its place.
  const own = [1, 2, 3, 4, 5].map((n) => read(`var(--chart-${n})`)?.rgb).filter((c) => c !== undefined)
  const first = own.reduce((best, c, i) => (hueMatch(c, brand) > hueMatch(own[best]!, brand) ? i : best), 0)
  const charts = [brand, ...own.slice(0, first).reverse(), ...own.slice(first + 1).reverse()]

  const colors: Colors = { "muted-foreground": dim, destructive: error, input }
  const set = (rgb: Rgb, ...names: string[]) => names.forEach((name) => (colors[name] = rgb))
  // The page's background reads on the main colour as well as the main colour reads on it.
  set(background, "background", "primary-foreground", "sidebar-primary-foreground")
  set(raised, "card", "popover")
  set(soft, "muted", "secondary", "sidebar")
  set(accent, "accent", "sidebar-accent")
  set(line, "border", "sidebar-border")
  set(text, ...["", "card-", "popover-", "secondary-", "accent-", "sidebar-", "sidebar-accent-"].map((of) => `${of}foreground`))
  set(brand, "primary", "ring", "sidebar-primary", "sidebar-ring")
  charts.forEach((c, i) => set(c, `chart-${i + 1}`))
  return colors
}

/**
 * Moves the colours that carry text, or draw a control, to WCAG AA on what
 * the widgets draw them on. `at` reads one, null when nothing sets it.
 * `pasted`: a theme is over Grist's.
 * `buttons`: a pasted main colour as they keep it, at rest then under the pointer.
 */
function moveToAA(at: (name: string) => Rgb | null, set: (name: string, rgb: Rgb) => unknown, pasted: boolean, buttons?: readonly [Rgb, Rgb]) {
  const [page, ink] = [at("background"), at("foreground")]
  if (!page || !ink) return
  /** A strong colour, which a theme may paste for any surface, is no place for the page's own text. */
  const strong = (surface: Rgb) => pasted && contrast(surface, page) >= 2
  const tints = (...names: string[]) => names.map(at).filter((c) => c !== null && !strong(c)) as Rgb[]
  /** `under`: what it is drawn on first. It reads there, even in a theme where nothing reads on all the surfaces. */
  const move = (name: string, under: Rgb, others: (Rgb | ((color: Rgb) => Rgb))[], ratio = TEXT) => {
    const color = at(name)
    if (!color) return
    let moved = readableOn([under, ...others], color, ratio)
    if (pasted && contrast(moved, under) < ratio) moved = readableOn([under], color, ratio)
    if (String(moved) !== String(color)) set(name, moved)
  }
  const near = tints("card", "muted")
  move("input", page, tints("card"), CONTROL)
  const surfaces = [page, ...near, ...tints("popover", "secondary", "accent", "sidebar", "sidebar-accent")]
  const [card, input] = [at("card") ?? page, at("input")]
  // Where shadcn puts text: a field's fill in the dark is the input's colour at 30%.
  if (input && luminance(page) < luminance(ink)) surfaces.push(mix(card, input, 0.3))
  for (const part of ["", "sidebar-"]) {
    move(`${part}primary`, page, near)
    move(`${part}ring`, page, surfaces, CONTROL)
  }
  // On a destructive button, it is on its own tint, over a panel at worst.
  move("destructive", page, [...near, (c) => mix(card, c, 0.2)])
  for (const n of [1, 2, 3, 4, 5]) move(`chart-${n}`, page, [], CONTROL)
  if (buttons) move("primary-surface-foreground", buttons[0], [buttons[1]])
  move("foreground", page, surfaces)
  move("muted-foreground", page, surfaces)
  for (const surface of ["card", "popover", "primary", "secondary", "accent", "sidebar", "sidebar-primary", "sidebar-accent"]) {
    const [on, button] = [at(surface) ?? page, /primary/.test(surface)]
    // Grist's own main colour is moved until the page's colour reads on it.
    if (pasted || !button) move(`${surface}-foreground`, on, button || strong(on) ? [] : surfaces)
  }
}

/**
 * shadcn's variables for the page's `<html>`: Grist's theme, and over it the
 * one pasted for the document (`own`, one mode of it: pasted-theme.ts). Empty
 * when there is neither.
 */
export function shadcnTheme(grist: Readonly<Record<string, string>>, read: ReadColor, own: Readonly<Record<string, string>> = {}): Record<string, string> {
  const colors = gristColors(grist, read)
  const theme: Record<string, string> = {}
  if (colors.background) {
    if (grist["control-border-radius"]) theme["--radius"] = grist["control-border-radius"]
    // An organisation's own font isn't loaded in the widget's frame: without a fallback, the page would be in a serif one.
    if (grist["font-family"]) theme["--font-sans"] = `${grist["font-family"]}, sans-serif`
  }
  const set = (name: string, rgb: Rgb) => {
    colors[name] = rgb
    theme[`--${name}`] = css(rgb)
  }
  for (const [name, rgb] of Object.entries(colors)) set(name, rgb)
  if (!Object.keys(own).length && !colors.background) return {}

  /** A colour as it shows on the page, which is read first. */
  const over = (value: string | undefined) => {
    const found = value ? read(value) : null
    return found && mix(colors.background ?? WHITE, found.rgb, found.alpha)
  }
  for (const name of new Set(["--background", ...Object.keys(own)])) {
    const rgb = over(own[name])
    if (rgb) colors[name.slice(2)] = rgb
    // A colour that the browser doesn't know leaves the one under it.
    if (rgb || name === "--radius" || name === "--font-sans") theme[name] = own[name]!
  }
  const at = (name: string) => colors[name] ?? over(`var(--${name})`)
  // A pasted colour is a person's choice: it stays, unless they ask (ADJUST). What they left out goes with it, and reads.
  const adjust = own[ADJUST]
  const kept = (name: string) => !adjust && name in own && theme[name] === own[name]
  // Even then, the main colour stays as it is under a button's text, which moves instead: black or white reads on any colour.
  // Grist's own needs no second value: its buttons' text is the page's colour, so one reads where the other does.
  for (const part of adjust && over(own["--primary"]) ? ["", "-foreground"] : []) {
    const rgb = at(`primary${part}`)
    if (!rgb) continue
    colors[`primary-surface${part}`] = rgb
    theme[`--primary-surface${part}`] = theme[`--primary${part}`] ?? css(rgb)
  }
  const button = colors["primary-surface"]
  // The catalog's button takes 15% of the page's text under the pointer (_shared/ui/button.tsx). As written: a grey's hue counts in oklch.
  const hovered = button && over(`color-mix(in oklch, ${theme["--primary-surface"]}, ${theme["--foreground"] ?? "var(--foreground)"} 15%)`)
  moveToAA(at, (name, rgb) => kept(`--${name}`) || set(name, rgb), !!Object.keys(own).length, button && [button, hovered || button])
  return theme
}
