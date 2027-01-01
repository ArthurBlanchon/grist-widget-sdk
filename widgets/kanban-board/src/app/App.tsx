import { use, useMemo, useState, type ComponentProps, type ReactNode } from "react"

import { defineGristWidget, gristCellText, gristErrorText, type GristCell, type GristColumnInfo, GristWriteError, readGristCell, useMessages, useWidgetLanguage } from "grist-widget-sdk"
import { ChevronDownIcon, ChevronRightIcon, PlusIcon } from "lucide-react"

import { colOf, inOrder, mappingCollisions, positionAt } from "./board"
import { foldedIn, useRememberedView } from "./view"
import { columnPaint } from "./colours"
import { CardList } from "./card-list"
import { BoardCard, CardActions, type Card, type CardField, type Place } from "./card"
import { useDrag } from "./drag"
import { useKeyboard } from "./keyboard"
import { messages } from "./messages"

import type { ChoiceStyle } from "@shared/choice-colors"
import { stylesOf } from "@shared/grist/cell"
import { firstScreen } from "@shared/grist/first-screen"
import { guess } from "./guess"
import { LOCALES } from "@shared/i18n"
import { Alert, AlertDescription } from "@shared/ui/alert"
import { Badge } from "@shared/ui/badge"
import { Button } from "@shared/ui/button"
import { Input } from "@shared/ui/input"
import { reportUrl } from "@shared/report-url"
import { formMessages as shared } from "@shared/grist/form-messages"
import { fieldOf } from "@shared/grist/fields"
import { useTableColumns } from "@shared/grist/form-settings"
import { Frame } from "@shared/grist/frame-context"
import { RecordSheet } from "@shared/grist/record-sheet"
import { useRefShown } from "@shared/grist/ref-shown"
import { colour, column, defineSettings, formFields, list, number, onOff, shownRefs, type ListItem } from "@shared/grist/settings"
import { ColumnPick, ColumnPicks, useColumnPick, type ColumnPicked } from "@shared/grist/column-pick"
import type { Row } from "@shared/grist/rows"
import { settingsView } from "@shared/grist/settings-view"
import { SlideButton, SlideFit, SlideLegend, SlideMore, SlideScale } from "@shared/grist/slide"
import { slideMessages } from "@shared/grist/slide-messages"
import { refKey, shownBy, useRefOptions } from "@shared/grist/use-grist-form"
import { Count, Tools, WidgetFrame, type Heart } from "@shared/grist/frame"
import { NewButton, WidgetNote, WidgetSkeleton } from "@shared/grist/shell"
import { today } from "@shared/grist/days"

export const widget = defineGristWidget({
  title: "Kanban board",
  description: "Move cards between status columns by dragging, or with the arrow keys.",
  reportUrl: reportUrl(),
  languages: LOCALES,
  requiredAccess: "full",
  // Options carry their version (ADR 0017): version 1, read as before.
  optionsVersion: 1,
  allowSelectBy: true,
  columns: [
    { name: "Title", type: "Text", title: "Card title" },
    { name: "Status", type: "Choice,Text,Ref", title: "Status" },
    { name: "Notes", type: "Text", optional: true, title: "Notes on the card" },
    { name: "Position", type: "Numeric", optional: true, title: "Card order within its column" },
    { name: "Fields", optional: true, allowMultiple: true, title: "More fields on the card" },
    { name: "Due", type: "Date,DateTime", optional: true, title: "Due date" },
    { name: "Color", type: "Choice", optional: true, title: "Card colour (a Choice column)" },
    { name: "Lane", type: "Choice,Text", optional: true, title: "Swimlane (a second grouping)" },
  ],
})

const textOf = (cell: GristCell | undefined): string => (cell ? gristCellText(cell).trim() : "")
/** A cell this person can't read: hidden, or an error. */
const isUnreadable = (cell: GristCell | undefined) => cell?.kind === "hidden" || cell?.kind === "error" || cell?.kind === "pending"
/** A referenced row's name, as the reference shows it, written as the column it shows writes it; without one to read, the row's number. */
const refName = (id: number, shown: GristCell | undefined, column?: Pick<GristColumnInfo, "shows">): string => (shown && !isUnreadable(shown) && gristCellText(shown, column?.shows).trim()) || `#${id}`
/** A row's status or lane as text, none as ""; a choice to the letter, since a move writes it. */
const groupText = (cell: GristCell | undefined, column?: GristColumnInfo): string => (cell?.kind === "ref" ? refName(cell.value, shownBy(cell, column), column) : cell ? gristCellText(cell) : "")
/** A column of the board, in one lane (null: the board has no lanes). */
const cellKey = (status: string, lane: string | null) => (lane === null ? status : `${lane}\u0000${status}`)

const NO_COLUMNS: ReadonlyMap<string, GristColumnInfo> = new Map()
/** Columns a board shows. */
const COLUMNS_SHOWN = 20
/** What a slide holds and stays readable: columns side by side; and the most cards one could hold, the shortest they can be. */
/** A column's width on a slide at full size, and the gap between two, in pixels (computed sizes): more columns than the slide's width holds are drawn smaller. */
const SLIDE_WIDTH = 1184
const SLIDE_COLUMN = 220
const SLIDE_GAP = 12
const SLIDE_LANES = 3
const SLIDE_CARDS = 12
/** Lanes a board shows. */
const LANES_SHOWN = 20
type Named = Pick<Card, "id" | "title">
/** A move that someone else's change stopped: the column and the lane, those it changes. */
type Kept = { id: number; status?: string; position: number | null }
/** A row Grist sent, as the frame's: a picked column reads its cell from either. */
const asRow = (row: { id: number; cells: object }) => row as unknown as Row
/** A picked column whose cells aren't read yet: just picked, and not one the section sends. */
const unread = ({ colId, cellOf }: ColumnPicked, first: { id: number; cells: object } | undefined) => colId !== null && first !== undefined && cellOf(asRow(first)) === undefined

