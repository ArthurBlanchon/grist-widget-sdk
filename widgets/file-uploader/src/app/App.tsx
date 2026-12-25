import { useRef, useState, type DragEvent } from "react"

import { defineGristWidget, gristCellText, useMessages, type GristCell } from "grist-widget-sdk"

import { LOCALES } from "@shared/i18n"
import { Alert, AlertDescription } from "@shared/ui/alert"
import { Button } from "@shared/ui/button"
import { Input } from "@shared/ui/input"
import { reportUrl } from "@shared/report-url"
import { useFileNames } from "@shared/grist/files"
import { messages as shared } from "@shared/grist/messages"
import { defineSettings, number, text } from "@shared/grist/settings"
import { SettingsButton, settingsView } from "@shared/grist/settings-view"
import { WidgetNote, WidgetShell } from "@shared/grist/shell"

import { refusal } from "./limits"
import { messages } from "./messages"

export const widget = defineGristWidget({
  title: "File uploader",
  description: "Drop files onto the selected row's attachments, within the types and size its owner allows.",
  reportUrl: reportUrl(),
  languages: LOCALES,
  requiredAccess: "full",
  // It shows the row selected in another section: unlinked, it would show one row for good.
  requiredLinking: "target",
  cells: true,
  columns: [{ name: "Files", type: "Attachments", title: "Attachments column" }],
})

export const settings = defineSettings(messages, {
  accept: text({ label: "acceptLabel", hint: "acceptHint" }),
  maxSizeMB: number({ label: "maxLabel", min: 0.01, default: 25 }),
})

export const Settings = settingsView(settings)

/** The files a cell holds, or null when it holds something else: it is hidden, an error, a text. */
const filesIn = (cell: GristCell): readonly number[] | null => (cell.kind === "refs" ? cell.value : cell.kind === "empty" ? [] : null)

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const s = useMessages(shared)
  const limits = settings.read(w.widgetOptions)
  const row = w.record
  const cell = w.mappedRecord?.cells.Files ?? { kind: "empty" }
  const files = filesIn(cell)
  const name = useFileNames(w.fetchRows, files ?? [])
  const [uploading, setUploading] = useState(0)
  const [problems, setProblems] = useState<string[]>([])
  const [over, setOver] = useState(false)
  const picker = useRef<HTMLInputElement>(null)

  const busy = uploading > 0
  const notFiles = (held: GristCell) => (held.kind === "hidden" ? s("hiddenField") : t("notFiles", { value: gristCellText(held) }))

  const writing = useRef<Promise<void>>(Promise.resolve())
  /** Changes the row's files as they are when they are written, one change after another: someone may have added one since. */
  function change(to: (files: readonly number[]) => number[]) {
    const write = async () => {
      if (!row) return
      const seen = (await w.fetchRows()).find((r) => r.id === row.id) ?? row
      const held = seen.cells[String(w.mappings.Files)] ?? { kind: "empty" }
      const now = filesIn(held)
      if (!now) throw new Error(notFiles(held))
      await w.updateRecord(row.id, { Files: to(now) }, { seen, alert: false })
    }
    return (writing.current = writing.current.then(write, write))
  }

  async function add(list: FileList | File[]) {
    if (!row || busy) return
    const chosen = [...list]
    const refused = chosen.map((f) => refusal(f, limits)).filter((r) => r !== null)
    const accepted = chosen.filter((f) => refusal(f, limits) === null)
    const said = refused.map((r) => (r.reason === "size" ? t("tooBig", { name: r.name, max: limits.maxSizeMB }) : t("wrongType", { name: r.name })))
    setProblems(said)
    if (accepted.length === 0) return
    setUploading(accepted.length)
    try {
      const ids: number[] = []
      for (const file of accepted) {
        const up = await w.uploadAttachment(file, { fileName: file.name, alert: false })
        ids.push(...up.ids.map(Number))
      }
      await change((now) => [...now, ...ids.filter((id) => !now.includes(id))])
    } catch (err) {
      setProblems([...said, t("failed", { error: err instanceof Error ? err.message : String(err) })])
    } finally {
      setUploading(0)
    }
  }

  async function remove(id: number) {
    setProblems([])
    try {
      await change((now) => now.filter((x) => x !== id))
    } catch (err) {
      setProblems([t("failed", { error: err instanceof Error ? err.message : String(err) })])
    }
  }

  function drop(e: DragEvent) {
    e.preventDefault()
    setOver(false)
    void add(e.dataTransfer.files)
  }

  if (!row) {
    return <WidgetShell><WidgetNote>{t("noRow")}</WidgetNote></WidgetShell>
  }
  if (!files) return <WidgetShell><WidgetNote>{notFiles(cell)}</WidgetNote></WidgetShell>

  return (
    <WidgetShell>
      <section
        aria-label={t("dropZone")}
        aria-busy={busy}
        aria-describedby="limits"
        data-over={over ? "" : undefined}
        onDragOver={(e) => {
          e.preventDefault()
          e.dataTransfer.dropEffect = busy ? "none" : "copy"
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-6 text-center data-over:border-primary data-over:bg-accent"
      >
        <p className="text-sm">{busy ? t("uploading", { n: uploading }) : t("drop")}</p>
        <Button type="button" variant="secondary" disabled={busy} onClick={() => picker.current?.click()}>
          {t("choose")}
        </Button>
        <Input
          ref={picker}
          type="file"
          multiple
          hidden
          className="hidden"
          aria-label={t("choose")}
          accept={limits.accept || undefined}
          onChange={(e) => {
            if (e.target.files) void add(e.target.files)
            e.target.value = ""
          }}
        />
        <p id="limits" className="text-xs text-muted-foreground">
          {limits.accept ? t("limitsTypes", { types: limits.accept, max: limits.maxSizeMB }) : t("limits", { max: limits.maxSizeMB })}
        </p>
      </section>

      {problems.length ? (
        <Alert variant="destructive">
          <AlertDescription>
            <ul>
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}

      <section aria-label={t("files")} className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
        {files.length === 0 ? <p className="text-sm text-muted-foreground">{t("none")}</p> : null}
        <ul className="flex flex-col gap-1">
          {files.map((id) => (
            <li key={id} className="flex items-center gap-2 rounded-md border px-3 py-1">
              <span className="min-w-0 flex-1 truncate text-sm">{name(id)}</span>
              <Button type="button" size="sm" variant="ghost" aria-label={t("remove", { name: name(id) })} onClick={() => void remove(id)}>
                {t("removeShort")}
              </Button>
            </li>
          ))}
        </ul>
      </section>

      <footer className="flex">
        <SettingsButton />
      </footer>
    </WidgetShell>
  )
}
