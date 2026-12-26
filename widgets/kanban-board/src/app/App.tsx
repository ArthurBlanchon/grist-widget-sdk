import { useMemo, useState, type FormEvent } from "react"

import { defineGristWidget, gristCellText, normalizeGristChoiceListEntries, type GristCell, useMessages, useWidgetLanguage } from "grist-widget-sdk"
import { gristModifyColumnAction } from "grist-widget-sdk/actions"

import { choiceStyles } from "@shared/choice-colors"

import { LOCALES } from "@shared/i18n"
import { Alert, AlertDescription } from "@shared/ui/alert"
import { Badge } from "@shared/ui/badge"
import { Button } from "@shared/ui/button"
import { Input } from "@shared/ui/input"
import { reportUrl } from "@shared/report-url"
import { messages as shared } from "@shared/grist/messages"
import { fieldOf } from "@shared/grist/fields"
import { useTableColumns } from "@shared/grist/form-settings"
import { RecordSheet } from "@shared/grist/record-sheet"
import { colour, defineSettings, formFields, list, number, onOff, type ListItem } from "@shared/grist/settings"
import { SettingsButton, settingsView } from "@shared/grist/settings-view"
import { refKey, useRefOptions } from "@shared/grist/use-grist-form"
import { WidgetNote, WidgetShell } from "@shared/grist/shell"
import { today } from "@shared/grist/table"
import { ChevronDownIcon, ChevronRightIcon, PlusIcon } from "lucide-react"

import { BoardCard, CardActions, useFieldTexts, type Card, type CardField } from "./card"
import { CardList } from "./card-list"
import { columnPaint } from "./colours"
import { useDrag } from "./drag"
import { cardFilter, FilterBar, FilterBy } from "./filter"
import { useKeyboard } from "./keyboard"
import { foldedIn, useRememberedView } from "./view"
import {
  boardColumns,
  colOf,
  inOrder,
  mappingCollisions,
  positionAt,
} from "./board"
import { messages } from "./messages"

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
/** A referenced row's name, as the reference shows it; without one to read, the row's number. */
const refName = (id: number, shown: GristCell | undefined): string => (!isUnreadable(shown) && textOf(shown)) || `#${id}`
/** A row's status or lane as text, none as ""; a choice to the letter, since a move writes it. */
const groupText = (cell: GristCell | undefined): string => (cell?.kind === "ref" ? refName(cell.value, cell.shown) : cell ? gristCellText(cell) : "")
/** A column of the board, in one lane (null: the board has no lanes). */
const cellKey = (status: string, lane: string | null) => (lane === null ? status : `${lane}\u0000${status}`)

