/**
 * An Attachments column in a form: the cell's files as thumbnails, one
 * opened large, files added by a button, a drop or a paste, and removed.
 * A file added is uploaded to the document at once; the cell changes when
 * the form is saved, as for any field. A form draws one per row (its key),
 * so an upload that outlives its row ends in that row's own list.
 */
import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from "react"

import { useGrist, useMessages } from "grist-widget-sdk"
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon, Loader2Icon, PlusIcon, XIcon } from "lucide-react"

import { Button, buttonVariants } from "@shared/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@shared/ui/dialog"

import type { GristFieldProps } from "./field"
import { FilePreview, FileThumb, kindOf, useFileNames, useFiles } from "./files"
import { messages } from "./messages"

/** A cell with more files shows these, and the rest when asked. */
const SHOWN = 12

type Pending = { key: number; name: string }

export function FilesField({
  id,
  value,
  onChange,
  disabled,
  labels,
  labelledBy,
  onBusy,
}: GristFieldProps & {
  /** Told when files are on their way to the document, and when none is: the form waits to save. */
  onBusy?: (busy: boolean) => void
}) {
  const t = useMessages(messages)
  const { fetchAttachmentBlob, uploadAttachment, fetchRows } = useGrist()
  // A file added here is shown from the file itself: nothing to download back.
  const added = useRef(new Map<number, File>())
  const fetchBlob = useCallback(
    async (file: string) => {
      const own = added.current.get(Number(file))
      return own ? { blob: own, contentType: own.type } : fetchAttachmentBlob(file)
    },
    [fetchAttachmentBlob],
  )
  const ids = Array.isArray(value) ? value.map(Number).filter((n) => Number.isInteger(n) && n > 0) : []
  // The cell as the last upload left it: several files land one after the other.
  const latest = useRef(ids)
  latest.current = ids

  const [all, setAll] = useState(false)
  const [open, setOpen] = useState<number | null>(null)
  const shown = all ? ids : ids.slice(0, SHOWN)
  // The files shown, and the one opened large: "next" reaches past the ones shown.
  const files = useFiles(fetchBlob, open === null || shown.includes(open) ? shown : [...shown, open])
  const name = useFileNames(fetchRows, ids)

  const [pending, setPending] = useState<Pending[]>([])
  const [problems, setProblems] = useState<string[]>([])
  const [over, setOver] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const serial = useRef(0)

  const uploading = pending.length > 0
  const tell = useRef(onBusy)
  tell.current = onBusy
  useEffect(() => {
    if (!uploading) return
    tell.current?.(true)
    return () => tell.current?.(false)
  }, [uploading])

  async function add(list: FileList | File[]) {
    const chosen = [...list]
    if (disabled || chosen.length === 0) return
    const queued = chosen.map((file) => ({ key: ++serial.current, name: file.name, file }))
    setPending((p) => [...p, ...queued])
    setProblems([])
    for (const { key, name, file } of queued) {
      try {
        const up = await uploadAttachment(file, { fileName: name })
        const fresh = up.ids.map(Number).filter((n) => !latest.current.includes(n))
        for (const n of fresh) added.current.set(n, file)
        latest.current = [...latest.current, ...fresh]
        onChange(latest.current.map(String))
      } catch (err) {
        setProblems((p) => [...p, t("fileNotUploaded", { name, error: err instanceof Error ? err.message : String(err) })])
      } finally {
        setPending((p) => p.filter((q) => q.key !== key))
      }
    }
  }

  const remove = (gone: number) => onChange(ids.filter((n) => n !== gone).map(String))

  const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files")
  function drop(e: DragEvent) {
    if (!hasFiles(e)) return
    e.preventDefault()
    setOver(false)
    void add(e.dataTransfer.files)
  }
  function paste(e: ClipboardEvent) {
    if (e.clipboardData.files.length === 0) return
    e.preventDefault()
    void add(e.clipboardData.files)
  }

  // The file shown large, and its neighbours.
  const at = open === null ? -1 : ids.indexOf(open)
  const step = (by: number) => setOpen(ids[(at + by + ids.length) % ids.length] ?? null)
  const large = open === null ? undefined : files.get(open)
  function keys(e: KeyboardEvent) {
    if (ids.length < 2) return
    if (e.key === "ArrowLeft") step(-1)
    if (e.key === "ArrowRight") step(1)
  }

  return (
    <div
      id={disabled ? id : undefined}
      role="group"
      aria-labelledby={labelledBy}
      data-over={over ? "" : undefined}
      onDragOver={(e) => {
        if (disabled || !hasFiles(e)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = "copy"
        setOver(true)
      }}
      onDragLeave={(e) => {
        // Leaving for one of its own elements is still over it.
        if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setOver(false)
      }}
      onDrop={disabled ? undefined : drop}
      onPaste={disabled ? undefined : paste}
      className="flex flex-col gap-2 rounded-lg outline-dashed outline-2 outline-offset-4 outline-transparent transition-colors data-over:bg-accent data-over:outline-primary"
    >
      {ids.length + pending.length > 0 ? (
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
          {shown.map((file) => (
            <li key={file} className="relative min-w-0">
              <button
                type="button"
                onClick={() => setOpen(file)}
                aria-label={t("fileOpen", { name: name(file) })}
                className="flex w-full flex-col gap-1 rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <FileThumb file={files.get(file)} name={name(file)} />
                <span className="w-full truncate text-xs text-muted-foreground">{name(file)}</span>
              </button>
              {disabled ? null : (
                <Button
                  type="button"
                  size="icon-xs"
                  variant="secondary"
                  className="absolute top-1 right-1 rounded-full shadow-sm"
                  aria-label={t("fileRemove", { name: name(file) })}
                  onClick={() => remove(file)}
                >
                  <XIcon />
                </Button>
              )}
            </li>
          ))}
          {pending.map((p) => (
            <li key={`up-${p.key}`} className="flex min-w-0 flex-col gap-1" aria-busy>
              <span className="flex aspect-square w-full items-center justify-center rounded-md bg-muted">
                <Loader2Icon className="size-4 animate-spin text-muted-foreground" aria-hidden />
              </span>
              <span className="truncate text-xs text-muted-foreground">{p.name}</span>
            </li>
          ))}
        </ul>
      ) : disabled ? (
        <p className="text-sm text-muted-foreground">{labels.none}</p>
      ) : null}

      {ids.length > shown.length ? (
        <Button type="button" size="sm" variant="ghost" className="self-start" onClick={() => setAll(true)}>
          {t("filesAll", { n: ids.length })}
        </Button>
      ) : null}

      {disabled ? null : (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed px-3 py-2">
          <Button id={id} type="button" size="sm" variant="outline" onClick={() => picker.current?.click()}>
            <PlusIcon />
            {t("filesAdd")}
          </Button>
          <span className="text-xs text-muted-foreground">{t("filesDrop")}</span>
          <input
            ref={picker}
            type="file"
            multiple
            hidden
            aria-label={t("filesAdd")}
            onChange={(e) => {
              if (e.target.files) void add(e.target.files)
              e.target.value = ""
            }}
          />
        </div>
      )}

      <p role="status" className="sr-only">
        {pending.length ? t("filesUploading", { n: pending.length }) : ""}
      </p>
      {problems.map((problem) => (
        <p key={problem} role="alert" className="text-xs text-destructive">
          {problem}
        </p>
      ))}

      <Dialog open={at >= 0} onOpenChange={(now) => (now ? undefined : setOpen(null))}>
        <DialogContent showCloseButton={false} className="flex max-h-svh flex-col overflow-y-auto sm:max-w-2xl" onKeyDown={keys}>
          <DialogClose render={<Button type="button" size="icon-sm" variant="ghost" className="absolute top-2 right-2" aria-label={t("fileClose")} />}>
            <XIcon />
          </DialogClose>
          <DialogHeader className="pr-8">
            <DialogTitle className="truncate leading-normal">{open === null ? "" : name(open)}</DialogTitle>
            <DialogDescription>{t("filePosition", { i: at + 1, n: ids.length })}</DialogDescription>
          </DialogHeader>
          {/* The preview gives way to a short widget: the title and the buttons stay in view. */}
          <div className="flex h-96 min-h-24 items-center justify-center overflow-hidden rounded-lg bg-muted">
            {open === null ? null : <FilePreview file={files.get(open)} name={name(open)} />}
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
            {ids.length > 1 ? (
              <Button type="button" size="sm" variant="outline" onClick={() => step(-1)}>
                <ChevronLeftIcon />
                {t("filePrevious")}
              </Button>
            ) : null}
            {/* A type with no preview already is its download link. */}
            {large?.state === "ready" && kindOf(large.type) !== "other" ? (
              <a
                className={buttonVariants({ size: "sm", variant: "ghost" })}
                // eslint-disable-next-line no-restricted-syntax -- a blob: URL of the attachment the widget fetched
                href={large.url}
                download={open === null ? undefined : name(open)}
              >
                <DownloadIcon />
                {t("fileSave")}
              </a>
            ) : null}
            {ids.length > 1 ? (
              <Button type="button" size="sm" variant="outline" onClick={() => step(1)}>
                {t("fileNext")}
                <ChevronRightIcon />
              </Button>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
