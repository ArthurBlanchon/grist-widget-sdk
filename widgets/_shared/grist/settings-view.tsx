/**
 * A widget's settings (settings.ts), drawn and saved the same way in every
 * widget: in groups, one line per setting. What a setting doesn't take is
 * refused beside it and a save Grist refuses says why there. All of it is
 * locked where nothing can be saved, which the SDK's Settings view says once,
 * at the top. A setting that was changed has a button back to its default.
 *
 * A save writes only the option changed, and in it only the item changed:
 * what this version doesn't know stays in the document.
 */
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react"

import { gristErrorText, gristInputText, parseGristInput, useGrist, useMessages, type GristColumnInfo, type GristTranslate } from "grist-widget-sdk"

import { cn } from "@shared/lib/utils"
import { Button } from "@shared/ui/button"
import { Input } from "@shared/ui/input"
import { NativeSelect, NativeSelectOption } from "@shared/ui/native-select"
import { Switch } from "@shared/ui/switch"
import { ArrowDownIcon, ArrowUpIcon, SettingsIcon, Undo2Icon } from "lucide-react"

import { fieldOf } from "./fields"
import { fieldRules, readFormFields, useTableColumns } from "./form-settings"
import { messages as shared } from "./messages"
import { COLOURS, idsIn, onOff, taken, valuesIn, type AnySetting, type Colour, type LineSetting, type ListItem, type NumberSetting, type Settings, type TextSetting } from "./settings"
import { useLeaving } from "./use-leaving"

/** Items of a list drawn at first: the rest shows when asked. */
const LISTED = 50

/** What every setting is drawn with. `at` is its key, where a refused save is said. */
type Drawn = {
  at: string
  locked: boolean
  options: Readonly<Record<string, unknown>>
  /** The table's columns, for a form's fields. */
  columns: ReadonlyMap<string, GristColumnInfo>
  /** Why they couldn't be read. */
  unread: string | null
  /** Writes options of the widget: `undefined` takes one back to its default. */
  save: (patch: Record<string, unknown>) => void
  refused: string | null
  t: GristTranslate
  g: GristTranslate<keyof (typeof shared)["en"]>
}

/** The widget's `Settings`, to export next to its `App`. */
export function settingsView<S extends Readonly<Record<string, AnySetting<string>>>>(settings: Settings<S>) {
  return function Settings() {
    const w = useGrist()
    const t = useMessages(settings.messages)
    const g = useMessages(shared)
    const [refused, setRefused] = useState<{ at: string; why: string } | null>(null)
    // What is on its way to Grist shows already: a second change is made over the first.
    const [saving, setSaving] = useState<readonly Record<string, unknown>[]>([])
    const options = Object.assign({}, w.widgetOptions, ...saving) as Record<string, unknown>
    // Reading them brings the document's locale too, which a number is typed in, to a widget saved in the document.
    const { columns, error: unread } = useTableColumns(w.listColumns, Object.values(settings.all).some((s) => s.kind === "list" || s.kind === "number") ? w.currentTableId : null)
    // A list is a group of its own.
    const groups: { title?: string; of: [string, AnySetting<string>][] }[] = []
    for (const entry of Object.entries(settings.all)) {
      const list = entry[1].kind === "list"
      const title = list ? entry[1].label : entry[1].group
      const last = groups.at(-1)
      if (last && !list && last.title === title) last.of.push(entry)
      else groups.push({ title, of: [entry] })
    }
    const drawn = (at: string): Drawn => ({
      at,
      locked: w.readOnly || w.optionsIssue !== null,
      options,
      columns,
      unread,
      save: (patch) => {
        setRefused(null)
        setSaving((before) => [...before, patch])
        w.patchWidgetOptions(patch)
          .catch((err: unknown) => setRefused({ at, why: g("settingsNotSaved", { error: gristErrorText(err) }) }))
          .finally(() => setSaving((before) => before.filter((one) => one !== patch)))
      },
      refused: refused?.at === at ? refused.why : null,
      t,
      g,
    })
    return (
      <div className="flex max-w-md flex-col gap-3 text-sm">
        {groups.map((group, i) => (
          <section key={i} className="flex flex-col gap-2 border-t pt-3 first:border-t-0 first:pt-0">
            {group.title ? <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{t(group.title)}</h2> : null}
            {group.of.map(([key, setting]) => (setting.kind === "list" ? <List key={key} setting={setting} {...drawn(key)} /> : <Line key={key} setting={setting} {...drawn(key)} />))}
          </section>
        ))}
      </div>
    )
  }
}

