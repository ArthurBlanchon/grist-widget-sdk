"use client";

import {
  DndContext,
  MouseSensor,
  useDraggable,
  useSensor,
} from "@dnd-kit/core";
import { restrictToHorizontalAxis } from "@dnd-kit/modifiers";
import { useMouse, useThrottle } from "@uidotdev/usehooks";
import {
  addDays,
  addMonths,
  addWeeks,
  differenceInDays,
  differenceInHours,
  differenceInMonths,
  differenceInWeeks,
  endOfMonth,
  format,
  formatDate,
  formatDistance,
  getDate,
  getDaysInMonth,
  getISOWeek,
  isSameDay,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import type { Locale } from "date-fns";
import { atom, useAtom } from "jotai";
import throttle from "lodash.throttle";
import { PlusIcon, TrashIcon } from "lucide-react";
import type {
  CSSProperties,
  FC,
  KeyboardEventHandler,
  MouseEvent,
  MouseEventHandler,
  ReactNode,
  RefObject,
} from "react";
import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { Card } from "@shared/ui/card";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@shared/ui/context-menu";
import { cn } from "@shared/lib/utils";
import { computeSequenceSubRowCount } from "./row-layout";
import { GROUP_GAP_PX, OVERSCAN_PX, type GanttVirtualRow, rowOffsets, visibleRows } from "./virtual-rows";

export { type GanttVirtualRow } from "./virtual-rows";

const draggingAtom = atom(false);
const scrollXAtom = atom(0);

export const useGanttDragging = () => useAtom(draggingAtom);
export const useGanttScrollX = () => useAtom(scrollXAtom);

export type GanttStatus = {
  id: string;
  name: string;
  color: string;
  textColor?: string;
};

export type GanttFeature = {
  id: string;
  name: string;
  startAt: Date;
  endAt: Date;
  status: GanttStatus;
  lane?: string; // Optional: features with the same lane will share a row
};

export type GanttMarkerProps = {
  id: string;
  date: Date;
  label: string;
};

export type Range = "daily" | "weekly" | "monthly" | "quarterly";

const weekStartsOn = { weekStartsOn: 1 as const };

const weeksInMonth = (year: number, monthIndex: number): number => {
  const monthStart = startOfMonth(new Date(year, monthIndex, 1));
  const monthEnd = endOfMonth(monthStart);
  const firstWeekStart = startOfWeek(monthStart, weekStartsOn);
  const lastWeekStart = startOfWeek(monthEnd, weekStartsOn);

  return differenceInWeeks(lastWeekStart, firstWeekStart) + 1;
};

const weekStartInMonth = (
  year: number,
  monthIndex: number,
  weekIndex: number
): Date => {
  const monthStart = startOfMonth(new Date(year, monthIndex, 1));
  const firstWeekStart = startOfWeek(monthStart, weekStartsOn);

  return addWeeks(firstWeekStart, weekIndex);
};

const getTimelineStartDate = (
  timelineData: TimelineData,
  range: Range
): Date => {
  const year = timelineData.at(0)?.year ?? 0;
  const jan1 = new Date(year, 0, 1);

  if (range === "weekly") {
    return startOfWeek(jan1, weekStartsOn);
  }

  return jan1;
};

/**
 * Weekly headers list one column per week-start that falls in each month, so the
 * same week can appear twice at month boundaries. Offsets must walk that same
 * column sequence — not a flat differenceInWeeks from timeline start.
 */
const getWeeklyHeaderColumnOffset = (
  date: Date,
  timelineData: TimelineData,
  timelineStartDate: Date
): { weekColumns: number; dayInWeek: number } | null => {
  const targetWeekStart = startOfWeek(date, weekStartsOn);
  let weekColumns = 0;

  for (const yearObj of timelineData) {
    for (let monthIndex = 0; monthIndex < 12; monthIndex++) {
      const monthStart = startOfMonth(new Date(yearObj.year, monthIndex, 1));
      const monthEnd = endOfMonth(monthStart);
      let weekStart = startOfWeek(monthStart, weekStartsOn);
      const lastWeekStart = startOfWeek(monthEnd, weekStartsOn);

      while (weekStart <= lastWeekStart) {
        if (weekStart < timelineStartDate) {
          weekStart = addWeeks(weekStart, 1);
          continue;
        }
        if (weekStart.getTime() === targetWeekStart.getTime()) {
          return {
            weekColumns,
            dayInWeek: differenceInDays(startOfDay(date), weekStart),
          };
        }
        if (weekStart > targetWeekStart) {
          return null;
        }
        weekColumns++;
        weekStart = addWeeks(weekStart, 1);
      }
    }
  }

  return null;
};

const getDateFromWeeklyHeaderColumn = (
  mouseX: number,
  timelineData: TimelineData,
  timelineStartDate: Date,
  columnWidth: number
): Date => {
  let remaining = mouseX;

  for (const yearObj of timelineData) {
    for (let monthIndex = 0; monthIndex < 12; monthIndex++) {
      const monthStart = startOfMonth(new Date(yearObj.year, monthIndex, 1));
      const monthEnd = endOfMonth(monthStart);
      let weekStart = startOfWeek(monthStart, weekStartsOn);
      const lastWeekStart = startOfWeek(monthEnd, weekStartsOn);

      while (weekStart <= lastWeekStart) {
        if (weekStart < timelineStartDate) {
          weekStart = addWeeks(weekStart, 1);
          continue;
        }
        if (remaining <= columnWidth) {
          const dayOffset = Math.min(
            6,
            Math.floor(remaining / (columnWidth / 7))
          );
          return addDays(weekStart, dayOffset);
        }
        remaining -= columnWidth;
        weekStart = addWeeks(weekStart, 1);
      }
    }
  }

  return timelineStartDate;
};

export type TimelineData = {
  year: number;
  quarters: {
    months: {
      days: number;
    }[];
  }[];
}[];

export type GanttContextProps = {
  zoom: number;
  range: Range;
  columnWidth: number;
  sidebarWidth: number;
  headerHeight: number;
  rowHeight: number;
  onAddItem: ((date: Date) => void) | undefined;
  placeholderLength: number;
  timelineData: TimelineData;
  ref: RefObject<HTMLDivElement | null> | null;
  scrollToFeature?: (feature: GanttFeature) => void;
  /** The language dates are written in (date-fns locale); English when absent. */
  locale?: Locale;
  /** The accessible names of a bar's handles, before the task's name ("Move", "Start of", "End of"). */
  labels?: GanttLabels;
};

export type GanttLabels = { move: string; start: string; end: string };
const DEFAULT_LABELS: GanttLabels = { move: "Move", start: "Start of", end: "End of" };

const getsDaysIn = (range: Range) => {
  if (range === "weekly") {
    return () => 7;
  }

  if (range === "monthly" || range === "quarterly") {
    return getDaysInMonth;
  }

  return () => 1;
};

const getDifferenceIn = (range: Range) => {
  let fn = differenceInDays;

  if (range === "weekly") {
    fn = (dateLeft, dateRight) =>
      differenceInWeeks(
        startOfWeek(dateLeft, weekStartsOn),
        startOfWeek(dateRight, weekStartsOn)
      );
  } else if (range === "monthly" || range === "quarterly") {
    fn = differenceInMonths;
  }

  return fn;
};

const getInnerDifferenceIn = (range: Range) => {
  let fn = differenceInHours;

  if (range === "weekly" || range === "monthly" || range === "quarterly") {
    fn = differenceInDays;
  }

  return fn;
};

const getStartOf = (range: Range) => {
  let fn = startOfDay;

  if (range === "weekly") {
    fn = (date) => startOfWeek(date, weekStartsOn);
  } else if (range === "monthly" || range === "quarterly") {
    fn = startOfMonth;
  }

  return fn;
};

const getAddRange = (range: Range) => {
  let fn = addDays;

  if (range === "weekly") {
    fn = addWeeks;
  } else if (range === "monthly" || range === "quarterly") {
    fn = addMonths;
  }

  return fn;
};

const getDateByMousePosition = (context: GanttContextProps, mouseX: number) => {
  const timelineStartDate = getTimelineStartDate(
    context.timelineData,
    context.range
  );
  const columnWidth = (context.columnWidth * context.zoom) / 100;
  const offset = Math.floor(mouseX / columnWidth);

  if (context.range === "weekly") {
    return getDateFromWeeklyHeaderColumn(
      mouseX,
      context.timelineData,
      timelineStartDate,
      columnWidth
    );
  }

  const daysIn = getsDaysIn(context.range);
  const addRange = getAddRange(context.range);
  const month = addRange(timelineStartDate, offset);
  const daysInMonth = daysIn(month);
  const pixelsPerDay = Math.round(columnWidth / daysInMonth);
  const dayOffset = Math.floor((mouseX % columnWidth) / pixelsPerDay);
  const actualDate = addDays(month, dayOffset);

  return actualDate;
};

const createInitialTimelineData = (today: Date) => {
  const data: TimelineData = [];

  data.push(
    { year: today.getFullYear() - 1, quarters: new Array(4).fill(null) },
    { year: today.getFullYear(), quarters: new Array(4).fill(null) },
    { year: today.getFullYear() + 1, quarters: new Array(4).fill(null) }
  );

  for (const yearObj of data) {
    yearObj.quarters = new Array(4).fill(null).map((_, quarterIndex) => ({
      months: new Array(3).fill(null).map((_, monthIndex) => {
        const month = quarterIndex * 3 + monthIndex;
        return {
          days: getDaysInMonth(new Date(yearObj.year, month, 1)),
        };
      }),
    }));
  }

  return data;
};

const getOffset = (
  date: Date,
  timelineStartDate: Date,
  context: GanttContextProps
) => {
  const parsedColumnWidth = (context.columnWidth * context.zoom) / 100;
  const differenceIn = getDifferenceIn(context.range);
  const startOf = getStartOf(context.range);
  const fullColumns = differenceIn(startOf(date), timelineStartDate);

  if (context.range === "daily") {
    return parsedColumnWidth * fullColumns;
  }

  if (context.range === "weekly") {
    const headerOffset = getWeeklyHeaderColumnOffset(
      date,
      context.timelineData,
      timelineStartDate
    );
    const pixelsPerDay = parsedColumnWidth / 7;

    if (headerOffset) {
      return (
        headerOffset.weekColumns * parsedColumnWidth +
        headerOffset.dayInWeek * pixelsPerDay
      );
    }

    const partialColumns = differenceInDays(
      startOfDay(date),
      startOfWeek(date, weekStartsOn)
    );

    return fullColumns * parsedColumnWidth + partialColumns * pixelsPerDay;
  }

  const partialColumns = differenceInDays(
    startOfDay(date),
    startOfMonth(date)
  );
  const daysInMonth = getDaysInMonth(date);
  const pixelsPerDay = parsedColumnWidth / daysInMonth;

  return fullColumns * parsedColumnWidth + partialColumns * pixelsPerDay;
};

const getWidth = (
  startAt: Date,
  endAt: Date | null,
  context: GanttContextProps
) => {
  const parsedColumnWidth = (context.columnWidth * context.zoom) / 100;
  const timelineStartDate = getTimelineStartDate(
    context.timelineData,
    context.range
  );

  if (!endAt) {
    return parsedColumnWidth * 2;
  }

  const differenceIn = getDifferenceIn(context.range);

  if (context.range === "daily") {
    const delta = differenceIn(endAt, startAt);

    return parsedColumnWidth * (delta ? delta : 1);
  }

  if (context.range === "weekly") {
    const pixelsPerDay = parsedColumnWidth / 7;
    const startPx = getOffset(startAt, timelineStartDate, context);
    const endPx = getOffset(addDays(startOfDay(endAt), 1), timelineStartDate, context);

    return Math.max(endPx - startPx, pixelsPerDay);
  }

  const daysInStartMonth = getDaysInMonth(startAt);
  const pixelsPerDayInStartMonth = parsedColumnWidth / daysInStartMonth;

  if (isSameDay(startAt, endAt)) {
    return pixelsPerDayInStartMonth;
  }

  const innerDifferenceIn = getInnerDifferenceIn(context.range);
  const startOf = getStartOf(context.range);

  if (isSameDay(startOf(startAt), startOf(endAt))) {
    return innerDifferenceIn(endAt, startAt) * pixelsPerDayInStartMonth;
  }

  const startRangeOffset = daysInStartMonth - getDate(startAt);
  const endRangeOffset = getDate(endAt);
  const fullRangeOffset = differenceIn(startOf(endAt), startOf(startAt));
  const daysInEndMonth = getDaysInMonth(endAt);
  const pixelsPerDayInEndMonth = parsedColumnWidth / daysInEndMonth;

  return (
    (fullRangeOffset - 1) * parsedColumnWidth +
    startRangeOffset * pixelsPerDayInStartMonth +
    endRangeOffset * pixelsPerDayInEndMonth
  );
};

const GanttContext = createContext<GanttContextProps>({
  zoom: 100,
  range: "monthly",
  columnWidth: 50,
  headerHeight: 60,
  sidebarWidth: 300,
  rowHeight: 36,
  onAddItem: undefined,
  placeholderLength: 2,
  timelineData: [],
  ref: null,
  scrollToFeature: undefined,
});

export type GanttContentHeaderProps = {
  renderHeaderItem: (index: number) => ReactNode;
  title: string;
  columns: number;
};

export const GanttContentHeader: FC<GanttContentHeaderProps> = ({
  title,
  columns,
  renderHeaderItem,
}) => {
  const id = useId();

  return (
    <div
      className="sticky top-0 z-20 grid w-full shrink-0 bg-backdrop/90 backdrop-blur-sm"
      style={{ height: "var(--gantt-header-height)" }}
    >
      <div>
        <div
          className="sticky inline-flex whitespace-nowrap px-3 py-2 text-muted-foreground text-xs"
          style={{
            left: "var(--gantt-sidebar-width)",
          }}
        >
          <p>{title}</p>
        </div>
      </div>
      <div
        className="grid w-full"
        style={{
          gridTemplateColumns: `repeat(${columns}, var(--gantt-column-width))`,
        }}
      >
        {Array.from({ length: columns }).map((_, index) => (
          <div
            className="shrink-0 border-border/50 border-b py-1 text-center text-xs"
            key={`${id}-${index}`}
          >
            {renderHeaderItem(index)}
          </div>
        ))}
      </div>
    </div>
  );
};

// A column a day makes about 1,100 columns over three years, and five DOM
// nodes each: only the months near the view are drawn, the others are an
// empty block of the same width (ADR 0018's node budget).
const DailyHeader: FC = () => {
  const gantt = useContext(GanttContext);
  const [scrollX] = useGanttScrollX();
  const columnWidth = (gantt.columnWidth * gantt.zoom) / 100;
  const viewport =
    gantt.ref?.current?.clientWidth || (typeof window === "undefined" ? 1280 : window.innerWidth);
  // About two months on each side, so a scroll between two updates (they are
  // throttled) still finds its days drawn.
  const margin = 62 * columnWidth;
  const from = scrollX - margin;
  const to = scrollX + viewport + margin;
  // Each month's left edge, from the days before it.
  const days = gantt.timelineData.flatMap((year) => year.quarters.flatMap((quarter) => quarter.months).map((month) => month.days));
  const starts = days.reduce<number[]>((acc, _, i) => [...acc, i === 0 ? 0 : acc[i - 1]! + days[i - 1]! * columnWidth], []);

  return gantt.timelineData.map((year, yearIndex) =>
    year.quarters
      .flatMap((quarter) => quarter.months)
      .map((month, index) => {
        const start = starts[yearIndex * 12 + index] ?? 0;
        const end = start + month.days * columnWidth;
        const key = `${year.year}-${index}`;
        if (end < from || start > to) {
          return <div aria-hidden className="relative shrink-0" key={key} style={{ width: month.days * columnWidth }} />;
        }
        return (
          <div className="relative flex flex-col" key={key}>
            <GanttContentHeader
              columns={month.days}
              renderHeaderItem={(item: number) => {
                const date = addDays(new Date(year.year, index, 1), item);
                return `${format(date, "d", { locale: gantt.locale })} ${format(date, "EEEEE", { locale: gantt.locale })}`;
              }}
              title={format(new Date(year.year, index, 1), "MMMM yyyy", { locale: gantt.locale })}
            />
            <GanttColumns
              columns={month.days}
              isColumnSecondary={(item: number) =>
                [0, 6].includes(
                  addDays(new Date(year.year, index, 1), item).getDay()
                )
              }
            />
          </div>
        );
      })
  );
};

const WeeklyHeader: FC = () => {
  const gantt = useContext(GanttContext);

  return gantt.timelineData.map((year) =>
    year.quarters
      .flatMap((quarter) => quarter.months)
      .map((_month, index) => {
        const columnCount = weeksInMonth(year.year, index);

        return (
          <div
            className="relative flex flex-col"
            key={`${year.year}-${index}`}
          >
            <GanttContentHeader
              columns={columnCount}
              renderHeaderItem={(item: number) => {
                const weekStart = weekStartInMonth(year.year, index, item);
                return (
                  <div className="flex flex-col items-center gap-0.5 leading-tight">
                    <p className="font-medium">W{getISOWeek(weekStart)}</p>
                    <p className="text-muted-foreground text-[10px]">
                      {format(weekStart, "d MMM", { locale: gantt.locale })}
                    </p>
                  </div>
                );
              }}
              title={format(new Date(year.year, index, 1), "MMMM yyyy", { locale: gantt.locale })}
            />
            <GanttColumns columns={columnCount} />
          </div>
        );
      })
  );
};

const MonthlyHeader: FC = () => {
  const gantt = useContext(GanttContext);

  return gantt.timelineData.map((year) => (
    <div className="relative flex flex-col" key={year.year}>
      <GanttContentHeader
        columns={year.quarters.flatMap((quarter) => quarter.months).length}
        renderHeaderItem={(item: number) => (
          <p>{format(new Date(year.year, item, 1), "MMM", { locale: gantt.locale })}</p>
        )}
        title={`${year.year}`}
      />
      <GanttColumns
        columns={year.quarters.flatMap((quarter) => quarter.months).length}
      />
    </div>
  ));
};

const QuarterlyHeader: FC = () => {
  const gantt = useContext(GanttContext);

  return gantt.timelineData.map((year) =>
    year.quarters.map((quarter, quarterIndex) => (
      <div
        className="relative flex flex-col"
        key={`${year.year}-${quarterIndex}`}
      >
        <GanttContentHeader
          columns={quarter.months.length}
          renderHeaderItem={(item: number) => (
            <p>
              {format(new Date(year.year, quarterIndex * 3 + item, 1), "MMM", { locale: gantt.locale })}
            </p>
          )}
          title={`Q${quarterIndex + 1} ${year.year}`}
        />
        <GanttColumns columns={quarter.months.length} />
      </div>
    ))
  );
};

const headers: Record<Range, FC> = {
  daily: DailyHeader,
  weekly: WeeklyHeader,
  monthly: MonthlyHeader,
  quarterly: QuarterlyHeader,
};

export type GanttHeaderProps = {
  className?: string;
};

export const GanttHeader: FC<GanttHeaderProps> = ({ className }) => {
  const gantt = useContext(GanttContext);
  const Header = headers[gantt.range];

  return (
    <div
      className={cn(
        "-space-x-px flex h-full w-max divide-x divide-border/50",
        className
      )}
    >
      <Header />
    </div>
  );
};

export type GanttSidebarItemProps = {
  feature: GanttFeature;
  /** Match timeline height when overlapping events use multiple sub-rows. */
  rowCount?: number;
  /** Draw a subtle line above this sequence row. */
  showTopDivider?: boolean;
  onSelectItem?: (id: string) => void;
  className?: string;
};

export const GanttSidebarItem: FC<GanttSidebarItemProps> = ({
  feature,
  rowCount = 1,
  showTopDivider = false,
  onSelectItem,
  className,
}) => {
  const gantt = useContext(GanttContext);
  const tempEndAt =
    feature.endAt && isSameDay(feature.startAt, feature.endAt)
      ? addDays(feature.endAt, 1)
      : feature.endAt;
  const duration = tempEndAt
    ? formatDistance(feature.startAt, tempEndAt, { locale: gantt.locale })
    : formatDistance(feature.startAt, new Date(), { locale: gantt.locale });

  const handleClick: MouseEventHandler<HTMLDivElement> = (event) => {
    if (event.target === event.currentTarget) {
      // Scroll to the feature in the timeline
      gantt.scrollToFeature?.(feature);
      // Call the original onSelectItem callback
      onSelectItem?.(feature.id);
    }
  };

  const handleKeyDown: KeyboardEventHandler<HTMLDivElement> = (event) => {
    if (event.key === "Enter") {
      // Scroll to the feature in the timeline
      gantt.scrollToFeature?.(feature);
      // Call the original onSelectItem callback
      onSelectItem?.(feature.id);
    }
  };

  return (
    <div
      className={cn(
        "relative flex items-center gap-2.5 p-2.5 text-xs hover:bg-secondary",
        showTopDivider && "gantt-sequence-divider-top",
        className
      )}
      key={feature.id}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      // biome-ignore lint/a11y/useSemanticElements: "This is a clickable item"
      role="button"
      style={{
        height: `calc(var(--gantt-row-height) * ${Math.max(1, rowCount)})`,
      }}
      tabIndex={0}
    >
      {/* <Checkbox onCheckedChange={handleCheck} className="shrink-0" /> */}
      <div
        className="pointer-events-none h-2 w-2 shrink-0 rounded-full"
        style={{
          backgroundColor: feature.status.color,
        }}
      />
      <p className="pointer-events-none flex-1 truncate text-left font-medium">
        {feature.name}
      </p>
      <p className="pointer-events-none text-muted-foreground">{duration}</p>
    </div>
  );
};

export type GanttSidebarHeaderProps = {
  label?: string;
  durationLabel?: string;
};

export const GanttSidebarHeader: FC<GanttSidebarHeaderProps> = ({
  label = "Issues",
  durationLabel = "Duration",
}) => (
  <div
    className="sticky top-0 z-10 flex shrink-0 items-end justify-between gap-2.5 border-border/50 border-b bg-backdrop/90 p-2.5 font-medium text-muted-foreground text-xs backdrop-blur-sm"
    style={{ height: "var(--gantt-header-height)" }}
  >
    {/* <Checkbox className="shrink-0" /> */}
    <p className="flex-1 truncate text-left">{label}</p>
    <p className="shrink-0">{durationLabel}</p>
  </div>
);

export type GanttSidebarGroupProps = {
  children: ReactNode;
  name: string;
  className?: string;
};

/** A group's name in the sidebar, one row high: what {@link GanttSidebarGroup} draws above its rows. */
export const GanttSidebarGroupHeader: FC<{ name: string; className?: string }> = ({ name, className }) => (
  <p
    className={cn(
      "gantt-group-divider-bottom w-full truncate p-2.5 text-left font-medium text-muted-foreground text-xs",
      className
    )}
    style={{ height: "var(--gantt-row-height)" }}
  >
    {name}
  </p>
);

export const GanttSidebarGroup: FC<GanttSidebarGroupProps> = ({
  children,
  name,
  className,
}) => (
  <div className={className}>
    <GanttSidebarGroupHeader name={name} />
    <div>{children}</div>
  </div>
);

export type GanttSidebarProps = {
  children: ReactNode;
  className?: string;
  label?: string;
  /** The duration column's heading; "Duration" when absent. */
  durationLabel?: string;
};

export const GanttSidebar: FC<GanttSidebarProps> = ({
  children,
  className,
  label,
  durationLabel,
}) => (
  <div
    className={cn(
      "sticky left-0 z-30 h-max min-h-full overflow-clip border-border/50 border-r bg-background/90 backdrop-blur-md",
      className
    )}
    data-roadmap-ui="gantt-sidebar"
  >
    <GanttSidebarHeader label={label} durationLabel={durationLabel} />
    <div className="space-y-4">{children}</div>
  </div>
);

export type GanttAddFeatureHelperProps = {
  top: number;
  className?: string;
};

export const GanttAddFeatureHelper: FC<GanttAddFeatureHelperProps> = ({
  top,
  className,
}) => {
  const [scrollX] = useGanttScrollX();
  const gantt = useContext(GanttContext);
  const [mousePosition, mouseRef] = useMouse<HTMLDivElement>();

  const handleClick = () => {
    const ganttRect = gantt.ref?.current?.getBoundingClientRect();
    const x =
      mousePosition.x - (ganttRect?.left ?? 0) + scrollX - gantt.sidebarWidth;
    const currentDate = getDateByMousePosition(gantt, x);

    gantt.onAddItem?.(currentDate);
  };

  return (
    <div
      className={cn("absolute top-0 w-full px-0.5", className)}
      ref={mouseRef}
      style={{
        marginTop: -gantt.rowHeight / 2,
        transform: `translateY(${top}px)`,
      }}
    >
      <button
        className="flex h-full w-full items-center justify-center rounded-md border border-dashed p-2"
        onClick={handleClick}
        type="button"
      >
        <PlusIcon
          className="pointer-events-none select-none text-muted-foreground"
          size={16}
        />
      </button>
    </div>
  );
};

export type GanttColumnProps = {
  index: number;
  isColumnSecondary?: (item: number) => boolean;
};

export const GanttColumn: FC<GanttColumnProps> = ({
  index,
  isColumnSecondary,
}) => {
  const gantt = useContext(GanttContext);
  const [dragging] = useGanttDragging();
  const [hovering, setHovering] = useState(false);
  const [pointerY, setPointerY] = useState(0);
  const top = useThrottle(pointerY, 10);

  const handleMouseEnter = () => setHovering(true);
  const handleMouseLeave = () => setHovering(false);
  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    setPointerY(event.nativeEvent.offsetY);
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: "This is a clickable column"
    // biome-ignore lint/nursery/noNoninteractiveElementInteractions: "This is a clickable column"
    <div
      className={cn(
        "group relative h-full overflow-hidden",
        isColumnSecondary?.(index) ? "bg-secondary" : ""
      )}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onMouseMove={handleMouseMove}
    >
      {!dragging && hovering && gantt.onAddItem ? (
        <GanttAddFeatureHelper top={top} />
      ) : null}
    </div>
  );
};