export default function App() {
  const t = useMessages(messages)
  // The page is the frame's, every widget's: the header, the settings' button, what it says while Grist is read. Its search and its filters too: the board shows the cards of the rows they let through.
  return <WidgetFrame title={t("title")} skeleton="board" settings={settings} form={CardSheet} rowName={(row) => textOf(row.cells.Title) || t("untitled")} heart={Board} />
}

/** The row's form, the frame's, in a card's words. */
function CardSheet(props: ComponentProps<typeof RecordSheet>) {
  const t = useMessages(messages)
  return <RecordSheet {...props} title={props.rowId === "new" ? t("newCardButton") : props.title} t={t} />
}

function Board({ rows, filtering, open, add, options }: Heart<typeof settings.all>) {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const g = useMessages(shared)
  const s = useMessages(slideMessages)
  const [error, setError] = useState<{ text: string; keep?: Kept } | null>(null)
  // The last card added, when the section doesn't show it: Grist's own views fill in what links a new row to the
  // selection beside them, a client for example, and don't tell a widget which one that is.
  const [added, setAdded] = useState<Named | null>(null)

  const tableId = w.currentTableId
  // What the board has a column for, and what it groups its cards by: the person's own menus, over the settings' (column-pick.tsx).
  const by = useColumnPick("columnBy", settings.all.columnBy, options.columnBy)
  const group = useColumnPick("groupBy", settings.all.groupBy, options.groupBy)
  const { cellOf: statusOf } = by
  const { cellOf: groupOf, column: groupColumn } = group
  const { table, records, statusColumn, isChoice, choices, styles, refRows, refPending, refUnread } = useStatuses(by.column, statusOf)

  const fromRows = useMemo<Card[]>(
    () =>
      (records ?? []).map((row) => ({
        id: row.id,
        title: textOf(row.cells.Title) || t("untitled"),
        status: groupText(statusOf(asRow(row)), statusColumn),
        notes: textOf(row.cells.Notes),
        position: row.Position ?? null,
        fields: row.cells.Fields ?? [],
        due: row.cells.Due,
        color: row.Color || null,
        lane: groupText(groupOf(asRow(row)), groupColumn),
        at: { Status: statusOf(asRow(row)), Position: row.cells.Position },
      })),
    [records, statusColumn, statusOf, groupOf, groupColumn, t],
  )
  const unreadable = useMemo(
    () => new Set((records ?? []).flatMap((row) => [statusOf(asRow(row)), groupOf(asRow(row))].filter(isUnreadable).map((cell) => groupText(cell)))),
    [records, statusOf, groupOf],
  )
  // A move shows at once, before Grist confirms it; a refused one goes back where it was. Once Grist has
  // answered, it holds only over the rows it was made on: those sent since say where the card is
  // (`w.records`, new each time: `mappedRecords` stays the same when a formula put the status back).
  type Moving = Pick<Card, "status" | "position" | "lane" | "at"> & { rows: typeof w.records; waiting: boolean }
  const [moving, setMoving] = useState<ReadonlyMap<number, Moving>>(new Map())
  const held = useMemo(() => new Map([...moving].filter(([, to]) => to.waiting || to.rows === w.records)), [moving, w.records])
  const cards = useMemo(
    () =>
      fromRows.map((c) => {
        const to = held.get(c.id)
        return to ? { ...c, status: to.status, position: to.position, lane: to.lane, at: to.at } : c
      }),
    [fromRows, held],
  )
  const hasPosition = colOf(w.mappings, "Position") !== null
  /** The columns a move writes, by their own id: the one picked may be none the widget maps. */
  const columnOf = { Status: by.colId, Position: colOf(w.mappings, "Position") } as const

  const notAValue = (name: string): never => {
    throw new Error(t("notAValue", { name }))
  }
  /** A status or a lane as text to write: what stands for a hidden cell or an error is no value for a card. */
  const written = (name: string): string => (unreadable.has(name) ? notAValue(name) : name)
  /** What a status is written as: its text, or on a Reference Status, its row; null for none. */
  const statusValue = (status: string): string | number | null =>
    refRows ? (status === "" ? null : (refRows.find((r) => r.label === written(status))?.id ?? notAValue(status))) : written(status)

  // More of the row on each card (#167): the Fields columns, a due date, a colour.
  const locale = useWidgetLanguage()
  const number = useMemo(() => new Intl.NumberFormat(locale), [locale])
  const mappedTo = (field: string): CardField[] =>
    [w.mappings[field] ?? []].flat().filter(Boolean).map((colId) => ({ colId, label: table.columns.get(colId)?.label?.trim() || colId, column: table.columns.get(colId) }))
  const cardFields = mappedTo("Fields")
  const [dueField = null] = mappedTo("Due")
  const [colorField = null] = mappedTo("Color")
  // Swimlanes (#169): a second grouping, in rows across the columns.
  const laneChoices = group.column?.type === "Choice" ? [...stylesOf(group.column).keys()] : []
  const allLanes = group.colId ? columnsOf([], laneChoices, cards.map((c) => c.lane)) : []
  // A Lane no row uses yet, without choices, makes no lanes: the board stays one row.
  const lanes = allLanes.some((lane) => lane !== "") ? allLanes : []
  const hasLanes = lanes.length > 0
  const laneLabel = (lane: string) => (lane ? t("lane", { name: lane }) : t("noLane"))
  /** The card's lane on this board: null when it has no lanes. */
  const laneOf = (card: Card) => (hasLanes ? card.lane : null)

  /** The card's stripe: its Color choice's fill when Color is mapped, its status's otherwise. */
  const stripe = (card: Card) => (colorField ? colorField.column && stylesOf(colorField.column).get(card.color ?? "") : styles.get(card.status))?.fillColor

  // The columns as the settings set them: their order, those hidden (#179), their limits and their colours.
  const { order, hidden, limits, colours, collapsed: opensFolded } = settings.read(w.widgetOptions).board
  const columns = columnsOf(order, choices, cards.map((c) => c.status))
  // A hidden column isn't shown, nor its cards, nor offered as a move.
  const shownColumns = columns.filter((status) => !hidden.includes(status))
  // Each column's colour: Auto (Grist's choice colours, else the theme's categories), or set in the settings.
  const columnColour = (status: string) => columnPaint(status, { styles, columns, colours })
  const outsideChoices = (status: string) => isChoice && status !== "" && !choices?.includes(status)
  // Past its due date, unless in the last column, where finished work goes. A Date is a day on the document's clock, as in its formulas: due today isn't late.
  // oxlint-disable-next-line react/purity -- read at each render: a card becomes late as time passes
  const [now, day] = [new Date(), today()]
  const overdue = ({ due, status }: Card) =>
    status !== columns[columns.length - 1] && (due?.kind === "datetime" ? due.value < now : due?.kind === "date" && due.value < day)

  // The rows the person's search and filters let through (the frame's), and the columns they folded (#168).
  const through = useMemo(() => new Set(rows.map((row) => row.id)), [rows])
  const matches = (card: Card) => !filtering || through.has(card.id)
  const [view, setView] = useRememberedView(tableId)
  /** A column's cards the person's view lets through, in the board's order. */
  const shownCards = (status: string, lane: string | null = null) =>
    columnCards(status).filter((c) => (lane === null || c.lane === lane) && matches(c))
  const collapsed = foldedIn(view, opensFolded)
  const visibleColumns = shownColumns.slice(0, COLUMNS_SHOWN)
  /** The columns in a card's lane, each with the cards it lists: none when it is collapsed, or past those the board shows. */
  const around = (card: Card) =>
    shownColumns.map((status) => ({ status, cards: visibleColumns.includes(status) && !collapsed.includes(status) ? shownCards(status, laneOf(card)) : [] }))
  const seen = cards.filter((c) => !hidden.includes(c.status) && matches(c))
  /** Before the count of these cards, how many of them are seen, when not all are. */
  const seenOf = (is: (card: Card) => boolean, total: number) => {
    const n = seen.filter(is).length
    return n < total ? <span className="shrink-0 text-xs text-muted-foreground">{t("seenOf", { n })}</span> : null
  }

  const [announcement, setAnnouncement] = useState("")

  /** A write whose failure the board says itself: the SDK's own alert is left out (`alert: false`). */
  async function save(write: () => Promise<unknown>): Promise<boolean> {
    setError(null)
    setAnnouncement("")
    setAdded(null)
    try {
      await write()
      return true
    } catch (err) {
      setError({ text: t("saveFailed", { error: gristErrorText(err) }) })
      return false
    }
  }

  const apart = added && !fromRows.some((c) => c.id === added.id) ? added : null
  /** What went wrong: the last change, a table without which the board isn't whole, a column mapped twice. */
  const said = [
    error?.text,
    table.error,
    refUnread && t("statusesUnread", { error: refUnread }),
    ...mappingCollisions(w.mappings).map(({ column, fields }) => t("mappingCollision", { column, fields: fields.join(", ") })),
  ].filter((why) => typeof why === "string")

  /** A column's cards, in the order the board shows them. */
  const columnCards = (status: string) => {
    const inColumn = cards.filter((c) => c.status === status)
    return hasPosition ? inOrder(inColumn) : inColumn
  }

  /**
   * Moves `card` to `status`, before the card `beforeId` (null: the end) when
   * the order is kept in a Position column. A moved card becomes the selected
   * one: past the 50 a column shows, it stays in view. Null when there is no move to make.
   */
  function moveCard(card: Card, status: string, beforeId: number | null = null, lane: string | null = laneOf(card)): Promise<boolean> | null {
    if (refPending && status !== card.status) return null
    // A card moves within its lane: its group is changed in its form, never by a gesture.
    if (lane !== null && lane !== card.lane) return null
    const sameCell = card.status === status && (lane === null || lane === card.lane)
    const cell = columnCards(status).filter((c) => c.id !== card.id && (lane === null || c.lane === lane))
    const position = hasPosition ? positionAt(cell, beforeId) : null
    if (sameCell && (!hasPosition || position === card.position || beforeId === card.id)) return null
    return place(card, status, position)
  }

  /**
   * Writes a move over the cells as this person has `seen` them, and gives them as it leaves them. Refused over someone
   * else's column or lane; not over their order alone, or two people who sort one column would be asked all the time.
   */
  async function write(id: number, patch: { Status?: string | number | null; Position?: number | null }, seen: Place): Promise<Place> {
    const fields = (Object.keys(patch) as (keyof Place)[]).filter((field) => columnOf[field])
    const cells = Object.fromEntries(fields.map((field) => [columnOf[field]!, seen[field] ?? { kind: "empty" }])) as Record<string, GristCell>
    try {
      await w.table.update({ id, fields: Object.fromEntries(fields.map((field) => [columnOf[field]!, patch[field]])) }, { seen: { id, cells }, alert: false })
      return { ...seen, ...Object.fromEntries(fields.map((field) => [field, readGristCell(patch[field], table.columns.get(columnOf[field]!)?.type)])) }
    } catch (err) {
      const now = theirsIn(err)
      if (now && Object.keys(now).every((field) => field === "Position")) return write(id, patch, { ...seen, ...now })
      throw err
    }
  }

  /** What someone else has just made of the cells a move writes; null when it was refused for another reason. By column: one can be the status and a field of the card at once. */
  const theirsIn = (err: unknown): Place | null =>
    err instanceof GristWriteError && err.reason === "conflict"
      ? Object.fromEntries((["Status", "Position"] as const).flatMap((field) => err.cells.filter(({ column }) => column === columnOf[field]).map(({ now }) => [field, now])))
      : null

  /** The column that these cells put a card in, when they say. */
  const placeIn = ({ Status }: Place) => ({
    ...(Status && { status: (Status.kind === "ref" && refRows?.find(({ id }) => id === Status.value)?.label) || groupText(Status, statusColumn) }),
  })

  /**
   * Writes the card's status and Position, those that change, showing it there at once and back again if Grist
   * refuses: where someone else has just put it, if they did. `card`: as it was when the person took it.
   */
  async function place(card: Card, status: string, position: number | null): Promise<boolean> {
    const change = { ...(status !== card.status && { status }) }
    let left: Place = {}
    let theirs = null as Place | null
    const saving = save(async () => {
      left = await card.at
      const patch = {
        ...(change.status !== undefined ? { Status: statusValue(change.status) } : {}),
        ...(hasPosition ? { Position: position } : {}),
      }
      try {
        left = await write(card.id, patch, left)
      } catch (err) {
        theirs = theirsIn(err)
        if (!theirs) throw err
        return
      }
      await w.setCursorPosition({ rowId: card.id })
    })
    // Where the board shows it by now, but for what the move changes: someone else may have moved it since it was taken.
    const now = cards.find(({ id }) => id === card.id) ?? card
    const move: Moving = { status: change.status ?? now.status, position: hasPosition ? position : card.position, lane: now.lane, at: saving.then(() => left), rows: w.records, waiting: true }
    setMoving((m) => new Map(m).set(card.id, move))
    const saved = await saving
    // Its next move, made meanwhile, shows in place of this one.
    const answered = (to: Partial<Moving>) => setMoving((m) => (m.get(card.id) === move ? new Map(m).set(card.id, { ...move, waiting: false, ...to }) : m))
    if (saved && !theirs) {
      answered({})
      return true
    }
    const back = { ...(theirs ? now : (fromRows.find(({ id }) => id === card.id) ?? card)), ...placeIn(theirs ?? {}) }
    const at = { ...(await back.at), ...theirs }
    comeBack(back)
    if (theirs) {
      answered({ status: back.status, position: back.position, lane: back.lane, at })
      setError({ text: t("changed", { title: card.title }), keep: { id: card.id, position, ...change } })
    } else answered({ rows: null })
    return false
  }

  /** The move that someone else's change stopped, made over that change; none once the card is gone. */
  const kept = error?.keep && cards.find(({ id }) => id === error.keep!.id)
  function keepMine(card: Card, { status, position }: Kept) {
    const to = status ?? card.status
    follow(card, to, place(card, to, position), t("moved", { title: card.title, status: to || t("noStatus") }))
  }

  /** Selects the card: what was refused before is over. */
  function choose(card: Card) {
    setError(null)
    void w.setCursorPosition({ rowId: card.id })
  }

  /** Selects the card and opens its row in the frame's form; one the section doesn't show, by its number. */
  function openCard(card: Named) {
    setError(null)
    open(rows.find((row) => row.id === card.id) ?? { id: card.id, name: card.title })
  }

  /** A new row in `status`'s column, at its end, then selected; the box stays open for the next. */
  function addCard(title: string, status: string, lane: string | null) {
    if (refPending) return false
    void save(async () => {
      const cell = columnCards(status).filter((c) => lane === null || c.lane === lane)
      const made = await w.table.create(
        {
          fields: {
            ...w.mapBack({ Title: title, ...(hasPosition ? { Position: positionAt(cell, null) } : {}) }),
            ...(by.colId ? { [by.colId]: statusValue(status) } : {}),
            ...(lane ? laneFields(lane) : {}),
          },
        },
        { alert: false },
      )
      const id = [made].flat()[0]!.id
      if ((await w.fetchRows()).some((row) => row.id === id)) await w.setCursorPosition({ rowId: id })
      else setAdded({ id, title })
    })
    return true
  }

  /** A lane as its column is written: its text, or on a Reference, the row a card of the lane points at. A formula's is left to it. */
  function laneFields(lane: string): Record<string, string | number> {
    if (!group.colId || !editable(group.column)) return {}
    const cell = (records ?? []).map((row) => group.cellOf(asRow(row))).find((one) => one?.kind === "ref" && groupText(one, group.column) === lane)
    if (group.column?.type?.startsWith("Ref:")) return cell?.kind === "ref" ? { [group.colId]: cell.value } : {}
    return { [group.colId]: written(lane) }
  }

  /** The header's "New card": the row's form, which begins in the first open column, at its end. */
  function newCard() {
    const status = visibleColumns.find((one) => !collapsed.includes(one)) ?? visibleColumns[0] ?? ""
    let begins = {}
    try {
      const value = statusValue(status)
      begins = { ...(value !== null && by.colId ? { [by.colId === colOf(w.mappings, "Status") ? "Status" : by.colId]: value } : {}), ...(hasPosition ? { Position: positionAt(columnCards(status), null) } : {}) }
    } catch {
      // A column whose name is no value (a hidden cell, an error): the card begins without a status.
    }
    void add(begins)
  }

  /** What a card's "Move to…" menu offers: the top or bottom of its column (`shown`), another column. */
  function movesOf(card: Card, shown: readonly Card[]) {
    const { status, title } = card
    const move = (value: string, label: string, where: string, ...to: [status: string, beforeId?: number | null]) => ({
      value,
      label,
      run: () => void moveCard(card, ...to)?.then((taken) => taken && setAnnouncement(t("moved", { title, status: where }))),
    })
    const name = (column: string) => column || t("noStatus")
    return [
      ...(hasPosition && card !== shown[0] ? [move("top", t("moveToTop"), name(status), status, shown[0]?.id)] : []),
      ...(hasPosition && card !== shown[shown.length - 1] ? [move("bottom", t("moveToBottom"), name(status), status)] : []),
      ...visibleColumns.filter((other) => other !== status).map((other) => move(`col:${other}`, name(other), name(other), other)),
    ]
  }

  const { dragged, dropProps, dragProps, dropLine } = useDrag(hasPosition, moveCard)
  const { focusTarget, tabStop, comeBack, follow, keyProps } = useKeyboard({ cards, around, moveCard, place, openCard, tell: setAnnouncement })

  const toggleCollapsed = (status: string) =>
    setView({ ...view, folded: { from: opensFolded, now: collapsed.includes(status) ? collapsed.filter((c) => c !== status) : [...collapsed, status] } })

  /** A column's box, tinted in its colour. */
  const tintProps = (status: string, size: string) => {
    const { tint } = columnColour(status)
    return { className: `${size} ${tint.className ?? ""}`, style: tint.style }
  }

  /** A column's header: collapse, name, and count against its limit. */
  function columnHeader(status: string) {
    const label = status || t("noStatus")
    const isCollapsed = collapsed.includes(status)
    const total = columnCards(status).length
    const limit = limits[status]
    const over = limit !== undefined && total > limit
    const { dot } = columnColour(status)
    return (
      <header className="flex items-center gap-1">
        <Button
          size="icon-xs"
          variant="ghost"
          className="aria-expanded:bg-transparent"
          aria-label={t(isCollapsed ? "expand" : "collapse", { name: label })}
          aria-expanded={!isCollapsed}
          onClick={() => toggleCollapsed(status)}
        >
          {isCollapsed ? <ChevronRightIcon /> : <ChevronDownIcon />}
        </Button>
        <h2 className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold">
          <span aria-hidden="true" data-slot="column-dot" className={`size-2.5 shrink-0 rounded-full ${dot.className ?? ""}`} style={dot.style} />
          <span className="truncate">{label}</span>
          {outsideChoices(status) ? (
            <Badge variant="outline" title={t("notAChoiceHint")}>
              {t("notAChoice")}
            </Badge>
          ) : null}
        </h2>
        {seenOf((c) => c.status === status, total)}
        <Badge
          variant={over ? "outline" : "secondary"}
          className={over ? "border-destructive text-destructive" : undefined}
          title={over ? t("overLimit", { limit }) : undefined}
        >
          {limit !== undefined ? `${total} / ${limit}` : total}
        </Badge>
      </header>
    )
  }

  /**
   * A column's cards, in one lane when the board has lanes (`lane` null:
   * none, and the column's header goes in it): a drop target, its cards, and
   * "Add a card".
   */
  function cellSection(status: string, lane: string | null) {
    const columnLabel = status || t("noStatus")
    const label = lane === null ? columnLabel : t("cell", { status: columnLabel, lane: lane || t("noLane") })
    const key = cellKey(status, lane)
    const isCollapsed = collapsed.includes(status)
    const shown = isCollapsed ? [] : shownCards(status, lane)
    const stopId = tabStop(shown, w.record?.id)
    const line = dropLine(status, lane, shown)
    const indicator = <li aria-hidden="true" className="shrink-0 rounded-full border border-primary" />
    return (
      <section
        key={key}
        aria-label={label}
        {...tintProps(status, `${isCollapsed ? (lane === null ? "w-auto" : "w-44") : "w-72"} flex shrink-0 flex-col rounded-xl`)}
        {...dropProps(status, lane)}
      >
        {lane === null ? <div className={`${isCollapsed ? "" : "border-b "}px-2 py-1.5`}>{columnHeader(status)}</div> : null}
        {isCollapsed ? null : (
          <div className="flex min-h-0 flex-1 flex-col">
            <CardList
              items={shown}
              keep={[w.record?.id, stopId, focusTarget].filter((id): id is number => typeof id === "number")}
              bounded={lane !== null}
              scrollToId={w.record?.id ?? null}
              after={
                <>
                  {line === null ? indicator : null}
                  {shown.length === 0 ? <li className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">{filtering ? t("noMatch") : t("noCards")}</li> : null}
                </>
              }
              render={(card) => (
                // Here and not on the card: a double click near its top can end on the actions its first press brought.
                <div
                  className="contents"
                  onDoubleClick={(e) => {
                    // One that began on the list is the list's.
                    if (!(e.target as HTMLElement).matches("select:focus")) openCard(card)
                  }}
                >
                  {line === card.id ? indicator : null}
                  <BoardCard
                    card={card}
                    label={label}
                    colour={stripe(card)}
                    fields={cardFields}
                    due={dueField}
                    late={overdue(card)}
                    aria-pressed={w.record?.id === card.id}
                    onClick={() => choose(card)}
                    {...keyProps(card, card.id === stopId)}
                    {...dragProps(card, status, lane, shown)}
                  />
                  {w.record?.id === card.id ? (
                    <CardActions title={card.title} moves={w.readOnly ? null : movesOf(card, shown)} onOpen={() => openCard(card)} dragging={dragged !== null} />
                  ) : null}
                </div>
              )}
            />
            {w.readOnly ? null : (
              <AddBox label={t("newCard", { status: label })} placeholder={t("newCardPlaceholder")} onAdd={(title) => addCard(title, status, lane)}>
                {t("addCard")}
              </AddBox>
            )}
          </div>
        )}
      </section>
    )
  }

  const moreColumns =
    shownColumns.length > COLUMNS_SHOWN ? (
      <p role="status" className="w-56 shrink-0 self-start text-xs text-muted-foreground">
        {t("moreColumns", { n: shownColumns.length - COLUMNS_SHOWN })}
      </p>
    ) : null

  // Before Grist sends the rows, there is no count to give; before the table's columns are read, and a
  // Reference Status's rows, the board's columns have neither their order nor their colours, and its cards not their fields.
  // The header is there from the start, as the frame's is: its title and the settings, which need neither.
  if (!w.records || (table.reading && !table.columns.size) || (refPending && !refUnread) || unread(by, records?.[0]) || unread(group, records?.[0])) {
    return (
      <div className="absolute inset-0 flex flex-col bg-background">
        <WidgetSkeleton shape="board" />
      </div>
    )
  }

  return (
    // Edge to edge, past the page's padding; the board scrolls in itself.
    <div className="absolute inset-0 flex flex-col bg-background">
      {/* The person's own two menus, as the Gantt's: what a column is for, what the cards are grouped by. */}
      <div className="@container flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b px-3 py-1.5">
        {/* One word for both, as on the Gantt chart: what makes the lanes, then what a column is for. */}
        <ColumnPicks label={t("groupBy")}>
          <ColumnPick quiet label={t("groupBy")} none={t("none")} {...group} columns={group.columns.filter((one) => one.colId !== by.colId)} />
          <ColumnPick quiet label={t("columnBy")} {...by} />
        </ColumnPicks>
      </div>
      {/* In the frame's header: the count, then the slide and "New card", after its search and before the settings. */}
      {/* Under a search or a filter, the frame has said "3 of 12". */}
      <Count>{filtering ? "" : seen.length < cards.length ? t("shownOf", { shown: number.format(seen.length), n: number.format(cards.length) }) : t("cardCount", { n: cards.length })}</Count>
      <Tools>
          {/* The board on a slide: its open columns side by side, each with its count and its first cards, the lanes as one. */}
          <SlideButton
            title={t("title")}
            about={seen.length < cards.length ? t("shownOf", { shown: number.format(seen.length), n: number.format(cards.length) }) : t("cardCount", { n: cards.length })}
            // What a card says besides its title, a switch each: on the slide only, the board keeps them all.
            // A card's stripe is its Color choice's: without one, it is its column's, which the column names.
            options={[
              ...[...mappedTo("Notes").map((field) => ({ ...field, id: "notes" })), ...cardFields.map((field) => ({ ...field, id: `field:${field.colId}` })), ...(dueField ? [{ ...dueField, id: "due" }] : [])].map(({ id, label }) => ({
                id,
                label: t("slideOnCards", { name: label }),
                first: true,
              })),
              ...(colorField ? [{ id: "legend", label: s("legend"), first: true }] : []),
            ]}
          >
            {() => {
              const open = visibleColumns.filter((status) => !collapsed.includes(status))
              // Every open column in the slide's width: smaller when they are many.
              const by = Math.min(1, SLIDE_WIDTH / (open.length * (SLIDE_COLUMN + SLIDE_GAP) - SLIDE_GAP))
              const drawn = open.flatMap((status) => shownCards(status))
              return ({ legend, ...on }) => {
                // The fields kept, and each card's cells of those.
                const kept = cardFields.map((field) => on[`field:${field.colId}`] === true)
                const fields = cardFields.filter((_, i) => kept[i])
                const said = (card: Card): Card => ({ ...card, notes: on.notes === true ? card.notes : "", fields: card.fields.filter((_, i) => kept[i]) })
                /** A column's name, with its colour and its count of cards. */
                const head = (status: string, box: string) => {
                  const { tint, dot } = columnColour(status)
                  return (
                    <header key={status} className={`flex min-w-0 items-center gap-2 text-sm font-medium ${box ? `flex-1 ${box} ${tint.className ?? ""}` : "shrink-0"}`} style={box ? tint.style : undefined}>
                      <span className={`size-2.5 shrink-0 rounded-full ${dot.className ?? ""}`} style={dot.style} />
                      <span className="truncate">{status || t("noStatus")}</span>
                      <span className="ml-auto text-muted-foreground tabular-nums">{shownCards(status).length}</span>
                    </header>
                  )
                }
                return (
               <div className="flex min-h-0 flex-1 flex-col gap-2">
               <SlideScale by={by}>
                <div className="flex min-h-0 flex-1 flex-col gap-2">
                {/* As the board is: its columns side by side, and under their names a row of them for each lane when it has lanes. */}
                {lanes.length ? <div className="flex gap-3">{open.map((status) => head(status, "rounded-lg px-3 py-1.5"))}</div> : null}
                {(lanes.length ? lanes.slice(0, SLIDE_LANES) : [null]).map((lane) => (
                  <div key={lane ?? ""} className="flex min-h-0 flex-1 flex-col gap-1">
                    {lane === null ? null : <p className="text-xs font-medium text-muted-foreground">{laneLabel(lane)}</p>}
                    <div className="flex min-h-0 flex-1 gap-3">
                      {open.map((status) => {
                        const list = shownCards(status, lane)
                        const { tint } = columnColour(status)
                        const label = lane === null ? status || t("noStatus") : t("cell", { status: status || t("noStatus"), lane: lane || t("noLane") })
                        return (
                          <section key={status} aria-label={label} className={`flex min-w-0 flex-1 flex-col gap-2 rounded-xl ${lane === null ? "p-3" : "p-2"} ${tint.className ?? ""}`} style={tint.style}>
                            {lane === null ? head(status, "") : null}
                            {/* The board's own cards, as many as fit whole. */}
                            <SlideFit total={list.length}>
                              {list.slice(0, Math.ceil(SLIDE_CARDS / by)).map((card) => (
                                <BoardCard key={card.id} card={said(card)} label={label} colour={stripe(card)} fields={fields} due={on.due === true ? dueField : null} late={overdue(card)} />
                              ))}
                            </SlideFit>
                          </section>
                        )
                      })}
                    </div>
                  </div>
                ))}
                <SlideMore n={lanes.length - SLIDE_LANES} className="text-sm text-muted-foreground" />
                </div>
               </SlideScale>
                {legend === true ? <SlideLegend entries={drawn.flatMap((card) => (card.color && stripe(card) ? { name: card.color, colour: stripe(card)! } : []))} /> : null}
               </div>
                )
              }
            }}
          </SlideButton>
          {w.readOnly || refPending ? null : <NewButton onClick={newCard}>{t("newCardButton")}</NewButton>}
      </Tools>


      <p id="card-hint" className="sr-only">
        {t("cardHint")}
      </p>
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {cards.length === 0 && columns.length === 0 ? (
        <WidgetNote>{t("empty")}</WidgetNote>
      ) : shownColumns.length === 0 ? (
        <WidgetNote>{t("allHidden")}</WidgetNote>
      ) : hasLanes ? (
        // Swimlanes: the columns' headers once, then a row of cells per lane.
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-4">
          <div className="flex gap-3">
            {visibleColumns.map((status) => (
              <div
                key={status}
                role="group"
                aria-label={status || t("noStatus")}
                {...tintProps(status, `${collapsed.includes(status) ? "w-44" : "w-72"} shrink-0 rounded-xl px-2 py-1.5`)}
              >
                {columnHeader(status)}
              </div>
            ))}
            {moreColumns}
          </div>
          {lanes.slice(0, LANES_SHOWN).map((lane) => {
            const total = cards.filter((c) => c.lane === lane).length
            return (
              <div key={lane} role="group" aria-label={laneLabel(lane)} className="flex flex-col gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  {laneLabel(lane)}
                  {seenOf((c) => c.lane === lane, total)}
                  <Badge variant="secondary">{total}</Badge>
                </h2>
                <div className="flex gap-3">{visibleColumns.map((status) => cellSection(status, lane))}</div>
              </div>
            )
          })}
          {lanes.length > LANES_SHOWN ? (
            <p role="status" className="text-xs text-muted-foreground">
              {t("moreLanes", { n: lanes.length - LANES_SHOWN })}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto p-4">
          {visibleColumns.map((status) => cellSection(status, null))}
          {moreColumns}
        </div>
      )}
      {/* Under the board: above it, one that goes moves every card between the two clicks of a double click. Here, only those of a column scrolled to its end. */}
      {apart || said.length > 0 ? (
        <div className="flex flex-col gap-2 px-4 pb-3">
          {apart ? (
            <Alert>
              <AlertDescription className="flex flex-wrap items-center gap-2">
                <span className="flex-1 basis-60">{t("addedApart", { title: apart.title })}</span>
                <Button size="sm" variant="outline" onClick={() => openCard(apart)}>
                  {t("openCard")}
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}
          {said.map((why) => (
            <Alert key={why} variant="destructive">
              <AlertDescription className="flex flex-wrap items-center gap-2">
                <span className="flex-1 basis-60">{why}</span>
                {why === error?.text && kept ? (
                  <Button size="sm" variant="outline" className="text-foreground" onClick={() => keepMine(kept, error.keep!)}>
                    {g("keepMine")}
                  </Button>
                ) : null}
              </AlertDescription>
            </Alert>
          ))}
        </div>
      ) : null}
    </div>
  )
}

type AddBoxProps = { label: string; placeholder?: string; onAdd: (name: string) => boolean; children: ReactNode }

/** A button, and the box it opens to name a card to add. Escape closes the box, as does leaving it empty. */
function AddBox({ label, placeholder = label, onAdd, children }: AddBoxProps) {
  const t = useMessages(messages)
  const [name, setName] = useState("")
  // Left by Escape, the box gives its button the focus.
  const [box, setBox] = useState<"open" | "left" | null>(null)
  if (box !== "open") {
    return (
      <Button
        autoFocus={box === "left"}
        size="sm"
        variant="ghost"
        className="mx-2 mb-2 justify-start text-muted-foreground"
        onClick={() => {
          setName("")
          setBox("open")
        }}
      >
        <PlusIcon />
        {children}
      </Button>
    )
  }
  return (
    <form
      className="flex gap-2 px-2 pb-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (name.trim() && onAdd(name.trim())) setName("")
      }}
    >
      <Input
        autoFocus
        aria-label={label}
        placeholder={placeholder}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setBox("left")
        }}
        onBlur={(e) => {
          if (!name.trim() && !e.currentTarget.form?.contains(e.relatedTarget as Node | null)) setBox(null)
        }}
        className="h-8"
      />
      <Button type="submit" size="sm" variant="secondary" disabled={!name.trim()}>
        {t("add")}
      </Button>
    </form>
  )
}

