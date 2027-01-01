"use client";

// kibo-ui's Gantt (shadcn registry `@kibo-ui`, MIT), less what the Gantt chart doesn't use.
import {
  DndContext,
  type DragMoveEvent,
  type DragStartEvent,
  MouseSensor,
  useDraggable,
  useSensor,
} from "@dnd-kit/core";
import { restrictToHorizontalAxis } from "@dnd-kit/modifiers";
import {
  addDays,
  addMonths,
  addWeeks,
  differenceInCalendarDays,
  differenceInCalendarMonths,
  differenceInCalendarWeeks,
  format,
  formatDistance,
  getDate,
  getDaysInMonth,
  getISOWeek,
  isSameDay,
  max,
  min,
  startOfWeek,
} from "date-fns";
import type { Locale } from "date-fns";
import { atom, useAtom } from "jotai";
import throttle from "lodash.throttle";
import type { CSSProperties, FC, ReactNode, Ref, RefObject } from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { cn } from "@shared/lib/utils";
import { Button } from "@shared/ui/button";
import { RowButton } from "@shared/ui/row-button";
import { packSubRows } from "./row-layout";
import { GROUP_GAP_PX, OVERSCAN_PX, type GanttVirtualRow, rowOffsets, visibleRows } from "./virtual-rows";

export { type GanttVirtualRow } from "./virtual-rows";

const draggingAtom = atom(false);
const scrollXAtom = atom(0);

const useGanttDragging = () => useAtom(draggingAtom);
const useGanttScrollX = () => useAtom(scrollXAtom);

export type GanttStatus = {
  /** Read with the bar's dates; empty when the task has none. */
  name: string;
  color: string;
  textColor: string;
};

export type GanttFeature = {
  id: string;
  name: string;
  startAt: Date;
  endAt: Date;
  status: GanttStatus;
};

export type Range = "daily" | "weekly" | "monthly";

const columnWidths: Record<Range, number> = { daily: 50, weekly: 100, monthly: 150 };

const weekStartsOn = { weekStartsOn: 1 as const };

/** The weeks shown under a month: from the one its first day is in, to the one before the next month's. Each week has one column. */
const weeksInMonth = (month: Date): number =>
  differenceInCalendarWeeks(addMonths(month, 1), month, weekStartsOn);

type GanttContextProps = {
  range: Range;
  /** The first year of the timeline, and the last. */
  years: [number, number];
  /** Pixels: the chart (0 while hidden), a column, and the sidebar, narrower in a narrow panel. */
  width: number;
  columnWidth: number;
  sidebarWidth: number;
  ref: RefObject<HTMLDivElement | null>;
  /** Puts a day at the start of the view, or a quarter of the way into it. */
  scrollToDate: (date: Date, part?: number) => void;
  /** The language dates are written in (date-fns locale); English when absent. */
  locale?: Locale;
  labels: GanttLabels;
  /** Pixels the timeline starts after its first year's start: none, but on a still chart ({@link GanttStill}), which starts on its first day. */
  shift: number;
  /** A still chart's choices for its bars; absent on the chart a person works in. */
  bars?: GanttBars;
  /** Where a bar says its days, and the height of a row of bars, in pixels: taller with the days under the names. */
  dates: GanttDates;
  rowHeight: number;
};

/** Where a bar says its first and last day: nowhere, under its name in the bar (the rows are taller for it), or after the bar. */
export type GanttDates = "none" | "below" | "after";

/** Where a still chart names a task (in its bar or after it as it fits, in it, after it, nowhere), and where its bar says its days. */
export type GanttBars = { names: "auto" | "inside" | "after" | "none"; dates: GanttDates };

export type GanttLabels = { today: string; week: (n: number) => string };

type Scale = Pick<GanttContextProps, "range" | "years" | "columnWidth" | "shift">;

const getTimelineStartDate = ({ years, range }: Scale): Date => {
  const jan1 = new Date(years[0], 0, 1);
  return range === "weekly" ? startOfWeek(jan1, weekStartsOn) : jan1;
};

/** The day at a place on the timeline, in pixels from its start: {@link getOffset}'s inverse. */
const getDateAt = (scale: Scale, x: number): Date => {
  const start = getTimelineStartDate(scale);
  const columns = (x + scale.shift) / scale.columnWidth;

  if (scale.range === "monthly") {
    const month = addMonths(start, Math.floor(columns));
    return addDays(month, Math.floor((columns - Math.floor(columns)) * getDaysInMonth(month)));
  }

  return addDays(start, Math.floor(columns * (scale.range === "weekly" ? 7 : 1)));
};

/** A day's place on the timeline, in pixels from its start: a column is a day, a week, or a month whatever its length. */
const getOffset = (scale: Scale, date: Date) => {
  const start = getTimelineStartDate(scale);

  if (scale.range === "monthly") {
    const months = differenceInCalendarMonths(date, start);
    return scale.columnWidth * (months + (getDate(date) - 1) / getDaysInMonth(date)) - scale.shift;
  }

  const days = differenceInCalendarDays(date, start);
  return (scale.columnWidth * days) / (scale.range === "weekly" ? 7 : 1) - scale.shift;
};

/** Where a bar ends: its last day included. */
const getEnd = (scale: Scale, endAt: Date) => getOffset(scale, addDays(endAt, 1));

