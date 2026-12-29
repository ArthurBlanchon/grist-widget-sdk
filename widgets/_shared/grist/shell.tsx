/**
 * The page every widget draws in: `WidgetShell` is its frame (the whole
 * widget, in the theme's colours, its content one thing under another) and
 * `WidgetNote` what it says in place of its content (nothing to show yet, a
 * column to map) and `WidgetSkeleton` what it draws there while it is read.
 */
import type { ComponentProps, ReactNode } from "react"

import { useMessages } from "grist-widget-sdk"

import { messages } from "@shared/grist/messages"
import { cn } from "@shared/lib/utils"

/**
 * The widget's `<main>`: as tall as its frame in Grist, never taller (what
 * scrolls is inside it). What holds it is as tall, so that under the SDK's
 * alerts it takes the room they leave; where they leave too little, the page
 * scrolls. `bare`: no padding nor gap, for a widget that draws edge to edge (a
 * board, a chart, a map).
 */
export function WidgetShell({ bare = false, className, ...props }: ComponentProps<"main"> & { bare?: boolean }) {
  return <main className={cn("flex h-svh min-h-[min(12rem,100svh)] flex-col bg-background text-foreground [div:has(>&)]:h-svh", bare ? null : "gap-3 p-3", className)} {...props} />
}

/** A few words in the middle of the space left: alone in the shell, the middle of the widget. */
export function WidgetNote({ children, role }: { children: ReactNode; role?: "alert" }) {
  return <p role={role} className="m-auto max-w-sm text-center text-sm text-muted-foreground">{children}</p>
}

const SHAPES = {
  /** Lines one under another: a list, a timeline, a form. */
  rows: { box: "flex-col", parts: ["h-8 w-full", "h-8 w-11/12", "h-8 w-full", "h-8 w-4/5", "h-8 w-full", "h-8 w-2/3"] },
  /** Columns of cards. */
  board: { box: "", parts: ["h-full w-64 shrink-0", "h-3/5 w-64 shrink-0", "h-4/5 w-64 shrink-0", "h-2/5 w-64 shrink-0"] },
  /** Bars on a line. */
  chart: { box: "items-end", parts: ["h-2/5 flex-1", "h-4/5 flex-1", "h-3/5 flex-1", "h-full flex-1", "h-1/2 flex-1", "h-1/3 flex-1"] },
} as const

/**
 * In place of the content while Grist is read (the rows, then what the
 * widget needs of the table): the grey shapes of what comes, in the room it
 * will take, so that nothing is drawn twice nor moves when it does. Every
 * widget waits with it, never with words nor with a first draft of its
 * content. `bar`: the widget's own header is part of what comes.
 */
export function WidgetSkeleton({ shape = "rows", bar = false }: { shape?: keyof typeof SHAPES; bar?: boolean }) {
  const t = useMessages(messages)
  const { box, parts } = SHAPES[shape]
  return (
    <div role="status" aria-label={t("loading")} className="flex min-h-0 flex-1 animate-pulse flex-col motion-reduce:animate-none">
      {bar ? (
        <div className="flex shrink-0 items-center justify-between border-b px-3 py-2">
          <div className="h-7 w-32 rounded-md bg-muted" />
          <div className="h-7 w-48 rounded-md bg-muted" />
        </div>
      ) : null}
      <div className={cn("flex min-h-0 flex-1 gap-3 overflow-hidden p-3", box)}>
        {parts.map((part, i) => (
          <div key={i} className={cn("rounded-lg bg-muted", part)} />
        ))}
      </div>
    </div>
  )
}