export type GanttColumnsProps = {
  columns: number;
  isColumnSecondary?: (item: number) => boolean;
};

export const GanttColumns: FC<GanttColumnsProps> = ({
  columns,
  isColumnSecondary,
}) => {
  const id = useId();

  return (
    <div
      // flex-1: the columns fill their month's height (a flex column), down to the chart's bottom.
      className="divide grid h-full w-full flex-1 divide-x divide-border/50"
      style={{
        gridTemplateColumns: `repeat(${columns}, var(--gantt-column-width))`,
      }}
    >
      {Array.from({ length: columns }).map((_, index) => (
        <GanttColumn
          index={index}
          isColumnSecondary={isColumnSecondary}
          key={`${id}-${index}`}
        />
      ))}
    </div>
  );
};

export type GanttCreateMarkerTriggerProps = {
  onCreateMarker: (date: Date) => void;
  className?: string;
};

export const GanttCreateMarkerTrigger: FC<GanttCreateMarkerTriggerProps> = ({
  onCreateMarker,
  className,
}) => {
  const gantt = useContext(GanttContext);
  const [pointerX, setPointerX] = useState(0);
  const x = useThrottle(pointerX, 10);

  const date = getDateByMousePosition(gantt, x);

  const handleClick = () => onCreateMarker(date);
  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    setPointerX(event.nativeEvent.offsetX);
  };

  return (
    <div
      className={cn(
        "group pointer-events-none absolute top-0 left-0 h-full w-full select-none overflow-visible",
        className
      )}
      onMouseMove={handleMouseMove}
    >
      <div
        className="-ml-2 pointer-events-auto sticky top-6 z-20 flex w-4 flex-col items-center justify-center gap-1 overflow-visible opacity-0 group-hover:opacity-100"
        style={{ transform: `translateX(${x}px)` }}
      >
        <button
          className="z-50 inline-flex h-4 w-4 items-center justify-center rounded-full bg-card"
          onClick={handleClick}
          type="button"
        >
          <PlusIcon className="text-muted-foreground" size={12} />
        </button>
        <div className="whitespace-nowrap rounded-full border border-border/50 bg-background/90 px-2 py-1 text-foreground text-xs backdrop-blur-lg">
          {formatDate(date, "MMM dd, yyyy")}
        </div>
      </div>
    </div>
  );
};

