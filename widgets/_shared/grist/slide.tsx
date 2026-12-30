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
  /** The content, asked for at the click: as the widget is then. */
  children: () => ReactNode
}

/** A slide as it starts: the widget's content of the click, and what the person can change in the dialog. */
export type SlideStart = { drawn: ReactNode; made: Date; title: string; about: string }

export function SlideButton({ title, about, settle = 150, children }: SlideButtonProps) {
  const t = useMessages(slideMessages)
  const [start, setStart] = useState<SlideStart | null>(null)
  return (
    <>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={t("image")}
        title={t("imageHint")}
        onClick={() => setStart({ drawn: children(), made: new Date(), title, about: (typeof about === "function" ? about() : about) ?? "" })}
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
