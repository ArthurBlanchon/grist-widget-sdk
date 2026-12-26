import { Component, createContext, useContext, useId, type CSSProperties, type ReactNode } from "react"

import { useChromeMessages } from "../../sdk/chrome-messages"
import { httpUrl } from "../../sdk/helpers/http-url"
import { PAGE, SAVED } from "../saved"
import { SavedInDocument } from "./about-saved"
import { BUTTON_CSS, pageStyle, tokens } from "./tokens"

/**
 * The widget's `reportUrl` (its declaration's), checked: http(s) only. The
 * chrome links it where something went wrong; nothing is sent anywhere.
 */
const ReportUrlContext = createContext<string | undefined>(undefined)

export function ReportUrlProvider({ url, children }: { url: string | undefined; children: ReactNode }) {
  return <ReportUrlContext.Provider value={httpUrl(url)}>{children}</ReportUrlContext.Provider>
}

/** "Report a problem", to the widget's `reportUrl` in a new tab; nothing when it has none. */
export function ReportProblemLink({ style }: { style?: CSSProperties }) {
  const url = useContext(ReportUrlContext)
  const { locale, t } = useChromeMessages()
  if (!url) return null
  return (
    <a lang={locale} href={url} target="_blank" rel="noopener noreferrer" style={{ color: "inherit", textDecoration: "underline", ...style }}>
      {t.reportProblem}
    </a>
  )
}

/** "About this widget", last in its Settings view: where it lives, when a document can hold it, and where to report a problem. */
export function AboutWidget() {
  const { t } = useChromeMessages()
  const titleId = useId()
  if (!useContext(ReportUrlContext) && !SAVED) return null
  return (
    <section aria-labelledby={titleId} style={ABOUT}>
      <h2 id={titleId} style={ABOUT_TITLE}>
        {t.aboutWidget}
      </h2>
      {SAVED ? <SavedInDocument /> : null}
      <ReportProblemLink style={{ display: "inline-block", marginTop: SAVED ? "0.5rem" : 0, lineHeight: "24px" }} />
    </section>
  )
}

const ABOUT: CSSProperties = { marginTop: "1rem", paddingTop: "0.75rem", borderTop: `1px solid ${tokens.border}` }
const ABOUT_TITLE: CSSProperties = { margin: "0 0 0.25rem", fontSize: "0.75rem", fontWeight: 500, letterSpacing: "0.025em", textTransform: "uppercase", color: tokens.mutedForeground }

type CrashState = { crashed: boolean }

/**
 * What the widget shows when it throws while rendering, instead of a blank
 * panel: that it stopped working, a button to reload it, and the report
 * link. The error stays uncaught for everything else: it is reported again
 * outside React (`reportError`), so a test runner (renderWithGrist), the
 * real-Grist check and the browser's console see it as before.
 */
export class WidgetCrashBoundary extends Component<{ inSettings?: boolean; children: ReactNode }, CrashState> {
  state: CrashState = { crashed: false }

  static getDerivedStateFromError(): CrashState {
    return { crashed: true }
  }

  componentDidCatch(error: unknown) {
    if (typeof reportError === "function") reportError(error)
    else
      setTimeout(() => {
        throw error
      })
  }

  render() {
    if (!this.state.crashed) return this.props.children
    return <CrashScreen inSettings={this.props.inSettings} />
  }
}

function CrashScreen({ inSettings }: { inSettings?: boolean }) {
  const { locale, t } = useChromeMessages()
  return (
    <div role="alert" lang={locale} style={{ ...pageStyle, padding: "1.5rem", gap: "0.75rem", color: tokens.foreground }}>
      <h2 style={{ margin: 0, fontSize: "1rem", fontWeight: 600 }}>{t.crashTitle}</h2>
      <p style={{ margin: 0, fontSize: "0.875rem", color: tokens.mutedForeground }}>{t.crashMessage}</p>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "1rem", fontSize: "0.875rem" }}>
        <button type="button" onClick={() => window.location.reload()} style={buttonStyle}>
          {t.crashReload}
        </button>
        <ReportProblemLink />
      </div>
      {/* Its settings can't be opened from here, and no fix reaches a saved widget by itself. In the settings, "About this widget" is just below. */}
      {SAVED && PAGE.at && !inSettings ? (
        <div style={{ fontSize: "0.875rem" }}>
          <style>{BUTTON_CSS}</style>
          <SavedInDocument />
        </div>
      ) : null}
    </div>
  )
}

const buttonStyle: CSSProperties = {
  border: `1px solid ${tokens.border}`,
  borderRadius: tokens.radius,
  background: tokens.primary,
  color: tokens.primaryForeground,
  cursor: "pointer",
  font: "inherit",
  fontWeight: 500,
  padding: "0.375rem 0.75rem",
}