/** The widget's own way to its settings, where it has room for one; none in a document open read-only. */
export function SettingsButton() {
  const w = useGrist()
  const g = useMessages(shared)
  if (w.readOnly) return null
  return (
    <Button variant="ghost" size="icon-sm" title={g("settings")} aria-label={g("settings")} aria-expanded={w.configurationOpen} onClick={w.openConfiguration}>
      <SettingsIcon aria-hidden="true" />
    </Button>
  )
}

/** What a setting opens the widget on, which its own buttons change for now: a new setting takes over. */
export function useForNow<T>(setting: T): [T, (now: T) => void] {
  const [at, setAt] = useState({ setting, now: setting })
  if (at.setting !== setting) setAt({ setting, now: setting })
  return [at.now, (now) => setAt({ setting, now })]
}

const Hint = ({ id, children }: { id?: string; children: ReactNode }) => (
  <p id={id} className="text-xs text-muted-foreground">
    {children}
  </p>
)
const Wrong = ({ id, children }: { id?: string; children: ReactNode }) => (
  <p id={id} role="alert" className="text-xs text-destructive">
    {children}
  </p>
)

/**
 * Counts the resets of what `within` holds. What was typed there and refused
 * goes with one (it is a new control: `key`), and so does the button that made
 * it: the focus goes to the first control left.
 */
function useResets(within: RefObject<HTMLElement | null>): [number, () => void] {
  const [resets, setResets] = useState(0)
  useEffect(() => {
    if (resets > 0) within.current?.querySelector<HTMLElement>("input, select, button, [role=switch]")?.focus()
  }, [resets, within])
  return [resets, () => setResets((n) => n + 1)]
}