/**
 * The Status column, and the statuses it holds: a Choice's choices, or the rows
 * of a Reference's table (#184), in their order; null when it has none to give.
 * Until those rows are read (`refPending`; `refUnread` says why they couldn't
 * be), a status can't be written as its row: new cards, and moves to another
 * column, wait.
 */
function useStatuses(given: GristColumnInfo | undefined, cellOf: (row: Row) => GristCell | undefined) {
  const { listColumns, currentTableId, mappedRecords: sent, mappings } = widget.useGrist()
  const read = useTableColumns(listColumns, currentTableId)
  // What a reference shows: its column's choice in Grist, or the settings' (ref-shown.ts). The page's frame has read it; the settings view, outside of it, reads it here.
  const framed = use(Frame)?.shows
  const alone = useRefShown(framed ? NO_COLUMNS : read.columns)
  const shows = framed ?? alone
  const table = useMemo(() => ({ ...read, columns: new Map([...read.columns].map(([colId, one]) => [colId, shows.column(one)])) }), [read, shows])
  const mappedRecords = useMemo(() => sent?.map((row) => shows.mapped(row, mappings)) ?? null, [sent, shows, mappings])
  const statusColumn = given && shows.column(given)
  const isChoice = statusColumn?.type === "Choice"
  const refColumn = statusColumn?.type?.startsWith("Ref:") ? statusColumn : null
  const listed = useRefOptions(refColumn ? [refColumn] : [], 0, refName)[refColumn ? refKey(fieldOf(refColumn)) : ""]
  const rows = listed?.error === undefined ? listed?.rows : undefined
  const refRows = useMemo(() => {
    // As the cards name them first: a name hidden in its own table still shows in the rows that refer to it.
    const named = new Map((mappedRecords ?? []).flatMap((row) => ((Status) => (Status?.kind === "ref" ? [[Status.value, groupText(Status, statusColumn)] as const] : []))(cellOf(asRow(row)))))
    return rows?.map((r) => ({ id: r.id, label: named.get(r.id) ?? r.label }))
  }, [rows, mappedRecords, statusColumn, cellOf])
  const styles = isChoice ? stylesOf(statusColumn) : new Map<string, ChoiceStyle>()
  const choices = isChoice ? [...styles.keys()] : (refRows?.map((r) => r.label) ?? null)
  return { table, records: mappedRecords, statusColumn, isChoice, choices, styles, refRows, refPending: refColumn !== null && !refRows, refUnread: listed?.error ?? null }
}