export type GanttFeatureDragHelperProps = {
  featureId: GanttFeature["id"];
  direction: "left" | "right";
  date: Date | null;
  /** The handle's accessible name. */
  label: string;
};

export const GanttFeatureDragHelper: FC<GanttFeatureDragHelperProps> = ({
  direction,
  featureId,
  date,
  label,
}) => {
  const gantt = useContext(GanttContext);
  const [, setDragging] = useGanttDragging();
  const { attributes, listeners, setNodeRef } = useDraggable({
    id: `feature-drag-helper-${featureId}`,
  });

  const isPressed = Boolean(attributes["aria-pressed"]);

  useEffect(() => setDragging(isPressed), [isPressed, setDragging]);

  return (
    <div
      className={cn(
        "group -translate-y-1/2 !cursor-col-resize absolute top-1/2 z-[3] h-full w-6 rounded-md outline-none",
        direction === "left" ? "-left-2.5" : "-right-2.5"
      )}
      ref={setNodeRef}
      {...attributes}
      aria-label={label}
      {...listeners}
    >
      <div
        className={cn(
          "-translate-y-1/2 absolute top-1/2 h-[80%] w-1 rounded-sm bg-muted-foreground opacity-0 transition-all",
          direction === "left" ? "left-2.5" : "right-2.5",
          direction === "left" ? "group-hover:left-0" : "group-hover:right-0",
          isPressed && (direction === "left" ? "left-0" : "right-0"),
          "group-hover:opacity-100",
          isPressed && "opacity-100"
        )}
      />
      {date && (
        <div
          className={cn(
            "-translate-x-1/2 absolute top-10 hidden whitespace-nowrap rounded-lg border border-border/50 bg-background/90 px-2 py-1 text-foreground text-xs backdrop-blur-lg group-hover:block",
            isPressed && "block"
          )}
        >
          {format(date, "MMM dd, yyyy", { locale: gantt.locale })}
        </div>
      )}
    </div>
  );
};

