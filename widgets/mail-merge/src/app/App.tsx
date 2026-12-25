import { useEffect, useMemo, useState } from "react"

import { defineGristWidget, useMessages, useWidgetLanguage } from "grist-widget-sdk"

import { LOCALES } from "@shared/i18n"
import { Alert, AlertDescription } from "@shared/ui/alert"
import { Badge } from "@shared/ui/badge"
import { Button, buttonVariants } from "@shared/ui/button"
import { Input } from "@shared/ui/input"
import { NativeSelect, NativeSelectOption } from "@shared/ui/native-select"
import { Textarea } from "@shared/ui/textarea"
import { reportUrl } from "@shared/report-url"
import { WidgetNote, WidgetShell } from "@shared/grist/shell"

import { DEFAULTS, fill, link, LONG_LINK, recipients, type Client } from "./mail"
import { messages } from "./messages"
import { readCells, readColumns, textOf, type TableCells, type TableColumns } from "./table"

export const widget = defineGristWidget({
  title: "Mail merge",
  description: "A personal e-mail for each row the section shows, from a subject and a body with the row's columns in them, opened in the person's own mail app, Gmail or Outlook.",
  reportUrl: reportUrl(),
  languages: LOCALES,
  requiredAccess: "full",
  // Options carry their version (ADR 0017): version 1, read as before.
  optionsVersion: 1,
  columns: [
    { name: "Email", title: "Recipient's e-mail address" },
    { name: "Sent", type: "DateTime,Date,Bool", optional: true, title: "Set when the e-mail is opened (a log)" },
  ],
})

