import { useEffect, useMemo, useState } from "react"

import { defineGristWidget, gristCellText, gristErrorText, useMessages, useWidgetLanguage, type GristCell, type GristColumnInfo, type GristRow } from "grist-widget-sdk"

import { messages as shared } from "@shared/grist/messages"
import { LOCALES } from "@shared/i18n"
import { Alert, AlertDescription } from "@shared/ui/alert"
import { Button } from "@shared/ui/button"
import { NativeSelect, NativeSelectOption } from "@shared/ui/native-select"
import { RadioGroup, RadioGroupItem } from "@shared/ui/radio-group"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@shared/ui/tabs"
import { reportUrl } from "@shared/report-url"
import { SettingsButton } from "@shared/grist/settings-view"
import { WidgetNote, WidgetShell } from "@shared/grist/shell"

import { defaultKeep, findGroups, type Mode } from "./match"
import { columnReport, planMerge, type ColumnReport, type Plan, type Reader, type Refusal } from "./merge"
import { messages } from "./messages"

export const widget = defineGristWidget({
  title: "Duplicate finder",
  description: "Find the rows that are the same on key columns, exactly or approximately, and merge them; with a data-quality report per column.",
  reportUrl: reportUrl(),
  languages: LOCALES,
  requiredAccess: "full",
  columns: [{ name: "Keys", allowMultiple: true, title: "Columns that identify a row" }],
})

