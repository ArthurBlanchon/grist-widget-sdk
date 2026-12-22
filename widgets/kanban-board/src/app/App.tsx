import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react"

import { defineGristWidget, normalizeGristChoiceListEntries, type GristColumnInfo, useMessages, useWidgetLanguage } from "grist-widget-sdk"
import { gristModifyColumnAction } from "grist-widget-sdk/actions"

import { choiceStyles } from "@shared/choice-colors"
import { display } from "@shared/grist-fields"
import { fromStored } from "@shared/stored"

import { LOCALES } from "@shared/i18n"
import { Alert, AlertDescription } from "@shared/ui/alert"
import { Badge } from "@shared/ui/badge"
import { Button } from "@shared/ui/button"
import { Card, CardContent } from "@shared/ui/card"
import { Input } from "@shared/ui/input"
import { NativeSelect, NativeSelectOption } from "@shared/ui/native-select"
import { Switch } from "@shared/ui/switch"
import { reportUrl } from "@shared/report-url"
import { ArrowDownIcon, ArrowUpIcon, CalendarIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, PlusIcon, SettingsIcon, XIcon } from "lucide-react"

import { CardList } from "./card-list"
import { CATEGORIES, columnPaint, readColours, type ColumnColour } from "./colours"
import { CardPanel } from "./card-panel"
import { fold, NO_VIEW, useRememberedView } from "./view"
import { asDate, cardField, CardFields, dateText, isEmpty, spoken } from "./card-fields"
import {
  boardColumns,
  formOrder,
  inOrder,
  mappingCollisions,
  moveColumn,
  neighbour,
  positionAt,
  readCollapsed,
  readFormFields,
  readHidden,
  readLimits,
  readOrder,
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

type Card = {
  id: number
  title: string
  status: string
  notes: string | null
  position: number | null
  /** The Fields columns' values, in the order mapped; the Due date; the Color choice. */
  fields: readonly unknown[]
  due: unknown
  color: string | null
  /** Its swimlane, when Lane is mapped ("" for none). */
  lane: string
}
/** Where a dragged card would land: its column, and the card it goes before (null: the end). */
type DropAt = { status: string; lane: string | null; beforeId: number | null }
/** A row's status as text: a Reference comes as the text it shows; a bare row id stands as itself, none as "". */
const statusText = (value: string | number | null | undefined): string => (typeof value === "number" ? (value ? `#${value}` : "") : (value ?? ""))
/** A column of the board, in one lane (null: the board has no lanes). */
const cellKey = (status: string, lane: string | null) => (lane === null ? status : `${lane}\u0000${status}`)

/** Columns a board shows. */
const COLUMNS_SHOWN = 20
/** Values a filter shows as buttons; past them, a list. */
const FILTER_BUTTONS = 8
const ARROWS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]
/** Lanes a board shows. */
const LANES_SHOWN = 20

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const [dragged, setDragged] = useState<number | null>(null)
  const [newColumn, setNewColumn] = useState("")
  const [error, setError] = useState<string | null>(null)
  // The selected card's row, open in the side panel; a column's "Add a card" box, and its title.
  const [panelOpen, setPanelOpen] = useState(false)
  const [addingIn, setAddingIn] = useState<string | null>(null)
  const [newTitle, setNewTitle] = useState("")
  // The header's "Add column" box, open.
  const [addingColumn, setAddingColumn] = useState(false)

  // A card the keyboard goes to that a long column hasn't rendered yet: rendered, then focused.
  const [focusTarget, setFocusTarget] = useState<number | null>(null)
  const fromRows = useMemo<Card[]>(
    () =>
      (w.mappedRecords ?? []).map((row) => ({
        id: row.id,
        title: row.Title?.trim() || t("untitled"),
        status: statusText(row.Status),
        notes: row.Notes || null,
        position: typeof row.Position === "number" && Number.isFinite(row.Position) ? row.Position : null,
        fields: Array.isArray(row.Fields) ? row.Fields : [],
        due: row.Due ?? null,
        color: typeof row.Color === "string" && row.Color ? row.Color : null,
        lane: typeof row.Lane === "string" ? row.Lane : "",
      })),
    [w.mappedRecords, t],
  )
  // A move shows at once, before Grist confirms it; a refused one goes back where it was. A move
  // holds only over the rows it was made on: once Grist sends the rows again, they say where the card is.
  type Moving = { status: string; position: number | null; lane: string; rows: Card[] }
  const [moving, setMoving] = useState<ReadonlyMap<number, Moving>>(new Map())
  const cards = useMemo(
    () =>
      fromRows.map((c) => {
        const to = moving.get(c.id)
        return to && to.rows === fromRows ? { ...c, status: to.status, position: to.position, lane: to.lane } : c
      }),
    [fromRows, moving],
  )
  const hasPosition = typeof w.mappings.Position === "string" && w.mappings.Position !== ""
  const [dropAt, setDropAt] = useState<DropAt | null>(null)
  // The Status column itself: a Choice column's choices give the board its columns, in their order and colours.
  const tableId = w.currentTableId
  const statusColId = typeof w.mappings.Status === "string" ? w.mappings.Status : null
  const { applyActions } = w
  const [schemaVersion, setSchemaVersion] = useState(0)
  const tableColumns = useTableColumns(schemaVersion)
  const statusColumn = (statusColId && tableColumns.get(statusColId)) || null
  const isChoice = statusColumn?.type === "Choice"
  // A Reference Status (#184): the referenced table's rows are the columns, named as the reference shows them.
  const refStatuses = useRefStatuses(statusColumn, [w.records, schemaVersion])
  const choices = useMemo(
    () =>
      isChoice ? normalizeGristChoiceListEntries(statusColumn?.widgetOptions).map((c) => c.value) : refStatuses ? refStatuses.rows.map((r) => r.label) : [],
    [isChoice, statusColumn, refStatuses],
  )
  // Until the referenced table is read, a status can't be written as its row: moves and new cards wait.
  const refPending = Boolean(statusColumn?.type?.startsWith("Ref:")) && !refStatuses
  /** What a status is written as: its text, or on a Reference Status, its row (0 for none). */
  const statusValue = (status: string): string | number =>
    refStatuses ? (status === "" ? 0 : (refStatuses.rows.find((r) => r.label === status)?.id ?? status)) : status
  const styles = useMemo(() => choiceStyles(isChoice ? statusColumn?.widgetOptions : undefined), [isChoice, statusColumn])

  // More of the row on each card (#167): the Fields columns, a due date, a colour.
  const locale = useWidgetLanguage()
  const number = useMemo(() => new Intl.NumberFormat(locale), [locale])
  const mappedFields = w.mappings.Fields
  const fieldKey = (Array.isArray(mappedFields) ? mappedFields : typeof mappedFields === "string" && mappedFields ? [mappedFields] : []).join("\n")
  const cardFields = useMemo(() => (fieldKey ? fieldKey.split("\n").map((id) => cardField(id, tableColumns.get(id))) : []), [fieldKey, tableColumns])
  const dueColId = typeof w.mappings.Due === "string" && w.mappings.Due ? w.mappings.Due : null
  const dueField = dueColId ? cardField(dueColId, tableColumns.get(dueColId)) : null
  const colorColId = typeof w.mappings.Color === "string" && w.mappings.Color ? w.mappings.Color : null
  const colorStyles = useMemo(() => (colorColId ? choiceStyles(tableColumns.get(colorColId)?.widgetOptions) : null), [colorColId, tableColumns])
  // Swimlanes (#169): a second grouping, in rows across the columns.
  const laneColId = typeof w.mappings.Lane === "string" && w.mappings.Lane ? w.mappings.Lane : null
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

  const order = readOrder(w.widgetOptions)
  const statuses = cards.map((c) => c.status)
  // On a Choice column, a saved name that is no longer a choice, and that no row uses, has nothing to show.
  const kept = isChoice || refStatuses ? order.filter((name) => choices.includes(name) || statuses.includes(name)) : order
  const columns = boardColumns(kept, [...(statuses.includes("") ? [""] : []), ...choices, ...statuses])
  // Columns hidden in the widget's settings (#179): not shown, nor their cards, nor offered as a move.
  const hidden = readHidden(w.widgetOptions)
  // The card panel's fields, hidden and ordered in the widget's settings.
  const formFields = readFormFields(w.widgetOptions)
  const shownColumns = columns.filter((status) => !hidden.includes(status))
  // Each column's colour: Auto (Grist's choice colours, else the theme's categories), or set in the settings.
  const colours = readColours(w.widgetOptions)
  const columnColour = (status: string) => columnPaint(status, { styles, columns, colours })
  const outsideChoices = (status: string) => isChoice && status !== "" && !choices.includes(status)
  const collisions = mappingCollisions(w.mappings)
  // Past its due date, unless in the last column, where finished work goes. A Date is a day: due today isn't late.
  const now = new Date()
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const overdue = (card: Card, due: Date | null) =>
    due !== null && card.status !== columns[columns.length - 1] && (dueField?.type === "DateTime" ? due < now : due.getTime() < today)
  /** A card's name for a screen reader: its title, notes and column, then its fields and due date. */
  const cardName = (card: Card, label: string, due: Date | null) => {
    const base = card.notes ? t("cardNotes", { title: card.title, notes: card.notes, status: label }) : t("card", { title: card.title, status: label })
    const more = cardFields
      .map((f, i) => ({ f, v: card.fields[i] }))
      .filter(({ v }) => !isEmpty(v))
      .map(({ f, v }) => `${f.label}: ${spoken(f, v, locale, t("yes"), t("no"))}`)
    if (dueField && due) more.push(`${dueField.label}: ${dateText(due, dueField.type, locale)}${overdue(card, due) ? `, ${t("overdue")}` : ""}`)
    return more.length ? `${base}; ${more.join(", ")}` : base
  }

  // The person's own view (#168): a search, and a filter on a Choice or Choice List field.
  const [view, setView] = useRememberedView(tableId)
  const colorField = colorColId ? cardField(colorColId, tableColumns.get(colorColId)) : null
  const filterable = [...cardFields, ...(colorField ? [colorField] : [])].filter(
    (f, i, all) => (f.type === "Choice" || f.type === "ChoiceList") && all.findIndex((g) => g.colId === f.colId) === i,
  )
  /** A card's values in a field shown on it, as text. */
  const valuesOf = (card: Card, colId: string): string[] => {
    const i = cardFields.findIndex((f) => f.colId === colId)
    const v = i >= 0 ? card.fields[i] : colId === colorColId ? card.color : null
    return Array.isArray(v) ? v.map(String) : v === null || v === undefined || v === "" ? [] : [String(v)]
  }
  const filterField = filterable.find((f) => f.colId === view.filter?.colId) ?? null
  const chosen = filterField ? (view.filter?.values ?? []) : []
  const filterValues = filterField
    ? [
        ...new Set([
          ...normalizeGristChoiceListEntries(tableColumns.get(filterField.colId)?.widgetOptions).map((c) => c.value),
          ...cards.flatMap((c) => valuesOf(c, filterField.colId)),
        ]),
      ]
    : []
  const search = fold(view.search.trim())
  const filtering = search !== "" || chosen.length > 0
  const matches = (card: Card) => {
    if (chosen.length > 0 && !valuesOf(card, filterField!.colId).some((v) => chosen.includes(v))) return false
    if (!search) return true
    const due = dueField ? asDate(card.due, dueField.type) : null
    const text = [
      card.title,
      card.notes ?? "",
      ...cardFields.map((f, i) => (isEmpty(card.fields[i]) ? "" : spoken(f, card.fields[i], locale, t("yes"), t("no")))),
      dueField && due ? dateText(due, dueField.type, locale) : "",
    ]
    return fold(text.join("\n")).includes(search)
  }
  /** A column's cards the person's view lets through, in the board's order. */
  const shownCards = (status: string, lane: string | null = null) =>
    columnCards(status).filter((c) => (lane === null || c.lane === lane) && (!filtering || matches(c)))
  const inShownColumn = (card: Card) => !hidden.includes(card.status)
  const shownCount = cards.filter((c) => inShownColumn(c) && (!filtering || matches(c))).length

  async function save(write: () => Promise<unknown>): Promise<boolean> {
    setError(null)
    try {
      await write()
      return true
    } catch (err) {
      setError(t("saveFailed", { error: err instanceof Error ? err.message : String(err) }))
      return false
    }
  }

  /** A column's cards, in the order the board shows them. */
  const columnCards = (status: string) => {
    const inColumn = cards.filter((c) => c.status === status)
    return hasPosition ? inOrder(inColumn) : inColumn
  }

  /**
   * Moves `card` to `status`, before the card `beforeId` (null: the end) when
   * the order is kept in a Position column. A moved card becomes the selected
   * one: past the 50 a column shows, it stays in view.
   */
  async function moveCard(card: Card, status: string, beforeId: number | null = null, lane: string | null = laneOf(card)) {
    if (refPending) return
    const sameCell = card.status === status && (lane === null || lane === card.lane)
    const cell = columnCards(status).filter((c) => c.id !== card.id && (lane === null || c.lane === lane))
    const position = hasPosition ? positionAt(cell, beforeId) : null
    if (sameCell && (!hasPosition || position === card.position)) return
    if (hasPosition && sameCell && beforeId === card.id) return
    await place(card, status, position, lane)
  }

  /** Writes the card's Status (and Position and Lane), showing it there at once and back again if Grist refuses. */
  async function place(card: Card, status: string, position: number | null, lane: string | null = laneOf(card)) {
    const toLane = lane ?? card.lane
    setMoving((m) =>
      new Map([...m].filter(([, to]) => to.rows === fromRows)).set(card.id, { status, position: hasPosition ? position : card.position, lane: toLane, rows: fromRows }),
    )
    const done = await save(async () => {
      await w.updateRecord(card.id, {
        Status: statusValue(status),
        ...(hasPosition ? { Position: position } : {}),
        ...(hasLanes && toLane !== card.lane ? { Lane: toLane } : {}),
      })
      await w.setCursorPosition({ rowId: card.id })
    })
    if (!done) {
      setMoving((m) => {
        const left = new Map(m)
        left.delete(card.id)
        return left
      })
    }
  }
  const saveOrder = (next: readonly string[]) => save(() => w.patchWidgetOptions({ columns: next }))

  function addColumn(e: FormEvent) {
    e.preventDefault()
    const name = newColumn.trim()
    if (!name || columns.includes(name)) return
    setNewColumn("")
    // On a Choice column, the new column is a new choice: cards moved there hold a valid value.
    // On a Reference Status, the new column is a new row of the referenced table.
    if (refStatuses?.visibleCol && !choices.includes(name)) {
      const { tableId: refTable, visibleCol } = refStatuses
      void save(async () => {
        await w.getTable(refTable).create({ fields: { [visibleCol]: name } })
        setSchemaVersion((v) => v + 1)
        await w.patchWidgetOptions({ columns: [...columns, name] })
      })
      return
    }
    if (isChoice && tableId && statusColId && !choices.includes(name)) {
      const options = statusColumn?.widgetOptions ?? {}
      const stored = Array.isArray(options.choices) ? options.choices : choices
      void save(async () => {
        await applyActions([
          gristModifyColumnAction(tableId, statusColId, { widgetOptions: JSON.stringify({ ...options, choices: [...stored, name] }) }),
        ])
        setSchemaVersion((v) => v + 1)
        await w.patchWidgetOptions({ columns: [...columns, name] })
      })
      return
    }
    void saveOrder([...columns, name])
  }

  // A card moved from the keyboard keeps the focus in its new column, and the move is announced.
  const cardRefs = useRef(new Map<number, HTMLElement>())
  const focusAfterMove = useRef<{ id: number; status: string } | null>(null)

  const [announcement, setAnnouncement] = useState("")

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
        ...(lane !== null && lane !== "" ? { Lane: lane } : {}),
      })
      await w.setCursorPosition({ rowId: id })
    })
  }

  /** From the "Move to…" menu: another column ("col:<status>"), another lane ("lane:<lane>"), or the top or bottom of its own. */
  function moveFromMenu(card: Card, choice: string) {
    if (!choice) return
    if (choice.startsWith("lane:")) {
      const lane = choice.slice(5)
      setAnnouncement(t("moved", { title: card.title, status: laneLabel(lane) }))
      void moveCard(card, card.status, null, lane)
      return
    }
    const column = shownCards(card.status, laneOf(card))
    const [kind, status] = [choice.slice(0, 4), choice.slice(4)]
    const target = kind === "col:" ? status : card.status
    const beforeId = choice === "top" ? (column[0]?.id ?? null) : null
    setAnnouncement(t("moved", { title: card.title, status: target || t("noStatus") }))
    void moveCard(card, target, beforeId)
  }

  // The card picked up from the keyboard (Space), and where it was, to put it back (Escape).
  const [grabbed, setGrabbed] = useState<{ id: number; status: string; position: number | null; lane: string } | null>(null)
  // The card last focused: its column's Tab stop (#169).
  const [focusedId, setFocusedId] = useState<number | null>(null)
  const collapsed = readCollapsed(w.widgetOptions)
  const limits = readLimits(w.widgetOptions)
  const visibleColumns = shownColumns.slice(0, COLUMNS_SHOWN)
  /** The cards a column (in a lane) lists: those the person's view lets through; none in a collapsed column. */
  const listedCards = (status: string, lane: string | null = null) => (collapsed.includes(status) ? [] : shownCards(status, lane))
  /** The card of a column that Tab stops on: the one last focused, else the selected one, else the first. */
  const tabStop = (list: readonly Card[]) => (list.find((c) => c.id === focusedId) ?? list.find((c) => c.id === w.record?.id) ?? list[0])?.id

  /**
   * Focuses a card. One a long column hasn't rendered yet is rendered, then
   * focused; one no column lists (collapsed, past the 20 shown, out of the
   * person's view) can't be, and isn't waited for.
   */
  function focusCard(id: number) {
    const el = cardRefs.current.get(id)
    if (el) return el.focus()
    const card = cards.find((c) => c.id === id)
    if (card && visibleColumns.includes(card.status) && listedCards(card.status, laneOf(card)).some((c) => c.id === id)) setFocusTarget(id)
  }

  useEffect(() => {
    const pending = focusAfterMove.current
    if (!pending) return
    const moved = cards.find((c) => c.id === pending.id)
    if (moved?.status !== pending.status) return
    focusCard(moved.id)
    focusAfterMove.current = null
    // When the cards change: focusCard reads them, and a move is done once they say so.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards])

  /** One step of a card from the keyboard: up or down its column (with Position), left or right a column. */
  function step(card: Card, key: string) {
    if (key === "ArrowUp" || key === "ArrowDown") {
      if (!hasPosition) return
      const column = shownCards(card.status, laneOf(card))
      const i = column.findIndex((c) => c.id === card.id)
      const beforeId = key === "ArrowUp" ? column[i - 1]?.id : i + 1 < column.length ? (column[i + 2]?.id ?? null) : undefined
      if (beforeId === undefined) return
      focusAfterMove.current = { id: card.id, status: card.status }
      setAnnouncement(t(key === "ArrowUp" ? "movedUp" : "movedDown", { title: card.title }))
      void moveCard(card, card.status, beforeId)
      return
    }
    const target = neighbour(shownColumns, card.status, key === "ArrowLeft" ? -1 : 1)
    if (target === null) return
    focusAfterMove.current = { id: card.id, status: target }
    setAnnouncement(t("moved", { title: card.title, status: target || t("noStatus") }))
    void moveCard(card, target)
  }

  /** Puts a picked-up card back where it was picked up. */
  function putBack(card: Card, from: { status: string; position: number | null; lane: string }) {
    focusAfterMove.current = { id: card.id, status: from.status }
    setAnnouncement(t("putBack", { title: card.title, status: from.status || t("noStatus") }))
    if (card.status === from.status && card.position === from.position && card.lane === from.lane) return
    void place(card, from.status, from.position, hasLanes ? from.lane : null)
  }

  function onCardKey(e: KeyboardEvent, card: Card) {
    // A card picked up: the arrow keys move it, Space or Enter drops it, Escape puts it back.
    if (grabbed?.id === card.id) {
      if (ARROWS.includes(e.key)) step(card, e.key)
      else if (e.key === " " || e.key === "Enter") {
        setGrabbed(null)
        setAnnouncement(t("dropped", { title: card.title, status: card.status || t("noStatus") }))
      } else if (e.key === "Escape") {
        setGrabbed(null)
        putBack(card, grabbed)
      } else return
      e.preventDefault()
      return
    }
    if (e.key === "Enter") {
      e.preventDefault()
      openCard(card)
      return
    }
    if (e.key === " ") {
      e.preventDefault()
      setGrabbed({ id: card.id, status: card.status, position: card.position, lane: card.lane })
      setAnnouncement(t("pickedUp", { title: card.title }))
      return
    }
    // Alt with an arrow key: the card moves at once.
    if (e.altKey && ARROWS.includes(e.key)) {
      e.preventDefault()
      step(card, e.key)
      return
    }
    // The arrow keys, Home and End: the focus goes from card to card, one Tab stop per column.
    const list = listedCards(card.status, laneOf(card))
    const i = list.findIndex((c) => c.id === card.id)
    let target: number | undefined
    if (e.key === "ArrowUp") target = list[i - 1]?.id
    else if (e.key === "ArrowDown") target = list[i + 1]?.id
    else if (e.key === "Home") target = list[0]?.id
    else if (e.key === "End") target = list[list.length - 1]?.id
    else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      const delta = e.key === "ArrowLeft" ? -1 : 1
      for (let c = visibleColumns.indexOf(card.status) + delta; c >= 0 && c < visibleColumns.length; c += delta) {
        const other = listedCards(visibleColumns[c]!, laneOf(card))
        if (other.length > 0) {
          target = other[Math.min(i, other.length - 1)]!.id
          break
        }
      }
    } else return
    e.preventDefault()
    if (target !== undefined) focusCard(target)
  }

  const toggleCollapsed = (status: string) =>
    void save(() => w.patchWidgetOptions({ collapsed: collapsed.includes(status) ? collapsed.filter((c) => c !== status) : [...collapsed, status] }))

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

  /** A column's header: collapse, name, count against its limit, and its moves. */
  function columnHeader(status: string, index: number) {
    const label = status || t("noStatus")
    const isCollapsed = collapsed.includes(status)
    const total = columnCards(status).length
    const limit = limits[status]
    const over = limit !== undefined && total > limit
    return (
      <header className="group/column flex items-center gap-1">
        <Button
          size="icon-xs"
          variant="ghost"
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
        {isCollapsed ? null : (
          // The column's moves: shown on hover or focus, always on a touch screen.
          <div className="flex opacity-0 transition-opacity group-hover/column:opacity-100 group-focus-within/column:opacity-100 pointer-coarse:opacity-100">
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={t("moveColumnLeft", { name: label })}
              disabled={index === 0}
              onClick={() => void saveOrder(moveColumn(columns, status, -1, hidden))}
            >
              <ChevronLeftIcon />
            </Button>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={t("moveColumnRight", { name: label })}
              disabled={index === shownColumns.length - 1}
              onClick={() => void saveOrder(moveColumn(columns, status, 1, hidden))}
            >
              <ChevronRightIcon />
            </Button>
          </div>
        )}
      </header>
    )
  }

  /**
   * A column's cards, in one lane when the board has lanes (`lane` null:
   * none, and the column's header goes in it): a drop target, its cards, and
   * "Add a card".
   */
  function cellSection(status: string, index: number, lane: string | null) {
    const columnLabel = status || t("noStatus")
    const label = lane === null ? columnLabel : t("cell", { status: columnLabel, lane: lane || t("noLane") })
    const key = cellKey(status, lane)
    const inColumn = shownCards(status, lane)
    const listedHere = listedCards(status, lane)
    const stopId = tabStop(listedHere)
    const isCollapsed = collapsed.includes(status)
    const here = (at: DropAt | null) => at?.status === status && at.lane === lane
    const indicator = <li aria-hidden="true" className="h-0.5 shrink-0 rounded-full bg-primary" />
    return (
      <section
        key={key}
        aria-label={label}
        {...tintProps(status, `${isCollapsed ? (lane === null ? "w-auto" : "w-44") : "w-72"} flex shrink-0 flex-col rounded-xl`)}
        onDragOver={(e) => {
          e.preventDefault()
          if (e.dataTransfer) e.dataTransfer.dropEffect = "move"
          // Over the column but no card: its end.
          if (!here(dropAt) || (e.target === e.currentTarget && dropAt!.beforeId !== null)) setDropAt({ status, lane, beforeId: null })
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropAt(null)
        }}
        onDrop={(e) => {
          e.preventDefault()
          const card = cards.find((c) => c.id === dragged)
          const beforeId = here(dropAt) ? dropAt!.beforeId : null
          setDragged(null)
          setDropAt(null)
          if (card) void moveCard(card, status, beforeId, lane)
        }}
      >
        {lane === null ? <div className={`${isCollapsed ? "" : "border-b "}px-2 py-1.5`}>{columnHeader(status, index)}</div> : null}
        {isCollapsed ? null : (
          <div className="flex min-h-0 flex-1 flex-col gap-2 p-2">
            <CardList
              items={listedHere}
              keep={[w.record?.id, stopId, focusTarget].filter((id): id is number => typeof id === "number")}
              bounded={lane !== null}
              scrollToId={w.record?.id ?? null}
              after={
                <>
                  {dragged !== null && here(dropAt) && dropAt!.beforeId === null && (hasPosition || inColumn.every((c) => c.id !== dragged)) ? indicator : null}
                  {inColumn.length === 0 ? <li className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">{filtering ? t("noMatch") : t("noCards")}</li> : null}
                </>
              }
              render={(card, j) => {
                const shown = listedHere
                const due = dueField ? asDate(card.due, dueField.type) : null
                const color = stripe(card)
                return (
                  <>
                    {dragged !== null && hasPosition && here(dropAt) && dropAt!.beforeId === card.id ? indicator : null}
                    <Card
                      role="button"
                      tabIndex={card.id === stopId ? 0 : -1}
                      draggable
                      ref={(el: HTMLDivElement | null) => {
                        if (el) {
                          cardRefs.current.set(card.id, el)
                          if (focusTarget === card.id) {
                            el.focus()
                            setFocusTarget(null)
                          }
                        }
                        else cardRefs.current.delete(card.id)
                      }}
                      aria-label={cardName(card, label, due)}
                      aria-describedby="card-hint"
                      aria-pressed={w.record?.id === card.id}
                      onClick={() => void w.setCursorPosition({ rowId: card.id })}
                      onDoubleClick={() => openCard(card)}
                      onKeyDown={(e) => onCardKey(e, card)}
                      onFocus={() => {
                        setFocusedId(card.id)
                        if (grabbed && grabbed.id !== card.id) setGrabbed(null)
                      }}
                      data-grabbed={grabbed?.id === card.id ? "" : undefined}
                      onDragStart={(e) => {
                        setDragged(card.id)
                        // A drag carries data, or Chrome on Android doesn't start it.
                        e.dataTransfer?.setData("text/plain", card.title)
                        if (e.dataTransfer) e.dataTransfer.effectAllowed = "move"
                      }}
                      onDragEnd={() => {
                        setDragged(null)
                        setDropAt(null)
                      }}
                      onDragOver={(e) => {
                        if (!hasPosition) return
                        e.preventDefault()
                        e.stopPropagation()
                        if (card.id === dragged) return
                        // The upper half puts the dragged card before this one; the lower, after it
                        // (before the next card that isn't the dragged one).
                        const box = e.currentTarget.getBoundingClientRect()
                        const before = e.clientY < box.top + box.height / 2
                        const rest = shown.filter((c) => c.id !== dragged)
                        const beforeId = before ? card.id : (rest[rest.findIndex((c) => c.id === card.id) + 1]?.id ?? null)
                        if (!here(dropAt) || dropAt!.beforeId !== beforeId) setDropAt({ status, lane, beforeId })
                      }}
                      className={`cursor-grab gap-0 rounded-lg py-0 shadow-sm transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring aria-pressed:ring-2 aria-pressed:ring-primary/40 data-grabbed:shadow-lg data-grabbed:ring-2 data-grabbed:ring-ring`}
                    >
                      <CardContent className="flex flex-col gap-2 p-3">
                        {color ? <span aria-hidden="true" data-slot="card-colour" className="h-1.5 w-10 rounded-full" style={{ backgroundColor: color }} /> : null}
                        <span className="text-sm leading-snug font-medium">{card.title}</span>
                        {card.notes ? <span className="line-clamp-2 text-xs text-muted-foreground">{card.notes}</span> : null}
                        <CardFields fields={cardFields} values={card.fields} locale={locale} yes={t("yes")} no={t("no")} />
                        {dueField && due ? (
                          <span className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="outline" className={overdue(card, due) ? "border-destructive text-destructive" : "text-muted-foreground"}>
                              <CalendarIcon aria-hidden="true" />
                              <span title={dueField.label}>{dateText(due, dueField.type, locale)}</span>
                            </Badge>
                            {overdue(card, due) ? (
                              <Badge variant="outline" className="border-destructive text-destructive">
                                {t("overdue")}
                              </Badge>
                            ) : null}
                          </span>
                        ) : null}
                      </CardContent>
                    </Card>
                    {w.record?.id === card.id ? (
                      <div className="flex gap-2">
                        {w.readOnly ? null : (
                          <NativeSelect
                            aria-label={t("moveTo", { title: card.title })}
                            value=""
                            className="h-7 min-w-0 flex-1 text-xs"
                            onKeyDown={(e) => e.stopPropagation()}
                            onChange={(e) => moveFromMenu(card, e.target.value)}
                          >
                            <NativeSelectOption value="">{t("moveToPlaceholder")}</NativeSelectOption>
                            {hasPosition && j > 0 ? <NativeSelectOption value="top">{t("moveToTop")}</NativeSelectOption> : null}
                            {hasPosition && j < shown.length - 1 ? <NativeSelectOption value="bottom">{t("moveToBottom")}</NativeSelectOption> : null}
                            {visibleColumns
                              .filter((other) => other !== status)
                              .map((other) => (
                                <NativeSelectOption key={other} value={`col:${other}`}>
                                  {other || t("noStatus")}
                                </NativeSelectOption>
                              ))}
                            {lanes
                              .slice(0, LANES_SHOWN)
                              .filter((other) => lane !== null && other !== lane)
                              .map((other) => (
                                <NativeSelectOption key={`lane:${other}`} value={`lane:${other}`}>
                                  {laneLabel(other)}
                                </NativeSelectOption>
                              ))}
                          </NativeSelect>
                        )}
                        <Button size="sm" variant="outline" aria-label={t("openCard")} onClick={() => openCard(card)}>
                          {t("open")}
                        </Button>
                      </div>
                    ) : null}
                  </>
                )
              }}
            />
            {w.readOnly ? null : addingIn === key ? (
              <form className="flex gap-2" onSubmit={(e) => addCard(e, status, lane)}>
                <Input
                  autoFocus
                  aria-label={t("newCard", { status: label })}
                  placeholder={t("newCardPlaceholder")}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setAddingIn(null)
                  }}
                  onBlur={(e) => {
                    if (!newTitle.trim() && !e.currentTarget.form?.contains(e.relatedTarget as Node | null)) setAddingIn(null)
                  }}
                  className="h-8"
                />
                <Button type="submit" size="sm" variant="secondary" disabled={!newTitle.trim()}>
                  {t("add")}
                </Button>
              </form>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                className="justify-start text-muted-foreground"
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

  return (
    <main className="flex h-svh min-h-0 flex-col bg-background text-foreground">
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
        {filterable.length > 0 ? (
          <div className="w-40">
            <NativeSelect
              aria-label={t("filterBy")}
              value={filterField?.colId ?? ""}
              onChange={(e) => setView({ ...view, filter: e.target.value ? { colId: e.target.value, values: [] } : null })}
            >
              <NativeSelectOption value="">{t("noFilter")}</NativeSelectOption>
              {filterable.map((f) => (
                <NativeSelectOption key={f.colId} value={f.colId}>
                  {f.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        ) : null}
        {addingColumn ? (
          <form className="flex gap-2" onSubmit={addColumn}>
            <Input
              autoFocus
              aria-label={t("newColumn")}
              placeholder={t("newColumn")}
              value={newColumn}
              onChange={(e) => setNewColumn(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setAddingColumn(false)
              }}
              className="h-8 w-40"
            />
            <Button type="submit" size="sm" disabled={!newColumn.trim()}>
              {t("add")}
            </Button>
          </form>
        ) : (
          <Button size="sm" variant="outline" onClick={() => setAddingColumn(true)}>
            <PlusIcon />
            {/* A narrow widget keeps the icon; the name stays for a screen reader. */}
            <span className="max-sm:sr-only">{t("addColumn")}</span>
          </Button>
        )}
        {w.readOnly ? null : (
          <Button variant="ghost" size="icon-sm" title={t("settings")} aria-expanded={w.configurationOpen} onClick={w.openConfiguration}>
            <SettingsIcon aria-hidden="true" />
            <span className="sr-only">{t("settings")}</span>
          </Button>
        )}
      </header>

      {filterField || filtering ? (
        <div className="flex flex-wrap items-center gap-1.5 border-b bg-background px-4 py-2">
          {filterField ? (
            <>
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{filterField.label}</span>
              {filterValues.length > FILTER_BUTTONS ? (
                <div className="w-40">
                  <NativeSelect
                    aria-label={filterField.label}
                    value={chosen[0] ?? ""}
                    onChange={(e) => setView({ ...view, filter: { colId: filterField.colId, values: e.target.value ? [e.target.value] : [] } })}
                  >
                    <NativeSelectOption value="">{t("allValues")}</NativeSelectOption>
                    {filterValues.map((v) => (
                      <NativeSelectOption key={v} value={v}>
                        {v}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </div>
              ) : (
                <div role="group" aria-label={filterField.label} className="flex flex-wrap gap-1">
                  {filterValues.map((v) => {
                    const on = chosen.includes(v)
                    return (
                      <Button
                        key={v}
                        size="xs"
                        variant={on ? "secondary" : "outline"}
                        aria-pressed={on}
                        onClick={() => setView({ ...view, filter: { colId: filterField.colId, values: on ? chosen.filter((x) => x !== v) : [...chosen, v] } })}
                      >
                        {v}
                      </Button>
                    )
                  })}
                </div>
              )}
            </>
          ) : null}
          {filtering ? (
            <Button size="xs" variant="ghost" className="ml-auto" onClick={() => setView(NO_VIEW)}>
              <XIcon />
              {t("showAll")}
            </Button>
          ) : null}
        </div>
      ) : null}

      {error || collisions.length > 0 ? (
        <div className="flex flex-col gap-2 px-4 pt-3">
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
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
        <p className="m-auto max-w-sm text-center text-sm text-muted-foreground">{t("empty")}</p>
      ) : shownColumns.length === 0 ? (
        <p className="m-auto max-w-sm text-center text-sm text-muted-foreground">{t("allHidden")}</p>
      ) : hasLanes ? (
        // Swimlanes: the columns' headers once, then a row of cells per lane.
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-4">
          <div className="flex gap-3">
            {visibleColumns.map((status, index) => (
              <div
                key={status}
                role="group"
                aria-label={status || t("noStatus")}
                {...tintProps(status, `${collapsed.includes(status) ? "w-44" : "w-72"} shrink-0 rounded-xl px-2 py-1.5`)}
              >
                {columnHeader(status, index)}
              </div>
            ))}
            {shownColumns.length > COLUMNS_SHOWN ? (
              <p role="status" className="w-56 shrink-0 self-start text-xs text-muted-foreground">
                {t("moreColumns", { n: shownColumns.length - COLUMNS_SHOWN })}
              </p>
            ) : null}
          </div>
          {lanes.slice(0, LANES_SHOWN).map((lane) => (
            <div key={lane} role="group" aria-label={laneLabel(lane)} className="flex flex-col gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                {laneLabel(lane)}
                <Badge variant="secondary">{cards.filter((c) => c.lane === lane).length}</Badge>
              </h2>
              <div className="flex gap-3">{visibleColumns.map((status, index) => cellSection(status, index, lane))}</div>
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
          {visibleColumns.map((status, index) => cellSection(status, index, null))}
          {shownColumns.length > COLUMNS_SHOWN ? (
            <p role="status" className="w-56 shrink-0 self-start text-xs text-muted-foreground">
              {t("moreColumns", { n: shownColumns.length - COLUMNS_SHOWN })}
            </p>
          ) : null}
        </div>
      )}
      {panelOpen && w.record ? (
        <CardPanel
          key={w.record.id}
          title={fromRows.find((c) => c.id === w.record?.id)?.title ?? t("untitled")}
          rowId={w.record.id}
          tableId={tableId}
          columns={formOrder([...tableColumns.keys()], formFields.order)
            .filter((colId) => !formFields.hidden.includes(colId))
            .map((colId) => tableColumns.get(colId)!)}
          readOnly={w.readOnly}
          fetchRows={w.fetchRows}
          version={w.records}
          onClose={() => setPanelOpen(false)}
          onSave={(cells) => w.table.update({ id: w.record!.id, fields: cells })}
          onDelete={async () => {
            const title = fromRows.find((c) => c.id === w.record?.id)?.title ?? ""
            await w.table.destroy(w.record!.id)
            setAnnouncement(t("deleted", { title }))
          }}
          t={t}
        />
      ) : null}
    </main>
  )
}

/** The table's columns: their types, names and choices, read once and again when `version` changes. */
function useTableColumns(version = 0): ReadonlyMap<string, GristColumnInfo> {
  const w = widget.useGrist()
  const { listColumns } = w
  const tableId = w.currentTableId
  const [columns, setColumns] = useState<ReadonlyMap<string, GristColumnInfo>>(new Map())
  useEffect(() => {
    if (!tableId) return
    let live = true
    listColumns(tableId).then(
      (cols) => live && setColumns(new Map(cols.map((c) => [c.colId, c]))),
      () => live && setColumns(new Map()),
    )
    return () => {
      live = false
    }
  }, [listColumns, tableId, version])
  return columns
}

/**
 * A Reference Status's table (#184): its rows in its order, each named by the
 * column the reference shows (its row id without one), read again when
 * `version` changes. Null for any other Status.
 */
function useRefStatuses(
  statusColumn: GristColumnInfo | null,
  version: readonly unknown[],
): { tableId: string; visibleCol: string | null; rows: { id: number; label: string }[] } | null {
  const { fetchRows } = widget.useGrist()
  const type = statusColumn?.type ?? ""
  const refTable = type.startsWith("Ref:") ? type.slice(4) : null
  const visibleCol = statusColumn?.visibleCol ?? null
  const [read, setRead] = useState<{ tableId: string; rows: { id: number; label: string }[] } | null>(null)
  useEffect(() => {
    if (!refTable) return
    let live = true
    fetchRows(refTable).then(
      (rows) =>
        live &&
        setRead({ tableId: refTable, rows: rows.map((r) => ({ id: r.id, label: (visibleCol ? display(fromStored(r[visibleCol])) : "") || `#${r.id}` })) }),
      () => live && setRead(null),
    )
    return () => {
      live = false
    }
    // version stands for what may have changed the table's rows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchRows, refTable, visibleCol, ...version])
  return refTable && read?.tableId === refTable ? { tableId: refTable, visibleCol, rows: read.rows } : null
}

/**
 * The widget's settings, in Grist's "Open configuration" (#169): each
 * column shown or hidden, its limit of cards (work in progress; a column past
 * it is flagged, a move never blocked) and its colour; then the card form's
 * fields, each shown or hidden, in their order.
 */
export function Settings() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const id = useId()
  const tableColumns = useTableColumns()
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const statusColId = typeof w.mappings.Status === "string" ? w.mappings.Status : null
  const statusColumn = statusColId ? tableColumns.get(statusColId) : undefined
  const refStatuses = useRefStatuses(statusColumn ?? null, [w.records])
  const choices =
    statusColumn?.type === "Choice"
      ? normalizeGristChoiceListEntries(statusColumn.widgetOptions).map((c) => c.value)
      : refStatuses
        ? refStatuses.rows.map((r) => r.label)
        : []
  const statuses = (w.mappedRecords ?? []).map((row) => statusText(row.Status))
  const columns = boardColumns(readOrder(w.widgetOptions), [...(statuses.includes("") ? [""] : []), ...choices, ...statuses])
  const limits = readLimits(w.widgetOptions)
  const hidden = readHidden(w.widgetOptions)
  const colours = readColours(w.widgetOptions)
  const styles = choiceStyles(statusColumn?.type === "Choice" ? statusColumn.widgetOptions : undefined)
  const locked = w.readOnly || w.optionsIssue !== null
  const formFields = readFormFields(w.widgetOptions)
  const formColumns = formOrder([...tableColumns.keys()], formFields.order)
  const setColour = (status: string, colour: ColumnColour | null) => {
    const next = { ...colours }
    if (colour) next[status] = colour
    else delete next[status]
    void saveOptions({ colours: next })
  }

  const dotOf = (status: string) => columnPaint(status, { styles, columns, colours }).dot

  async function saveOptions(patch: Record<string, unknown>) {
    setError(null)
    try {
      await w.patchWidgetOptions(patch)
    } catch (err) {
      setError(t("saveFailed", { error: err instanceof Error ? err.message : String(err) }))
    }
  }

  async function saveLimit(status: string) {
    if (!(status in drafts)) return
    const text = drafts[status]!.trim()
    const n = Number(text)
    const next = { ...limits }
    if (text && Number.isInteger(n) && n > 0) next[status] = n
    else delete next[status]
    setDrafts((d) => {
      const rest = { ...d }
      delete rest[status]
      return rest
    })
    await saveOptions({ limits: next })
  }

  return (
    <div className="flex max-w-xs flex-col gap-2 text-sm">
      <h2 className="font-medium">{t("columnsTitle")}</h2>
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {t("hiddenHint")} {t("limitsHint")} {t("colourHint")}
      </p>
      {columns.slice(0, COLUMNS_SHOWN).map((status) => {
        const name = status || t("noStatus")
        const shown = !hidden.includes(status)
        return (
          <div key={status} className="flex flex-col gap-1.5 rounded-lg border p-2">
            <div className="flex items-center gap-2">
              <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${dotOf(status).className ?? ""}`} style={dotOf(status).style} />
              <span className={`${shown ? "" : "text-muted-foreground "}flex-1 truncate`}>{name}</span>
              <Switch
                aria-label={t("showColumn", { name })}
                aria-describedby={`${id}-hint`}
                checked={shown}
                disabled={locked}
                onCheckedChange={(on) => void saveOptions({ hidden: on ? hidden.filter((c) => c !== status) : [...hidden, status] })}
              />
              <Input
                aria-label={t("limitFor", { name })}
                aria-describedby={`${id}-hint`}
                placeholder={t("limitPlaceholder")}
                inputMode="numeric"
                className="h-8 w-20"
                disabled={locked}
                value={drafts[status] ?? (limits[status] !== undefined ? String(limits[status]) : "")}
                onChange={(e) => setDrafts((d) => ({ ...d, [status]: e.target.value }))}
                onBlur={() => void saveLimit(status)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void saveLimit(status)
                }}
              />
            </div>
            <div role="group" aria-label={t("colourOf", { name })} className="flex flex-wrap items-center gap-1">
              <Button size="xs" variant={colours[status] ? "outline" : "secondary"} aria-pressed={!colours[status]} disabled={locked} onClick={() => setColour(status, null)}>
                {t("colourAuto")}
              </Button>
              {CATEGORIES.map((c) => (
                <Button
                  key={c.id}
                  size="icon-xs"
                  variant="outline"
                  aria-pressed={colours[status] === c.id}
                  aria-label={t(c.name)}
                  title={t(c.name)}
                  disabled={locked}
                  className="aria-pressed:ring-2 aria-pressed:ring-ring"
                  onClick={() => setColour(status, c.id)}
                >
                  <span aria-hidden="true" className={`size-3 rounded-full ${c.dot}`} />
                </Button>
              ))}
              <Button size="xs" variant={colours[status] === "none" ? "secondary" : "outline"} aria-pressed={colours[status] === "none"} disabled={locked} onClick={() => setColour(status, "none")}>
                {t("colourNone")}
              </Button>
            </div>
          </div>
        )
      })}
      <h2 className="mt-2 font-medium">{t("formTitle")}</h2>
      <p id={`${id}-form-hint`} className="text-xs text-muted-foreground">
        {t("formHint")}
      </p>
      <ul className="flex flex-col gap-1">
        {formColumns.map((colId, index) => {
          const name = tableColumns.get(colId)?.label?.trim() || colId
          const shown = !formFields.hidden.includes(colId)
          return (
            <li key={colId} className="flex items-center gap-2 rounded-lg border px-2 py-1">
              <span className={`${shown ? "" : "text-muted-foreground "}flex-1 truncate`}>{name}</span>
              <Switch
                aria-label={t("showField", { name })}
                aria-describedby={`${id}-form-hint`}
                checked={shown}
                disabled={locked}
                onCheckedChange={(on) => void saveOptions({ formHidden: on ? formFields.hidden.filter((c) => c !== colId) : [...formFields.hidden, colId] })}
              />
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={t("fieldUp", { name })}
                disabled={locked || index === 0}
                onClick={() => void saveOptions({ formOrder: moveColumn(formColumns, colId, -1) })}
              >
                <ArrowUpIcon aria-hidden="true" />
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={t("fieldDown", { name })}
                disabled={locked || index === formColumns.length - 1}
                onClick={() => void saveOptions({ formOrder: moveColumn(formColumns, colId, 1) })}
              >
                <ArrowDownIcon aria-hidden="true" />
              </Button>
            </li>
          )
        })}
      </ul>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
