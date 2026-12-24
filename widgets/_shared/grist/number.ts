/**
 * A number as its column's settings in Grist write it: plain, with
 * thousands separators, a percentage, scientific or a currency; its
 * decimals; a negative in parentheses. Grist's own rules
 * (app/common/NumberFormat.ts), written in the person's language where Grist
 * uses the document's. A currency the column doesn't name is the
 * document's, which a widget can't read: the amount is written without a
 * symbol.
 */

/** A Numeric or Int column's number format, read once from its settings. */
export type NumberStyle = {
  mode?: "currency" | "decimal" | "percent" | "scientific"
  parens: boolean
  decimals?: number
  maxDecimals?: number
  currency?: string
  /** What tells this format from another: a format is made once for each, and each language. */
  key: string
}

const MODES = ["currency", "decimal", "percent", "scientific"] as const
const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined)
const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max)

/** The format of a column's numbers; undefined for a column that isn't Numeric or Int. */
export function numberStyle(type: string | undefined, widgetOptions: Record<string, unknown> | undefined | null): NumberStyle | undefined {
  const base = (type ?? "").split(":")[0]
  if (base !== "Numeric" && base !== "Int") return undefined
  const o = widgetOptions ?? {}
  const style = {
    mode: MODES.find((m) => m === o.numMode),
    parens: o.numSign === "parens",
    // Grist's integer column asks for no decimal unless its settings say more.
    decimals: count(o.decimals) ?? (base === "Int" ? 0 : undefined),
    maxDecimals: count(o.maxDecimals),
    currency: typeof o.currency === "string" && o.currency ? o.currency : undefined,
  }
  return { ...style, key: JSON.stringify(style) }
}

function build(locale: string, style: NumberStyle, currency = style.currency): Intl.NumberFormat {
  const { mode } = style
  const options: Intl.NumberFormatOptions =
    mode === "currency"
      ? currency
        ? { style: "currency", currency, currencyDisplay: "narrowSymbol" }
        : { useGrouping: true, minimumFractionDigits: 2, maximumFractionDigits: 2 }
      : mode === "decimal"
        ? { useGrouping: true }
        : mode === "percent"
          ? { style: "percent" }
          : mode === "scientific"
            ? { notation: "scientific" }
            : { useGrouping: false }
  if (style.decimals !== undefined) {
    options.minimumFractionDigits = clamp(style.decimals, 0, 20)
    // The most can't be under the least: the format made below says what the mode implies.
    delete options.maximumFractionDigits
  }
  const least = new Intl.NumberFormat(locale, options).resolvedOptions().minimumFractionDigits ?? 0
  if (style.maxDecimals !== undefined) options.maximumFractionDigits = clamp(style.maxDecimals, least, 20)
  else if (!mode) options.maximumFractionDigits = clamp(10, least, 20)
  return new Intl.NumberFormat(locale, options)
}

// Making an Intl format costs far more than using it, and a list is thousands of cells.
const formats = new Map<string, Intl.NumberFormat>()

/** `value` as `style` writes it, in `locale`. */
export function numberText(value: number, style: NumberStyle, locale: string | undefined): string {
  const key = `${locale ?? ""} ${style.key}`
  let format = formats.get(key)
  if (!format) {
    try {
      format = build(locale ?? "en", style)
    } catch {
      // A currency code Intl doesn't take: the amount without it.
      format = build(locale ?? "en", style, "")
    }
    formats.set(key, format)
  }
  if (!style.parens) return format.format(value)
  return value >= 0 ? format.format(value) : `(${format.format(-value)})`
}
