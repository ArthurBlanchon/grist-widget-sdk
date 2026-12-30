/**
 * The dialog of a slide's image (slide.tsx): the 16:9 page (a title, a line
 * beside it, the content, the day), drawn out of sight at a fixed size, its
 * image as it will be saved, and what can be changed on it first (the title,
 * the line beside it, the day); then the image is downloaded as a PNG, or
 * copied. No library: the page is copied with its computed styles and its
 * fonts into an SVG, which a canvas draws, and the dialog is the browser's
 * own (`<dialog>`): Base UI's would go in the file every catalog page loads.
 */
import { useEffect, useId, useRef, useState } from "react"
import { createPortal } from "react-dom"

import { useMessages, useWidgetLanguage } from "grist-widget-sdk"
import { XIcon } from "lucide-react"

import { Button } from "@shared/ui/button"
import { Input } from "@shared/ui/input"
import { NativeSelect, NativeSelectOption } from "@shared/ui/native-select"
import { Switch } from "@shared/ui/switch"

import type { SlideStart } from "./slide"
import { slideMessages } from "./slide-messages"

/** A slide's size in CSS pixels, and how many image pixels each makes: computed sizes, not styles. */
const SLIDE = { width: 1280, height: 720 }
const SHARP = 2.5
/** What a change in the dialog waits before the image is drawn again, in milliseconds: typing draws once. */
const TYPED = 300

