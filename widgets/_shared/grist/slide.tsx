/**
 * A widget's picture for a slide: the widget gives what it shows, drawn for a
 * slide and never more than one holds (`SlideMore` says what is left out); the
 * button gives the 16:9 page (a title, a line under it, the content, the day),
 * drawn out of sight at a fixed size, then saved as a PNG and copied where the
 * browser lets it. No library: the page is copied with its computed styles and
 * its fonts into an SVG, which a canvas draws.
 */
import { useEffect, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"

import { useMessages, useWidgetLanguage } from "grist-widget-sdk"

import { Button } from "@shared/ui/button"

import { slideMessages } from "./slide-messages"

/** A slide's size in CSS pixels, and how many image pixels each makes: computed sizes, not styles. */
const SLIDE = { width: 1280, height: 720 }
const SHARP = 2.5

type SlideButtonProps = {
  title: string
  /** Beside the title: what the slide holds (a count, a period); a function is asked at the click, as the content is. */
  about?: ReactNode | (() => ReactNode)
  /** What the content takes to be drawn for good (an animation), in milliseconds. */
  settle?: number
  /** The content, asked for at the click: as the widget is then. */
  children: () => ReactNode
}

export function SlideButton({ title, about, settle = 150, children }: SlideButtonProps) {
  const t = useMessages(slideMessages)
  const locale = useWidgetLanguage()
  const [content, setContent] = useState<{ drawn: ReactNode; about: ReactNode; day: Date } | null>(null)
  const [failed, setFailed] = useState(false)
  const page = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!content) return
    const timer = setTimeout(() => {
      void save(page.current!, title)
        .catch(() => setFailed(true))
        .finally(() => setContent(null))
    }, settle)
    return () => clearTimeout(timer)
  }, [content, title, settle])
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        title={t("imageHint")}
        disabled={content !== null}
        onClick={() => {
          setFailed(false)
          setContent({ drawn: children(), about: typeof about === "function" ? about() : about, day: new Date() })
        }}
      >
        {t("image")}
      </Button>
      {failed ? (
        <span role="alert" className="text-xs text-destructive">
          {t("failed")}
        </span>
      ) : null}
      {content
        ? createPortal(
            <div aria-hidden className="pointer-events-none fixed top-0 left-0 -z-10 opacity-0">
              <div ref={page} data-slide="" style={SLIDE} className="flex flex-col gap-5 overflow-hidden bg-background p-12 text-foreground">
                <div className="flex items-baseline gap-4">
                  <h1 className="text-3xl font-semibold">{title}</h1>
                  <p className="text-base text-muted-foreground">{content.about}</p>
                </div>
                <div className="flex min-h-0 flex-1 flex-col text-base">{content.drawn}</div>
                <p className="text-sm text-muted-foreground">{content.day.toLocaleDateString(locale, { dateStyle: "long" })}</p>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}

/** What a slide leaves out, in its words: "+ 12 more". */
export function SlideMore({ n, className }: { n: number; className?: string }) {
  const t = useMessages(slideMessages)
  return n > 0 ? <p className={className ?? "text-sm text-muted-foreground"}>{t("more", { n })}</p> : null
}

async function save(page: HTMLElement, title: string) {
  const png = await toPng(page)
  // The clipboard first: it needs the click to be recent. Refused, the file is still saved.
  await navigator.clipboard?.write?.([new ClipboardItem({ "image/png": png })]).catch(() => undefined)
  const url = URL.createObjectURL(png)
  const a = document.createElement("a")
  a.href = url
  a.download = `${title}.png`
  a.click()
  URL.revokeObjectURL(url)
}

async function toPng(page: HTMLElement): Promise<Blob> {
  const copy = page.cloneNode(true) as HTMLElement
  const [from, to] = [[page, ...page.querySelectorAll<HTMLElement>("*")], [copy, ...copy.querySelectorAll<HTMLElement>("*")]]
  from.forEach((el, i) => {
    const style = getComputedStyle(el)
    for (const name of style) to[i]!.style.setProperty(name, style.getPropertyValue(name))
  })
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SLIDE.width}" height="${SLIDE.height}"><foreignObject width="100%" height="100%"><style>${await fonts()}</style>${new XMLSerializer().serializeToString(copy)}</foreignObject></svg>`
  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await image.decode()
  const canvas = document.createElement("canvas")
  canvas.width = SLIDE.width * SHARP
  canvas.height = SLIDE.height * SHARP
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise((done, failed) => canvas.toBlob((blob) => (blob ? done(blob) : failed(new Error("no image"))), "image/png"))
}

const bare = (family: string) => family.replaceAll(/['"]/g, "")

/** The fonts the page has loaded, as `@font-face` rules that hold their files: an image can't fetch them. */
async function fonts(): Promise<string> {
  const loaded = new Set([...document.fonts].filter((f) => f.status === "loaded").map((f) => `${bare(f.family)}|${f.unicodeRange}`))
  const rules = [...document.styleSheets].flatMap((sheet) => {
    try {
      return [...sheet.cssRules].filter((rule): rule is CSSFontFaceRule => rule instanceof CSSFontFaceRule)
    } catch {
      // Another origin's sheet can't be read.
      return []
    }
  })
  const held = rules
    .filter((rule) => loaded.has(`${bare(rule.style.getPropertyValue("font-family"))}|${rule.style.getPropertyValue("unicode-range")}`))
    .map(async (rule) => {
      const src = /url\(["']?([^"')]+)["']?\)/.exec(rule.style.getPropertyValue("src"))?.[1]
      if (!src) return ""
      const file = await (await fetch(new URL(src, rule.parentStyleSheet?.href ?? location.href))).blob()
      const data = await new Promise<string>((done) => {
        const reader = new FileReader()
        reader.onload = () => done(String(reader.result))
        reader.readAsDataURL(file)
      })
      return rule.cssText.replace(/src:[^;]+;/, `src: url("${data}");`)
    })
  return (await Promise.all(held)).join("\n")
}