export type GanttFeatureItemCardProps = Pick<GanttFeature, "id" | "status"> & {
  children?: ReactNode;
  /** The bar's accessible name, as a draggable control. */
  label?: string;
  /** A click on the bar (not a drag's end), or Enter or Space on it. */
  onOpen?: (id: string) => void;
};

export const GanttFeatureItemCard: FC<GanttFeatureItemCardProps> = ({
  id,
  status,
  children,
  label,
  onOpen,
}) => {
  const [, setDragging] = useGanttDragging();
  const { attributes, listeners, setNodeRef } = useDraggable({ id });
  const isPressed = Boolean(attributes["aria-pressed"]);
  // A drag ends with a click on the bar, which dnd-kit swallows: the click
  // that follows a drag, within a moment, doesn't open the bar either.
  const dragged = useRef(false);

  useEffect(() => {
    setDragging(isPressed);
    if (isPressed) {
      dragged.current = true;
      return;
    }
    if (!dragged.current) return;
    const timer = setTimeout(() => {
      dragged.current = false;
    }, 100);
    return () => clearTimeout(timer);
  }, [isPressed, setDragging]);

  return (
    <Card
      className="h-full w-full rounded-md border-0 bg-transparent p-0 text-xs shadow-sm ring-0"
      style={{
        backgroundColor: status.color,
        color: status.textColor,
      }}
    >
      <div
        className={cn(
          "flex h-full w-full items-center px-2 text-left",
          isPressed && "cursor-grabbing"
        )}
        {...attributes}
        aria-label={label}
        {...listeners}
        onClick={
          onOpen
            ? () => {
                if (!dragged.current) onOpen(id);
              }
            : undefined
        }
        onKeyDown={
          onOpen
            ? (event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onOpen(id);
                }
              }
            : undefined
        }
        ref={setNodeRef}
      >
        {children}
      </div>
    </Card>
  );
};