/** A row's height in pixels, by the theme's own question; its bar is 4 px less, the 24 px a target needs. */
const ROW_HEIGHT = globalThis.matchMedia?.("(pointer: fine)").matches ? 28 : 36;
const HEADER_HEIGHT = 60;
/** A second line in a bar, in pixels. */
const DATES_LINE = 14;
const rowHeightOf = (dates: GanttDates) => ROW_HEIGHT + (dates === "below" ? DATES_LINE : 0);

const GanttContext = createContext<GanttContextProps>(null!);

/** A month's columns under its name, or a year's: their labels, then their lines down the timeline. */
const GanttPeriod: FC<{ title: string; columns: Date[]; left: number }> = ({ title, columns, left }) => {
  const { range, columnWidth, locale, labels } = useContext(GanttContext);
  // oxlint-disable-next-line react/purity -- today's column stands out
  const today = new Date();
  const isToday = (start: Date, i: number) =>
    start <= today && today < (columns[i + 1] ?? (range === "daily" ? addDays(start, 1) : range === "weekly" ? addWeeks(start, 1) : addMonths(start, 1)));

  return (
    <div className="absolute inset-y-0 flex flex-col" style={{ left, width: columns.length * columnWidth }}>
      <div
        className="sticky top-0 z-20 flex shrink-0 flex-col justify-between border-b bg-background text-xs"
        style={{ height: "var(--gantt-header-height)" }}
      >
        <div>
          {/* On a still chart, a period that began before its first day is named from that day. */}
          <p className="sticky inline-block whitespace-nowrap px-3 py-1.5 text-muted-foreground first-letter:uppercase" style={{ left: "var(--gantt-sidebar-width)", marginLeft: Math.max(0, -left) }}>
            {title}
          </p>
        </div>
        <div className="flex">
          {columns.map((start, i) => (
            <div
              className={cn("shrink-0 pb-1 text-center leading-tight", isToday(start, i) ? "font-semibold text-primary" : "text-muted-foreground")}
              key={i}
              style={{ width: columnWidth }}
            >
              {range === "monthly" ? (
                format(start, "LLL", { locale })
              ) : (
                <>
                  <p className={isToday(start, i) ? undefined : "font-medium text-foreground"}>{range === "weekly" ? labels.week(getISOWeek(start)) : format(start, "d")}</p>
                  <p>{format(start, range === "weekly" ? "d MMM" : "EEE", { locale })}</p>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-1">
        {columns.map((start, i) => (
          <div
            className={cn("shrink-0 border-l border-border/50", range === "daily" && [0, 6].includes(start.getDay()) && "bg-secondary")}
            key={i}
            style={{ width: columnWidth }}
          />
        ))}
      </div>
    </div>
  );
};

// A column a day makes about 1,100 columns over three years, and several DOM
// nodes each: only the months (or years) near the view are drawn (ADR 0018's
// node budget).
export const GanttHeader: FC = () => {
  const { range, years, columnWidth, locale, width, shift, bars } = useContext(GanttContext);
  const [scrollX] = useGanttScrollX();
  const viewport = width || globalThis.innerWidth || 0;
  // A view on each side, so a scroll between two updates (they are throttled) still finds its columns drawn.
  // A still chart is its own view, whole.
  const from = bars ? shift : scrollX - viewport;
  const to = bars ? shift + width : scrollX + 2 * viewport;

  const periods = useMemo(() => {
    const months = Array.from({ length: (years[1] - years[0] + 1) * 12 }, (_, i) => new Date(years[0], i, 1));
    const counts = range === "monthly" ? years[1] - years[0] + 1 : months.length;
    const found: { start: Date; count: number; left: number }[] = [];
    for (let i = 0; i < counts; i++) {
      const start = range === "monthly" ? months[i * 12]! : months[i]!;
      const count = range === "monthly" ? 12 : range === "weekly" ? weeksInMonth(start) : getDaysInMonth(start);
      const before = found.at(-1);
      found.push({ start, count, left: before ? before.left + before.count * columnWidth : 0 });
    }
    return found;
  }, [range, years, columnWidth]);
  const last = periods.at(-1)!;

  return (
    <div aria-hidden className="relative h-full" style={{ width: bars ? width : last.left + last.count * columnWidth }}>
      {periods
        .filter(({ left, count }) => left < to && left + count * columnWidth > from)
        .map(({ start, count, left }) => (
          <GanttPeriod
            columns={Array.from({ length: count }, (_, i) =>
              range === "monthly" ? addMonths(start, i) : range === "weekly" ? addWeeks(startOfWeek(start, weekStartsOn), i) : addDays(start, i)
            )}
            key={left}
            left={left - shift}
            title={format(start, range === "monthly" ? "yyyy" : "MMMM yyyy", { locale })}
          />
        ))}
    </div>
  );
};

/** The narrowest sidebar with room for how long each row lasts. */
const DURATION_FROM_PX = 240;

export type GanttSidebarItemProps = {
  name: string;
  color: string;
  /** The row's tasks, in the order they start. */
  features: readonly GanttFeature[];
  /** Match timeline height when overlapping events use multiple sub-rows. */
  rowCount: number;
};

/** A row's name: a click, Enter or Space goes to its first bar. */
export const GanttSidebarItem: FC<GanttSidebarItemProps> = ({ name, color, features, rowCount }) => {
  const { sidebarWidth, locale, ref, scrollToDate, rowHeight } = useContext(GanttContext);
  const first = features[0]!;

  const handleClick = () => {
    scrollToDate(first.startAt);
    ref.current?.querySelector<HTMLElement>(`[data-feature="${first.id}"]`)?.focus();
  };

  return (
    <RowButton
      className="px-2.5 text-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      onClick={handleClick}
      style={{ height: rowCount * rowHeight }}
      title={name}
    >
      <span className="sticky flex w-full items-center gap-2.5" style={{ height: rowHeight, top: "var(--gantt-header-height)" }}>
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
        <span className="min-w-0 flex-1 truncate font-medium">{name}</span>{" "}
        {sidebarWidth < DURATION_FROM_PX ? null : (
          <span className="text-muted-foreground">
            {formatDistance(first.startAt, addDays(max(features.map(({ endAt }) => endAt)), 1), { locale })}
          </span>
        )}
      </span>
    </RowButton>
  );
};

export type GanttSidebarProps = {
  children: ReactNode;
  /** What the rows are (their name, or the menu that chooses it), and the duration column's heading. */
  label: ReactNode;
  durationLabel: string;
  /** Over the rows' heading, after "Today": the chart's own menus. Not on a still chart. */
  tools?: ReactNode;
  /** Without its "Today" button: the page has {@link GanttTodayButton} elsewhere. */
  today?: boolean;
};

const GanttSidebarHeader: FC<Omit<GanttSidebarProps, "children">> = ({ label, durationLabel, tools, today = true }) => {
  const { sidebarWidth, bars } = useContext(GanttContext);
  return (
    <div
      className="@container sticky top-0 z-10 flex flex-col items-start justify-between border-b bg-background text-xs"
      style={{ height: "var(--gantt-header-height)" }}
    >
      {/* A still chart goes nowhere. */}
      {bars ? (
        <span />
      ) : (
        <div className={cn("flex w-full items-center gap-2 py-1", today ? "px-1" : "px-2.5")}>
          {today ? <GanttTodayButton /> : null}
          {tools}
        </div>
      )}
      <div className="flex w-full items-center justify-between gap-2.5 px-2.5 pb-1 font-medium text-muted-foreground">
        <span className="min-w-0 truncate">{label}</span>
        {sidebarWidth < DURATION_FROM_PX ? null : <span className="shrink-0">{durationLabel}</span>}
      </div>
    </div>
  );
};

/** Goes back to today. In the sidebar's head, or anywhere inside the chart's provider: a portal to the page's header. */
export const GanttTodayButton: FC = () => {
  const { labels, scrollToDate } = useContext(GanttContext);
  return (
    <Button className="shrink-0" onClick={() => scrollToDate(new Date(), OPENS_AT)} size="xs" variant="outline">
      {labels.today}
    </Button>
  );
};

/** A group's name in the sidebar, one row high. */
export const GanttSidebarGroupHeader: FC<{ name: string }> = ({ name }) => {
  const { rowHeight } = useContext(GanttContext);
  return (
    <h2
      // Longer than a narrow sidebar, it goes on over its row of the timeline, which is empty.
      className="w-max min-w-full bg-background px-2.5 font-medium text-muted-foreground text-xs"
      style={{ height: rowHeight, lineHeight: `${rowHeight}px` }}
    >
      {name}
    </h2>
  );
};

export const GanttSidebar: FC<GanttSidebarProps> = ({ children, ...labels }) => (
  <div className="sticky left-0 z-30 h-max min-h-full border-r bg-background" data-roadmap-ui="gantt-sidebar">
    <GanttSidebarHeader {...labels} />
    {children}
  </div>
);

type GanttFeatureDragHelperProps = {
  featureId: GanttFeature["id"];
  direction: "left" | "right";
  date: Date;
};

/** A bar's end, for the mouse: the keyboard and a finger change its date in the task's panel. */
const GanttFeatureDragHelper: FC<GanttFeatureDragHelperProps> = ({ direction, featureId, date }) => {
  const gantt = useContext(GanttContext);
  const [, setDragging] = useGanttDragging();
  const { isDragging, listeners, setNodeRef } = useDraggable({
    id: `feature-drag-helper-${featureId}`,
  });

  useEffect(() => setDragging(isDragging), [isDragging, setDragging]);

  return (
    <div
      aria-hidden
      className={cn(
        // Inside the bar, a third of it at most: the bar next to it keeps its own end, and a short one its middle.
        "group -translate-y-1/2 !cursor-col-resize absolute top-1/2 z-[3] h-full w-4 max-w-1/3 rounded-md",
        direction === "left" ? "left-0" : "right-0"
      )}
      data-end={direction}
      ref={setNodeRef}
      {...listeners}
    >
      <div
        className={cn(
          "-translate-y-1/2 absolute top-1/2 h-[80%] w-1 rounded-sm bg-muted-foreground opacity-0 transition-all",
          direction === "left" ? "-left-1" : "-right-1",
          "group-hover:opacity-100",
          isDragging && "opacity-100"
        )}
      />
      <div
        className={cn(
          "-translate-x-1/2 absolute top-full z-10 mt-1 hidden whitespace-nowrap rounded-lg border bg-popover px-2 py-1 text-popover-foreground text-xs group-hover:block",
          isDragging && "block"
        )}
      >
        {format(date, "PP", { locale: gantt.locale })}
      </div>
    </div>
  );
};

type GanttFeatureItemCardProps = Pick<GanttFeature, "id" | "name" | "status"> & {
  /** The bar's dates, read after its name. */
  dates: string;
  /** Its first and last day in short, where the bars say them. */
  days?: string;
  /** Pixels: the bar's width, and the room after it before the next one. */
  width: number;
  room: number;
  /** A click on the bar (not a drag's end), or Enter or Space on it. */
  onOpen: (id: string) => void;
};

/** A text's width in a bar, in pixels: 6.5 a letter, and the padding. */
const textWidth = (text: string) => (text ? text.length * 6.5 + 16 : 0);

const GanttFeatureItemCard: FC<GanttFeatureItemCardProps> = ({ id, name, status, dates, days = "", width, room, onOpen }) => {
  const { bars, dates: where } = useContext(GanttContext);
  const [, setDragging] = useGanttDragging();
  const { attributes, isDragging, listeners, setNodeRef } = useDraggable({ id });
  // Whether the last press on the bar dragged it: its click, however late after Escape, doesn't open the bar.
  const dragged = useRef(false);

  useEffect(() => {
    setDragging(isDragging);
    if (isDragging) dragged.current = true;
  }, [isDragging, setDragging]);

  const label = [name, dates, status.name].filter(Boolean).join(", ");
  // A name too long for its bar goes after it, where there is more room; a still chart may say where it goes.
  const names = bars?.names ?? "auto";
  // Its days under its name, in the bar, go with the name: the bar holds both, or neither. Or they are after the bar, whatever is in it.
  const below = where === "below" && days !== "";
  const after = where === "after" && days !== "";
  const outside = names === "after" || (names === "auto" && Math.max(textWidth(name), below ? textWidth(days) : 0) > width && room > width);

  return (
    <div
      {...attributes}
      // What dnd-kit says there is its own keyboard's, in English: here a key opens the task.
      aria-describedby={undefined}
      aria-label={label}
      aria-roledescription={undefined}
      className={cn(
        "flex h-full w-full items-center rounded-md text-left text-xs shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background",
        // A bar opens its row: it says so under the mouse. Not a still chart's.
        !bars && "cursor-pointer hover:ring-2 hover:ring-foreground/40 hover:ring-offset-1 hover:ring-offset-background",
        isDragging && "cursor-grabbing"
      )}
      data-feature={id}
      style={{ backgroundColor: status.color, color: status.textColor }}
      title={label}
      {...listeners}
      onMouseDownCapture={() => {
        dragged.current = false;
      }}
      onClick={() => {
        if (!dragged.current) onOpen(id);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen(id);
        }
      }}
      ref={setNodeRef}
    >
      {outside || after ? (
        // On a still chart a name after its bar is whole, up to the next bar: the chart kept room for it.
        <div className="absolute left-full ml-0.5 flex min-w-0 flex-col bg-background px-1 leading-4 text-foreground" style={{ maxWidth: Number.isFinite(room) || !bars ? Math.min(room, bars ? room : 300) : undefined }}>
          {/* A long name is cut before its days are. */}
          <p className="flex min-w-0 gap-2">
            {outside ? <span className={cn("truncate", bars && "font-medium")}>{name}</span> : null}
            {after ? <span className="shrink-0 text-muted-foreground">{days}</span> : null}
          </p>
          {outside && below ? <p className="truncate text-muted-foreground">{days}</p> : null}
        </div>
      ) : null}
      {outside ? null : (
        <div className="sticky flex min-w-0 flex-col px-2 leading-4" style={{ left: "var(--gantt-sidebar-width)" }}>
          {names === "none" ? null : <p className={cn("truncate", bars && "font-medium")}>{name}</p>}
          {below ? <p className="truncate opacity-75">{days}</p> : null}
        </div>
      )}
    </div>
  );
};

/**
 * One measure for every bar and end. dnd-kit measures the dragged element again when its size
 * changes, and takes the element's own move off the mouse's: a bar that follows the mouse
 * flickered, and landed on another day.
 */
const STILL = { draggable: { measure: () => ({ top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0 }) } };

type GanttFeatureItemProps = GanttFeature & {
  /** When the next bar on the same line starts. */
  nextAt?: Date;
  onTake: (id: string) => void;
  onMove: (id: string, startDate: Date, endDate: Date) => void;
  onOpen: (id: string) => void;
};

type Dates = Pick<GanttFeature, "startAt" | "endAt">;

const GanttFeatureItem: FC<GanttFeatureItemProps> = ({ onTake, onMove, onOpen, nextAt, ...feature }) => {
  const gantt = useContext(GanttContext);
  // The dates the mouse gives the bar, as long as it holds it: whatever its row's become meanwhile.
  const [held, setHeld] = useState<Dates | null>(null);
  const { startAt, endAt } = held ?? feature;

  const offset = getOffset(gantt, startAt);
  const end = getEnd(gantt, endAt);
  const room = (nextAt ? getOffset(gantt, nextAt) : Number.POSITIVE_INFINITY) - end;

  const mouseSensor = useSensor(MouseSensor, {
    activationConstraint: {
      distance: 10,
    },
  });

  // Where the mouse took the bar on the timeline, in pixels, and the bar's dates then.
  const grabbed = useRef({ x: 0, startAt, endAt });
  const handleDragStart = ({ activatorEvent }: DragStartEvent) => {
    const chart = gantt.ref.current!;
    const x = (activatorEvent as MouseEvent).clientX - chart.getBoundingClientRect().left + chart.scrollLeft - gantt.sidebarWidth;
    grabbed.current = { x, startAt, endAt };
    setHeld({ startAt, endAt });
    onTake(feature.id);
  };
  /** The days between the one the mouse took and the one under it now. */
  const daysMoved = ({ delta }: DragMoveEvent) => {
    const { x } = grabbed.current;
    return differenceInCalendarDays(getDateAt(gantt, x + delta.x), getDateAt(gantt, x));
  };

  const drag = {
    // dnd-kit says each drag aloud, in English: the bar's name says its dates.
    accessibility: { announcements: { onDragStart: () => undefined, onDragOver: () => undefined, onDragEnd: () => undefined, onDragCancel: () => undefined } },
    autoScroll: false,
    measuring: STILL,
    modifiers: [restrictToHorizontalAxis],
    onDragStart: handleDragStart,
    onDragCancel: () => setHeld(null),
    sensors: [mouseSensor],
  };
  /**
   * The bar follows the mouse: `to` gives its dates, so many days after those it was taken at.
   * kibo-ui writes the dates last drawn, but dnd-kit may tell of the last movement after the drop,
   * or after Escape: the bar then showed dates that weren't written. Here the drop's own place is
   * written, and a movement told after it is left out.
   */
  const follow = (to: (from: Dates, days: number) => Dates) => ({
    onDragMove: (event: DragMoveEvent) => {
      const dates = to(grabbed.current, daysMoved(event));
      setHeld((now) => now && dates);
    },
    onDragEnd: (event: DragMoveEvent) => {
      const { startAt, endAt } = to(grabbed.current, daysMoved(event));
      setHeld(null);
      onMove(feature.id, startAt, endAt);
    },
  });

  return (
    <div
      className="pointer-events-auto absolute top-0.5"
      style={{
        height: gantt.rowHeight - 4,
        width: Math.round(end - offset),
        left: Math.round(offset),
      }}
    >
      {/* An end dragged past the other one stops there. */}
      <DndContext {...drag} {...follow(({ startAt, endAt }, days) => ({ startAt: min([addDays(startAt, days), endAt]), endAt }))}>
        <GanttFeatureDragHelper date={startAt} direction="left" featureId={feature.id} />
      </DndContext>
      <DndContext {...drag} {...follow(({ startAt, endAt }, days) => ({ startAt: addDays(startAt, days), endAt: addDays(endAt, days) }))}>
        <GanttFeatureItemCard
          dates={(isSameDay(startAt, endAt) ? [startAt] : [startAt, endAt]).map((day) => format(day, "PP", { locale: gantt.locale })).join(" – ")}
          days={gantt.dates !== "none" ? [startAt, endAt].map((day) => day.toLocaleDateString(gantt.locale?.code ?? "en", { day: "numeric", month: "short" })).join(" → ") : undefined}
          id={feature.id}
          name={feature.name}
          onOpen={onOpen}
          room={room}
          status={feature.status}
          width={end - offset}
        />
      </DndContext>
      <DndContext {...drag} {...follow(({ startAt, endAt }, days) => ({ startAt, endAt: max([addDays(endAt, days), startAt]) }))}>
        <GanttFeatureDragHelper date={endAt} direction="right" featureId={feature.id} />
      </DndContext>
    </div>
  );
};

/** A group's row on the timeline, empty, facing its name in the sidebar. */
export const GanttFeatureListGroupHeader: FC<{ name?: string }> = ({ name }) => {
  const { rowHeight, bars } = useContext(GanttContext);
  return (
    // Its name here only where no sidebar says it (closed, or a still chart without one): it stays in view as the timeline scrolls.
    <div aria-hidden={name === undefined} className={cn("px-2.5 font-medium text-muted-foreground text-xs", bars && "truncate")} style={{ height: rowHeight, lineHeight: `${rowHeight}px` }}>
      {name === undefined ? null : (
        <span className={cn(!bars && "sticky inline-block bg-background")} style={bars ? undefined : { left: "calc(var(--gantt-sidebar-width) + 0.625rem)" }}>
          {name}
        </span>
      )}
    </div>
  );
};

export type GanttFeatureRowProps = {
  features: readonly GanttFeature[];
  /** The mouse takes a bar, or one of its ends. */
  onTake: (id: string) => void;
  /** It lets go: the days the bar covers there. The bar shows its feature's again: give it these. */
  onMove: (id: string, startAt: Date, endAt: Date) => void;
  /** A bar clicked or Enter pressed on it. */
  onOpen: (id: string) => void;
  /**
   * The part of the row in view, in pixels from its top (what {@link GanttVirtualRows} passes):
   * only the bars of the sub-rows it crosses are drawn.
   */
  visible: GanttRowView;
};

export const GanttFeatureRow: FC<GanttFeatureRowProps> = ({ features, onTake, onMove, onOpen, visible }) => {
  const gantt = useContext(GanttContext);
  const [scrollX] = useGanttScrollX();
  const [dragging] = useGanttDragging();

  // The sub-row of each feature: overlapping features stack. Computed when the
  // features change only, not on every scroll frame.
  const { placed, subRows } = useMemo(() => packSubRows(features), [features]);

  // Each feature's left and right edges on the timeline, when the scale changes.
  const { range, years, columnWidth, shift, rowHeight } = gantt;
  const edges = useMemo(() => {
    const scale = { range, years, columnWidth, shift };
    return placed.map((feature) => ({ left: getOffset(scale, feature.startAt), right: getEnd(scale, feature.endAt) }));
  }, [placed, range, years, columnWidth, shift]);

  // The part of the timeline in view, and a margin on each side; frozen while a
  // bar is dragged, so the bar being dragged stays mounted. The scroll position
  // is read from the chart (the atom only triggers the render: it is throttled).
  // Without a laid-out chart (a width of 0: hidden, or a test without layout),
  // every bar is drawn.
  const element = gantt.ref.current;
  const live = { x: element?.scrollLeft ?? scrollX, viewport: element?.clientWidth ?? 0 };
  const [held, setHeld] = useState(live);
  if (!dragging && (held.x !== live.x || held.viewport !== live.viewport)) {
    setHeld(live);
  }
  const horizontal = dragging ? held : live;
  const culls = horizontal.viewport > 0;
  // Half a screen on each side: the scroll position updates every 100 ms or so.
  const from = horizontal.x - horizontal.viewport / 2;
  const to = horizontal.x + 1.5 * horizontal.viewport;
  const inView = (index: number) => {
    const { subRow } = placed[index]!;
    const { left, right } = edges[index]!;
    return (subRow + 1) * rowHeight > visible.top && subRow * rowHeight < visible.bottom && (!culls || (right >= from && left <= to));
  };
  // The bar before those in view and the one after are drawn too, so Tab reaches every task of the row.
  const drawn = placed.map((_, index) => inView(index));
  const [first, last] = [drawn.indexOf(true) - 1, drawn.lastIndexOf(true) + 1];

  return (
    <div className="relative w-full" style={{ height: subRows * rowHeight }}>
      {placed.map((feature, index) =>
        drawn[index] || index === first || index === last ? (
          <div
            className="pointer-events-none absolute w-full focus-within:z-10"
            key={feature.id}
            style={{
              top: feature.subRow * rowHeight,
              height: rowHeight,
            }}
          >
            <GanttFeatureItem {...feature} onTake={onTake} onMove={onMove} onOpen={onOpen} />
          </div>
        ) : null
      )}
    </div>
  );
};

export const GanttFeatureList: FC<{ children: ReactNode }> = ({ children }) => (
  <div className="absolute inset-x-0 top-0 h-full w-full" style={{ marginTop: "var(--gantt-header-height)" }}>
    {children}
  </div>
);

/** The part of a row in view, in pixels from the row's top (its gap excluded). */
type GanttRowView = { top: number; bottom: number };

export type GanttVirtualRowsProps = {
  /** Every row of the chart, in order: the same list in the sidebar and on the timeline. */
  rows: readonly GanttVirtualRow[];
  /**
   * Draws row `index`, exactly `rows[index].units` rows of the timeline high (its gap is drawn
   * here). `view` is the part of it in view, for a tall row that draws only that part
   * ({@link GanttFeatureRow}'s `visible`).
   */
  children: (index: number, view: GanttRowView) => ReactNode;
};

/**
 * Only the rows in view, and {@link OVERSCAN_PX} around them, with a spacer
 * above and below of the height of the others: the chart keeps its height and
 * its scrollbar, and a chart of thousands of rows a small DOM. Put one inside
 * {@link GanttSidebar} and one inside {@link GanttFeatureList}, with the same
 * `rows`, in place of their groups.
 */
export const GanttVirtualRows: FC<GanttVirtualRowsProps> = ({ rows, children }) => {
  const gantt = useContext(GanttContext);
  const [view, setView] = useState({ top: 0, height: 0 });
  const [dragging] = useGanttDragging();
  const offsets = useMemo(() => rowOffsets(rows, gantt.rowHeight), [rows, gantt.rowHeight]);

  useEffect(() => {
    const element = gantt.ref.current;
    // While a bar is dragged, the view stays as the drag started: its rows stay mounted.
    if (!element || dragging) {
      return;
    }
    let frame = 0;
    const read = () => {
      frame = 0;
      // Rows start under the sticky header, which covers the top of the view.
      setView((previous) => {
        const next = { top: element.scrollTop, height: Math.max(0, element.clientHeight - HEADER_HEIGHT) };
        return previous.top === next.top && previous.height === next.height ? previous : next;
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    read();
    element.addEventListener("scroll", schedule, { passive: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(element);
    return () => {
      element.removeEventListener("scroll", schedule);
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [gantt.ref, dragging]);

  // A still chart draws every row it is given.
  const top = gantt.bars ? Number.NEGATIVE_INFINITY : view.top - OVERSCAN_PX;
  const bottom = gantt.bars ? Number.POSITIVE_INFINITY : view.top + view.height + OVERSCAN_PX;
  const { start, end, before, after } = gantt.bars ? { start: 0, end: rows.length, before: 0, after: 0 } : visibleRows(rows, gantt.rowHeight, top, bottom, offsets);
  const { tops } = offsets;
  const drawn: ReactNode[] = [];
  for (let index = start; index < end; index++) {
    const row = rows[index]!;
    const rowTop = tops[index]!;
    drawn.push(
      <div data-gantt-row={row.key} key={row.key}>
        {row.gapBefore ? <div aria-hidden style={{ height: GROUP_GAP_PX }} /> : null}
        {children(index, { top: top - rowTop, bottom: bottom - rowTop })}
      </div>
    );
  }
  return (
    <div>
      <div aria-hidden style={{ height: before }} />
      {drawn}
      <div aria-hidden style={{ height: after }} />
    </div>
  );
};

export type GanttProviderProps = {
  range: Range;
  /** The first day of the tasks, and the last: the timeline holds them. */
  from: Date;
  to: Date;
  /** The day the timeline opens on. */
  opensOn: Date;
  locale?: Locale;
  labels: GanttLabels;
  /** Where each bar says its first and last day: nowhere unless said. */
  dates?: GanttDates;
  /** Without its sidebar, closed: the timeline takes its room. Leave {@link GanttSidebar} out, and name the groups on their rows. */
  sidebar?: boolean;
  /** Given the days the timeline shows now, its first and its last; none before it has a width. */
  view?: Ref<() => GanttView | null>;
  children: ReactNode;
};

/** The days in view: the first and the last. */
export type GanttView = { from: Date; to: Date };

/** Where today is when the timeline goes to it: a quarter of the way into the view. */
const OPENS_AT = 1 / 4;
/** The years around this one the timeline can hold: a date past them is a typo. */
const YEARS = 100;

export const GanttProvider: FC<GanttProviderProps> = ({ range, from, to, opensOn, locale, labels, dates = "none", sidebar = true, view, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [, setScrollX] = useGanttScrollX();
  const [dragging] = useGanttDragging();
  const [width, setWidth] = useState(0);
  // The list leaves the timeline two thirds of a narrow panel.
  const sidebarWidth = !sidebar ? 0 : width ? Math.round(Math.min(300, width / 3)) : 300;

  // Whole years, one more on each side of the tasks and of today: room to move a bar.
  // oxlint-disable-next-line react/purity -- the timeline opens on the day the widget does
  const today = new Date();
  const thisYear = today.getFullYear();
  const firstYear = Math.max(thisYear - YEARS, Math.min(thisYear, from.getFullYear()) - 1);
  const lastYear = Math.min(thisYear + YEARS, Math.max(thisYear, to.getFullYear()) + 1);
  const scale = useMemo<Scale>(() => ({ range, years: [firstYear, lastYear], columnWidth: columnWidths[range], shift: 0 }), [range, firstYear, lastYear]);

  // The day kept at a part of the view when the scale, the years or the chart's size change: at first
  // the one the timeline opens on, further right when it is past, to show what led to it. `left` is
  // the scroll position that puts it there: moved from it, the person scrolled.
  const kept = useRef({ date: opensOn, part: differenceInCalendarDays(opensOn, today) < 0 ? 1 - OPENS_AT : OPENS_AT, left: 0 });
  const place = useCallback(() => {
    const element = ref.current!;
    const { date, part } = kept.current;
    // A whole pixel, as the browser keeps it.
    element.scrollLeft = Math.round(getOffset(scale, date) - part * (element.clientWidth - sidebarWidth));
    kept.current.left = element.scrollLeft;
    setScrollX(element.scrollLeft);
  }, [scale, sidebarWidth, setScrollX]);
  useLayoutEffect(place, [place, width]);

  // Grist mounts a panel hidden on a phone, with no width: the timeline takes its place once shown.
  useLayoutEffect(() => {
    const element = ref.current!;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = ref.current!;
    const onScroll = throttle(() => {
      const { scrollLeft, clientWidth } = element;
      setScrollX(scrollLeft);
      const { part, left } = kept.current;
      if (clientWidth && Math.abs(scrollLeft - left) > 1) {
        kept.current = { date: getDateAt(scale, scrollLeft + part * (clientWidth - sidebarWidth)), part, left: scrollLeft };
      }
    }, 100);
    element.addEventListener("scroll", onScroll);
    return () => {
      onScroll.cancel();
      element.removeEventListener("scroll", onScroll);
    };
  }, [scale, sidebarWidth, setScrollX]);

  useImperativeHandle(
    view,
    () => () => {
      const element = ref.current;
      const shown = element ? element.clientWidth - sidebarWidth : 0;
      return shown > 0 ? { from: getDateAt(scale, element!.scrollLeft), to: getDateAt(scale, element!.scrollLeft + shown) } : null;
    },
    [scale, sidebarWidth]
  );

  const scrollToDate = useCallback(
    (date: Date, part = 0) => {
      const element = ref.current!;
      element.scrollLeft = getOffset(scale, date) - part * (element.clientWidth - sidebarWidth);
      // Now, so a bar that comes into view can take the focus.
      flushSync(() => setScrollX(element.scrollLeft));
    },
    [scale, sidebarWidth, setScrollX]
  );

  const context = useMemo(
    () => ({ ...scale, width, sidebarWidth, ref, scrollToDate, locale, labels, dates, rowHeight: rowHeightOf(dates) }),
    [scale, width, sidebarWidth, scrollToDate, locale, labels, dates]
  );

  return (
    <GanttContext.Provider value={context}>
      <div
        className="gantt relative isolate grid h-full w-full flex-none select-none overflow-auto"
        ref={ref}
        style={
          {
            "--gantt-header-height": `${HEADER_HEIGHT}px`,
            "--gantt-sidebar-width": `${sidebarWidth}px`,
            gridTemplateColumns: sidebar ? "var(--gantt-sidebar-width) 1fr" : "1fr",
            // The row is at least as tall as the chart's content, and stretches to
            // the view when shorter. With an implicit `auto` row, Firefox stops it
            // at the view's height: the timeline below stayed blank and grey.
            gridTemplateRows: "minmax(max-content, auto)",
            // What takes the focus comes out from under the header and the sidebar. Not while the mouse holds
            // a bar: WebKit scrolls the chart to bring the mouse out from there too, and the bar goes with it.
            scrollPadding: dragging ? undefined : `${HEADER_HEIGHT}px 1rem 0 ${sidebarWidth + 8}px`,
          } as CSSProperties
        }
      >
        {children}
      </div>
    </GanttContext.Provider>
  );
};

export type GanttStillProps = {
  /** The first day shown, and the last. */
  from: Date;
  to: Date;
  /** Pixels: the timeline's width, the sidebar's (0: none), and the rows' height in all ({@link ganttRowsHeight}). */
  width: number;
  sidebar: number;
  height: number;
  bars: GanttBars;
  locale?: Locale;
  labels: GanttLabels;
  children: ReactNode;
};

/** The narrowest column a still chart's header stays readable with: a day, then a week; a month takes what is left. */
const STILL_COLUMNS: [Range, number][] = [["daily", 24], ["weekly", 56], ["monthly", 0]];

/** The rows' height on a chart, in pixels, and a row's own, by where its bars say their days: what a still chart is given, and what tells how many rows fit. */
export const ganttRowsHeight = (rows: readonly GanttVirtualRow[], dates: GanttDates = "none") => rowOffsets(rows, rowHeightOf(dates)).total;
export const ganttRowHeight = rowHeightOf;

/**
 * The chart as a picture: the same header, sidebar, rows and bars as {@link GanttProvider}'s (put
 * the same children in it), with `from` to `to` in `width` pixels, no scroll and every row drawn.
 * Nothing is measured: its sizes are given. What the chart draws, this draws: a slide of it, or an
 * image made without a browser.
 */
export const GanttStill: FC<GanttStillProps> = ({ from, to, width, sidebar, height, bars, locale, labels, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const context = useMemo(() => {
    const years: [number, number] = [from.getFullYear(), to.getFullYear()];
    // The finest scale whose columns stay readable; its timeline starts on the first day.
    const fitted = STILL_COLUMNS.map(([range, least]) => {
      const unit = { range, years, columnWidth: 1, shift: 0 };
      const columnWidth = width / (getEnd(unit, to) - getOffset(unit, from));
      return { range, years, columnWidth, shift: getOffset(unit, from) * columnWidth, least };
    });
    const { least: _, ...scale } = fitted.find(({ columnWidth, least }) => columnWidth >= least)!;
    return { ...scale, width, sidebarWidth: sidebar, ref, scrollToDate: () => undefined, locale, labels, bars, dates: bars.dates, rowHeight: rowHeightOf(bars.dates) };
  }, [from, to, width, sidebar, locale, labels, bars]);

  return (
    <GanttContext.Provider value={context}>
      <div
        className="gantt relative isolate grid flex-none select-none overflow-hidden"
        data-gantt-still=""
        ref={ref}
        style={
          {
            "--gantt-header-height": `${HEADER_HEIGHT}px`,
            "--gantt-sidebar-width": `${sidebar}px`,
            gridTemplateColumns: sidebar ? "var(--gantt-sidebar-width) 1fr" : "1fr",
            width: sidebar + width,
            height: HEADER_HEIGHT + height,
          } as CSSProperties
        }
      >
        {children}
      </div>
    </GanttContext.Provider>
  );
};

export const GanttTimeline: FC<{ children: ReactNode }> = ({ children }) => (
  // Its height comes from the grid's row (stretched), not from a percentage:
  // a percentage left stale (Firefox, after a zoom made the chart overflow)
  // cut the timeline at the height it first had, bars and grid lines with it.
  <div className="relative flex w-max flex-none self-stretch overflow-clip">{children}</div>
);

/** Today, down the timeline, behind the bars; its column's label stands out in the header. */
export const GanttToday: FC = () => {
  const gantt = useContext(GanttContext);
  // oxlint-disable-next-line react/purity -- the line is drawn on the day the widget opens
  const today = new Date();
  return (
    <div
      aria-hidden
      className="absolute inset-y-0 border-l-2 border-primary"
      style={{ left: Math.round((getOffset(gantt, today) + getEnd(gantt, today)) / 2) }}
    />
  );
};