/** Columns a board shows. */
const COLUMNS_SHOWN = 20
/** Lanes a board shows. */
const LANES_SHOWN = 20

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const g = useMessages(shared)
  const [newColumn, setNewColumn] = useState("")
  const [error, setError] = useState<string | null>(null)
  // The selected card's row, open in the side panel; a column's "Add a card" box, and its title.
  const [panelOpen, setPanelOpen] = useState(false)
  const [addingIn, setAddingIn] = useState<string | null>(null)
  const [newTitle, setNewTitle] = useState("")
  // The header's "Add column" box, open.
  const [addingColumn, setAddingColumn] = useState(false)

  const fromRows = useMemo<Card[]>(
    () =>
      (w.mappedRecords ?? []).map((row) => ({
        id: row.id,
        title: textOf(row.cells.Title) || t("untitled"),
        status: groupText(row.cells.Status),
        notes: textOf(row.cells.Notes),
        position: row.Position ?? null,
        fields: row.cells.Fields ?? [],
        due: row.cells.Due,
        color: row.Color || null,
        lane: groupText(row.cells.Lane),
      })),
    [w.mappedRecords, t],
  )
  const unreadable = useMemo(
    () => new Set((w.mappedRecords ?? []).flatMap(({ cells }) => [cells.Status, cells.Lane].filter(isUnreadable).map(groupText))),
    [w.mappedRecords],
  )
  // A move shows at once, before Grist confirms it; a refused one goes back where it was. A move
  // holds only over the rows it was made on: once Grist sends the rows again, they say where the card is
  // (`w.records`, new each time: `mappedRecords` stays the same when a formula put the status back).
  type Moving = { status: string; position: number | null; lane: string; rows: typeof w.records }
  const [moving, setMoving] = useState<ReadonlyMap<number, Moving>>(new Map())
  const cards = useMemo(
    () =>
      fromRows.map((c) => {
        const to = moving.get(c.id)
        return to && to.rows === w.records ? { ...c, status: to.status, position: to.position, lane: to.lane } : c
      }),
    [fromRows, moving, w.records],
  )
  const hasPosition = colOf(w.mappings, "Position") !== null
  const tableId = w.currentTableId
  const [schemaVersion, setSchemaVersion] = useState(0)
  const { table, statusColumn, isChoice, choices, refRows, refPending, refUnread } = useStatuses(schemaVersion)
  const tableColumns = table.columns
  /** A status or a lane as text to write: what stands for a hidden cell or an error is no value for a card. */
  const written = (name: string): string => {
    if (unreadable.has(name)) throw new Error(t("notAValue", { name }))
    return name
  }
  /** What a status is written as: its text, or on a Reference Status, its row; null for none. */
  const statusValue = (status: string): string | number | null =>
    refRows ? (status === "" ? null : (refRows.find((r) => r.label === written(status))?.id ?? status)) : written(status)
  const styles = useMemo(() => choiceStyles(isChoice ? statusColumn?.widgetOptions : undefined), [isChoice, statusColumn])

  // More of the row on each card (#167): the Fields columns, a due date, a colour.
  const locale = useWidgetLanguage()
  const number = useMemo(() => new Intl.NumberFormat(locale), [locale])
  const mappedFields = w.mappings.Fields
  const fieldKey = (Array.isArray(mappedFields) ? mappedFields : typeof mappedFields === "string" && mappedFields ? [mappedFields] : []).join("\n")
  const cardField = (colId: string): CardField => ({ colId, label: tableColumns.get(colId)?.label?.trim() || colId, column: tableColumns.get(colId) })
  const cardFields = fieldKey ? fieldKey.split("\n").map(cardField) : []
  const dueColId = colOf(w.mappings, "Due")
  const dueField = dueColId ? cardField(dueColId) : null
  const colorColId = colOf(w.mappings, "Color")
  const colorStyles = useMemo(() => (colorColId ? choiceStyles(tableColumns.get(colorColId)?.widgetOptions) : null), [colorColId, tableColumns])
  // Swimlanes (#169): a second grouping, in rows across the columns.
  const laneColId = colOf(w.mappings, "Lane")
  const laneColumn = laneColId ? tableColumns.get(laneColId) : undefined
  const laneChoices = laneColumn?.type === "Choice" ? normalizeGristChoiceListEntries(laneColumn.widgetOptions).map((c) => c.value) : []
  const laneValues = laneColId ? cards.map((c) => c.lane) : []
  const allLanes = laneColId ? boardColumns([], [...(laneValues.includes("") ? [""] : []), ...laneChoices, ...laneValues]) : []
  // A Lane no row uses yet, without choices, makes no lanes: the board stays one row.
  const lanes = allLanes.some((lane) => lane !== "") ? allLanes : []
  const hasLanes = lanes.length > 0
  const laneLabel = (lane: string) => (lane ? t("lane", { name: lane }) : t("noLane"))
  /** The card's lane on this board: null when it has no lanes. */
  const laneOf = (card: Card) => (hasLanes ? card.lane : null)

  /** The card's stripe: its Color choice's fill when Color is mapped, its status's otherwise. */
  const stripe = (card: Card) => (colorStyles ? (card.color ? colorStyles.get(card.color)?.fillColor : undefined) : styles.get(card.status)?.fillColor)

  // The columns as the settings set them: their order, those hidden (#179), their limits and their colours.
  const { order, hidden, limits, colours, collapsed: opensFolded } = settings.read(w.widgetOptions).board
  const columns = columnsOf(order, choices, cards.map((c) => c.status))
  // A hidden column isn't shown, nor its cards, nor offered as a move.
  const shownColumns = columns.filter((status) => !hidden.includes(status))
  // Each column's colour: Auto (Grist's choice colours, else the theme's categories), or set in the settings.
  const columnColour = (status: string) => columnPaint(status, { styles, columns, colours })
  const outsideChoices = (status: string) => isChoice && status !== "" && !choices?.includes(status)
  const collisions = mappingCollisions(w.mappings)
  // Past its due date, unless in the last column, where finished work goes. A Date is a day: due today isn't late.
  // oxlint-disable-next-line react/purity -- read at each render: a card becomes late as time passes
  const now = new Date()
  const overdue = ({ due, status }: Card) =>
    status !== columns[columns.length - 1] && (due?.kind === "datetime" ? due.value < now : due?.kind === "date" && due.value < today())
  const fieldTexts = useFieldTexts(cardFields, dueField)

  // The person's own view (#168): a search, and a filter on a Choice or Choice List field.
  const [view, setView] = useRememberedView(tableId)
  const colorField = colorColId ? cardField(colorColId) : null
  const filter = cardFilter(view, cards, cardFields, colorField, fieldTexts)
  /** A column's cards the person's view lets through, in the board's order. */
  const shownCards = (status: string, lane: string | null = null) =>
    columnCards(status).filter((c) => (lane === null || c.lane === lane) && filter.matches(c))
  const collapsed = foldedIn(view, opensFolded)
  const visibleColumns = shownColumns.slice(0, COLUMNS_SHOWN)
  /** The columns in a card's lane, each with the cards it lists: none when it is collapsed, or past those the board shows. */
  const around = (card: Card) =>
    shownColumns.map((status) => ({ status, cards: visibleColumns.includes(status) && !collapsed.includes(status) ? shownCards(status, laneOf(card)) : [] }))
  const shownCount = cards.filter((c) => !hidden.includes(c.status) && filter.matches(c)).length

  const [announcement, setAnnouncement] = useState("")
  /** A write whose failure the board says itself: the SDK's own alert is left out (`alert: false`). */
  async function save(write: () => Promise<unknown>): Promise<boolean> {
    setError(null)
    setAnnouncement("")
    try {
      await write()
      return true
    } catch (err) {
      setError(t("saveFailed", { error: err instanceof Error ? err.message : String(err) }))
      return false
    }
  }

  /** What went wrong: the last change, or a table without which the board isn't whole. */
  const said = [error, table.error, refUnread && t("statusesUnread", { error: refUnread })].filter((why) => why !== null)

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
    const sameCell = card.status === status && (lane === null || lane === card.lane)
    const cell = columnCards(status).filter((c) => c.id !== card.id && (lane === null || c.lane === lane))
    const position = hasPosition ? positionAt(cell, beforeId) : null
    if (sameCell && (!hasPosition || position === card.position)) return null
    if (hasPosition && sameCell && beforeId === card.id) return null
    return place(card, status, position, lane)
  }

  /** Writes the card's Status, Position and Lane, those that change, showing it there at once and back again if Grist refuses. */
  async function place(card: Card, status: string, position: number | null, lane: string | null = laneOf(card)): Promise<boolean> {
    const toLane = lane ?? card.lane
    setMoving((m) =>
      new Map([...m].filter(([, to]) => to.rows === w.records)).set(card.id, { status, position: hasPosition ? position : card.position, lane: toLane, rows: w.records }),
    )
    const done = await save(async () => {
      await w.updateRecord(card.id, {
        ...(status !== card.status ? { Status: statusValue(status) } : {}),
        ...(hasPosition ? { Position: position } : {}),
        ...(hasLanes && toLane !== card.lane ? { Lane: written(toLane) } : {}),
      }, { alert: false })
      await w.setCursorPosition({ rowId: card.id })
    })
    if (!done) {
      comeBack(card)
      setMoving((m) => {
        const left = new Map(m)
        left.delete(card.id)
        return left
      })
    }
    return done
  }

  function addColumn(e: FormEvent) {
    e.preventDefault()
    const name = newColumn.trim()
    if (!name || refPending || columns.includes(name)) return
    setNewColumn("")
    // On a Choice column, the new column is a new choice: cards moved there hold a valid value.
    // On a Reference Status, the new column is a new row of the referenced table.
    const { refTable, visibleCol } = refRows && statusColumn ? fieldOf(statusColumn) : {}
    if (refTable && visibleCol && !choices?.includes(name)) {
      void save(async () => {
        await w.getTable(refTable).create({ fields: { [visibleCol]: name } }, { alert: false })
        setSchemaVersion((v) => v + 1)
        await w.patchWidgetOptions({ columns: [...columns, name] })
      })
      return
    }
    if (isChoice && tableId && statusColumn && !choices?.includes(name)) {
      const options = statusColumn.widgetOptions ?? {}
      const stored = Array.isArray(options.choices) ? options.choices : (choices ?? [])
      void save(async () => {
        await w.applyActions([
          gristModifyColumnAction(tableId, statusColumn.colId, { widgetOptions: JSON.stringify({ ...options, choices: [...stored, name] }) }),
        ])
        await w.patchWidgetOptions({ columns: [...columns, name] })
      })
      return
    }
    void save(() => w.patchWidgetOptions({ columns: [...columns, name] }))
  }

  /** Selects the card and opens its row in the side panel. */
  function openCard(card: Card) {
    void w.setCursorPosition({ rowId: card.id })
    setPanelOpen(true)
  }

  /** A new row in `status`'s column, at its end, then selected; the box stays open for the next. */
  function addCard(e: FormEvent, status: string, lane: string | null) {
    e.preventDefault()
    const title = newTitle.trim()
    if (!title || refPending) return
    setNewTitle("")
    void save(async () => {
      const cell = columnCards(status).filter((c) => lane === null || c.lane === lane)
      const id = await w.addRecord({
        Title: title,
        Status: statusValue(status),
        ...(hasPosition ? { Position: positionAt(cell, null) } : {}),
        ...(lane !== null && lane !== "" ? { Lane: written(lane) } : {}),
      }, { alert: false })
      await w.setCursorPosition({ rowId: id })
    })
  }

  /** What a card's "Move to…" menu offers: the top or bottom of its column (`shown`), another column, another lane. */
  function movesOf(card: Card, shown: readonly Card[]) {
    const { status, title } = card
    const move = (value: string, label: string, where: string, ...to: [status: string, beforeId?: number | null, lane?: string]) => ({
      value,
      label,
      run: () => void moveCard(card, ...to)?.then((taken) => taken && setAnnouncement(t("moved", { title, status: where }))),
    })
    const name = (column: string) => column || t("noStatus")
    return [
      ...(hasPosition && card !== shown[0] ? [move("top", t("moveToTop"), name(status), status, shown[0]?.id)] : []),
      ...(hasPosition && card !== shown[shown.length - 1] ? [move("bottom", t("moveToBottom"), name(status), status)] : []),
      ...visibleColumns.filter((other) => other !== status).map((other) => move(`col:${other}`, name(other), name(other), other)),
      ...lanes.slice(0, LANES_SHOWN).filter((other) => other !== card.lane).map((lane) => move(`lane:${lane}`, laneLabel(lane), laneLabel(lane), status, null, lane)),
    ]
  }

  const { dragged, dropProps, dragProps, dropLine } = useDrag(cards, hasPosition, moveCard)
  const { focusTarget, tabStop, comeBack, keyProps } = useKeyboard({ cards, around, moveCard, place, openCard, tell: setAnnouncement })

  const toggleCollapsed = (status: string) =>
    setView({ ...view, folded: { from: opensFolded, now: collapsed.includes(status) ? collapsed.filter((c) => c !== status) : [...collapsed, status] } })

  /** The dot by a column's name, in its colour. */
  const dotProps = (status: string) => {
    const { dot } = columnColour(status)
    return { className: `size-2.5 shrink-0 rounded-full ${dot.className ?? ""}`, style: dot.style }
  }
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
          <span aria-hidden="true" data-slot="column-dot" {...dotProps(status)} />
          <span className="truncate">{label}</span>
          {outsideChoices(status) ? (
            <Badge variant="outline" title={t("notAChoiceHint")}>
              {t("notAChoice")}
            </Badge>
          ) : null}
        </h2>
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
    const indicator = <li aria-hidden="true" className="h-0.5 shrink-0 rounded-full bg-primary" />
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
                  {shown.length === 0 ? <li className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">{filter.filtering ? t("noMatch") : t("noCards")}</li> : null}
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
                    onClick={() => void w.setCursorPosition({ rowId: card.id })}
                    {...keyProps(card, card.id === stopId)}
                    {...dragProps(card, status, lane, shown)}
                  />
                  {w.record?.id === card.id ? (
                    <CardActions title={card.title} moves={w.readOnly ? null : movesOf(card, shown)} onOpen={() => openCard(card)} dragging={dragged !== null} />
                  ) : null}
                </div>
              )}
            />
            {w.readOnly ? null : addingIn === key ? (
              <AddForm
                inColumn
                label={t("newCard", { status: label })}
                placeholder={t("newCardPlaceholder")}
                name={newTitle}
                onName={setNewTitle}
                onAdd={(e) => addCard(e, status, lane)}
                onClose={() => setAddingIn(null)}
              />
            ) : (
              <Button
                size="sm"
                variant="ghost"
                className="mx-2 mb-2 justify-start text-muted-foreground"
                onClick={() => {
                  setNewTitle("")
                  setAddingIn(key)
                }}
              >
                <PlusIcon />
                {t("addCard")}
              </Button>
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

  // Before Grist sends the rows, there is no count to give.
  if (!w.records) return <WidgetShell><WidgetNote>{g("loading")}</WidgetNote></WidgetShell>

  return (
    <WidgetShell bare>
      <header className="flex flex-wrap items-center gap-2 border-b bg-background px-4 py-2.5">
        <div className="mr-auto flex items-baseline gap-2">
          <h1 className="text-base font-medium">{t("title")}</h1>
          <span className="text-xs text-muted-foreground">
            {shownCount < cards.length ? t("shownOf", { shown: number.format(shownCount), n: number.format(cards.length) }) : t("cardCount", { n: cards.length })}
          </span>
        </div>
        <Input
          type="search"
          aria-label={t("search")}
          placeholder={t("searchPlaceholder")}
          value={view.search}
          onChange={(e) => setView({ ...view, search: e.target.value })}
          className="h-8 w-44"
        />
        <FilterBy filter={filter} view={view} setView={setView} />
        {w.readOnly ? null : addingColumn ? (
          <AddForm label={t("newColumn")} name={newColumn} onName={setNewColumn} onAdd={addColumn} onClose={() => setAddingColumn(false)} />
        ) : (
          <Button size="sm" variant="outline" onClick={() => setAddingColumn(true)}>
            <PlusIcon />
            {/* A narrow widget keeps the icon; the name stays for a screen reader. */}
            <span className="max-sm:sr-only">{t("addColumn")}</span>
          </Button>
        )}
        <SettingsButton />
      </header>

      <FilterBar filter={filter} view={view} setView={setView} />

      {said.length > 0 || collisions.length > 0 ? (
        <div className="flex flex-col gap-2 px-4 pt-3">
          {said.map((why) => (
            <Alert key={why} variant="destructive">
              <AlertDescription>{why}</AlertDescription>
            </Alert>
          ))}
          {collisions.map(({ column, fields }) => (
            <Alert key={column} variant="destructive">
              <AlertDescription>{t("mappingCollision", { column, fields: fields.join(", ") })}</AlertDescription>
            </Alert>
          ))}
        </div>
      ) : null}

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
          {lanes.slice(0, LANES_SHOWN).map((lane) => (
            <div key={lane} role="group" aria-label={laneLabel(lane)} className="flex flex-col gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                {laneLabel(lane)}
                <Badge variant="secondary">{cards.filter((c) => c.lane === lane).length}</Badge>
              </h2>
              <div className="flex gap-3">{visibleColumns.map((status) => cellSection(status, lane))}</div>
            </div>
          ))}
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
      {panelOpen && w.record ? (
        <RecordSheet
          key={w.record.id}
          title={fromRows.find((c) => c.id === w.record?.id)?.title ?? t("untitled")}
          rowId={w.record.id}
          columns={table}
          onClose={() => setPanelOpen(false)}
          onDelete={async () => {
            const title = fromRows.find((c) => c.id === w.record?.id)?.title ?? ""
            await w.table.destroy(w.record!.id)
            setAnnouncement(t("deleted", { title }))
          }}
          t={t}
        />
      ) : null}
    </WidgetShell>
  )
}

type AddFormProps = { label: string; placeholder?: string; name: string; onName: (name: string) => void; onAdd: (e: FormEvent) => void; onClose: () => void; inColumn?: boolean }

/** Names a column to add, or a card (`inColumn`). Escape closes it, as does leaving a card's empty. */
function AddForm({ label, placeholder = label, name, onName, onAdd, onClose, inColumn = false }: AddFormProps) {
  const t = useMessages(messages)
  return (
    <form className={`flex gap-2${inColumn ? " px-2 pb-2" : ""}`} onSubmit={onAdd}>
      <Input
        autoFocus
        aria-label={label}
        placeholder={placeholder}
        value={name}
        onChange={(e) => onName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose()
        }}
        onBlur={(e) => {
          if (inColumn && !name.trim() && !e.currentTarget.form?.contains(e.relatedTarget as Node | null)) onClose()
        }}
        className={inColumn ? "h-8" : "h-8 w-40"}
      />
      <Button type="submit" size="sm" variant={inColumn ? "secondary" : "default"} disabled={!name.trim()}>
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
 * column, wait. Read again when `asked` changes.
 */
function useStatuses(asked = 0) {
  const { listColumns, currentTableId, mappings, mappedRecords } = widget.useGrist()
  const table = useTableColumns(listColumns, currentTableId)
  const statusColumn = table.columns.get(colOf(mappings, "Status") ?? "")
  const isChoice = statusColumn?.type === "Choice"
  const refColumn = statusColumn?.type?.startsWith("Ref:") ? statusColumn : null
  const read = useRefOptions(refColumn ? [refColumn] : [], asked, refName)[refColumn ? refKey(fieldOf(refColumn)) : ""]
  const rows = read?.error === undefined ? read?.rows : undefined
  const refRows = useMemo(() => {
    // As the cards name them first: a name hidden in its own table still shows in the rows that refer to it.
    const named = new Map((mappedRecords ?? []).flatMap(({ cells: { Status } }) => (Status?.kind === "ref" ? [[Status.value, groupText(Status)] as const] : [])))
    return rows?.map((r) => ({ id: r.id, label: named.get(r.id) ?? r.label }))
  }, [rows, mappedRecords])
  const choices = isChoice ? normalizeGristChoiceListEntries(statusColumn.widgetOptions).map((c) => c.value) : (refRows?.map((r) => r.label) ?? null)
  return { table, statusColumn, isChoice, choices, refRows, refPending: refColumn !== null && !refRows, refUnread: read?.error ?? null }
}

/**
 * The board's columns: the saved order, then the Status column's choices (null
 * when it has none to give), then the values only rows hold. With choices, a
 * saved name that is no longer one, and that no row uses, has nothing to show.
 */
function columnsOf(order: readonly string[], choices: readonly string[] | null, statuses: readonly string[]): string[] {
  const kept = choices ? order.filter((name) => choices.includes(name) || statuses.includes(name)) : order
  return boardColumns(kept, [...(statuses.includes("") ? [""] : []), ...(choices ?? []), ...statuses])
}

/** The board's columns, as its settings list them. */
function useBoardColumns(): ListItem[] {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const { table, statusColumn, isChoice, choices, refPending, refUnread } = useStatuses()
  const { order, colours } = settings.read(w.widgetOptions).board
  // Until the table's columns are read, and a Reference's rows, their order isn't known.
  if (table.reading || (refPending && !refUnread)) return []
  const columns = columnsOf(order, choices, (w.mappedRecords ?? []).map((row) => groupText(row.cells.Status)))
  const styles = choiceStyles(isChoice ? statusColumn?.widgetOptions : undefined)
  return columns.map((id) => ({ id, name: id || t("noStatus"), dot: columnPaint(id, { styles, columns, colours }).dot }))
}

export const settings = defineSettings(messages, {
  board: list({
    label: "columnsTitle",
    hint: "columnsHint",
    items: useBoardColumns,
    order: "columns",
    hidden: "hidden",
    each: { limits: number({ label: "limit", whole: true, min: 1 }), colours: colour({ label: "colour" }), collapsed: onOff({ label: "folded", default: false }) },
  }),
  form: formFields({ label: "formTitle", hint: "formHint" }),
})

export const Settings = settingsView(settings)