export type GanttFeatureItemProps = GanttFeature & {
  onMove?: (id: string, startDate: Date, endDate: Date | null) => void;
  onOpen?: (id: string) => void;
  children?: ReactNode;
  className?: string;
};

export const GanttFeatureItem: FC<GanttFeatureItemProps> = ({
  onMove,
  onOpen,
  children,
  className,
  ...feature
}) => {
  const [scrollX] = useGanttScrollX();
  const gantt = useContext(GanttContext);
  const timelineStartDate = useMemo(
    () => getTimelineStartDate(gantt.timelineData, gantt.range),
    [gantt.timelineData, gantt.range]
  );
  const [startAt, setStartAt] = useState<Date>(feature.startAt);
  const [endAt, setEndAt] = useState<Date | null>(feature.endAt);

  // Memoize expensive calculations
  const width = useMemo(
    () => getWidth(startAt, endAt, gantt),
    [startAt, endAt, gantt]
  );
  const offset = useMemo(
    () => getOffset(startAt, timelineStartDate, gantt),
    [startAt, timelineStartDate, gantt]
  );

  const addRange = useMemo(() => getAddRange(gantt.range), [gantt.range]);
  const [mousePosition] = useMouse<HTMLDivElement>();

  const [previousMouseX, setPreviousMouseX] = useState(0);
  const [previousStartAt, setPreviousStartAt] = useState(startAt);
  const [previousEndAt, setPreviousEndAt] = useState(endAt);

  const mouseSensor = useSensor(MouseSensor, {
    activationConstraint: {
      distance: 10,
    },
  });

  const handleItemDragStart = useCallback(() => {
    setPreviousMouseX(mousePosition.x);
    setPreviousStartAt(startAt);
    setPreviousEndAt(endAt);
  }, [mousePosition.x, startAt, endAt]);

  const handleItemDragMove = useCallback(() => {
    const currentDate = getDateByMousePosition(gantt, mousePosition.x);
    const originalDate = getDateByMousePosition(gantt, previousMouseX);
    const delta =
      gantt.range === "daily"
        ? getDifferenceIn(gantt.range)(currentDate, originalDate)
        : getInnerDifferenceIn(gantt.range)(currentDate, originalDate);
    const newStartDate = addDays(previousStartAt, delta);
    const newEndDate = previousEndAt ? addDays(previousEndAt, delta) : null;

    setStartAt(newStartDate);
    setEndAt(newEndDate);
  }, [gantt, mousePosition.x, previousMouseX, previousStartAt, previousEndAt]);

  const onDragEnd = useCallback(
    () => onMove?.(feature.id, startAt, endAt),
    [onMove, feature.id, startAt, endAt]
  );

  const handleLeftDragMove = useCallback(() => {
    const ganttRect = gantt.ref?.current?.getBoundingClientRect();
    const x =
      mousePosition.x - (ganttRect?.left ?? 0) + scrollX - gantt.sidebarWidth;
    const newStartAt = getDateByMousePosition(gantt, x);

    setStartAt(newStartAt);
  }, [gantt, mousePosition.x, scrollX]);

  const handleRightDragMove = useCallback(() => {
    const ganttRect = gantt.ref?.current?.getBoundingClientRect();
    const x =
      mousePosition.x - (ganttRect?.left ?? 0) + scrollX - gantt.sidebarWidth;
    const newEndAt = getDateByMousePosition(gantt, x);

    setEndAt(newEndAt);
  }, [gantt, mousePosition.x, scrollX]);

  return (
    <div
      className={cn("relative flex w-max min-w-full py-0.5", className)}
      style={{ height: "var(--gantt-row-height)" }}
    >
      <div
        className="pointer-events-auto absolute top-0.5"
        style={{
          height: "calc(var(--gantt-row-height) - 4px)",
          width: Math.round(width),
          left: Math.round(offset),
        }}
      >
        {onMove && (
          <DndContext
            autoScroll={false}
            modifiers={[restrictToHorizontalAxis]}
            onDragEnd={onDragEnd}
            onDragMove={handleLeftDragMove}
            sensors={[mouseSensor]}
          >
            <GanttFeatureDragHelper
              date={startAt}
              direction="left"
              featureId={feature.id}
              label={`${(gantt.labels ?? DEFAULT_LABELS).start} ${feature.name}`}
            />
          </DndContext>
        )}
        <DndContext
          autoScroll={false}
          modifiers={[restrictToHorizontalAxis]}
          onDragEnd={onDragEnd}
          onDragMove={handleItemDragMove}
          onDragStart={handleItemDragStart}
          sensors={[mouseSensor]}
        >
          <GanttFeatureItemCard id={feature.id} status={feature.status} label={`${(gantt.labels ?? DEFAULT_LABELS).move} ${feature.name}`} onOpen={onOpen}>
            {children ?? (
              <p className="flex-1 truncate text-xs">{feature.name}</p>
            )}
          </GanttFeatureItemCard>
        </DndContext>
        {onMove && (
          <DndContext
            autoScroll={false}
            modifiers={[restrictToHorizontalAxis]}
            onDragEnd={onDragEnd}
            onDragMove={handleRightDragMove}
            sensors={[mouseSensor]}
          >
            <GanttFeatureDragHelper
              date={endAt ?? addRange(startAt, 2)}
              direction="right"
              featureId={feature.id}
              label={`${(gantt.labels ?? DEFAULT_LABELS).end} ${feature.name}`}
            />
          </DndContext>
        )}
      </div>
    </div>
  );
};

