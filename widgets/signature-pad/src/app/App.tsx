import { useEffect, useRef, useState, type PointerEvent } from "react"

import { defineGristWidget, gristCellText, GristWriteError, useMessages, type GristCell, type GristColumnInfo } from "grist-widget-sdk"

import { messages as shared } from "@shared/grist/messages"
import { LOCALES } from "@shared/i18n"
import { Alert, AlertDescription } from "@shared/ui/alert"
import { Button } from "@shared/ui/button"
import { Input } from "@shared/ui/input"
import { reportUrl } from "@shared/report-url"
import { WidgetNote, WidgetShell } from "@shared/grist/shell"

import { drawStrokes, signatureImage, type Stroke } from "./ink"
import { messages } from "./messages"

export const widget = defineGristWidget({
  title: "Signature pad",
  description: "Have the selected row signed on a tablet, a phone or with a mouse; the signature is saved as an image with the signer's name and the time.",
  reportUrl: reportUrl(),
  languages: LOCALES,
  requiredAccess: "full",
  cells: true,
  // It shows the row selected in another section: unlinked, it would show one row for good.
  requiredLinking: "target",
  columns: [
    { name: "Signature", type: "Attachments", title: "Signature (an attachments column)" },
    { name: "SignedBy", type: "Text", optional: true, title: "Signed by" },
    { name: "SignedAt", type: "DateTime,Date", optional: true, title: "Signed at" },
  ],
})

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  if (!w.record) return <WidgetShell><WidgetNote>{t("noRow")}</WidgetNote></WidgetShell>
  return <Row key={w.record.id} />
}

/** What a cell says of who signed or when; nothing for a hidden one. */
const said = (cell: GristCell | undefined, column?: GristColumnInfo) => (!cell || cell.kind === "hidden" ? "" : gristCellText(cell, column))

function Row() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const s = useMessages(shared)
  const [signing, setSigning] = useState(false)
  const [columns, setColumns] = useState<readonly GristColumnInfo[]>([])
  const { listColumns, currentTableId } = w
  useEffect(() => {
    if (currentTableId) listColumns(currentTableId).then(setColumns, () => undefined)
  }, [listColumns, currentTableId])

  const cells = w.mappedRecord?.cells
  const signature = cells?.Signature ?? { kind: "empty" }
  // A signature replaces what the cell holds: not when that is a text, or can't be seen.
  if (signature.kind !== "refs" && signature.kind !== "empty") {
    return <WidgetShell><WidgetNote>{signature.kind === "hidden" ? s("hiddenField") : t("notSignature", { value: gristCellText(signature) })}</WidgetNote></WidgetShell>
  }

  const signed = signature.kind === "refs" ? signature.value.at(-1) : undefined
  // A pad someone draws on stays, whoever else signs the row meanwhile.
  if (signed === undefined || signing) return <Pad onDrawn={() => setSigning(true)} onSaved={() => setSigning(false)} />

  const by = said(cells?.SignedBy)
  const at = said(cells?.SignedAt, columns.find((c) => c.colId === w.mappings.SignedAt))
  return (
    <WidgetShell>
      <Signed id={signed} fetchBlob={w.fetchAttachmentBlob} label={t("signature")} />
      <p className="text-sm">
        {by ? t("signedBy", { name: by }) : t("signed")}
        {at ? ` · ${at}` : ""}
      </p>
      <Button variant="outline" className="self-start" onClick={() => setSigning(true)}>
        {t("again")}
      </Button>
    </WidgetShell>
  )
}

