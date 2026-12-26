import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react"

import { useNearestGristState } from "../sdk/use-grist"
import { shadcnTheme, type ReadColor } from "./grist-theme"
import { readTheme, themeIn } from "./pasted-theme"

/** A theme choice: light, dark, or the system's. */
export type WidgetTheme = "light" | "dark" | "system"
/** The theme applied: `"system"` resolved to light or dark. */
export type ResolvedWidgetTheme = "light" | "dark"

/** What `useTheme()` returns. */
export type UseThemeResult = {
  /**
   * Inside Grist: Grist's theme, or `"system"` until Grist has sent it.
   * Outside Grist: the saved choice, `"system"` by default.
   */
  theme: WidgetTheme
  /** The theme applied to `<html class>`: `"system"` resolved to light or dark. */
  resolvedTheme: ResolvedWidgetTheme
  /**
   * Choose a theme outside Grist; it is saved in `localStorage`. Inside Grist
   * this does nothing: the widget follows Grist's theme.
   */
  setTheme: (theme: WidgetTheme) => void
}

const STORAGE_KEY = "theme"
const DARK_QUERY = "(prefers-color-scheme: dark)"
const THEMES: readonly WidgetTheme[] = ["light", "dark", "system"]

const ThemeContext = createContext<UseThemeResult | null>(null)

/**
 * The widget's current theme, for components that need it in JavaScript
 * (a toaster, a chart). Same shape as shadcn's `useTheme()`. Styles should
 * rely on the `dark` class that {@link mountGristWidget} keeps on `<html>`.
 * Outside a mounted widget (a unit test, for instance) it reports the
 * system theme and `setTheme` does nothing.
 */
export function useTheme(): UseThemeResult {
  const value = useContext(ThemeContext)
  return value ?? { theme: "system", resolvedTheme: systemTheme(), setTheme: noop }
}

/** How long a widget waits for Grist's theme before it shows in its own colours. */
const THEME_TIMEOUT_MS = 1000

/**
 * Inside Grist: Grist's theme, its colours included, and over it the one
 * pasted for the document. Grist sends its own first, as soon as the widget is
 * ready, then the options, which hold the other; until then nothing is drawn,
 * rather than colours that would change. A host that sends no theme gets the
 * widget's own colours, in the OS setting. Whoever chose Grist's high
 * contrast keeps it: they need it to read.
 */
export function EmbeddedThemeProvider({ children }: { children: ReactNode }) {
  const { state } = useNearestGristState()
  const system = useSystemTheme(state.theme === null)
  const resolvedTheme = state.theme ?? system
  const waiting = state.interaction === null && (state.connection === "connecting" || state.connection === "ready")
  const [drawn, setDrawn] = useState(false)
  useApplyTheme(waiting && !drawn ? null : resolvedTheme, state.themeColors, state.highContrast ? null : state.ownTheme)

  // The widget renders once the theme is on the page: what it reads from there is right the first time.
  useLayoutEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- the theme is on the page once this effect runs, not before
    if (!waiting) return setDrawn(true)
    const timer = setTimeout(() => setDrawn(true), THEME_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [waiting])

  const value = useMemo<UseThemeResult>(
    () => ({ theme: state.theme ?? "system", resolvedTheme, setTheme: noop }),
    [state.theme, resolvedTheme]
  )
  return <ThemeContext.Provider value={value}>{drawn ? children : null}</ThemeContext.Provider>
}

/**
 * Outside Grist (`pnpm dev`, the deployed release page): the saved choice,
 * the OS setting by default, and the `d` key to switch between light and
 * dark, as shadcn's theme provider does.
 */
export function StandaloneThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<WidgetTheme>(() => readStoredTheme() ?? "system")
  const system = useSystemTheme(theme === "system")
  const resolvedTheme = theme === "system" ? system : theme

  useApplyTheme(resolvedTheme)

  const setTheme = useCallback((next: WidgetTheme) => {
    writeStoredTheme(next)
    setThemeState(next)
  }, [])

  // `d` switches between light and dark, unless typing or using a shortcut.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key.toLowerCase() !== "d" || isEditableTarget(event.target)) return
      setThemeState((current) => {
        const currentResolved = current === "system" ? systemTheme() : current
        const next: WidgetTheme = currentResolved === "dark" ? "light" : "dark"
        writeStoredTheme(next)
        return next
      })
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  // Another tab saving a choice applies here too.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return
      setThemeState(isTheme(event.newValue) ? event.newValue : "system")
    }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [])

  const value = useMemo<UseThemeResult>(
    () => ({ theme, resolvedTheme, setTheme }),
    [theme, resolvedTheme, setTheme]
  )
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

