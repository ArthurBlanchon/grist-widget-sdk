/**
 * A widget's picture for a slide (a trial): the widget gives what it shows, the
 * slide gives the 16:9 page (a title, the content, the day), drawn out of sight
 * at a fixed size, then saved as a PNG and copied where the browser lets it.
 * No library: the page is copied with its computed styles and its fonts into
 * an SVG, which a canvas draws.
 */
import { useEffect, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"

import { Button } from "@shared/ui/button"

/** A slide's size in CSS pixels, and how many image pixels each makes: computed sizes, not styles. */
const SLIDE = { width: 1280, height: 720 }
const SHARP = 2.5

/** `settle`: what the content takes to be drawn for good (an animation), in milliseconds. */
export function SlideButton({ title, label, settle = 150, children }: { title: string; label: string; settle?: number; children: ReactNode }) {
  const [drawing, setDrawing] = useState(false)
  const page = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!drawing) return
    const timer = setTimeout(() => {
      void save(page.current!, title).finally(() => setDrawing(false))
    }, settle)
    return () => clearTimeout(timer)
  }, [drawing, title, settle])
  return (
    <>
      <Button size="sm" variant="outline" disabled={drawing} onClick={() => setDrawing(true)}>
        {label}
      </Button>
      {drawing
        ? createPortal(
            <div aria-hidden className="pointer-events-none fixed top-0 left-0 -z-10 opacity-0">
              <div ref={page} style={SLIDE} className="flex flex-col gap-6 bg-background p-12 text-foreground">
                <h1 className="text-3xl font-semibold">{title}</h1>
                <div className="flex min-h-0 flex-1 flex-col text-base">{children}</div>
                <p className="text-sm text-muted-foreground">{new Date().toLocaleDateString()}</p>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}

async function save(page: HTMLElement, title: string) {
  const png = await toPng(page)
  // The clipboard first: it needs the click to be recent.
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

/** The fonts the page has loaded, as `@font-face` rules that hold their files: an image can't fetch them. */
async function fonts(): Promise<string> {
  const loaded = new Set([...document.fonts].filter((f) => f.status === "loaded").map((f) => `${f.family.replaceAll(/['"]/g, "")}|${f.unicodeRange}`))
  const rules = [...document.styleSheets].flatMap((sheet) => {
    try {
      return [...sheet.cssRules].filter((rule): rule is CSSFontFaceRule => rule instanceof CSSFontFaceRule)
    } catch {
      return []
    }
  })
  const held = rules
    .filter((rule) => loaded.has(`${rule.style.getPropertyValue("font-family").replaceAll(/['"]/g, "")}|${rule.style.getPropertyValue("unicode-range")}`))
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