export type GanttFeatureListGroupProps = {
  children: ReactNode;
  className?: string;
};

/** A group's row on the timeline, empty, facing its name in the sidebar: what {@link GanttFeatureListGroup} draws above its rows. */
export const GanttFeatureListGroupHeader: FC<{ className?: string }> = ({ className }) => (
  <div
    aria-hidden
    className={cn("gantt-group-divider-bottom", className)}
    style={{ height: "var(--gantt-row-height)" }}
  />
);

export const GanttFeatureListGroup: FC<GanttFeatureListGroupProps> = ({
  children,
  className,
}) => (
  <div className={className}>
    <GanttFeatureListGroupHeader />
    {children}
  </div>
);

export type GanttFeatureRowProps = {
  features: GanttFeature[];
  onMove?: (id: string, startAt: Date, endAt: Date | null) => void;
  /** A bar clicked or Enter pressed on it. */
  onOpen?: (id: string) => void;
  children?: (feature: GanttFeature) => ReactNode;
  /** Draw a subtle line above this sequence row. */
  showTopDivider?: boolean;
  /**
   * The part of the row in view, in pixels from its top (what {@link GanttVirtualRows} passes):
   * only the bars of the sub-rows it crosses are drawn. Every bar when absent.
   */
  visible?: GanttRowView;
  className?: string;
};

