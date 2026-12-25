import { useEffect, useRef, useState, type DragEvent, type FormEvent } from "react"

import { defineGristWidget, gristInputText, parseGristInput, useMessages, type GristTranslate } from "grist-widget-sdk"

import { LOCALES } from "@shared/i18n"
import { Alert, AlertDescription } from "@shared/ui/alert"
import { Button } from "@shared/ui/button"
import { Input } from "@shared/ui/input"
import { reportUrl } from "@shared/report-url"
import { WidgetNote, WidgetShell } from "@shared/grist/shell"

import { readLimits, refusal, type Limits } from "./limits"
import { messages } from "./messages"

export const widget = defineGristWidget({
  title: "File uploader",
  description: "Drop files onto the selected row's attachments, within the types and size its owner allows.",
  reportUrl: reportUrl(),
  languages: LOCALES,
  requiredAccess: "full",
  // It shows the row selected in another section: unlinked, it would show one row for good.
  requiredLinking: "target",
  columns: [{ name: "Files", type: "Attachments", title: "Attachments column" }],
})

type Named = { id: number; name: string }

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const limits = readLimits(w.widgetOptions)
  const row = w.record
  const current = w.mappedRecord?.Files ?? []
  const currentKey = current.join(",")

  const [names, setNames] = useState<ReadonlyMap<number, string>>(new Map())
  const [uploading, setUploading] = useState(0)
  const [problems, setProblems] = useState<string[]>([])
  const [over, setOver] = useState(false)
  const [settings, setSettings] = useState(false)
  const picker = useRef<HTMLInputElement>(null)

  // The files' names, from Grist's attachments table, whenever the row's files change.
  const { fetchRows } = w
  useEffect(() => {
    if (!currentKey) return
    let live = true
    fetchRows("_grist_Attachments").then(
      (rows) => live && setNames(new Map(rows.map((r) => [r.id, typeof r.fileName === "string" ? r.fileName : `#${r.id}`]))),
      () => undefined,
    )
    return () => {
      live = false
    }
  }, [fetchRows, currentKey])

  // The columns bring the document's locale, which the size is typed in, to a widget saved in the document.
  const toggleSettings = () => w.listColumns(w.currentTableId ?? "").catch(() => []).then(() => setSettings((s) => !s))

  const files: Named[] = current.map((id) => ({ id, name: names.get(id) ?? `#${id}` }))
  const busy = uploading > 0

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
        const up = await w.uploadAttachment(file, { fileName: file.name })
        ids.push(...up.ids.map(Number))
      }
      const next = [...current, ...ids.filter((id) => !current.includes(id))]
      await w.updateRecord(row.id, { Files: next })
    } catch (err) {
      setProblems([...said, t("failed", { error: err instanceof Error ? err.message : String(err) })])
    } finally {
      setUploading(0)
    }
  }

  async function remove(id: number) {
    if (!row) return
    const next = current.filter((x) => x !== id)
    try {
      await w.updateRecord(row.id, { Files: next.length ? next : null })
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
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-2 rounded-md border px-3 py-1">
              <span className="min-w-0 flex-1 truncate text-sm">{f.name}</span>
              <Button type="button" size="sm" variant="ghost" aria-label={t("remove", { name: f.name })} onClick={() => void remove(f.id)}>
                {t("removeShort")}
              </Button>
            </li>
          ))}
        </ul>
      </section>

      <footer className="flex flex-col gap-2 border-t pt-2">
        <Button type="button" size="sm" variant="ghost" className="self-start" aria-expanded={settings} onClick={() => void toggleSettings()}>
          {t("settings")}
        </Button>
        {settings ? <Settings limits={limits} save={(next) => w.patchWidgetOptions(next)} t={t} /> : null}
      </footer>
    </WidgetShell>
  )
}

/** The size is typed as a number is in a cell of the document. */
const SIZE = { type: "Numeric" }

function Settings({ limits, save, t }: { limits: Limits; save: (next: Limits) => Promise<unknown>; t: GristTranslate<keyof (typeof messages)["en"]> }) {
  const [accept, setAccept] = useState(limits.accept)
  const [max, setMax] = useState(gristInputText(SIZE, limits.maxSizeMB))
  const read = parseGristInput(SIZE, max)
  const n = read.ok ? Number(read.value) : 0
  const valid = n > 0

  function submit(e: FormEvent) {
    e.preventDefault()
    if (valid) void save({ accept: accept.trim(), maxSizeMB: n })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">{t("acceptLabel")}</span>
        <Input value={accept} placeholder="image/*, .pdf" onChange={(e) => setAccept(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">{t("maxLabel")}</span>
        <Input inputMode="decimal" value={max} aria-invalid={valid ? undefined : true} onChange={(e) => setMax(e.target.value)} />
      </label>
      <Button type="submit" size="sm" className="self-start" disabled={!valid}>
        {t("saveSettings")}
      </Button>
    </form>
  )
}
