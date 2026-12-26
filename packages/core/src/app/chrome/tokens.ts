import type { CSSProperties } from "react"

/**
 * The chrome's colours and radius: shadcn's CSS variables, so the pages
 * follow a widget's theme (light, dark, its own palette) without depending
 * on its Tailwind config, with neutral fallbacks for a widget without them.
 * Same approach as GristBoundaryScreen.
 */
const token = (name: string, fallback: string) => `var(--${name}, ${fallback})`

export const tokens = {
  background: token("background", "#ffffff"),
  foreground: token("foreground", "#0a0a0a"),
  card: token("card", "#ffffff"),
  mutedForeground: token("muted-foreground", "#737373"),
  border: token("border", "#e5e5e5"),
  primary: token("primary", "#171717"),
  primaryForeground: token("primary-foreground", "#fafafa"),
  destructive: token("destructive", "#dc2626"),
  radius: token("radius", "0.625rem"),
} as const

/** The settings view's buttons and switches, and those of "About this widget" on the crash screen. */
export const CONTROLS_CSS = `.gws-settings-button {
  justify-self: start; white-space: nowrap; padding: 0.375rem 0.75rem;
  border: 1px solid color-mix(in srgb, currentColor 35%, transparent); border-radius: ${tokens.radius};
  background: transparent; color: ${tokens.foreground}; font: inherit; font-weight: 500; cursor: pointer;
}
.gws-settings-button:disabled { opacity: 0.5; cursor: default; }
.gws-settings-button:enabled:hover { background: var(--accent, rgb(0 0 0 / 0.05)); }
.gws-settings-button:focus-visible { outline: 2px solid var(--ring, ${tokens.foreground}); outline-offset: 2px; }
.gws-settings-switch { display: flex; align-items: center; gap: 0.5rem; padding: 0.25rem 0; cursor: pointer; }
.gws-settings-switch input { appearance: none; flex: none; width: 2rem; margin: 0; padding: 1px; border: 1px solid color-mix(in srgb, currentColor 55%, transparent); border-radius: 1rem; font: inherit; cursor: inherit; }
.gws-settings-switch input::before { content: ""; display: block; width: 0; border: 0.4375rem solid; border-radius: 50%; }
.gws-settings-switch input:checked { border-color: ${tokens.primary}; background: var(--primary-surface, ${tokens.primary}); color: var(--primary-surface-foreground, ${tokens.primaryForeground}); }
.gws-settings-switch input:checked::before { margin-left: auto; }
.gws-settings-switch input:focus-visible { outline: 2px solid var(--ring, ${tokens.foreground}); outline-offset: 2px; }
`

/** What the settings view shows after the widget's own settings: the theme, "About this widget". */
export const SECTION: CSSProperties = { marginTop: "1rem", paddingTop: "0.75rem", borderTop: `1px solid ${tokens.border}` }
export const SECTION_TITLE: CSSProperties = { margin: "0 0 0.25rem", fontSize: "0.75rem", fontWeight: 500, letterSpacing: "0.025em", textTransform: "uppercase", color: tokens.mutedForeground }

export const COLUMN: CSSProperties = { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "0.5rem", overflowWrap: "anywhere" }
export const NOTE: CSSProperties = { margin: 0, color: tokens.mutedForeground }

export const pageStyle: CSSProperties = {
  boxSizing: "border-box",
  display: "flex",
  flexDirection: "column",
  justifyContent: "center",
  maxWidth: "28rem",
  minHeight: "100%",
  margin: "0 auto",
  padding: "4rem 1.5rem",
  color: tokens.foreground,
  font: "inherit",
}

export const eyebrowStyle: CSSProperties = {
  margin: "0 0 0.5rem",
  textAlign: "center",
  fontSize: "0.875rem",
  fontWeight: 500,
  color: tokens.mutedForeground,
}

export const headingStyle: CSSProperties = {
  margin: 0,
  textAlign: "center",
  fontSize: "1.5rem",
  fontWeight: 600,
  letterSpacing: "-0.01em",
}

export const leadStyle: CSSProperties = {
  margin: "0.75rem auto 2rem",
  maxWidth: "24rem",
  textAlign: "center",
  fontSize: "0.875rem",
  lineHeight: 1.5,
  color: tokens.mutedForeground,
}

export const cardStyle: CSSProperties = {
  boxSizing: "border-box",
  marginBottom: "1rem",
  padding: "1.25rem",
  border: `1px solid ${tokens.border}`,
  borderRadius: tokens.radius,
  background: tokens.card,
}

export const cardTitleStyle: CSSProperties = {
  margin: "0 0 0.375rem",
  fontSize: "1rem",
  fontWeight: 600,
}

export const cardTextStyle: CSSProperties = {
  margin: 0,
  fontSize: "0.875rem",
  lineHeight: 1.5,
  color: tokens.mutedForeground,
}

export const codeStyle: CSSProperties = {
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  fontSize: "0.8125rem",
  color: tokens.foreground,
}