/** The OS setting, kept current while `active`. */
function useSystemTheme(active: boolean): ResolvedWidgetTheme {
  const [theme, setTheme] = useState<ResolvedWidgetTheme>(systemTheme)

  useEffect(() => {
    if (!active || typeof window.matchMedia !== "function") return
    const query = window.matchMedia(DARK_QUERY)
    const onChange = () => setTheme(query.matches ? "dark" : "light")
    onChange()
    query.addEventListener("change", onChange)
    return () => query.removeEventListener("change", onChange)
  }, [active])

  return theme
}

/**
 * The one place a theme reaches the page: `light` or `dark` on `<html class>`,
 * which Tailwind's dark variant reads, and Grist's colours as shadcn's
 * variables on `<html style>`, over the widget's stylesheet, with the theme
 * pasted for the document on top.
 */
function useApplyTheme(theme: ResolvedWidgetTheme | null, gristColors: Record<string, string> = NONE, pasted: string | null = null) {
  useLayoutEffect(() => {
    if (!theme) return
    const root = document.documentElement
    const restoreTransitions = suspendTransitions()
    root.classList.remove(other(theme))
    root.classList.add(theme)
    const variables = pasted || Object.keys(gristColors).length ? withColorReader((read) => shadcnTheme(gristColors, read, themeIn(readTheme(pasted ?? ""), theme))) : {}
    for (const [name, value] of Object.entries(variables)) root.style.setProperty(name, value)
    restoreTransitions()
    return () => {
      for (const name of Object.keys(variables)) root.style.removeProperty(name)
    }
  }, [theme, gristColors, pasted])
}

const NONE: Record<string, string> = {}

/** Any CSS colour, `var()` and `color-mix()` included, as the browser computes it. */
export function withColorReader<T>(body: (read: ReadColor) => T): T {
  const probe = document.body.appendChild(document.createElement("span"))
  try {
    return body((css) => {
      probe.style.backgroundColor = ""
      // A mix is computed as "color(srgb r g b / a)" whatever the colour is written in; what is none, as "rgba(…)".
      probe.style.backgroundColor = `color-mix(in srgb, ${css}, ${css})`
      const [space, ...parts] = getComputedStyle(probe).backgroundColor.split(/[ /)]+/)
      const [r = 0, g = 0, b = 0, alpha = 1] = parts.filter(Boolean).map(Number)
      const channel = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255)
      return space === "color(srgb" && alpha ? { rgb: [channel(r), channel(g), channel(b)], alpha } : null
    })
  } finally {
    probe.remove()
  }
}

function systemTheme(): ResolvedWidgetTheme {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return "light"
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light"
}

function other(theme: ResolvedWidgetTheme): ResolvedWidgetTheme {
  return theme === "dark" ? "light" : "dark"
}

/** Switch themes without every color transition animating at once. */
function suspendTransitions(): () => void {
  const style = document.createElement("style")
  style.appendChild(
    document.createTextNode("*,*::before,*::after{-webkit-transition:none!important;transition:none!important}")
  )
  document.head.appendChild(style)
  return () => {
    window.getComputedStyle(document.body)
    requestAnimationFrame(() => requestAnimationFrame(() => style.remove()))
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || target.closest("input, textarea, select, [contenteditable='true']") !== null
}

function isTheme(value: string | null): value is WidgetTheme {
  return value !== null && (THEMES as readonly string[]).includes(value)
}

function readStoredTheme(): WidgetTheme | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return isTheme(value) ? value : null
  } catch {
    return null
  }
}

function writeStoredTheme(theme: WidgetTheme) {
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // Storage blocked (private mode, sandboxed iframe): the choice lasts for this page only.
  }
}

function noop() {}
