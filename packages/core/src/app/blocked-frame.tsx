import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"

import { useChromeMessages } from "../sdk/chrome-messages"
import { savedNow } from "./chrome/about-saved"
import { tokens } from "./chrome/tokens"
import { afterListeners, submitFormsInBlockedFrame } from "./form-submission"
import { PAGE, SAVED } from "./saved"

/** What a blocked link says: its address is copied, or is there to copy, or it has none to open elsewhere. Or `text`, first, right after the widget was saved. */
type Notice = { said: "linkCopied" | "linkBlocked" } | { said: "linkAddress"; address: string } | { text: string }

/**
 * What a widget saved in the document does in the browser's place. Grist
 * runs it in a frame without an origin that opens no tab and, in 1.7.22,
 * submits no form and saves no file, which only the console says. There,
 * forms submit (`form-submission.ts`), and a click on a link or a download
 * copies its address and says to paste it in a new tab. From an address,
 * this does nothing.
 */
export function BlockedFrame() {
  const { locale, t } = useChromeMessages()
  // Said by the page that the save opens, some seconds after it on a slow network, and not at each later opening.
  // Not dated by `timeOrigin`: Firefox leaves out the time the computer slept.
  const [notice, setNotice] = useState<Notice | null>(() => (SAVED && Date.now() - performance.now() - (PAGE.at ?? 0) < 15_000 ? { text: savedNow(locale) } : null))
  const box = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    const formsBlocked = submitFormsInBlockedFrame()
    // Grist 1.7.23 lets such a frame submit forms and save files, both at once: only the first can be asked of the browser.
    if (window.origin === "null") return catchBlockedLinks(formsBlocked, setNotice)
  }, [])

  // Said until the next click; that the widget was saved, the time to read it.
  useEffect(() => {
    if (!notice) return
    const read = "text" in notice ? setTimeout(() => setNotice(null), 8000) : undefined
    const clear = (event: MouseEvent) => {
      if (!(event.target instanceof Node && box.current?.contains(event.target))) setNotice(null)
    }
    window.addEventListener("click", clear, true)
    return () => {
      clearTimeout(read)
      window.removeEventListener("click", clear, true)
    }
  }, [notice])

  if (!notice) return null
  // In the body, over a dialog, which hides the rest of the page from a screen reader.
  return createPortal(
    <p
      ref={box}
      role="alert"
      lang={locale}
      style={{
        position: "fixed",
        insetInline: "0.75rem",
        bottom: "0.75rem",
        zIndex: 2147483647,
        width: "fit-content",
        maxWidth: "28rem",
        margin: "0 auto",
        padding: "0.5rem 0.75rem",
        border: `1px solid ${tokens.border}`,
        borderRadius: tokens.radius,
        background: tokens.card,
        color: tokens.foreground,
        boxShadow: "0 4px 12px rgb(0 0 0 / 0.15)",
        fontSize: "0.875rem",
        overflowWrap: "anywhere",
        // An address can be selected, even over a dialog that stops the clicks on the rest of the page. Else, what is under the notice stays within reach.
        pointerEvents: "address" in notice ? "auto" : "none",
      }}
    >
      {"text" in notice ? notice.text : t[notice.said]} {"address" in notice ? <span style={{ userSelect: "all" }}>{notice.address}</span> : null}
    </p>,
    document.body
  )
}