export default function SlideDialog({ start, settle, onClose }: { start: SlideStart; settle: number; onClose: () => void }) {
  const t = useMessages(slideMessages)
  const locale = useWidgetLanguage()
  const id = useId()
  const [slide, setSlide] = useState({ title: start.title, about: start.about, day: true, chosen: Object.fromEntries(start.options.map((option) => [option.id, option.first])) })
  // The image of the slide as it is now: none while it is drawn again.
  const [image, setImage] = useState<{ png: Blob; url: string } | null>(null)
  const [said, setSaid] = useState<"failed" | "notCopied" | "copied" | null>(null)
  const page = useRef<HTMLDivElement>(null)
  const first = useRef(true)
  const box = useRef<HTMLDialogElement>(null)
  // Over the page, the focus kept in it, Escape closing it: the browser's own modal.
  useEffect(() => {
    const dialog = box.current!
    if (dialog.showModal) dialog.showModal()
    else dialog.setAttribute("open", "")
  }, [])

  useEffect(() => {
    let live = true
    let url: string | undefined
    const timer = setTimeout(
      () =>
        void toPng(page.current!).then(
          (png) => {
            if (!live) return
            url = URL.createObjectURL(png)
            setImage({ png, url })
          },
          () => live && setSaid("failed"),
        ),
      first.current ? settle : TYPED,
    )
    first.current = false
    return () => {
      live = false
      clearTimeout(timer)
      if (url) URL.revokeObjectURL(url)
    }
  }, [slide, settle])

  const change = (to: Partial<typeof slide>) => {
    setImage(null)
    setSaid(null)
    setSlide((now) => ({ ...now, ...to }))
  }
  const download = () => {
    const a = document.createElement("a")
    a.href = image!.url
    a.download = `${slide.title.trim() || start.title}.png`
    a.click()
  }
  const copy = () =>
    navigator.clipboard.write([new ClipboardItem({ "image/png": image!.png })]).then(
      () => setSaid("copied"),
      () => setSaid("notCopied"),
    )

  return (
    <>
      <dialog
        ref={box}
        aria-labelledby={`${id}-name`}
        aria-describedby={`${id}-hint`}
        onClose={onClose}
        // A press on what lies around it closes it.
        onClick={(e) => (e.target === e.currentTarget ? onClose() : undefined)}
        className="m-auto max-h-svh w-full max-w-[calc(100%-2rem)] overflow-y-auto rounded-xl bg-popover p-0 text-sm text-popover-foreground ring-1 ring-foreground/10 backdrop:bg-black/10 sm:max-w-2xl"
      >
        <div className="relative flex flex-col gap-4 p-4">
          <Button type="button" size="icon-sm" variant="ghost" className="absolute top-2 right-2" aria-label={t("close")} onClick={onClose}>
            <XIcon />
          </Button>
          <div className="flex flex-col gap-1 pr-8">
            <h2 id={`${id}-name`} className="text-base font-medium">
              {t("dialogTitle")}
            </h2>
            <p id={`${id}-hint`} className="text-muted-foreground">
              {t("dialogHint")}
            </p>
          </div>
            <div className="flex aspect-video items-center justify-center overflow-hidden rounded-lg border bg-muted">
              {image ? (
                // oxlint-disable-next-line grist/http-url -- the widget's own image, a blob it has just drawn
                <img src={image.url} alt={t("preview")} className="size-full" />
              ) : said === "failed" ? null : (
                <p role="status" className="animate-pulse text-xs text-muted-foreground motion-reduce:animate-none">
                  {t("drawing")}
                </p>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label htmlFor={`${id}-title`} className="grid gap-1 text-xs font-medium">
                {t("title")}
                <Input id={`${id}-title`} value={slide.title} onChange={(e) => change({ title: e.target.value })} />
              </label>
              <label htmlFor={`${id}-about`} className="grid gap-1 text-xs font-medium">
                {t("about")}
                <Input id={`${id}-about`} value={slide.about} onChange={(e) => change({ about: e.target.value })} />
              </label>
              {start.options.map((option) =>
                option.of ? (
                  <label key={option.id} htmlFor={`${id}-${option.id}`} className="grid gap-1 text-xs font-medium">
                    {option.label}
                    <NativeSelect id={`${id}-${option.id}`} value={String(slide.chosen[option.id])} onChange={(e) => change({ chosen: { ...slide.chosen, [option.id]: e.target.value } })}>
                      {option.of.map(({ value, label }) => (
                        <NativeSelectOption key={value} value={value}>
                          {label}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </label>
                ) : null,
              )}
              {/* Not in a label: a press on one would reach the switch twice, and leave it as it was. */}
              {[{ id: "day", label: t("day"), on: slide.day, set: (day: boolean) => change({ day }) }, ...start.options.flatMap((option) => (option.of ? [] : [{ id: option.id, label: option.label, on: slide.chosen[option.id] === true, set: (on: boolean) => change({ chosen: { ...slide.chosen, [option.id]: on } }) }]))].map(
                ({ id: name, label, on, set }) => (
                  <div key={name} className="flex items-center gap-2 text-xs font-medium">
                    <Switch size="sm" aria-labelledby={`${id}-${name}`} checked={on} onCheckedChange={set} />
                    <span id={`${id}-${name}`}>{label}</span>
                  </div>
                ),
              )}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              {said ? (
                <p role={said === "copied" ? "status" : "alert"} className={`mr-auto text-xs ${said === "copied" ? "text-muted-foreground" : "text-destructive"}`}>
                  {t(said)}
                </p>
              ) : null}
              <Button variant="outline" disabled={!image} onClick={() => void copy()}>
                {t("copy")}
              </Button>
              <Button disabled={!image} onClick={download}>
                {t("download")}
              </Button>
            </div>
        </div>
      </dialog>
      {createPortal(
            <div aria-hidden className="pointer-events-none fixed top-0 left-0 -z-10 opacity-0">
              <div ref={page} data-slide="" style={SLIDE} className="flex flex-col gap-5 overflow-hidden bg-background p-12 text-foreground">
                <div className="flex items-baseline gap-4 empty:hidden">
                  {slide.title.trim() ? <h1 className="text-3xl font-semibold">{slide.title}</h1> : null}
                  {slide.about.trim() ? <p className="text-base text-muted-foreground">{slide.about}</p> : null}
                </div>
                <div className="flex min-h-0 flex-1 flex-col text-base">{typeof start.drawn === "function" ? start.drawn(slide.chosen) : start.drawn}</div>
                {slide.day ? <p className="text-sm text-muted-foreground">{start.made.toLocaleDateString(locale, { dateStyle: "long" })}</p> : null}
              </div>
            </div>,
            document.body,
          )}
    </>
  )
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
