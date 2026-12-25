import { useEffect, useMemo, useRef, useState } from "react"

import { defineGristWidget, gristCellText, GristWriteError, useMessages, useWidgetLanguage, type GristCell, type GristColumnInfo, type GristRow } from "grist-widget-sdk"

import { cellLine, useCellLabels } from "@shared/grist/cell"
import { messages as shared } from "@shared/grist/messages"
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

export const widget = defineGristWidget({
  title: "Mail merge",
  description: "A personal e-mail for each row the section shows, from a subject and a body with the row's columns in them, opened in the person's own mail app, Gmail or Outlook.",
  reportUrl: reportUrl(),
  languages: LOCALES,
  requiredAccess: "full",
  cells: true,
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

/** Whether a row's e-mail was sent; null when the access rules hide the log. */
const sentOf = (cell: GristCell | undefined): boolean | null =>
  !cell || cell.kind === "empty" ? false : cell.kind === "hidden" ? null : cell.kind === "bool" ? cell.value : true

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const common = useMessages(shared)
  const yesNo = useCellLabels()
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
  const logged = useRef(new Set<number>())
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
  // rules applied), again on each change.
  const { listColumns, fetchRows, records, mappedRecords, currentTableId: tableId } = w
  const [read, setRead] = useState<{ tableId: string; columns: ReadonlyMap<string, GristColumnInfo>; rows: ReadonlyMap<number, GristRow> } | null>(null)
  useEffect(() => {
    if (!tableId) return
    let live = true
    Promise.all([listColumns(tableId), fetchRows(tableId)]).then(
      ([columns, rows]) => live && setRead({ tableId, columns: new Map(columns.map((c) => [c.colId, c])), rows: new Map(rows.map((r) => [r.id, r])) }),
      (err: unknown) => live && failed(err),
    )
    return () => {
      live = false
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- failed only writes the message
  }, [listColumns, fetchRows, tableId, records])
  const table = read?.tableId === tableId ? read : null

  const mails = useMemo(
    () =>
      // Nothing to open before the table is read: the e-mail would miss its cells.
      (mappedRecords ?? [])
        .filter((r) => table?.rows.has(r.id))
        .map((row) => ({ id: row.id, row, to: recipients(gristCellText(row.cells.Email)), sent: sentOf(row.cells.Sent) })),
    [mappedRecords, table],
  )
  /** A row's e-mail, written only for the ones on screen: a table is thousands of rows, and each key typed changes them all. */
  const compose = ({ id, to }: (typeof mails)[number]) => {
    const unread = new Set<string>()
    const cell = (name: string) => {
      const column = table?.columns.get(name)
      const held = column && table?.rows.get(id)?.cells[name]
      if (held && (held.kind === "hidden" || held.kind === "error")) unread.add(name)
      return held ? cellLine(held, column, yesNo) : null
    }
    const subj = fill(s, cell)
    const text = fill(b, cell)
    return { to, subject: subj.text, body: text.text, href: link(c, to, subj.text, text.text), unknown: [...new Set([...subj.unknown, ...text.unknown])], unread: [...unread].join(", ") }
  }
  const shown = mails.find((m) => m.id === w.record?.id) ?? mails[0]
  const selected = shown && compose(shown)
  const unknown = selected?.unknown ?? []
  const next = mails.find((m) => m.to.length && m.sent === false && !opened.has(m.id))
  const following = next && compose(next)
  /** What the person should know of an e-mail before it is opened: `CENSORED` or an error stands in it for a value. */
  const unreadIn = ({ to, unread }: ReturnType<typeof compose>) =>
    unread ? <p className="text-xs text-destructive">{t("unread", { to: to.join(", ") || t("noAddress"), names: unread })}</p> : null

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

  function onOpen({ id, row, to, sent }: (typeof mails)[number]) {
    setOpened((o) => new Set(o).add(id))
    // Logged once: opened again, it may not yet show as sent.
    if (!sentCol || sent === null || logged.current.has(id)) return
    logged.current.add(id)
    const type = table?.columns.get(sentCol)?.type
    // A Date column takes the person's own day: "sv" writes it 2026-01-31.
    const value = type === "Bool" ? true : type === "Date" ? new Date().toLocaleDateString("sv") : new Date()
    w.updateRecord(id, { Sent: value }, { seen: row, alert: false }).catch((err: unknown) => {
      if (err instanceof GristWriteError && err.reason === "conflict") return setError(t("openedMeanwhile", { to: to.join(", ") }))
      // It was opened, so it isn't the next one; opening it again logs it.
      logged.current.delete(id)
      failed(err)
    })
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
          {unreadIn(selected)}
          {selected.href.length > LONG_LINK ? <p className="text-xs text-destructive">{t("long")}</p> : null}
        </section>
      ) : null}

      <section aria-labelledby="rows" className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="rows" className="flex-1 text-sm font-medium">
            {t("rows", { n: withAddress, total: number.format(mails.length) })}
          </h2>
          {next && following ? (
            <a
              className={buttonVariants({ size: "sm" })}
              // oxlint-disable-next-line grist/http-url -- mail.ts's link(): a mailto:, Gmail or Outlook URL, its parts encoded
              href={following.href}
              target="_blank"
              rel="noopener noreferrer"
              // Once the browser has followed the link: marked during the click, it becomes the next person's, and their e-mail opens.
              onClick={() => setTimeout(onOpen, 0, next)}
            >
              {t("openNext", { to: next.to.join(", ") })}
            </a>
          ) : mails.length && !mails.some((m) => m.to.length && m.sent === null) ? (
            <span role="status" className="text-xs text-muted-foreground">
              {t("allOpened")}
            </span>
          ) : null}
        </div>
        {following && next !== shown ? unreadIn(following) : null}
        <ul className="flex flex-col divide-y rounded-lg border">
          {mails.slice(0, listed).map((m) => (
            <li key={m.id} className="flex items-center gap-2 px-3 py-2 text-sm" data-row={m.id}>
              <span className="min-w-0 flex-1 truncate">{m.to.join(", ") || <span className="text-muted-foreground">{m.row.cells.Email.kind === "hidden" ? common("hiddenField") : t("noAddress")}</span>}</span>
              {m.sent ? <Badge variant="secondary">{t("sent")}</Badge> : opened.has(m.id) ? <Badge variant="outline">{t("opened")}</Badge> : m.sent === null ? <Badge variant="outline">{t("sentHidden")}</Badge> : null}
              {m.to.length ? (
                <a
                  className={buttonVariants({ size: "xs", variant: "outline" })}
                  // oxlint-disable-next-line grist/http-url -- mail.ts's link(): a mailto:, Gmail or Outlook URL, its parts encoded
                  href={compose(m).href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t("openFor", { to: m.to.join(", ") })}
                  onClick={() => onOpen(m)}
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
