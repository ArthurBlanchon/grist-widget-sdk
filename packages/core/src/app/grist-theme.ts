/**
 * Grist's theme as shadcn's variables (ADR 0008).
 *
 * Grist sends each widget its theme: light or dark, and some 500 CSS values
 * by name, an organisation's `custom.css` included. The names aren't a
 * contract: one that is missing leaves the widget's own value. The colours
 * aren't taken as they are either, white on Grist's green being 2.7:1: a
 * colour that carries text, or draws a control, is moved to WCAG AA.
 */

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

/**
 * shadcn's variables from the values Grist sent (`theme.colors`), for the
 * page's `<html>`. Empty when there is nothing to read them from.
 */
export function shadcnTheme(grist: Readonly<Record<string, string>>, read: ReadColor): Record<string, string> {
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
  const edge = color("decoration", "--input", background)
  const dark = text !== null && luminance(background) < luminance(text)
  const error = color(dark ? "error-light" : "error", "--destructive", background)
  if (!text || !dim || !soft || !brand || !line || !edge || !error) return {}

  // A dark page raises its cards, as Grist's do; a light one keeps them on its background.
  const raised = dark ? mix(background, text, 0.07) : background
  // Grist's selection: its main colour at 15%.
  const accent = mix(background, brand, 0.15)
  const input = readableOn([background, raised], edge, CONTROL)
  // Where shadcn puts text: a field's fill in the dark is the input's colour at 30%.
  const surfaces = [background, raised, soft, accent, ...(dark ? [mix(raised, input, 0.3)] : [])]

  // The widget's own chart colours, whose order keeps neighbours apart: read
  // backwards from the one closest to the main colour, which takes its place.
  const own = [1, 2, 3, 4, 5].map((n) => read(`var(--chart-${n})`)?.rgb).filter((c) => c !== undefined)
  const first = own.reduce((best, c, i) => (hueMatch(c, brand) > hueMatch(own[best]!, brand) ? i : best), 0)
  const charts = [brand, ...own.slice(0, first).reverse(), ...own.slice(first + 1).reverse()]

  const theme: Record<string, string> = {}
  const set = (rgb: Rgb, ...names: string[]) => names.forEach((name) => (theme[`--${name}`] = `rgb(${rgb.join(" ")})`))
  // The page's background reads on the main colour as well as the main colour reads on it.
  set(background, "background", "primary-foreground", "sidebar-primary-foreground")
  set(raised, "card", "popover")
  set(soft, "muted", "secondary", "sidebar")
  set(accent, "accent", "sidebar-accent")
  set(line, "border", "sidebar-border")
  set(input, "input")
  set(readableOn(surfaces, text), ...["", "card-", "popover-", "secondary-", "accent-", "sidebar-", "sidebar-accent-"].map((of) => `${of}foreground`))
  set(readableOn(surfaces, dim), "muted-foreground")
  set(readableOn([background, raised, soft], brand), "primary", "sidebar-primary")
  // On a destructive button, it is on its own tint, over a panel at worst.
  set(readableOn([background, raised, soft, (c) => mix(raised, c, 0.2)], error), "destructive")
  set(readableOn(surfaces, brand, CONTROL), "ring", "sidebar-ring")
  charts.forEach((c, i) => set(readableOn([background], c, CONTROL), `chart-${i + 1}`))
  if (grist["control-border-radius"]) theme["--radius"] = grist["control-border-radius"]
  // An organisation's own font isn't loaded in the widget's frame: without a fallback, the page would be in a serif one.
  if (grist["font-family"]) theme["--font-sans"] = `${grist["font-family"]}, sans-serif`
  return theme
}
