import { Fragment, useEffect, useId, useMemo, useState, type CSSProperties } from "react"

import { formatChrome, useChromeMessages, type GristChromeLocale } from "../../sdk/chrome-messages"
import { useGristRuntime, useGristState, type GristContextValue } from "../../sdk/use-grist"
import { applyTheme, documentThemes, siteOrigin } from "../document-theme"
import { shadcnTheme } from "../grist-theme"
import { ADJUST, COLOR_NAME, readTheme, themeIn, themeText } from "../pasted-theme"
import { useTheme, withColorReader } from "../widget-theme"
import { COLUMN, NOTE, SECTION, SECTION_TITLE, tokens } from "./tokens"
import { reason, useWork } from "./use-work"

const en = {
  title: "Theme",
  why: "Paste a shadcn theme: all the widgets of this document that come from {site} ({n}) take its colours, its corners and its font. Without one, they follow Grist's.",
  offer: "Other widgets of this document have this theme. This one doesn't yet.",
  missing: "This isn't a whole theme: no colour found in {blocks}.",
  hard: "As pasted, these colours are hard to read or to make out:",
  adjust: "Adjust the colours that are hard to read",
  adjusted: "Text, links and outlines become lighter or darker. Buttons keep their colour.",
  contrast: "You keep Grist's high contrast.",
  weight: "The document holds some of these widgets' pages, and each change of theme saves them again: {size} MB more in its history.",
  apply: "Apply the theme",
  remove: "Return to Grist's colours",
}
const fr: typeof en = {
  title: "Thème",
  why: "Collez un thème shadcn : tous les widgets de ce document qui viennent de {site} ({n}) prennent ses couleurs, ses arrondis et sa police. Sans thème, ils suivent celui de Grist.",
  offer: "D'autres widgets de ce document ont ce thème. Celui-ci ne l'a pas encore.",
  missing: "Ce n'est pas un thème entier : aucune couleur trouvée dans {blocks}.",
  hard: "Telles quelles, ces couleurs sont difficiles à lire ou à distinguer :",
  adjust: "Ajuster les couleurs difficiles à lire",
  adjusted: "Les textes, les liens et les contours deviennent plus clairs ou plus foncés. Les boutons gardent leur couleur.",
  contrast: "Vous gardez le contraste élevé de Grist.",
  weight: "Le document contient la page de certains de ces widgets, et chaque changement de thème les enregistre de nouveau : {size} Mo de plus dans son historique.",
  apply: "Appliquer le thème",
  remove: "Revenir aux couleurs de Grist",
}
const WORDS: Record<GristChromeLocale, typeof en> = { en, fr }

const BLOCKS = [["light", ":root"], ["dark", ".dark"]] as const
/** The switch, in the theme's own text: it goes wherever the theme goes. */
const ADJUST_LINE = `\n  ${ADJUST}: on;`
/** Grist's own page, under the theme in the mode that isn't shown. */
const GRIST_PAGE = {
  light: { "--background": "#fff", "--foreground": "#262633" },
  dark: { "--background": "#32323f", "--foreground": "#efefef" },
}

/** "Theme", in a widget's settings: only where it can be given to the document's other widgets, by someone who may write it. */
export function ThemeSettings() {
  const connection = useGristRuntime()!
  const { grantedAccess, readOnly } = useGristState(connection)
  return grantedAccess === "full" && !readOnly ? <DocumentTheme connection={connection} /> : null
}

