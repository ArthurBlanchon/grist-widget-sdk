/**
 * A widget's picture for a slide: the widget gives what it shows, drawn for a
 * slide and never more than one holds (`SlideMore` says what is left out); the
 * camera button opens a dialog (slide-dialog.tsx) that shows the image as it
 * will be, with what can be changed on it first, then downloads it or copies
 * it. Loaded with the page: one saved in a document can't fetch a file later.
 */
import { useState, type ReactNode } from "react"

import { useMessages } from "grist-widget-sdk"
import { CameraIcon } from "lucide-react"

import { Button } from "@shared/ui/button"

import SlideDialog from "./slide-dialog"
import { slideMessages } from "./slide-messages"

type SlideButtonProps = {
  /** The slide's title, and the line beside it (a count, a period), until the person changes them; a function is asked at the click, as the content is. */
  title: string
  about?: string | (() => string)
  /** What the content takes to be drawn for good (an animation), in milliseconds. */
  settle?: number
  /** What the person can choose in the dialog, for this widget's slide: a switch each, or a list where it has `of`. */
  options?: readonly SlideOption[]
  /** The content, asked for at the click: as the widget is then. With `options`, a function of what they are set to. */
  children: () => ReactNode | ((chosen: SlideChosen) => ReactNode)
}

/** A choice of the widget's own in the dialog: on or off, or one of `of`. It starts on `first`. */
export type SlideOption = { id: string; label: string } & ({ first: boolean; of?: undefined } | { first: string; of: readonly { value: string; label: string }[] })
/** What each option is set to, by its id. */
export type SlideChosen = Readonly<Record<string, boolean | string>>

const NONE: readonly SlideOption[] = []

/** A slide as it starts: the widget's content of the click, and what the person can change in the dialog. */
export type SlideStart = { drawn: ReactNode | ((chosen: SlideChosen) => ReactNode); made: Date; title: string; about: string; options: readonly SlideOption[] }

export function SlideButton({ title, about, settle = 150, options = NONE, children }: SlideButtonProps) {
  const t = useMessages(slideMessages)
  const [start, setStart] = useState<SlideStart | null>(null)
  return (
    <>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={t("image")}
        title={t("imageHint")}
        onClick={() => setStart({ drawn: children(), made: new Date(), title, about: (typeof about === "function" ? about() : about) ?? "", options })}
      >
        <CameraIcon />
      </Button>
      {start ? <SlideDialog start={start} settle={settle} onClose={() => setStart(null)} /> : null}
    </>
  )
}

/** What a slide leaves out, in its words: "+ 12 more". */
export function SlideMore({ n, className }: { n: number; className?: string }) {
  const t = useMessages(slideMessages)
  return n > 0 ? <p className={className ?? "text-sm text-muted-foreground"}>{t("more", { n })}</p> : null
}

/** What the slide's colours say, under its content: each one once, in the order given. */
export function SlideLegend({ entries }: { entries: readonly { name: string; colour: string }[] }) {
  const once = [...new Map(entries.map((entry) => [entry.name, entry])).values()]
  return once.length ? (
    <ul data-slide-legend="" className="flex flex-wrap gap-x-5 gap-y-1 pt-2 text-sm">
      {once.map(({ name, colour }) => (
        <li key={name} className="flex items-center gap-1.5">
          <span className="size-2.5 shrink-0 rounded-xs" style={{ background: colour }} />
          {name}
        </li>
      ))}
    </ul>
  ) : null
}