/** Groups listed at a time, and rows shown in a group (the others are merged with it all the same). */
const GROUPS_SHOWN = 20
const ROWS_SHOWN = 10

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const locale = useWidgetLanguage()
  const number = useMemo(() => new Intl.NumberFormat(locale), [locale])
  const s = useMessages(shared)
  const keys = useMemo(() => (Array.isArray(w.mappings.Keys) ? w.mappings.Keys : typeof w.mappings.Keys === "string" ? [w.mappings.Keys] : []), [w.mappings.Keys])
  const records = w.records
  const rows = useMemo(() => records ?? [], [records])
  const [mode, setMode] = useState<Mode>("exact")
  const groups = useMemo(() => (keys.length ? findGroups(rows, keys, mode) : []), [rows, keys, mode])
  const [chosen, setChosen] = useState<Record<string, number>>({})
  const [pending, setPending] = useState<{ group: string; plan: Plan | null } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<number | null>(null)
  const [listed, setListed] = useState(GROUPS_SHOWN)
  const [open, setOpen] = useState<string | null>(null)
  const [tab, setTab] = useState("duplicates")
  const [report, setReport] = useState<ColumnReport[] | null>(null)

  const tableId = w.currentTableId
  const { listTables, listColumns, fetchRows } = w
  const reader = useMemo<Reader>(
    () => ({ listTables: () => listTables(), listColumns: (id) => listColumns(id), fetchTable: (id) => fetchRows(id, { columnar: true }) }),
    [listTables, listColumns, fetchRows],
  )

  useEffect(() => {
    if (tab !== "report" || !tableId) return
    let live = true
    columnReport(reader, tableId).then(
      (r) => live && setReport(r),
      (err: unknown) => live && setError(gristErrorText(err)),
    )
    return () => {
      live = false
    }
  }, [tab, tableId, reader, records])

  // Grist sends the section only its mapped columns (the keys): the other
  // cells, which decide the row to keep, come from the table, again on each change.
  const [full, setFull] = useState<{ tableId: string; rows: ReadonlyMap<number, GristRow>; columns: ReadonlyMap<string, GristColumnInfo> } | null>(null)
  useEffect(() => {
    if (!tableId) return
    let live = true
    Promise.all([fetchRows(tableId), listColumns(tableId)]).then(
      ([all, columns]) => live && setFull({ tableId, rows: new Map(all.map((r) => [r.id, r])), columns: new Map(columns.map((c) => [c.colId, c])) }),
      (err: unknown) => live && setError(gristErrorText(err)),
    )
    return () => {
      live = false
    }
  }, [fetchRows, listColumns, tableId, records])
  const table = full && full.tableId === tableId ? full : null

  /** A key as the table shows it. */
  const said = (cell: GristCell | undefined, colId: string) =>
    (cell?.kind === "bool" ? s(cell.value ? "yes" : "no") : cell && gristCellText(cell, table?.columns.get(colId))) || t("blank")

  const idOf = (g: GristRow[]) => g.map((r) => r.id).join(",")
  const keepOf = (g: GristRow[]) => {
    const c = chosen[idOf(g)]
    return c !== undefined && g.some((r) => r.id === c) ? c : defaultKeep(g.map((r) => table?.rows.get(r.id) ?? r))
  }

  function refuse({ refused, where }: Refusal) {
    const list = where.join(", ")
    setPending(null)
    setError(refused === "gone" ? t("gone", { rows: list }) : t(refused, { columns: list }))
  }

  async function prepare(g: GristRow[]) {
    if (!tableId) return
    const keep = keepOf(g)
    setPending({ group: idOf(g), plan: null })
    setError(null)
    setDone(null)
    try {
      const plan = await planMerge(reader, tableId, keep, g.map((r) => r.id).filter((id) => id !== keep))
      if ("refused" in plan) refuse(plan)
      else setPending({ group: idOf(g), plan })
    } catch (err) {
      setPending(null)
      setError(t("failed", { error: gristErrorText(err) }))
    }
  }

  async function merge(group: string, plan: Plan) {
    if (!tableId) return
    setBusy(true)
    setError(null)
    try {
      // The plan again, from what the document holds now: a value or a reference added since would be lost.
      const now = await planMerge(reader, tableId, plan.keep, plan.remove)
      if ("refused" in now) return refuse(now)
      if (now.from !== plan.from) {
        setPending({ group, plan: now })
        return setError(t("changed"))
      }
      // One applyActions call: one action in Grist, so one undo there.
      await w.applyActions(plan.actions, { alert: false })
      setDone(plan.remove.length)
      setPending(null)
    } catch (err) {
      setError(t("failed", { error: gristErrorText(err) }))
    } finally {
      setBusy(false)
    }
  }

  if (!keys.length) return <WidgetShell><WidgetNote>{t("howTo")}</WidgetNote></WidgetShell>

  const shown = groups.slice(0, listed)
  // A group that changed under its confirmation takes it away: the others can be merged.
  const asking = shown.some((g) => idOf(g) === pending?.group)
  const rowName = (id: number) => t("row", { id })

  return (
    <WidgetShell>
      <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <TabsList>
            <TabsTrigger value="duplicates">{t("duplicates")}</TabsTrigger>
            <TabsTrigger value="report">{t("report")}</TabsTrigger>
          </TabsList>
          <SettingsButton />
        </div>

        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <TabsContent value="duplicates" className="flex min-h-0 flex-1 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="mode" className="text-sm font-medium">
              {t("match")}
            </label>
            <div className="w-40">
              <NativeSelect id="mode" value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
                <NativeSelectOption value="exact">{t("exact")}</NativeSelectOption>
                <NativeSelectOption value="close">{t("close")}</NativeSelectOption>
              </NativeSelect>
            </div>
            <p className="flex-1 text-sm text-muted-foreground">{groups.length ? t("scope", { n: groups.length, rows: number.format(rows.length) }) : t("none", { n: rows.length })}</p>
          </div>

          {done !== null ? (
            <p role="status" className="rounded-lg border p-3 text-sm">
              {t("done", { n: done })}
            </p>
          ) : null}

          <ol className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto">
            {shown.map((g, i) => {
              const id = idOf(g)
              const keep = keepOf(g)
              const plan = pending?.group === id ? pending.plan : undefined
              return (
                <li key={id} className="flex flex-col gap-2 rounded-lg border p-3">
                  <fieldset className="flex flex-col gap-1">
                    <legend className="mb-1 text-sm font-medium">{t("group", { n: i + 1 })}</legend>
                    <RadioGroup value={String(keep)} onValueChange={(row) => setChosen((c) => ({ ...c, [id]: Number(row) }))} className="gap-1">
                      {g.filter((r, j) => open === id || j < ROWS_SHOWN || r.id === keep).map((r) => (
                        <label key={r.id} className="flex items-center gap-2 text-sm">
                          <RadioGroupItem value={String(r.id)} aria-label={`${t("keep")} ${rowName(r.id)}`} />
                          <span className="w-20 shrink-0 text-muted-foreground tabular-nums">{rowName(r.id)}</span>
                          <span className="min-w-0 flex-1 truncate">{keys.map((k) => said(r.cells[k], k)).join(" · ")}</span>
                        </label>
                      ))}
                    </RadioGroup>
                    {g.length > ROWS_SHOWN ? (
                      // One group open at a time: every row of it, to read and to choose from.
                      <Button size="sm" variant="ghost" className="h-auto self-start whitespace-normal" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>
                        {open === id ? t("fewerRows") : t("allRows", { n: g.length })}
                      </Button>
                    ) : null}
                  </fieldset>
                  {plan === undefined ? (
                    <Button size="sm" variant="outline" className="self-start" disabled={busy || asking} onClick={() => void prepare(g)}>
                      {t("merge")}
                    </Button>
                  ) : plan === null ? (
                    <p className="text-sm text-muted-foreground">{t("planning")}</p>
                  ) : (
                    <div role="alertdialog" aria-labelledby={`confirm-${id}`} className="flex flex-col gap-2 rounded-lg bg-muted p-3 text-sm">
                      <p id={`confirm-${id}`} className="font-medium">
                        {t("confirm", { keep: plan.keep, remove: plan.remove.join(", ") })}
                      </p>
                      {open !== id && g.length > ROWS_SHOWN ? (
                        <p>{t("unseen", { n: g.filter((r, j) => j >= ROWS_SHOWN && r.id !== keep).length })}</p>
                      ) : null}
                      {plan.filled ? <p>{t("filled", { n: plan.filled, keep: plan.keep })}</p> : null}
                      {plan.moved.map((m) => (
                        <p key={m.tableId}>{t("moved", { n: m.count, table: m.tableId, keep: plan.keep })}</p>
                      ))}
                      {plan.partHidden ? <p>{t("partHidden")}</p> : !plan.filled && !plan.moved.length ? <p>{t("nothingElse")}</p> : null}
                      <div className="flex gap-2">
                        <Button size="sm" disabled={busy} onClick={() => void merge(id, plan)}>
                          {busy ? t("merging") : t("yes")}
                        </Button>
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => setPending(null)}>
                          {t("cancel")}
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ol>
          {groups.length > listed ? (
            <Button size="sm" variant="outline" className="h-auto self-start whitespace-normal" onClick={() => setListed((n) => n + GROUPS_SHOWN)}>
              {groups.length - listed === 1
                ? t("oneMoreGroup")
                : t("moreGroups", { n: Math.min(GROUPS_SHOWN, groups.length - listed), left: number.format(groups.length - listed) })}
            </Button>
          ) : null}
        </TabsContent>

        <TabsContent value="report" className="min-h-0 flex-1 overflow-auto">
          {report ? (
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="py-1 pr-2 font-medium">{t("column")}</th>
                  <th className="py-1 pr-2 text-right font-medium">{t("blankCells")}</th>
                  <th className="py-1 pr-2 text-right font-medium">{t("wrongType")}</th>
                  <th className="py-1 pr-2 text-right font-medium">{t("errors")}</th>
                  <th className="py-1 text-right font-medium">{t("broken")}</th>
                </tr>
              </thead>
              <tbody>
                {report.map((c) => (
                  <tr key={c.colId} className="border-t" data-col={c.colId}>
                    <th scope="row" className="py-1 pr-2 text-left font-normal">
                      {c.label} <span className="text-xs text-muted-foreground">{c.type}</span>
                    </th>
                    <Count n={c.blank} />
                    <Count n={c.wrongType} alert />
                    <Count n={c.errors} alert />
                    {c.broken === null ? <td className="py-1 text-right">—</td> : <Count n={c.broken} alert />}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-muted-foreground">{t("reading")}</p>
          )}
        </TabsContent>
      </Tabs>
    </WidgetShell>
  )
}

function Count({ n, alert }: { n: number; alert?: boolean }) {
  return <td className={`py-1 pr-2 text-right tabular-nums ${alert && n ? "font-medium text-destructive" : ""}`}>{n}</td>
}