function DocumentTheme({ connection }: { connection: GristContextValue }) {
  const { ownTheme, themeColors, highContrast } = useGristState(connection)
  const { resolvedTheme } = useTheme()
  const { locale } = useChromeMessages()
  const titleId = useId()
  const [themes, setThemes] = useState<Awaited<ReturnType<typeof documentThemes>>>([])
  const [typed, setTyped] = useState<string | null>(null)
  const { button, failure } = useWork()
  const t = (key: keyof typeof en, vars: Record<string, string> = {}) => formatChrome(WORDS[locale][key], vars)

  const look = () => documentThemes().then(setThemes, () => {})
  useEffect(() => void look(), [])

  // A widget added later finds the document's theme in the others' options.
  const given = ownTheme ?? (themes.find(({ theme }) => typeof theme === "string")?.theme as string | undefined)
  const text = typed ?? given ?? ""
  const { theme, missing, hard } = useMemo(() => {
    const pasted = readTheme(text)
    const missing = BLOCKS.flatMap(([mode, block]) => (Object.keys(pasted[mode]).some((name) => COLOR_NAME.test(name)) ? [] : [block]))
    if (missing.length) return { theme: null, missing, hard: [] }
    const hard = withColorReader((read) =>
      BLOCKS.flatMap(([mode, block]) => {
        const own: Record<string, string> = { ...themeIn(pasted, mode), [ADJUST]: "on" }
        const readable =
          mode === resolvedTheme
            ? shadcnTheme(themeColors, read, own)
            : // The page's own variables are the other mode's.
              shadcnTheme({}, (css) => (css.startsWith("var(") ? null : read(css)), { ...GRIST_PAGE[mode], ...own })
        /** A button's text is on the colour pasted. */
        const adjusted = (name: string) => readable[name.replace("primary-", "primary-surface-")] ?? readable[name]
        // The catalog draws nothing in a sidebar's colours.
        const names = Object.keys(own).filter((name) => COLOR_NAME.test(name) && !name.startsWith("--sidebar") && adjusted(name) !== own[name])
        return names.map((name, i) => (i ? name : `${block} ${name}`))
      })
    )
    return { theme: themeText(pasted), missing, hard }
  }, [text, themeColors, resolvedTheme])
  if (!themes.length) return null

  const change = theme === null ? [] : themes.filter((place) => place.theme !== theme)
  const weight = change.reduce((sum, place) => sum + place.weight, 0)
  const apply = (next: string | null) => () => applyTheme(connection, next).then(() => setTyped(null)).then(look)

  return (
    <section aria-labelledby={titleId} style={SECTION}>
      <style>{CODE_CSS}</style>
      <h2 id={titleId} style={SECTION_TITLE}>
        {t("title")}
      </h2>
      <div style={COLUMN}>
        <p style={NOTE}>{t("why", { site: new URL(siteOrigin()).host, n: String(themes.length) })}</p>
        <textarea aria-labelledby={titleId} className="gws-settings-code" rows={5} spellCheck={false} value={text} placeholder={":root { --primary: …; }\n.dark { --primary: …; }"} onChange={(e) => setTyped(e.target.value)} style={FIELD} />
        <div role="status" style={COLUMN}>
          {text && text === given && !ownTheme ? <span>{t("offer")}</span> : null}
          {text.trim() && missing.length ? <span style={{ color: tokens.destructive }}>{t("missing", { blocks: missing.join(", ") })}</span> : null}
          {theme && hard.length ? (
            <>
              <span>
                {t("hard")}
                {hard.map((name, i) => (
                  <Fragment key={i}>
                    {" "}
                    {/* A line would break after the two hyphens. */}
                    <span style={{ whiteSpace: "nowrap" }}>{hard[i + 1] ? `${name},` : name}</span>
                  </Fragment>
                ))}
              </span>
              <label className="gws-settings-switch">
                <input type="checkbox" role="switch" aria-describedby={`${titleId}-adjusted`} checked={theme.includes(ADJUST_LINE)} onChange={(e) => setTyped(e.target.checked ? theme.replace(":root {", `:root {${ADJUST_LINE}`) : theme.split(ADJUST_LINE).join(""))} />
                {t("adjust")}
              </label>
              <span id={`${titleId}-adjusted`} style={NOTE}>
                {t("adjusted")}
              </span>
            </>
          ) : null}
          {highContrast ? <span>{t("contrast")}</span> : null}
          {weight ? <span style={NOTE}>{t("weight", { size: (weight / 1e6).toLocaleString(locale, { maximumFractionDigits: 1 }) })}</span> : null}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
          {button(t("apply"), apply(theme), theme !== null && (change.length > 0 || theme !== ownTheme))}
          {given ? button(t("remove"), apply(null)) : null}
        </div>
        {failure ? (
          <p role="alert" style={{ margin: 0, color: tokens.destructive }}>
            {reason(failure)}
          </p>
        ) : null}
      </div>
    </section>
  )
}

/** Below 16 px in a field, a phone zooms in on it. */
const CODE_CSS = `
.gws-settings-code { font: 0.75rem/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; }
@media (pointer: coarse) { .gws-settings-code { font-size: 1rem; } }
.gws-settings-switch { display: flex; align-items: center; gap: 0.5rem; padding: 0.25rem 0; cursor: pointer; }
.gws-settings-switch input { appearance: none; flex: none; width: 2rem; margin: 0; padding: 1px; border: 1px solid color-mix(in srgb, currentColor 55%, transparent); border-radius: 1rem; font: inherit; cursor: inherit; }
.gws-settings-switch input::before { content: ""; display: block; width: 0; border: 0.4375rem solid; border-radius: 50%; }
.gws-settings-switch input:checked { border-color: ${tokens.primary}; background: var(--primary-surface, ${tokens.primary}); color: var(--primary-surface-foreground, ${tokens.primaryForeground}); }
.gws-settings-switch input:checked::before { margin-left: auto; }
.gws-settings-switch input:focus-visible { outline: 2px solid var(--ring, ${tokens.foreground}); outline-offset: 2px; }
`
const FIELD: CSSProperties = {
  boxSizing: "border-box",
  width: "100%",
  padding: "0.5rem",
  border: `1px solid var(--input, ${tokens.border})`,
  borderRadius: tokens.radius,
  background: "transparent",
  color: tokens.foreground,
}
