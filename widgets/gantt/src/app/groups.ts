import { gristCellText, type GristCell, type GristColumnInfo } from "grist-widget-sdk"

import type { GanttFeature } from "@shared/kibo-ui/gantt"
import { packSubRows } from "@shared/kibo-ui/gantt/row-layout"

import { barStyle, groupColor, type ChoiceStyle } from "./colors"

/** A task as the Gantt reads it from a row. */
export type Task = {
  id: number
  title: string
  start: Date
  end: Date
  group: Labeled
  sequence: Labeled
  status: string
}

/** A grouping value: a stable key, and what the person reads. */
export type Labeled = { key: string; label: string }

/** Tasks that share a row of the timeline, in the order they start. */
export type Sequence = { key: string; name: string; features: GanttFeature[] }
export type Group = { key: string; name: string; color: string; sequences: Sequence[] }

/** A Text, Choice or Ref cell as a grouping value, written as its column writes it: two rows of the same name that a reference points to are two groups. */
export function labeled(cell: GristCell | undefined, empty: string, column?: GristColumnInfo): Labeled {
  const label = cell ? gristCellText(cell, column).trim() : ""
  if (cell?.kind === "ref") return { key: `ref:${cell.value}`, label }
  return { key: label, label: label || empty }
}

/** The first day of the tasks, the last, and the day to open on: the nearest to today that a task covers, today when one is running. */
export function span(tasks: readonly Task[]) {
  const today = new Date().setHours(0, 0, 0, 0)
  const covered = tasks.map((task) => Math.max(task.start.getTime(), Math.min(task.end.getTime(), today)))
  return {
    from: new Date(Math.min(...tasks.map((task) => task.start.getTime()))),
    to: new Date(Math.max(...tasks.map((task) => task.end.getTime()))),
    opensOn: new Date(covered.reduce((near, day) => (Math.abs(day - today) < Math.abs(near - today) ? day : near))),
  }
}

/**
 * Tasks in groups, then sequences (a row of the timeline each), in the
 * order they first appear. Overlapping tasks of a sequence stack.
 */
export function buildGroups(
  tasks: readonly Task[],
  styles: { group: Map<string, ChoiceStyle>; status: Map<string, ChoiceStyle> },
): Group[] {
  const groups = new Map<string, { name: string; sequences: Map<string, Sequence> }>()
  for (const task of tasks) {
    const g = groups.get(task.group.key) ?? { name: task.group.label, sequences: new Map<string, Sequence>() }
    groups.set(task.group.key, g)
    const s = g.sequences.get(task.sequence.key) ?? { key: task.sequence.key, name: task.sequence.label, features: [] }
    g.sequences.set(task.sequence.key, s)
    s.features.push({
      id: String(task.id),
      name: task.title,
      startAt: task.start,
      endAt: task.end,
      status: { name: task.status, ...barStyle(styles.status.get(task.status)) },
    })
  }

  return [...groups].map(([key, g], i) => ({
    key,
    name: g.name,
    color: groupColor(styles.group.get(key), i),
    sequences: [...g.sequences.values()].map((s) => ({ ...s, features: s.features.sort((a, b) => a.startAt.getTime() - b.startAt.getTime()) })),
  }))
}

/** A row of the chart: a group's name, or a sequence. */
export type ChartRow = { key: string; units: number; gapBefore: boolean; group: Group } & ({ kind: "group" } | { kind: "sequence"; sequence: Sequence })

/** The groups as the chart's rows, in order: the same list for the sidebar and the timeline. Without `named`, their names are left out. */
export const chartRows = (groups: readonly Group[], named: boolean): ChartRow[] =>
  groups.flatMap((group, g) => [
    ...(named ? [{ kind: "group" as const, key: `group:${group.key}`, units: 1, gapBefore: g > 0, group }] : []),
    ...group.sequences.map((sequence) => ({
      kind: "sequence" as const,
      key: `sequence:${group.key}:${sequence.key}`,
      units: packSubRows(sequence.features).subRows,
      gapBefore: false,
      group,
      sequence,
    })),
  ])
