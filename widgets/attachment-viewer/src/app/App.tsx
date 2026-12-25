import { useMemo, useState, type KeyboardEvent } from "react"

import { defineGristWidget, gristCellText, useGrist, useMessages, type GristCell } from "grist-widget-sdk"

import { FilePreview, FileThumb, useFileNames, useFiles } from "@shared/grist/files"
import { textsOf } from "@shared/grist/not-counted"
import { LOCALES } from "@shared/i18n"
import { Button } from "@shared/ui/button"
import { RowButton } from "@shared/ui/row-button"
import { reportUrl } from "@shared/report-url"
import { choice, defineSettings } from "@shared/grist/settings"
import { SettingsButton, settingsView, useForNow } from "@shared/grist/settings-view"
import { WidgetNote, WidgetShell } from "@shared/grist/shell"

import { messages } from "./messages"

export const widget = defineGristWidget({
  title: "Attachment viewer",
  description: "The selected row's files shown large, images and PDFs in the widget; or every row's files in a gallery.",
  reportUrl: reportUrl(),
  languages: LOCALES,
  requiredAccess: "full",
  cells: true,
  allowSelectBy: true,
  columns: [
    { name: "Files", type: "Attachments", title: "Attachments column" },
    { name: "Caption", optional: true, title: "Caption in the gallery" },
  ],
})

/** The most files the gallery fetches: Grist has no thumbnails, so each is a full download. */
export const GALLERY_MAX = 60

const MODES = ["viewer", "gallery"] as const

export const settings = defineSettings(messages, {
  mode: choice({ label: "opensOn", hint: "opensOnHint", of: MODES, default: "viewer" }),
})

export const Settings = settingsView(settings)

/** A files' cell that holds neither files nor nothing: hidden, or in error. */
const unread = (cell: GristCell | undefined) => cell !== undefined && cell.kind !== "refs" && cell.kind !== "empty"

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  // The buttons change the view for now; the settings say what it opens on.
  const [mode, setMode] = useForNow(settings.read(w.widgetOptions).mode)
  const [index, setIndex] = useState(0)

  const rowFiles = useMemo(() => w.mappedRecord?.Files ?? [], [w.mappedRecord])
  const gallery = useMemo(
    () => (w.mappedRecords ?? []).flatMap((r) => (r.Files ?? []).map((id) => ({ rowId: r.id, id, caption: r.cells.Caption ? gristCellText(r.cells.Caption) : "" }))),
    [w.mappedRecords],
  )
  const notRead = (mode === "viewer" ? [w.mappedRecord?.cells.Files] : (w.mappedRecords ?? []).map((r) => r.cells.Files)).filter(unread) as GristCell[]
  const notReadText = t("unread", { n: notRead.length, cells: textsOf(notRead) })
  const shownGallery = gallery.slice(0, GALLERY_MAX)

  const { fetchRows } = useGrist()
  const { fetchAttachmentBlob } = w
  const files = useFiles(fetchAttachmentBlob, mode === "viewer" ? rowFiles : shownGallery.map((g) => g.id))

  // File names, from Grist's attachments table.
  const name = useFileNames(fetchRows, [...rowFiles, ...shownGallery.map((g) => g.id)])

  // Another row: back to its first file.
  const rowId = w.record?.id
  const [shownRow, setShownRow] = useState(rowId)
  if (shownRow !== rowId) {
    setShownRow(rowId)
    setIndex(0)
  }

  const header = (
    <header className="flex items-center justify-between gap-2">
      <div role="group" aria-label={t("mode")} className="flex gap-1">
        {MODES.map((m) => (
          <Button key={m} size="sm" variant={mode === m ? "secondary" : "ghost"} aria-pressed={mode === m} onClick={() => setMode(m)}>
            {t(m)}
          </Button>
        ))}
      </div>
      <SettingsButton />
    </header>
  )

  if (mode === "gallery") {
    return (
      <WidgetShell>
        {header}
        <p className="text-xs text-muted-foreground">
          {gallery.length > GALLERY_MAX ? t("galleryCapped", { shown: GALLERY_MAX, n: gallery.length }) : t("galleryCount", { n: gallery.length })}
        </p>
        {notRead.length ? <p className="text-xs text-muted-foreground">{notReadText}</p> : null}
        {gallery.length === 0 && !notRead.length ? <p className="text-sm text-muted-foreground">{t("noFilesAtAll")}</p> : null}
        <ul className="grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3 md:grid-cols-4">
          {shownGallery.map((g) => (
            <li key={`${g.rowId}:${g.id}`}>
              <RowButton
                aria-label={t("open", { name: name(g.id), caption: g.caption || t("row", { id: g.rowId }) })}
                onClick={() => {
                  void w.setCursorPosition({ rowId: g.rowId })
                  setShownRow(g.rowId)
                  setIndex(Math.max(0, (w.mappedRecords?.find((r) => r.id === g.rowId)?.Files ?? []).indexOf(g.id)))
                  setMode("viewer")
                }}
                className="flex-col gap-1 rounded-lg border p-1 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <FileThumb file={files.get(g.id)} name={name(g.id)} />
                <span className="truncate px-1 text-xs">{g.caption || name(g.id)}</span>
              </RowButton>
            </li>
          ))}
        </ul>
      </WidgetShell>
    )
  }

  if (!w.record) {
    return (
      <WidgetShell>
        {header}
        <WidgetNote>{t("noRow")}</WidgetNote>
      </WidgetShell>
    )
  }

  const current = Math.min(index, Math.max(rowFiles.length - 1, 0))
  const id = rowFiles[current]
  const step = (delta: number) => setIndex(Math.min(Math.max(current + delta, 0), rowFiles.length - 1))
  function onKey(e: KeyboardEvent) {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault()
      step(e.key === "ArrowLeft" ? -1 : 1)
    }
  }

  return (
    <WidgetShell>
      {header}
      {id === undefined ? (
        <WidgetNote>{notRead.length ? notReadText : t("noFiles")}</WidgetNote>
      ) : (
        <>
          <section
            aria-label={t("file", { name: name(id) })}
            tabIndex={0}
            onKeyDown={onKey}
            className="flex min-h-0 flex-1 items-center justify-center rounded-lg border bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <FilePreview file={files.get(id)} name={name(id)} />
          </section>
          <nav aria-label={t("files")} className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => step(-1)} disabled={current === 0}>
              {t("previous")}
            </Button>
            <p className="flex-1 truncate text-center text-sm" aria-live="polite">
              {t("position", { i: current + 1, n: rowFiles.length, name: name(id) })}
            </p>
            <Button size="sm" variant="outline" onClick={() => step(1)} disabled={current === rowFiles.length - 1}>
              {t("next")}
            </Button>
          </nav>
        </>
      )}
    </WidgetShell>
  )
}