export const GanttFeatureRow: FC<GanttFeatureRowProps> = ({
  features,
  onMove,
  onOpen,
  children,
  showTopDivider = false,
  visible,
  className,
}) => {
  const gantt = useContext(GanttContext);
  const [scrollX] = useGanttScrollX();
  const [dragging] = useGanttDragging();

  // The sub-row of each feature: overlapping features stack. Computed when the
  // features change only, not on every scroll frame.
  const { placed, maxSubRows } = useMemo(() => {
    const sortedFeatures = [...features].sort(
      (a, b) => a.startAt.getTime() - b.startAt.getTime()
    );
    const featureWithPositions: (GanttFeature & { subRow: number })[] = [];
    const subRowEndTimes: Date[] = []; // Track when each sub-row becomes free
    for (const feature of sortedFeatures) {
      let subRow = 0;
      // Find the first sub-row that's free (doesn't overlap)
      while (
        subRow < subRowEndTimes.length &&
        subRowEndTimes[subRow]! > feature.startAt
      ) {
        subRow++;
      }
      if (subRow === subRowEndTimes.length) {
        subRowEndTimes.push(feature.endAt);
      } else {
        subRowEndTimes[subRow] = feature.endAt;
      }
      featureWithPositions.push({ ...feature, subRow });
    }
    return {
      placed: featureWithPositions,
      maxSubRows: computeSequenceSubRowCount(sortedFeatures),
    };
  }, [features]);

  // Each feature's left and right edges on the timeline, when the scale changes.
  const { range, zoom, columnWidth, timelineData } = gantt;
  const edges = useMemo(() => {
    const context = { ...gantt, range, zoom, columnWidth, timelineData };
    const timelineStartDate = getTimelineStartDate(timelineData, range);
    return placed.map((feature) => {
      const left = getOffset(feature.startAt, timelineStartDate, context);
      return { left, right: left + getWidth(feature.startAt, feature.endAt, context) };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the scale's fields matter
  }, [placed, range, zoom, columnWidth, timelineData]);

  // The part of the timeline in view, and a margin on each side; frozen while a
  // bar is dragged, so the bar being dragged stays mounted. The scroll position
  // is read from the chart (the atom only triggers the render: it is throttled).
  // Without a laid-out chart (a width of 0: hidden, or a test without layout),
  // every bar is drawn.
  const element = gantt.ref?.current;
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

  const subRowHeight = 36; // Base row height — keep in sync with --gantt-row-height

  return (
    <div
      className={cn(
        "relative w-full",
        showTopDivider && "gantt-sequence-divider-top",
        className
      )}
      style={{
        height: `${maxSubRows * subRowHeight}px`,
        minHeight: "var(--gantt-row-height)",
      }}
    >
      {placed.map((feature, index) => {
        const inViewVertically =
          !visible ||
          ((feature.subRow + 1) * subRowHeight > visible.top &&
            feature.subRow * subRowHeight < visible.bottom);
        const edge = edges[index]!;
        const inViewHorizontally = !culls || (edge.right >= from && edge.left <= to);
        if (!inViewVertically || !inViewHorizontally) return null;
        return (
          <div
            className="absolute w-full"
            key={feature.id}
            style={{
              top: `${feature.subRow * subRowHeight}px`,
              height: `${subRowHeight}px`,
            }}
          >
            <GanttFeatureItem {...feature} onMove={onMove} onOpen={onOpen}>
              {children ? (
                children(feature)
              ) : (
                <p className="flex-1 truncate text-xs">{feature.name}</p>
              )}
            </GanttFeatureItem>
          </div>
        );
      })}
    </div>
  );
};

export type GanttFeatureListProps = {
  className?: string;
  children: ReactNode;
};

export const GanttFeatureList: FC<GanttFeatureListProps> = ({
  className,
  children,
}) => (
  <div
    className={cn("absolute inset-x-0 top-0 h-full w-full space-y-4", className)}
    style={{ marginTop: "var(--gantt-header-height)" }}
  >
    {children}
  </div>
);

/** The part of a row in view, in pixels from the row's top (its gap excluded). */
export type GanttRowView = { top: number; bottom: number };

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
    const element = gantt.ref?.current;
    // While a bar is dragged, the view stays as the drag started: its rows stay mounted.
    if (!element || dragging) {
      return;
    }
    let frame = 0;
    const read = () => {
      frame = 0;
      // Rows start under the sticky header, which covers the top of the view.
      setView((previous) => {
        const next = { top: element.scrollTop, height: Math.max(0, element.clientHeight - gantt.headerHeight) };
        return previous.top === next.top && previous.height === next.height ? previous : next;
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    read();
    element.addEventListener("scroll", schedule, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    observer?.observe(element);
    return () => {
      element.removeEventListener("scroll", schedule);
      observer?.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [gantt.ref, gantt.headerHeight, dragging]);

  const top = view.top - OVERSCAN_PX;
  const bottom = view.top + view.height + OVERSCAN_PX;
  const { start, end, before, after } = visibleRows(rows, gantt.rowHeight, top, bottom, offsets);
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

export const GanttMarker: FC<
  GanttMarkerProps & {
    onRemove?: (id: string) => void;
    className?: string;
  }
> = memo(({ label, date, id, onRemove, className }) => {
  const gantt = useContext(GanttContext);
  const timelineStartDate = useMemo(
    () => getTimelineStartDate(gantt.timelineData, gantt.range),
    [gantt.timelineData, gantt.range]
  );

  const offset = useMemo(
    () => getOffset(date, timelineStartDate, gantt),
    [date, timelineStartDate, gantt]
  );

  const handleRemove = useCallback(() => onRemove?.(id), [onRemove, id]);

  return (
    <div
      className="pointer-events-none absolute top-0 left-0 z-20 flex h-full select-none flex-col items-center justify-center overflow-visible"
      style={{
        width: 0,
        transform: `translateX(${Math.round(offset)}px)`,
      }}
    >
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div
            className={cn(
              "group pointer-events-auto sticky top-0 flex select-auto flex-col flex-nowrap items-center justify-center whitespace-nowrap rounded-b-md bg-card px-2 py-1 text-foreground text-xs",
              className
            )}
          >
            {label}
            <span className="max-h-[0] overflow-hidden opacity-80 transition-all group-hover:max-h-[2rem]">
              {formatDate(date, "MMM dd, yyyy")}
            </span>
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent>
          {onRemove ? (
            <ContextMenuItem
              className="flex items-center gap-2 text-destructive"
              onClick={handleRemove}
            >
              <TrashIcon size={16} />
              Remove marker
            </ContextMenuItem>
          ) : null}
        </ContextMenuContent>
      </ContextMenu>
      <div className={cn("h-full w-px bg-card", className)} />
    </div>
  );
});

GanttMarker.displayName = "GanttMarker";

export type GanttProviderProps = {
  range?: Range;
  locale?: Locale;
  labels?: GanttLabels;
  zoom?: number;
  onAddItem?: (date: Date) => void;
  children: ReactNode;
  className?: string;
};

export const GanttProvider: FC<GanttProviderProps> = ({
  zoom = 100,
  range = "monthly",
  locale,
  labels,
  onAddItem,
  children,
  className,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [timelineData, setTimelineData] = useState<TimelineData>(
    createInitialTimelineData(new Date())
  );
  const [, setScrollX] = useGanttScrollX();
  const [sidebarWidth, setSidebarWidth] = useState(0);

  const headerHeight = 60;
  const rowHeight = 36;
  let columnWidth = 50;

  if (range === "monthly") {
    columnWidth = 150;
  } else if (range === "weekly") {
    columnWidth = 100;
  } else if (range === "quarterly") {
    columnWidth = 100;
  }

  // Memoize CSS variables to prevent unnecessary re-renders
  const cssVariables = useMemo(
    () =>
      ({
        "--gantt-zoom": `${zoom}`,
        "--gantt-column-width": `${(zoom / 100) * columnWidth}px`,
        "--gantt-header-height": `${headerHeight}px`,
        "--gantt-row-height": `${rowHeight}px`,
        "--gantt-sidebar-width": `${sidebarWidth}px`,
      }) as CSSProperties,
    [zoom, columnWidth, sidebarWidth]
  );

  // Opens on today, a quarter of the timeline's view from its left (upstream
  // opened mid-way through the three years, months away from the work). The
  // view's width is the one it settles at: until the person scrolls, a change
  // of the chart's size (the page still laying out around the widget) puts
  // today back in place, so the same page always opens on the same pixels.
  useEffect(() => {
    const element = scrollRef.current;
    if (!element) {
      return;
    }
    const today = getOffset(new Date(), getTimelineStartDate(timelineData, range), {
      zoom,
      range,
      columnWidth,
      sidebarWidth,
      headerHeight,
      rowHeight,
      onAddItem,
      placeholderLength: 2,
      timelineData,
      ref: scrollRef,
    });
    let placed = -1;
    const place = () => {
      // The sticky sidebar takes part of the view: today goes a quarter into
      // what is left. A whole pixel, as the browser keeps it.
      placed = Math.max(0, Math.round(today - (element.clientWidth - sidebarWidth) / 4));
      element.scrollLeft = placed;
      setScrollX(element.scrollLeft);
    };
    place();
    // Moved from there (by the person, or clamped at an end), the view stays.
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            if (element.scrollLeft === placed) {
              place();
            }
          });
    observer?.observe(element);
    return () => observer?.disconnect();
    // On mount, and again once the sidebar is measured (an effect below, right
    // after mount); a later zoom or a scroll by the person keeps their place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setScrollX, sidebarWidth]);

  // Update sidebar width when DOM is ready
  useEffect(() => {
    const updateSidebarWidth = () => {
      const sidebarElement = scrollRef.current?.querySelector(
        '[data-roadmap-ui="gantt-sidebar"]'
      );
      const newWidth = sidebarElement ? 300 : 0;
      setSidebarWidth(newWidth);
    };

    // Update immediately
    updateSidebarWidth();

    // Also update on resize or when children change
    const observer = new MutationObserver(updateSidebarWidth);
    if (scrollRef.current) {
      observer.observe(scrollRef.current, {
        childList: true,
        subtree: true,
      });
    }

    return () => {
      observer.disconnect();
    };
  }, []);

  const timelineDataRef = useRef(timelineData);

  useEffect(() => {
    timelineDataRef.current = timelineData;
  }, [timelineData]);

  useEffect(() => {
    const scrollElement = scrollRef.current;
    if (!scrollElement) {
      return;
    }

    const onScroll = throttle(() => {
      const element = scrollRef.current;
      if (!element) {
        return;
      }

      const { scrollLeft, scrollWidth, clientWidth } = element;
      setScrollX(scrollLeft);

      const currentTimelineData = timelineDataRef.current;

      if (scrollLeft === 0) {
        const firstYear = currentTimelineData[0]?.year;

        if (!firstYear) {
          return;
        }

        const newTimelineData: TimelineData = [...currentTimelineData];
        newTimelineData.unshift({
          year: firstYear - 1,
          quarters: new Array(4).fill(null).map((_, quarterIndex) => ({
            months: new Array(3).fill(null).map((_, monthIndex) => {
              const month = quarterIndex * 3 + monthIndex;
              return {
                days: getDaysInMonth(new Date(firstYear, month, 1)),
              };
            }),
          })),
        });

        setTimelineData(newTimelineData);

        element.scrollLeft = element.clientWidth;
        setScrollX(element.scrollLeft);
      } else if (scrollLeft + clientWidth >= scrollWidth) {
        const lastYear = currentTimelineData.at(-1)?.year;

        if (!lastYear) {
          return;
        }

        const newTimelineData: TimelineData = [...currentTimelineData];
        newTimelineData.push({
          year: lastYear + 1,
          quarters: new Array(4).fill(null).map((_, quarterIndex) => ({
            months: new Array(3).fill(null).map((_, monthIndex) => {
              const month = quarterIndex * 3 + monthIndex;
              return {
                days: getDaysInMonth(new Date(lastYear, month, 1)),
              };
            }),
          })),
        });

        setTimelineData(newTimelineData);

        element.scrollLeft = element.scrollWidth - element.clientWidth;
        setScrollX(element.scrollLeft);
      }
    }, 100);

    scrollElement.addEventListener("scroll", onScroll);

    return () => {
      onScroll.cancel();
      scrollElement.removeEventListener("scroll", onScroll);
    };
  }, [setScrollX]);

  const scrollToFeature = useCallback(
    (feature: GanttFeature) => {
      const scrollElement = scrollRef.current;
      if (!scrollElement) {
        return;
      }

      // Calculate timeline start date from timelineData
      const timelineStartDate = getTimelineStartDate(timelineData, range);

      // Calculate the horizontal offset for the feature's start date
      const offset = getOffset(feature.startAt, timelineStartDate, {
        zoom,
        range,
        columnWidth,
        sidebarWidth,
        headerHeight,
        rowHeight,
        onAddItem,
        placeholderLength: 2,
        timelineData,
        ref: scrollRef,
      });

      // Scroll to align the feature's start with the right side of the sidebar
      const targetScrollLeft = Math.max(0, offset);

      scrollElement.scrollTo({
        left: targetScrollLeft,
        behavior: "smooth",
      });
    },
    [timelineData, zoom, range, columnWidth, sidebarWidth, onAddItem]
  );

  return (
    <GanttContext.Provider
      value={{
        zoom,
        range,
        headerHeight,
        columnWidth,
        sidebarWidth,
        rowHeight,
        onAddItem,
        timelineData,
        placeholderLength: 2,
        ref: scrollRef,
        scrollToFeature,
        locale,
        labels,
      }}
    >
      <div
        className={cn(
          "gantt relative isolate grid h-full w-full flex-none select-none overflow-auto rounded-sm bg-secondary",
          range,
          className
        )}
        ref={scrollRef}
        style={{
          ...cssVariables,
          gridTemplateColumns: "var(--gantt-sidebar-width) 1fr",
          // The row is at least as tall as the chart's content, and stretches to
          // the view when shorter. With an implicit `auto` row, Firefox stops it
          // at the view's height: the timeline below stayed blank and grey.
          gridTemplateRows: "minmax(max-content, auto)",
        }}
      >
        {children}
      </div>
    </GanttContext.Provider>
  );
};

export type GanttTimelineProps = {
  children: ReactNode;
  className?: string;
};

export const GanttTimeline: FC<GanttTimelineProps> = ({
  children,
  className,
}) => (
  <div
    className={cn(
      // Its height comes from the grid's row (stretched), not from a percentage:
      // a percentage left stale (Firefox, after a zoom made the chart overflow)
      // cut the timeline at the height it first had, bars and grid lines with it.
      "relative flex w-max flex-none self-stretch overflow-clip",
      className
    )}
  >
    {children}
  </div>
);

export type GanttTodayProps = {
  className?: string;
};

export const GanttToday: FC<GanttTodayProps> = ({ className }) => {
  const label = "Today";
  const date = useMemo(() => new Date(), []);
  const gantt = useContext(GanttContext);
  const timelineStartDate = useMemo(
    () => getTimelineStartDate(gantt.timelineData, gantt.range),
    [gantt.timelineData, gantt.range]
  );

  const offset = useMemo(
    () => getOffset(date, timelineStartDate, gantt),
    [date, timelineStartDate, gantt]
  );

  return (
    <div
      className="pointer-events-none absolute top-0 left-0 z-20 flex h-full select-none flex-col items-center justify-center overflow-visible"
      style={{
        width: 0,
        transform: `translateX(${Math.round(offset)}px)`,
      }}
    >
      <div
        className={cn(
          "group pointer-events-auto sticky top-0 flex select-auto flex-col flex-nowrap items-center justify-center whitespace-nowrap rounded-b-md bg-card px-2 py-1 text-foreground text-xs",
          className
        )}
      >
        {label}
        <span className="max-h-[0] overflow-hidden opacity-80 transition-all group-hover:max-h-[2rem]">
          {formatDate(date, "MMM dd, yyyy")}
        </span>
      </div>
      <div className={cn("h-full w-px bg-card", className)} />
    </div>
  );
};