const CLIENTS: Client[] = ["mailto", "gmail", "outlook"]
/** The rows the list shows at a time: Open the next one goes through all of them. */
const PAGE = 100

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const locale = useWidgetLanguage()
  const number = useMemo(() => new Intl.NumberFormat(locale), [locale])
  const opts = w.widgetOptions ?? {}
  const defaults = locale === "fr" ? DEFAULTS.fr : DEFAULTS.en
  const savedSubject = typeof opts.subject === "string" ? opts.subject : defaults.subject
  const savedBody = typeof opts.body === "string" ? opts.body : defaults.body
  const savedClient = CLIENTS.includes(opts.client as Client) ? (opts.client as Client) : "mailto"
  const [subject, setSubject] = useState<string | null>(null)
  const [body, setBody] = useState<string | null>(null)
  const [client, setClient] = useState<Client | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [opened, setOpened] = useState<ReadonlySet<number>>(new Set())
  const [listed, setListed] = useState(PAGE)

  const s = subject ?? savedSubject
  const b = body ?? savedBody
  const c = client ?? savedClient
  const dirty = s !== savedSubject || b !== savedBody || c !== savedClient

  const emailCol = typeof w.mappings.Email === "string" ? w.mappings.Email : null
  const sentCol = typeof w.mappings.Sent === "string" ? w.mappings.Sent : null
  const failed = (err: unknown) => setError(t("failed", { error: err instanceof Error ? err.message : String(err) }))

  // Grist sends a mapped widget only its mapped columns: the others, which the
  // placeholders name, come from the table itself (full access, its access
  // rules applied): its columns once, its cells again on each change.
  const { listColumns, fetchRows, records, currentTableId: tableId } = w
  const [readTable, setReadTable] = useState<TableColumns | null>(null)
  const [cells, setCells] = useState<TableCells | null>(null)
  useEffect(() => {
    if (!tableId) return
    let live = true
    readColumns(tableId, listColumns).then((read) => live && setReadTable(read), (err: unknown) => live && failed(err))
    return () => {
      live = false
    }
    // failed only writes the message.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [listColumns, tableId])
  const table = readTable?.tableId === tableId ? readTable : null
  useEffect(() => {
    if (!table) return
    let live = true
    readCells(table, fetchRows).then((read) => live && setCells(read), (err: unknown) => live && failed(err))
    return () => {
      live = false
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- failed only writes the message
  }, [fetchRows, table, records])
  const read = useMemo(() => (table && cells?.tableId === table.tableId ? { ...cells, columns: table.columns } : null), [table, cells])
  const sentType = sentCol ? (read?.columns.get(sentCol)?.type?.split(":")[0] ?? null) : null

  const mails = useMemo(
    () =>
      // Nothing to open before the table is read: the e-mail would miss its cells.
      (records ?? [])
        .filter((r) => read?.rows.has(r.id))
        .map((r) => ({ id: r.id, to: emailCol ? recipients(r[emailCol]) : [], sent: sentCol ? Boolean(r[sentCol]) : false })),
    [records, read, emailCol, sentCol],
  )
  /** A row's e-mail, written only for the ones on screen: a table is thousands of rows, and each key typed changes them all. */
  const compose = ({ id, to }: (typeof mails)[number]) => {
    const cell = (name: string) => {
      const column = read?.columns.get(name)
      return read && column ? textOf(read.rows.get(id) ?? {}, name, column, read, locale) : null
    }
    const subj = fill(s, cell)
    const text = fill(b, cell)
    return { to, subject: subj.text, body: text.text, href: link(c, to, subj.text, text.text), unknown: [...new Set([...subj.unknown, ...text.unknown])] }
  }
  const shown = mails.find((m) => m.id === w.record?.id) ?? mails[0]
  const selected = shown && compose(shown)
  const unknown = selected?.unknown ?? []
  const next = mails.find((m) => m.to.length && !m.sent && !opened.has(m.id))

  async function save() {
    setError(null)
    try {
      await w.patchWidgetOptions({ subject: s, body: b, client: c })
      setSubject(null)
      setBody(null)
      setClient(null)
    } catch (err) {
      failed(err)
    }
  }

  function onOpen(id: number) {
    setOpened((o) => new Set(o).add(id))
    if (!sentCol) return
    const value = sentType === "Bool" ? true : sentType === "Date" ? new Date(new Date().toISOString().slice(0, 10)) : new Date()
    w.updateRecord(id, { Sent: value } as never).catch(failed)
  }

  if (!emailCol) return <WidgetShell><WidgetNote>{t("howTo")}</WidgetNote></WidgetShell>

  const insert = (name: string) => setBody(`${b}{{${name}}}`)
  const withAddress = mails.filter((m) => m.to.length).length

  return (
    <WidgetShell className="overflow-auto">
      <section aria-labelledby="template" className="flex flex-col gap-2">
        <h2 id="template" className="text-sm font-medium">
          {t("template")}
        </h2>
        <label htmlFor="subject" className="text-xs text-muted-foreground">
          {t("subject")}
        </label>
        <Input id="subject" value={s} onChange={(e) => setSubject(e.target.value)} />
        <label htmlFor="body" className="text-xs text-muted-foreground">
          {t("body")}
        </label>
        <Textarea id="body" rows={6} value={b} onChange={(e) => setBody(e.target.value)} />
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label={t("insert")}>
          <span className="text-xs text-muted-foreground">{t("insert")}</span>
          {[...(table?.columns.keys() ?? [])].map((name) => (
            <Button key={name} size="xs" variant="outline" onClick={() => insert(name)}>
              {`{{${name}}}`}
            </Button>
          ))}
        </div>
        {unknown.length ? <p className="text-xs text-destructive">{t("unknown", { names: unknown.join(", ") })}</p> : null}
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="client" className="text-xs text-muted-foreground">
            {t("openIn")}
          </label>
          <div className="w-44">
            <NativeSelect id="client" value={c} onChange={(e) => setClient(e.target.value as Client)}>
              {CLIENTS.map((x) => (
                <NativeSelectOption key={x} value={x}>
                  {t(x)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <Button size="sm" disabled={!dirty} onClick={() => void save()}>
            {dirty ? t("save") : t("saved")}
          </Button>
        </div>
      </section>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {selected ? (
        <section aria-labelledby="preview" className="flex flex-col gap-1 rounded-lg border p-3 text-sm">
          <h2 id="preview" className="text-xs text-muted-foreground">
            {t("preview", { to: selected.to.join(", ") || t("noAddress") })}
          </h2>
          <p className="font-medium" data-testid="preview-subject">
            {selected.subject}
          </p>
          <p className="whitespace-pre-wrap" data-testid="preview-body">
            {selected.body}
          </p>
          {selected.href.length > LONG_LINK ? <p className="text-xs text-destructive">{t("long")}</p> : null}
        </section>
      ) : null}

      <section aria-labelledby="rows" className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="rows" className="flex-1 text-sm font-medium">
            {t("rows", { n: withAddress, total: number.format(mails.length) })}
          </h2>
          {next ? (
            <a
              className={buttonVariants({ size: "sm" })}
              // oxlint-disable-next-line grist/http-url -- mail.ts's link(): a mailto:, Gmail or Outlook URL, its parts encoded
              href={compose(next).href}
              target="_blank"
              rel="noopener noreferrer"
              // Once the browser has followed the link: marked during the click, it becomes the next person's, and their e-mail opens.
              onClick={() => setTimeout(onOpen, 0, next.id)}
            >
              {t("openNext", { to: next.to.join(", ") })}
            </a>
          ) : mails.length ? (
            <span role="status" className="text-xs text-muted-foreground">
              {t("allOpened")}
            </span>
          ) : null}
        </div>
        <ul className="flex flex-col divide-y rounded-lg border">
          {mails.slice(0, listed).map((m) => (
            <li key={m.id} className="flex items-center gap-2 px-3 py-2 text-sm" data-row={m.id}>
              <span className="min-w-0 flex-1 truncate">{m.to.join(", ") || <span className="text-muted-foreground">{t("noAddress")}</span>}</span>
              {m.sent ? <Badge variant="secondary">{t("sent")}</Badge> : opened.has(m.id) ? <Badge variant="outline">{t("opened")}</Badge> : null}
              {m.to.length ? (
                <a
                  className={buttonVariants({ size: "xs", variant: "outline" })}
                  // oxlint-disable-next-line grist/http-url -- mail.ts's link(): a mailto:, Gmail or Outlook URL, its parts encoded
                  href={compose(m).href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t("openFor", { to: m.to.join(", ") })}
                  onClick={() => onOpen(m.id)}
                >
                  {t("open")}
                </a>
              ) : null}
            </li>
          ))}
        </ul>
        {mails.length > listed ? (
          <Button size="sm" variant="outline" className="h-auto self-start whitespace-normal" onClick={() => setListed((n) => n + PAGE)}>
            {t("showMore", { n: Math.min(PAGE, mails.length - listed), left: number.format(mails.length - listed) })}
          </Button>
        ) : null}
      </section>
    </WidgetShell>
  )
}