/**
 * The board's columns: the saved order, then the Status column's choices (null
 * when it has none to give), then the values only rows hold. With choices, a
 * saved name that is no longer one, and that no row uses, has nothing to show.
 */
function columnsOf(order: readonly string[], choices: readonly string[] | null, statuses: readonly string[]): string[] {
  const kept = choices ? order.filter((name) => choices.includes(name) || statuses.includes(name)) : order
  return [...new Set([...kept, ...(statuses.includes("") ? [""] : []), ...(choices ?? []), ...statuses])]
}

/** The board's columns, as its settings list them. */
function useBoardColumns(): ListItem[] {
  const w = widget.useGrist()
  const t = useMessages(messages)
  // In the settings, the board's column is everyone's: the one saved there, or the Status the widget maps.
  const { columns: all } = useTableColumns(w.listColumns, w.currentTableId)
  const { board, columnBy } = settings.read(w.widgetOptions)
  const mapped = colOf(w.mappings, "Status")
  const colId = (columnBy && all.has(columnBy) ? columnBy : mapped) ?? ""
  const cellOf = (row: Row) => (colId === mapped ? row.cells.Status : undefined)
  const { table, records, statusColumn, choices, styles, refPending, refUnread } = useStatuses(all.get(colId), cellOf)
  const { order, colours } = board
  // Until the Status column is read, and a Reference's rows, their order isn't known.
  if ((table.reading && !statusColumn) || (refPending && !refUnread)) return []
  const columns = columnsOf(order, choices, (records ?? []).map((row) => groupText(cellOf(asRow(row)), statusColumn)))
  return columns.map((id) => ({ id, name: id || t("noStatus"), dot: columnPaint(id, { styles, columns, colours }).dot }))
}