function Pad({ onDrawn, onSaved }: { onDrawn: () => void; onSaved: () => void }) {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [typing, setTyping] = useState(false)
  const [typed, setTyped] = useState("")
  const [name, setName] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The row as the signer saw it: as the pad opened, or as it is once told that it changed.
  const [opened, setOpened] = useState(w.record)
  const drawing = useRef(false)
  const hasSignature = typing ? typed.trim() !== "" : strokes.length > 0

  useEffect(() => {
    if (hasSignature) onDrawn()
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- once there is something to lose
  }, [hasSignature])

  // Redraw on every change, in the theme's text colour (the saved image is always dark on white).
  useEffect(() => {
    const c = canvas.current
    const ctx = c?.getContext("2d")
    if (!c || !ctx) return
    const { width, height } = c.getBoundingClientRect()
    c.width = Math.max(1, Math.round(width))
    c.height = Math.max(1, Math.round(height))
    ctx.clearRect(0, 0, c.width, c.height)
    drawStrokes(ctx, strokes, c.width, c.height, getComputedStyle(c).color)
  }, [strokes])

  function at(e: PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: r.width ? (e.clientX - r.left) / r.width : 0, y: r.height ? (e.clientY - r.top) / r.height : 0 }
  }

  async function save() {
    const row = w.record
    if (!row || !hasSignature) return
    setSaving(true)
    setError(null)
    try {
      const image = await signatureImage(typing ? { typed: typed.trim() } : { strokes })
      const up = await w.uploadAttachment(image, { fileName: `signature-${row.id}.png`, alert: false })
      const patch: Parameters<typeof w.updateRecord>[1] = { Signature: up.ids.map(Number) }
      if (w.mappings.SignedBy) patch.SignedBy = name.trim() || (typing ? typed.trim() : null)
      if (w.mappings.SignedAt) {
        const column = (await w.listColumns(w.currentTableId ?? "")).find((c) => c.colId === w.mappings.SignedAt)
        // A Date column takes the signer's own day: "sv" writes it 2026-01-31.
        patch.SignedAt = column?.type === "Date" ? new Date().toLocaleDateString("sv") : new Date()
      }
      await w.updateRecord(row.id, patch, { seen: opened ?? row, alert: false })
      onSaved()
    } catch (err) {
      if (err instanceof GristWriteError && err.reason === "conflict") {
        setError(t("changed"))
        return setOpened((await w.fetchRows()).find((r) => r.id === row.id) ?? row)
      }
      setError(t("failed", { error: err instanceof Error ? err.message : String(err) }))
    } finally {
      setSaving(false)
    }
  }

  return (
    <WidgetShell>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">{t("name")}</span>
        <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
      </label>

      {typing ? (
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">{t("typeLabel")}</span>
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} className="font-serif text-2xl italic" />
        </label>
      ) : (
        <canvas
          ref={canvas}
          role="img"
          aria-label={strokes.length ? t("padDrawn") : t("pad")}
          className="min-h-32 w-full flex-1 touch-none rounded-lg border bg-background text-foreground"
          onPointerDown={(e) => {
            drawing.current = true
            e.currentTarget.setPointerCapture?.(e.pointerId)
            // Read the point now: React clears the event's currentTarget once the handler returns.
            const p = at(e)
            setStrokes((s) => [...s, [p]])
          }}
          onPointerMove={(e) => {
            if (!drawing.current) return
            const p = at(e)
            setStrokes((s) => [...s.slice(0, -1), [...(s.at(-1) ?? []), p]])
          }}
          onPointerUp={() => (drawing.current = false)}
          onPointerCancel={() => (drawing.current = false)}
        />
      )}

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <footer className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" onClick={() => setTyping((v) => !v)}>
          {typing ? t("drawInstead") : t("typeInstead")}
        </Button>
        <Button variant="outline" className="ml-auto" disabled={!hasSignature || saving} onClick={() => (typing ? setTyped("") : setStrokes([]))}>
          {t("clear")}
        </Button>
        <Button disabled={!hasSignature || saving} onClick={() => void save()}>
          {saving ? t("saving") : t("save")}
        </Button>
      </footer>
    </WidgetShell>
  )
}

function Signed({ id, fetchBlob, label }: { id: number; fetchBlob: (id: string) => Promise<{ blob: Blob }>; label: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    let made: string | null = null
    fetchBlob(String(id)).then(
      ({ blob }) => {
        if (!live) return
        made = URL.createObjectURL(blob)
        setUrl(made)
      },
      () => undefined,
    )
    return () => {
      live = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [fetchBlob, id])
  return (
    <div className="flex min-h-32 flex-1 items-center justify-center rounded-lg border bg-muted/40">
      {url ? (
        <img
          // oxlint-disable-next-line grist/http-url -- a blob: URL of the signature this widget fetched
          src={url}
          alt={label}
          className="max-h-full max-w-full object-contain"
        />
      ) : null}
    </div>
  )
}