/** One setting: its name, the way back to its default once changed, its control, and under them what is wrong or what it does. */
function Line({ setting, at, locked, options, save, refused, t, g }: Drawn & { setting: LineSetting<string> }) {
  const id = useId()
  const line = useRef<HTMLDivElement>(null)
  const [resets, reset] = useResets(line)
  const [issue, setIssue] = useState<string | null>(null)
  const value = taken(setting, options[at]) ?? setting.default
  const label = t(setting.label)
  const wrong = issue ?? refused
  const change = (next: unknown) => save({ [at]: next === setting.default ? undefined : next })
  const control = { id, disabled: locked, "aria-describedby": wrong || setting.hint ? `${id}-says` : undefined }
  return (
    <div ref={line} className="flex flex-col gap-1">
      <div className="flex min-h-7 flex-wrap items-center gap-x-2">
        <label htmlFor={id} className="min-w-0 flex-1">
          {label}
        </label>
        {value !== setting.default && !locked ? (
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={g("settingReset", { name: label })}
            title={g("settingReset", { name: label })}
            onClick={() => {
              setIssue(null)
              change(setting.default)
              reset()
            }}
          >
            <Undo2Icon aria-hidden="true" />
          </Button>
        ) : null}
        {setting.kind === "choice" ? (
          <div className="w-1/2">
            <NativeSelect {...control} value={value as string} onChange={(e) => change(e.target.value)}>
              {setting.of.map((v) => (
                <NativeSelectOption key={v} value={v}>
                  {t(v)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        ) : setting.kind === "switch" ? (
          <Switch {...control} checked={value === true} onCheckedChange={change} />
        ) : setting.kind === "colour" ? (
          <Palette name={label} value={value as Colour | null} locked={locked} onChange={change} g={g} />
        ) : (
          <Typed key={resets} {...control} setting={setting} value={value as string | number | null} className={setting.kind === "text" ? undefined : "w-1/2"} onIssue={setIssue} onChange={change} g={g} />
        )}
      </div>
      {wrong ? <Wrong id={`${id}-says`}>{wrong}</Wrong> : setting.hint ? <Hint id={`${id}-says`}>{t(setting.hint)}</Hint> : null}
    </div>
  )
}

/** A number or a line of text: saved when it is left, or the widget, or on Enter; one the setting doesn't take stays as typed, refused. */
function Typed({
  setting,
  value,
  onIssue,
  onChange,
  g,
  ...props
}: {
  setting: NumberSetting<string, number | null> | TextSetting<string>
  value: string | number | null
  onIssue: (issue: string | null) => void
  onChange: (value: string | number | null) => void
} & Pick<Drawn, "g"> &
  Omit<React.ComponentProps<typeof Input>, "value" | "onChange">) {
  const [draft, setDraft] = useState<string | null>(null)
  const [refused, setRefused] = useState(false)
  /** What was saved when the typing began. */
  const before = useRef(value)
  const type = { type: "Numeric" }
  const tell = (issue: string | null) => {
    setRefused(issue !== null)
    onIssue(issue)
  }
  function save() {
    if (draft === null) return true
    let next: string | number | null = draft.trim()
    let issue: string | null = null
    if (setting.kind === "number") {
      // As in a cell of the document: "2,5" in a French one.
      const read = parseGristInput(type, next)
      next = read.ok && read.value === null ? setting.default : ((read.ok ? taken(setting, read.value) : undefined) as number | undefined) ?? null
      if (next === null && draft.trim()) issue = expected(setting, g)
    }
    tell(issue)
    if (issue) return false
    if (next !== value) onChange(next)
    return true
  }
  const leave = () => save() && setDraft(null)
  // The box keeps what is typed: the person may not be done.
  useLeaving(save)
  return (
    <Input
      {...props}
      aria-invalid={refused || undefined}
      inputMode={setting.kind === "text" ? undefined : setting.whole ? "numeric" : "decimal"}
      value={draft ?? (setting.kind === "text" ? String(value) : gristInputText(type, value))}
      onChange={(e) => {
        if (draft === null) before.current = value
        setDraft(e.target.value)
        tell(setting.kind === "number" && lost(setting, e.target.value) ? expected(setting, g) : null)
      }}
      onBlur={leave}
      onKeyDown={(e) => {
        if (e.key === "Enter") leave()
        // Escape puts the value of before back; a second one leaves the settings.
        if (e.key === "Escape" && draft !== null) {
          e.preventDefault()
          setDraft(null)
          tell(null)
          if (before.current !== value) onChange(before.current)
        }
      }}
    />
  )
}

/** Whether what is typed can't become a number the setting takes: said at once, since closing the settings leaves no time to. */
function lost({ whole, min = -Infinity, max = Infinity }: NumberSetting<string, number | null>, typed: string): boolean {
  const read = parseGristInput({ type: "Numeric" }, typed.trim())
  if (!read.ok) return /\p{L}/u.test(typed)
  const n = Number(read.value ?? min)
  return n > max || n < Math.min(min, whole ? 1 : 0) || (whole === true && Number.isFinite(n) && !Number.isInteger(n))
}

/** What a number has to be, in words: whatever was wrong with the one typed. */
function expected({ whole, min, max }: NumberSetting<string, number | null>, g: Drawn["g"]): string {
  const written = (n: number) => gristInputText({ type: "Numeric" }, n)
  if (min !== undefined && max !== undefined) return g(whole ? "wholeBetween" : "numberBetween", { min: written(min), max: written(max) })
  if (min !== undefined) return g(whole ? "wholeFrom" : "numberFrom", { min: written(min) })
  return g(whole ? "notInteger" : "notNumber")
}

const DOTS: Record<Colour, string> = {
  "category-1": "bg-category-1",
  "category-2": "bg-category-2",
  "category-3": "bg-category-3",
  "category-4": "bg-category-4",
  "category-5": "bg-category-5",
  "category-6": "bg-category-6",
  none: "bg-muted-foreground/50",
}

function Palette({ name, value, locked, onChange, g }: { name: string; value: Colour | null; locked: boolean; onChange: (value: Colour | null) => void } & Pick<Drawn, "g">) {
  return (
    <div role="group" aria-label={name} className="flex flex-wrap items-center gap-1">
      <Button size="xs" variant={value === null ? "secondary" : "outline"} aria-pressed={value === null} disabled={locked} onClick={() => onChange(null)}>
        {g("colourAuto")}
      </Button>
      {(Object.keys(COLOURS) as Colour[]).map((id) => (
        <Button
          key={id}
          size="icon-xs"
          variant="outline"
          className="aria-pressed:ring-2 aria-pressed:ring-ring"
          aria-pressed={value === id}
          aria-label={g(COLOURS[id])}
          title={g(COLOURS[id])}
          disabled={locked}
          onClick={() => onChange(id)}
        >
          <span aria-hidden="true" className={cn("size-3 rounded-full", DOTS[id])} />
        </Button>
      ))}
    </div>
  )
}

type ListProps = Drawn & { setting: Extract<AnySetting<string>, { kind: "list" }> }

function List(props: ListProps) {
  const { items } = props.setting
  return typeof items === "function" ? <OwnItems {...props} useItems={items} /> : <TableColumns {...props} {...items} />
}

const OwnItems = ({ useItems, ...props }: ListProps & { useItems: () => readonly ListItem[] }) => <Items {...props} hint={props.setting.hint && props.t(props.setting.hint)} items={useItems()} />

/** What is set for a field besides its place, in the form's own words. */
const OF_A_FIELD = { formRequired: onOff({ label: "itemRequired", default: false }), formReadOnly: onOff({ label: "itemReadOnly", default: false }) }

/** The table's columns, for a form; where the widget maps some, those, as the mapping orders them. A switch that would do nothing isn't drawn. */
function TableColumns({ mapped, hint, setting, ...props }: ListProps & { mapped?: string; hint?: string }) {
  const { mappings } = useGrist()
  const chosen = [(mapped !== undefined && mappings[mapped]) || []].flat()
  const placed = chosen.length > 0
  const form = readFormFields(props.options)
  const items = (placed ? chosen : [...props.columns.keys()]).flatMap((id) => {
    const column = props.columns.get(id)
    if (!column) return []
    const field = fieldOf(column)
    const { mayRequire } = fieldRules(field, form)
    const off = !placed && form.hidden.includes(id)
    return { id, name: field.label, fixed: { formRequired: off || !mayRequire ? false : undefined, formReadOnly: off ? false : field.kind === "readonly" || undefined } }
  })
  const said = placed ? hint : setting.hint
  return <Items {...props} setting={{ ...setting, each: OF_A_FIELD }} t={props.g as GristTranslate} hint={props.unread ?? (said && props.t(said))} items={items} placed={placed} />
}

/** The items, under a line that names each column of controls. `placed`: which are shown, and in what order, is set elsewhere. */
function Items({ setting, hint, items, placed = false, locked, options, save, refused, t, g }: ListProps & { hint?: string; items: readonly ListItem[]; placed?: boolean }) {
  const list = useRef<HTMLUListElement>(null)
  const [resets, reset] = useResets(list)
  const [open, setOpen] = useState<string | null>(null)
  const [issues, setIssues] = useState<Readonly<Record<string, string | null>>>({})
  const [moved, setMoved] = useState("")
  const uid = useId()
  const [all, setAll] = useState(false)
  const each = Object.entries(setting.each)
  const saved = idsIn(options[setting.order])
  const byId = new Map(items.map((item) => [item.id, item]))
  const listed = placed ? items : [...saved.flatMap((id) => byId.get(id) ?? []), ...items.filter((item) => !saved.includes(item.id))]
  const hidden = idsIn(options[setting.hidden])
  const written = [...(placed ? [] : [setting.order, setting.hidden]), ...Object.keys(setting.each)]

  function move(id: string, by: -1 | 1) {
    const order = listed.map((item) => item.id)
    const from = order.indexOf(id)
    order.splice(from + by, 0, ...order.splice(from, 1))
    // An id the table has no more keeps its place among the saved ones, last: it may come back.
    save({ [setting.order]: [...order, ...saved.filter((other) => !byId.has(other))] })
    setMoved(g("itemMoved", { name: byId.get(id)!.name, i: from + by + 1, n: order.length }))
  }
  const put = (option: string, id: string, value: unknown) => {
    const { [id]: _, ...others } = valuesIn(options[option])
    save({ [option]: value === null ? others : { ...others, [id]: value } })
  }
  /** Adds an id to an option's list, or takes it out. */
  const mark = (option: string, id: string, on: boolean) => {
    const others = idsIn(options[option]).filter((other) => other !== id)
    save({ [option]: on ? [...others, id] : others })
  }

  const heads = [...each.map(([, one]) => t(one.label)), ...(placed ? [] : [g("itemShown"), g("itemOrder")])]
  return (
    // In a narrow panel, a name goes above its controls, which stay under their words.
    <div className="@container flex flex-col gap-2">
      {hint ? <Hint>{hint}</Hint> : null}
      <ul key={resets} ref={list} className="grid gap-x-1.5" style={{ gridTemplateColumns: `minmax(0, 1fr) repeat(${heads.length}, auto)` }}>
        <li aria-hidden="true" className="col-span-full grid grid-cols-subgrid items-end border-b pb-1 text-xs text-muted-foreground">
          <span />
          {heads.map((head) => (
            <span key={head} className="max-w-16 text-center">
              {head}
            </span>
          ))}
        </li>
        {(all ? listed : listed.slice(0, LISTED)).map(({ id, name, dot, fixed }, index) => {
          const shown = placed || !hidden.includes(id)
          const named = (what: string) => ({ "aria-label": g("itemSetting", { name, setting: what }), title: g("itemSetting", { name, setting: what }) })
          return (
            <li
              key={id}
              className="col-span-full grid min-h-8 grid-cols-subgrid items-center border-b py-0.5 last:border-b-0 @max-xs:[&>:nth-child(2)]:col-start-2"
              onKeyDown={(e) => {
                // Escape closes the colours; a second one leaves the settings.
                if (e.key !== "Escape" || open !== id || e.defaultPrevented) return
                e.preventDefault()
                setOpen(null)
                e.currentTarget.querySelector<HTMLElement>("[aria-expanded]")?.focus()
              }}
            >
              <span className={cn("min-w-0 wrap-anywhere @max-xs:col-span-full", !shown && "text-muted-foreground")}>{name}</span>
              {each.map(([option, one]) => {
                if (one.kind === "switch") {
                  const always = fixed?.[option]
                  if (always === false) return <span key={option} />
                  return <Switch key={option} {...named(t(one.label))} size="sm" className="justify-self-center" checked={always || idsIn(options[option]).includes(id)} disabled={locked || always} onCheckedChange={(on) => mark(option, id, on)} />
                }
                const value = taken(one, valuesIn(options[option])[id]) ?? null
                return one.kind === "number" ? (
                  <Typed
                    key={option}
                    {...named(t(one.label))}
                    className="h-7 w-12"
                    disabled={locked}
                    setting={one}
                    value={value as number | null}
                    aria-describedby={issues[id] ? uid : undefined}
                    onIssue={(why) => setIssues((before) => ({ ...before, [id]: why }))}
                    onChange={(next) => put(option, id, next)}
                    g={g}
                  />
                ) : (
                  <Button key={option} {...named(t(one.label))} size="icon-xs" variant="outline" className="justify-self-center" disabled={locked} aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>
                    <span aria-hidden="true" className={cn("size-3 rounded-full", dot?.className)} style={dot?.style} />
                  </Button>
                )
              })}
              {placed ? null : (
                <>
                  <Switch
                    {...named(g("itemShown"))}
                    size="sm"
                    className="justify-self-center"
                    checked={shown}
                    disabled={locked}
                    onCheckedChange={(on) => mark(setting.hidden, id, !on)}
                  />
                  <span className="flex">
                    {/* Still focused once it is at an end: the other way is one Tab away. */}
                    <Button size="icon-xs" variant="ghost" className="aria-disabled:opacity-50" aria-label={g("fieldUp", { name })} title={g("fieldUp", { name })} disabled={locked || index === 0} focusableWhenDisabled={!locked} onClick={() => move(id, -1)}>
                      <ArrowUpIcon aria-hidden="true" />
                    </Button>
                    <Button size="icon-xs" variant="ghost" className="aria-disabled:opacity-50" aria-label={g("fieldDown", { name })} title={g("fieldDown", { name })} disabled={locked || index === listed.length - 1} focusableWhenDisabled={!locked} onClick={() => move(id, 1)}>
                      <ArrowDownIcon aria-hidden="true" />
                    </Button>
                  </span>
                </>
              )}
              {each.map(([option, one]) =>
                one.kind === "colour" && open === id ? (
                  <div key={option} className="col-span-full pb-1">
                    <Palette name={g("itemSetting", { name, setting: t(one.label) })} value={(taken(one, valuesIn(options[option])[id]) as Colour | undefined) ?? null} locked={locked} onChange={(next) => put(option, id, next)} g={g} />
                  </div>
                ) : null,
              )}
            </li>
          )
        })}
      </ul>
      {!all && listed.length > LISTED ? (
        <Button size="xs" variant="outline" className="self-start" onClick={() => setAll(true)}>
          {g("listAll", { n: listed.length })}
        </Button>
      ) : null}
      {/* Under the list, not in its row: the rows would move away from the click that leaves the field. */}
      <div id={uid} className="empty:hidden">
        {listed.map(({ id, name }) => (issues[id] ? <Wrong key={id}>{g("itemSetting", { name, setting: issues[id] })}</Wrong> : null))}
      </div>
      {refused ? <Wrong>{refused}</Wrong> : null}
      {/* Not before the items are there: the view would open with the focus on it. */}
      {listed.length > 0 && written.some((option) => options[option] !== undefined) && !locked ? (
        <Button
          size="xs"
          variant="ghost"
          className="-ml-2 self-start text-muted-foreground"
          onClick={() => {
            save(Object.fromEntries(written.map((option) => [option, undefined])))
            setIssues({})
            reset()
          }}
        >
          <Undo2Icon aria-hidden="true" />
          {g("listReset")}
        </Button>
      ) : null}
      <span role="status" className="sr-only">
        {moved}
      </span>
    </div>
  )
}