/** A column Grist lets a card be written in: not one a formula fills. */
const editable = (one: GristColumnInfo | undefined) => !(one?.isFormula && one.formula)
/** What a board can have a column for, and group by: a choice, a reference, a text. A card moves from a column to another, so theirs is one a move can write. */
const groupable = ({ type = "" }: GristColumnInfo) => /^(Text|Choice|Ref)(:|$)/.test(type)

export const settings = defineSettings(messages, {
  columnBy: column({ label: "columnBy", hint: "columnByHint", of: (one) => groupable(one) && editable(one), none: false, mapped: "Status" }),
  groupBy: column({ label: "groupBy", hint: "groupByHint", of: groupable, mapped: "Lane" }),
  board: list({
    label: "columnsTitle",
    hint: "columnsHint",
    items: useBoardColumns,
    order: "columns",
    hidden: "hidden",
    each: { limits: number({ label: "limit", whole: true, min: 1 }), colours: colour({ label: "colour" }), collapsed: onOff({ label: "folded", default: false }) },
  }),
  refs: shownRefs(),
  form: formFields({ label: "formTitle", hint: "formHint" }),
})

export const Settings = settingsView(settings)

export const FirstScreen = firstScreen(widget, messages, { Title: "pickTitle", Status: "pickStatus" }, guess)
