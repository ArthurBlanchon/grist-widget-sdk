import { useEffect, useMemo, useRef, useState } from "react"

import { defineGristWidget, useMessages, type GristColumnInfo, type GristRow } from "grist-widget-sdk"

import { cellLine, useCellLabels } from "@shared/grist/cell"
import { messages as shared } from "@shared/grist/messages"
import { LOCALES } from "@shared/i18n"
import { Button } from "@shared/ui/button"
import { Input } from "@shared/ui/input"
import { Textarea } from "@shared/ui/textarea"
import { reportUrl } from "@shared/report-url"
import { WidgetNote, WidgetShell } from "@shared/grist/shell"

import { messages } from "./messages"
import { defaultTemplate, hasSection, hasWebFile, imageTag, MAX_IMAGE_KB, page, placeholders, render, type Said } from "./template"

export const widget = defineGristWidget({
  title: "Document template",
  description: "One document per row (a quote, a certificate, a letter) from an HTML template with the columns as placeholders; or one for all rows. Print it, or save it as PDF.",
  reportUrl: reportUrl(),
  languages: LOCALES,
  requiredAccess: "full",
  cells: true,
  // Options carry their version (ADR 0017): version 1, read as before.
  optionsVersion: 1,
  columns: [],
})

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const s = useMessages(shared)
  const yesNo = useCellLabels()
  const frame = useRef<HTMLIFrameElement>(null)
  const editor = useRef<HTMLTextAreaElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState<string | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const [notRead, setNotRead] = useState<string | null>(null)

  // The table itself, read again on each change: the section leaves out a
  // column that it doesn't show, and the columns say how to write a cell.
  const [read, setRead] = useState<{ tableId: string; columns: ReadonlyMap<string, GristColumnInfo>; rows: ReadonlyMap<number, GristRow> } | null>(null)
  const { listColumns, fetchRows, record: row, records, currentTableId: tableId } = w
  useEffect(() => {
    if (!tableId) return
    let live = true
    Promise.all([listColumns(tableId), fetchRows(tableId)]).then(
      ([columns, rows]) => {
        if (!live) return
        setRead({ tableId, columns: new Map(columns.map((c) => [c.colId, c])), rows: new Map(rows.map((r) => [r.id, r])) })
        setNotRead(null)
      },
      // The last document read stays.
      (err: unknown) => live && setNotRead(err instanceof Error ? err.message : String(err)),
    )
    return () => {
      live = false
    }
  }, [listColumns, fetchRows, tableId, records])
  const table = read?.tableId === tableId ? read : null
  const columns = table?.columns

  const saved = typeof w.widgetOptions?.template === "string" && w.widgetOptions.template.trim() ? w.widgetOptions.template : null
  const template = draft ?? saved ?? defaultTemplate([...(columns?.keys() ?? [])])
  const editing = draft !== null
  const unknown = columns ? placeholders(template).filter((p) => !columns.has(p)) : []
  // Null before the row is read: a document says all of it, or isn't shown.
  const html = useMemo(() => {
    if (!table || (row && !table.rows.has(row.id))) return null
    const said: Said = ({ cells }, name) => {
      const cell = table.columns.has(name) && cells[name]
      return cell ? cellLine(cell, table.columns.get(name), yesNo) : null
    }
    return render(template, table.rows.get(row?.id ?? 0) ?? null, (records ?? []).flatMap((r) => table.rows.get(r.id) ?? []), said)
  }, [template, row, records, table, yesNo])

  async function save() {
    if (draft === null) return
    await w.patchWidgetOptions({ template: draft })
    close()
  }

  function close() {
    setDraft(null)
    setRefused(null)
  }

  /** The image goes into the template where the cursor is: a document loads nothing from the web. */
  async function addImage(file: File) {
    const tag = await imageTag(file).catch(() => null)
    setRefused(tag ? null : file.name)
    const area = editor.current
    if (!tag || !area) return
    area.setRangeText(tag, area.selectionEnd, area.selectionEnd, "end")
    // As if typed: React then sees what the person changes next.
    area.dispatchEvent(new Event("input", { bubbles: true }))
  }

  const needsRow = !row && !hasSection(template)

  return (
    <WidgetShell>
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="flex-1 text-sm font-medium">{editing ? t("editing") : row ? t("rowTitle", { id: row.id }) : t("title")}</h1>
        {editing ? (
          <>
            <Button size="sm" variant="outline" onClick={() => close()}>
              {t("cancel")}
            </Button>
            <Button size="sm" onClick={() => void save()} disabled={draft === saved}>
              {t("save")}
            </Button>
          </>
        ) : (
          <>
            <Button size="sm" variant="outline" onClick={() => setDraft(template)}>
              {t("edit")}
            </Button>
            <Button size="sm" onClick={() => frame.current?.contentWindow?.print()} disabled={needsRow || html === null}>
              {t("print")}
            </Button>
          </>
        )}
      </header>

      {editing ? (
        <section className="flex min-h-0 flex-col gap-1">
          <label htmlFor="template" className="text-sm font-medium">
            {t("templateLabel")}
          </label>
          <Textarea ref={editor} id="template" value={draft} onChange={(e) => setDraft(e.target.value)} className="max-h-64 font-mono text-xs" spellCheck={false} />
          <p className="text-xs text-muted-foreground">{t("help")}</p>
          <p className="text-xs text-muted-foreground">{t("columns", { list: [...(columns?.keys() ?? [])].join(", ") || "—" })}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => picker.current?.click()}>
              {t("addImage")}
            </Button>
            <Input
              ref={picker}
              type="file"
              accept="image/*"
              hidden
              className="hidden"
              aria-label={t("addImage")}
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void addImage(file)
                e.target.value = ""
              }}
            />
            {refused ? (
              <p role="alert" className="text-xs text-destructive">
                {t("imageRefused", { name: refused, max: MAX_IMAGE_KB })}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      {notRead ? (
        <p role="alert" className="text-xs text-destructive">
          {t("notRead", { error: notRead })}
        </p>
      ) : null}

      {unknown.length ? (
        <p role="status" className="text-xs text-destructive">
          {t("unknown", { list: unknown.join(", ") })}
        </p>
      ) : null}

      {!needsRow && html !== null && hasWebFile(html) ? (
        <p role="status" className="text-xs text-muted-foreground">
          {t("webFiles")}
        </p>
      ) : null}

      {needsRow ? (
        <WidgetNote>{t("noRow")}</WidgetNote>
      ) : html === null ? (
        notRead ? null : <WidgetNote>{s("loading")}</WidgetNote>
      ) : (
        <iframe
          ref={frame}
          title={t("document")}
          // No allow-scripts: a script in the template never runs. Same origin, so Print can reach the frame.
          sandbox="allow-same-origin allow-modals"
          // oxlint-disable-next-line grist/no-html -- the owner's template is the page, sandboxed without scripts; cell values in it are escaped (template.ts)
          srcDoc={page(html)}
          className="min-h-0 w-full flex-1 rounded-lg border bg-background"
        />
      )}
    </WidgetShell>
  )
}
