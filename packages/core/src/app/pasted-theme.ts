/**
 * The theme someone pasted for the document's widgets (ADR 0008): the text
 * shadcn's sites give, a `:root` and a `.dark` block.
 *
 * It comes from anywhere and ends in the page's styles, so one function reads
 * it, when it is pasted and each time a widget opens, whoever wrote it in the
 * document. Only shadcn's own variables pass (and ADJUST), and only values that name
 * nothing: a colour in figures, a size, the names of fonts. No other
 * parenthesis than a colour's, so no `url()`, `var()` nor `image-set()`.
 */

/** The variables of a theme, by name, for each of its two modes. */
export type PastedTheme = Record<"light" | "dark", Record<string, string>>

/** Ours, beside shadcn's: `on` when someone asked that the pasted colours be adjusted where they are hard to read (grist-theme.ts). */
export const ADJUST = "--adjust-contrast"
export const COLOR_NAME = /^--(background|foreground|(card|popover|primary|secondary|muted|accent)(-foreground)?|destructive|border|input|ring|chart-[1-5]|sidebar(-(foreground|border|ring|(primary|accent)(-foreground)?))?)$/
const COLOR = /^(#[\da-f]{3,8}|(rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(([\d.,/%\se+-]|deg|none)+\))$/i
/** How shadcn wrote a colour until 2025: the figures of an `hsl()`, alone. */
const HSL_FIGURES = /^[\d.]+(deg)?\s+[\d.]+%\s+[\d.]+%(\s*\/\s*[\d.]+%?)?$/
const SIZE = /^(0|\d*\.?\d+(px|rem|em))$/
const FONTS = /^[\w\s"',-]+$/

function kept(name: string, value: string): string | null {
  if (name === "--radius") return SIZE.test(value) ? value : null
  // A font isn't loaded: without a fallback, a page where it isn't installed would be in a serif one.
  if (name === "--font-sans") return FONTS.test(value) ? (/\bsans-serif$/.test(value) ? value : `${value}, sans-serif`) : null
  if (name === ADJUST) return value === "on" ? value : null
  if (!COLOR_NAME.test(name)) return null
  return COLOR.test(value) ? value : HSL_FIGURES.test(value) ? `hsl(${value})` : null
}

/** What a pasted text sets. */
export function readTheme(text: string): PastedTheme {
  const theme: PastedTheme = { light: {}, dark: {} }
  for (const block of text.replace(/\/\*[\s\S]*?\*\//g, "").split("}")) {
    // The innermost block, after what an `@import` or an `@layer` puts before it.
    const [before = "", body = ""] = block.split("{").slice(-2)
    const selector = before.split(";").pop()!.trim()
    const mode = selector === ":root" ? theme.light : selector === ".dark" ? theme.dark : null
    for (const line of mode ? body.split(";") : []) {
      const [, name, given] = /^\s*(--[\w-]+)\s*:([\s\S]*)$/.exec(line) ?? []
      const value = name && kept(name, given!.trim().replace(/\s+/g, " "))
      if (value) mode![name!] = value
    }
  }
  return theme
}

/** One mode's variables. What isn't a colour is written once, in `:root`, for both. */
export function themeIn(theme: PastedTheme, mode: keyof PastedTheme): Record<string, string> {
  return { ...Object.fromEntries(Object.entries(theme.light).filter(([name]) => !COLOR_NAME.test(name))), ...theme[mode] }
}

/** The theme as the document keeps it: what was read of it, written again. */
export function themeText({ light, dark }: PastedTheme): string {
  const block = (selector: string, values: Record<string, string>) => `${selector} {\n${Object.entries(values).map(([name, value]) => `  ${name}: ${value};\n`).join("")}}\n`
  return block(":root", light) + block(".dark", dark)
}
