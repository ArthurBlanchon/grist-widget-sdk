import { useEffect, useMemo, useRef, useState } from "react"

import { defineGristWidget, gristCellText, useMessages } from "grist-widget-sdk"

import { LOCALES } from "@shared/i18n"
import { Alert, AlertDescription } from "@shared/ui/alert"
import { Button } from "@shared/ui/button"
import { reportUrl } from "@shared/report-url"
import { WidgetNote, WidgetShell } from "@shared/grist/shell"

import { messages } from "./messages"
import { renderDiagram } from "./render"
import { flowchart } from "./source"

export const widget = defineGristWidget({
  title: "Mermaid diagram",
  description: "A Mermaid diagram written in the selected row's cell, or a flowchart drawn from the rows' From and To columns.",
  reportUrl: reportUrl(),
  languages: LOCALES,
  requiredAccess: "read table",
  cells: true,
  columns: [
    { name: "Diagram", type: "Text", optional: true, title: "Mermaid source (cell mode)" },
    { name: "From", optional: true, title: "From (rows mode: an arrow per row)" },
    { name: "To", optional: true, title: "To" },
    { name: "Label", optional: true, title: "Arrow label" },
  ],
})

/** The theme as the SDK sets it on the page: light or dark, and Grist's colours. */
const pageTheme = () => `${document.documentElement.className} ${document.documentElement.style.cssText}`

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const holder = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [svg, setSvg] = useState<SVGSVGElement | null>(null)
  const [theme, setTheme] = useState(pageTheme)

  const rowsMode = Boolean(w.mappings.From && w.mappings.To)
  const chart = useMemo(() => (rowsMode ? flowchart(w.mappedRecords ?? []) : null), [rowsMode, w.mappedRecords])
  const source = chart ? chart.source : (w.mappedRecord?.Diagram ?? "").trim()

  // Grist's theme changes the colours the diagram is drawn with.
  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(pageTheme()))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!source) return
    let live = true
    renderDiagram(source).then(
      (out) => {
        if (!live) return
        setError(null)
        setSvg(out)
      },
      (err: unknown) => {
        if (!live) return
        setSvg(null)
        setError(err instanceof Error ? err.message : String(err))
      },
    )
    return () => {
      live = false
    }
  }, [source, theme])

  useEffect(() => {
    holder.current?.replaceChildren(...(svg ? [svg] : []))
  }, [svg])

  function download() {
    if (!svg) return
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }))
    const a = document.createElement("a")
    a.href = url
    a.download = "diagram.svg"
    a.click()
    URL.revokeObjectURL(url)
  }

  if (!source) {
    const cell = w.mappedRecord?.cells.Diagram
    const inCell = cell && cell.kind !== "empty" && cell.kind !== "text" ? t("noText", { cell: gristCellText(cell) }) : t("emptyCell")
    const empty = rowsMode ? t("noRows") : w.mappings.Diagram ? (w.record ? inCell : t("noRow")) : t("howTo")
    return <WidgetShell><WidgetNote>{empty}</WidgetNote></WidgetShell>
  }

  return (
    <WidgetShell>
      <header className="flex items-center gap-2">
        <p className="flex-1 text-xs text-muted-foreground">{rowsMode ? t("fromRows") : t("fromCell")}</p>
        <Button size="sm" variant="outline" disabled={!svg} onClick={download}>
          {t("download")}
        </Button>
      </header>
      {chart && chart.edges < chart.rows ? (
        <p role="status" className="text-xs text-muted-foreground">
          {t("partial", { drawn: chart.edges, rows: chart.rows })}
        </p>
      ) : null}
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{t("syntax", { error })}</AlertDescription>
        </Alert>
      ) : null}
      {/* Focusable: a diagram larger than the panel scrolls, from the keyboard too. */}
      <div ref={holder} role="img" tabIndex={0} aria-label={t("diagram")} className="flex min-h-0 flex-1 items-center justify-center overflow-auto rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&_svg]:h-auto [&_svg]:max-w-full" />
    </WidgetShell>
  )
}
