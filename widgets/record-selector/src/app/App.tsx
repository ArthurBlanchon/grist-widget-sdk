import { useMemo, useState, type KeyboardEvent } from "react"

import { defineGristWidget, useMessages, useWidgetLanguage, type GristCell } from "grist-widget-sdk"

import { LOCALES } from "@shared/i18n"
import { Input } from "@shared/ui/input"
import { reportUrl } from "@shared/report-url"

import { messages } from "./messages"
import { cellLine, useCellLabels } from "@shared/grist/cell"
import { SettingsButton } from "@shared/grist/settings-view"
import { WidgetNote, WidgetShell } from "@shared/grist/shell"
import { matches, normalize } from "./search"

export const widget = defineGristWidget({
  title: "Record selector",
  description: "Find a row by typing part of its name, and pick it: linked widgets follow.",
  reportUrl: reportUrl(),
  languages: LOCALES,
  requiredAccess: "read table",
  // It is there to drive the page's other sections: say so when none follows it.
  requiredLinking: "source",
  allowSelectBy: true,
  columns: [
    { name: "Title", title: "Title" },
    { name: "Subtitle", optional: true, title: "Subtitle" },
    { name: "Search", optional: true, allowMultiple: true, title: "More columns to search" },
  ],
})

/** The most results listed at once: a longer list is a search to narrow. */
export const MAX_RESULTS = 200

type Result = { id: number; title: string; subtitle: string; fields: string[] }

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const locale = useWidgetLanguage()
  const number = useMemo(() => new Intl.NumberFormat(locale), [locale])
  const yesNo = useCellLabels()
  const [query, setQuery] = useState("")
  const [active, setActive] = useState(0)

  const rows = useMemo<Result[]>(
    () =>
      (w.mappedRecords ?? []).map(({ id, cells }) => {
        // What is listed is what the search looks in.
        const text = (cell: GristCell) => cellLine(cell, undefined, yesNo)
        const title = text(cells.Title).trim()
        const subtitle = cells.Subtitle ? text(cells.Subtitle) : ""
        return { id, title: title || t("untitled"), subtitle, fields: [title, subtitle, ...(cells.Search ?? []).map(text)] }
      }),
    [w.mappedRecords, t, yesNo],
  )
  const q = normalize(query.trim())
  const matching = useMemo(() => rows.filter((r) => matches(q, r.fields)), [rows, q])
  const shown = matching.slice(0, MAX_RESULTS)
  const current = Math.min(active, Math.max(shown.length - 1, 0))

  const pick = (row: Result) => void w.setCursorPosition({ rowId: row.id })

  function onKey(e: KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault()
      const delta = e.key === "ArrowDown" ? 1 : -1
      setActive(Math.min(Math.max(current + delta, 0), Math.max(shown.length - 1, 0)))
    } else if (e.key === "Enter" && shown[current]) {
      e.preventDefault()
      pick(shown[current])
    }
  }

  return (
    <WidgetShell>
      <div className="flex items-center gap-2">
        <Input
          type="search"
          role="combobox"
          aria-label={t("search")}
          aria-controls="results"
          aria-expanded={shown.length > 0}
          aria-activedescendant={shown[current] ? `result-${shown[current].id}` : undefined}
          placeholder={t("searchPlaceholder")}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          onKeyDown={onKey}
        />
        <SettingsButton />
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {q ? t("matches", { n: number.format(matching.length), total: number.format(rows.length) }) : t("count", { n: rows.length })}
      </p>

      {rows.length === 0 ? (
        <WidgetNote>{t("empty")}</WidgetNote>
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("noMatch", { q: query.trim() })}</p>
      ) : (
        <ul id="results" role="listbox" aria-label={t("results")} className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
          {shown.map((row, i) => (
            <li
              key={row.id}
              id={`result-${row.id}`}
              role="option"
              aria-selected={i === current}
              aria-current={w.record?.id === row.id ? "true" : undefined}
              data-current={w.record?.id === row.id ? "" : undefined}
              onClick={() => {
                setActive(i)
                pick(row)
              }}
              onMouseEnter={() => setActive(i)}
              className="cursor-pointer rounded-md px-3 py-2 aria-selected:bg-accent data-current:font-semibold data-current:ring-1 data-current:ring-primary"
            >
              <span className="block truncate text-sm">{row.title}</span>
              {row.subtitle ? <span className="block truncate text-xs text-muted-foreground">{row.subtitle}</span> : null}
            </li>
          ))}
        </ul>
      )}

      {matching.length > MAX_RESULTS ? (
        <p className="text-xs text-muted-foreground">{t("capped", { shown: number.format(MAX_RESULTS), n: number.format(matching.length) })}</p>
      ) : null}
    </WidgetShell>
  )
}