/** Hears the links and `window.open()` of a frame that may open no tab, and tells what it can do instead. */
function catchBlockedLinks(downloadsBlocked: boolean, tell: (notice: Notice) => void): () => void {
  const copy = (link: string) => {
    const address = addressOf(link)
    // A `blob:` address is the frame's own: it opens nowhere else.
    if (!/^(https?|mailto|tel):/i.test(address)) return tell({ said: "linkBlocked" })
    // No clipboard on a Grist served over plain http.
    const copied = navigator.clipboard ? navigator.clipboard.writeText(address) : Promise.reject(new Error("no clipboard"))
    copied.then(
      () => tell({ said: "linkCopied" }),
      () => tell({ said: "linkAddress", address })
    )
  }

  const native = window.open
  window.open = (url, target, features) => {
    if (/^_self$/i.test(target ?? "")) return native.call(window, url, target, features)
    // Asked to keep the new tab apart, the browser returns null whether it opened one or not: done here instead.
    const apart = /noopener|noreferrer/i.test(features ?? "")
    let tab: Window | null = null
    try {
      tab = native.call(window, url, target, apart ? undefined : features)
      if (tab && apart) tab.opener = null
    } catch {
      // Firefox throws where Chromium returns null; both do for the opener of a frame of the page's own.
    }
    if (!tab) copy(String(url || "about:blank"))
    return apart ? null : tab
  }

  const onClick = (event: MouseEvent) => {
    // By its attributes: a link in an SVG is one too.
    const link = event.composedPath().find((node): node is Element => node instanceof Element && node.localName === "a" && hrefOf(node) !== null)
    if (!link) return
    const href = hrefOf(link)!
    const target = link.getAttribute("target")
    const download = link.hasAttribute("download")
    // With Ctrl (⌘ on a Mac), Shift or the middle button, the browser opens the link itself, whatever the frame may do. A frame of the page's own opens it as before.
    const opened = event.button === 1 || event.shiftKey || (/^Mac|^iP/.test(navigator.platform) ? event.metaKey : event.ctrlKey)
    const elsewhere = target && target !== "_self" && ![...document.querySelectorAll("iframe")].some((frame) => frame.name === target)
    // The browser saves what the page made. It follows any other link to its target, `download` or not: none is of the frame's origin.
    const saved = download && /^(blob|data):/i.test(href)
    if (download && downloadsBlocked && (saved || !opened)) {
      afterListeners(event, () => copy(link.getAttribute("data-address") ?? href))
    } else if (!saved && !opened && (elsewhere || /^(mailto|tel):/i.test(href))) {
      afterListeners(event, () => window.open(href, "_blank", "noopener"))
    } else if (elsewhere && opened) {
      // In WebKit, only a link without a target opens then.
      link.removeAttribute("target")
      setTimeout(() => link.setAttribute("target", target))
    }
  }
  window.addEventListener("click", onClick, true)
  const onMiddle = (event: MouseEvent) => void (event.button === 1 && onClick(event))
  window.addEventListener("auxclick", onMiddle, true)
  // A link made by code and never put in the page: only the link itself hears its click.
  const hear = (link: HTMLAnchorElement) => {
    if (!link.isConnected) link.addEventListener("click", onClick, { once: true })
  }
  const { click, dispatchEvent } = HTMLAnchorElement.prototype
  HTMLAnchorElement.prototype.click = function () {
    hear(this)
    click.call(this)
  }
  HTMLAnchorElement.prototype.dispatchEvent = function (event) {
    if (event.type === "click") hear(this)
    return dispatchEvent.call(this, event)
  }

  return () => {
    window.removeEventListener("click", onClick, true)
    window.removeEventListener("auxclick", onMiddle, true)
    Object.assign(HTMLAnchorElement.prototype, { click, dispatchEvent })
    window.open = native
  }
}

const hrefOf = (link: Element) => (link.getAttribute("href") ?? link.getAttribute("xlink:href"))?.trim() ?? null

/** The whole address, without the token of the document's API: a secret, and the person's own browser is signed in. */
function addressOf(link: string): string {
  try {
    const url = new URL(link, document.baseURI)
    if (url.pathname.includes("/api/docs/")) url.searchParams.delete("auth")
    // Also in an address given to another one, encoded or not: `https://viewer.example/?url=…`, the text of a `mailto:`.
    return url.href.replace(/((?:\/|%2F)api(?:\/|%2F)docs(?:\/|%2F)\S*?)(?:[?&]|%3F|%26)auth(?:=|%3D)[\w.-]*/gi, "$1")
  } catch {
    return ""
  }
}
