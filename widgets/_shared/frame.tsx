/**
 * The page around a widget that shows a section's rows and opens one in its
 * form (the Gantt chart): its header, the panel, what it says before the rows
 * come and when Grist refuses a change. What is inside, the heart, is given
 * the rows and what it may do with them.
 *
 * Outside grist/, which every widget made from the template can install
 * (scripts/widgets/registry.mjs): one widget is on it, and it may still change.
 */
import { createContext, use, useMemo, useState, type ComponentType, type ReactNode } from "react"
import { createPortal } from "react-dom"

import { gristErrorText, useMessages, type GristColumnInfo, type GristRecordPatch, type UseGristResult } from "grist-widget-sdk"

import { useTableColumns } from "@shared/grist/form-settings"
import { messages as shared } from "@shared/grist/messages"
import { RecordSheet, type RecordSheetKey } from "@shared/grist/record-sheet"
import type { Settings, SettingsValues } from "@shared/grist/settings"
import { SettingsButton } from "@shared/grist/settings-view"
import { WidgetNote, WidgetShell } from "@shared/grist/shell"

/** `R`: a row, `GristWidgetRow<typeof widget>`. `S`: the settings, `typeof settings.all`. */
export type Heart<R, S> = {
  /** The section's, under the names the widget declares. A change shows before Grist has answered. */
  rows: readonly R[]
  /** The mapped ones, by the same names. What Grist says of them (label, choices) comes a moment after the rows. */
  columns: ReadonlyMap<string, GristColumnInfo>
  options: SettingsValues<S>
  /** Selects a row in Grist, and opens it in its form, called `name`. */
  open: (row: R, name: string) => void
  /** Changes a row. When Grist refuses, the page says why and the row goes back. */
  write: (row: R, values: GristRecordPatch<R>) => Promise<void>
}

const Header = createContext<{ count: HTMLElement | null; tools: HTMLElement | null }>({ count: null, tools: null })
const into = (place: HTMLElement | null, children: ReactNode) => place && createPortal(children, place)
/** What the heart counts, after the widget's title. */
export const Count = ({ children }: { children: ReactNode }) => into(use(Header).count, children)
/** The heart's own buttons, before the settings'. */
export const Tools = ({ children }: { children: ReactNode }) => into(use(Header).tools, children)

export function WidgetFrame<R extends { id: number }, S>({
  widget,
  settings,
  heart: Heart,
  t,
}: {
  widget: { useGrist: () => UseGristResult<R> }
  settings: Settings<S>
  heart: ComponentType<Heart<R, S>>
  /** The words only the widget can write, about what its rows are. */
  t: (key: RecordSheetKey | "title" | "saveFailed", vars?: Readonly<Record<string, string | number>>) => string
}) {
  const w = widget.useGrist()
  const g = useMessages(shared)
  const [count, setCount] = useState<HTMLElement | null>(null)
  const [tools, setTools] = useState<HTMLElement | null>(null)
  const header = useMemo(() => ({ count, tools }), [count, tools])
  const [error, setError] = useState<string | null>(null)
  const [opened, setOpened] = useState<{ id: number; name: string } | null>(null)
  // Read again each time a row opens: Grist sends a widget only its mapped columns, so a
  // column added or renamed since shows up in the next panel opened.
  const table = useTableColumns(w.listColumns, w.currentTableId, opened?.id)
  const columns = useMemo(
    () => new Map(Object.entries(w.mappings).flatMap(([name, colId]) => (typeof colId === "string" ? [[name, table.columns.get(colId) ?? { colId }] as const] : []))),
    [w.mappings, table.columns],
  )

  // A change stays until Grist answers: once it refuses, or sends the rows again
  // (`w.records`, new each time), the row says what it holds.
  const [changed, setChanged] = useState({ rows: w.records, by: NONE })
  const held = changed.rows === w.records ? changed.by : NONE
  const rows = useMemo(() => (w.mappedRecords ?? []).map((row) => (held.has(row.id) ? { ...row, ...held.get(row.id) } : row)), [w.mappedRecords, held])

  function open({ id }: R, name: string) {
    setError(null)
    void w.setCursorPosition({ rowId: id })
    setOpened({ id, name })
  }
  async function write({ id }: R, values: GristRecordPatch<R>) {
    setError(null)
    setChanged({ rows: w.records, by: new Map(held).set(id, values) })
    try {
      // The page says a failure itself.
      await w.updateRecord(id, values, { alert: false })
    } catch (err) {
      setError(t("saveFailed", { error: gristErrorText(err) }))
      setChanged((was) => ({ ...was, by: new Map([...was.by].filter(([, one]) => one !== values)) }))
    }
  }

  // Before Grist sends the rows, there is no telling whether there are any.
  if (!w.records) return <WidgetShell><WidgetNote>{g("loading")}</WidgetNote></WidgetShell>

  return (
    <WidgetShell bare>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-sm">
        <div className="flex items-baseline gap-2">
          <h1 className="font-medium max-sm:sr-only">{t("title")}</h1>
          <p ref={setCount} className="text-xs text-muted-foreground" />
        </div>
        <div className="flex items-center gap-2">
          <div ref={setTools} className="contents" />
          <SettingsButton />
        </div>
      </header>

      {error ? (
        <p role="alert" className="px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <Header value={header}>
        <Heart rows={rows} columns={columns} options={settings.read(w.widgetOptions)} open={open} write={write} />
      </Header>

      {opened ? (
        <RecordSheet key={opened.id} title={opened.name} rowId={opened.id} columns={table} onClose={() => setOpened(null)} onDelete={() => w.table.destroy(opened.id, { alert: false })} t={t} />
      ) : null}
    </WidgetShell>
  )
}

const NONE: ReadonlyMap<number, object> = new Map()
