export type GristThemeName = "light" | "dark"

/**
 * Normalize theme from `grist.on("message")` host payloads (`msg.theme`).
 * Grist sends a theme object with `appearance`; some hosts may send a bare string.
 */
export function parseGristThemePayload(payload: unknown): GristThemeName | null {
  if (!payload || typeof payload !== "object") return null
  const raw = payload as Record<string, unknown>
  const top = raw.theme
  if (top === "light" || top === "dark") return top
  if (top && typeof top === "object") {
    const appearance = (top as Record<string, unknown>).appearance
    if (appearance === "light" || appearance === "dark") return appearance
  }
  return null
}

/** Whether the person chose Grist's high contrast (`HighContrastLight`). */
export const isHighContrast = (payload: unknown): boolean => /^HighContrast/.test(String((payload as { theme?: { name?: string } }).theme?.name))

/**
 * The theme's CSS values by name (`primary`, `bg-default`…), as the host sends
 * them: `{}` when it sends none.
 */
export function parseGristThemeColors(payload: unknown): Record<string, string> {
  const colors = (payload as { theme?: { colors?: unknown } } | null)?.theme?.colors
  if (!colors || typeof colors !== "object") return {}
  return Object.fromEntries(Object.entries(colors).filter((entry): entry is [string, string] => typeof entry[1] === "string"))
}
