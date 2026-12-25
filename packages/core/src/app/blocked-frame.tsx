import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"

import { useChromeMessages } from "../sdk/chrome-messages"
import { tokens } from "./chrome/tokens"
import { afterListeners, submitFormsInBlockedFrame } from "./form-submission"

/** What a blocked link says: its address is copied, or is there to copy, or it has none to open elsewhere. */
type Notice = { said: "linkCopied" | "linkBlocked" } | { said: "linkAddress"; address: string }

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
  const [notice, setNotice] = useState<Notice | null>(null)
  const box = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    const formsBlocked = submitFormsInBlockedFrame()
    // Grist 1.7.23 lets such a frame submit forms and save files, both at once: only the first can be asked of the browser.
    if (window.origin === "null") return catchBlockedLinks(formsBlocked, setNotice)
  }, [])

  // Said until the next click.
  useEffect(() => {
    if (!notice) return
    const clear = (event: MouseEvent) => {
      if (!(event.target instanceof Node && box.current?.contains(event.target))) setNotice(null)
    }
    window.addEventListener("click", clear, true)
    return () => window.removeEventListener("click", clear, true)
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
      }}
    >
      {t[notice.said]} {notice.said === "linkAddress" ? <span style={{ userSelect: "all" }}>{notice.address}</span> : null}
    </p>,
    document.body
  )
}

/** Hears the links and `window.open()` of a frame that may open no tab, and tells what it can do instead. */
function catchBlockedLinks(downloadsBlocked: boolean, tell: (notice: Notice) => void): () => void {
  const copy = (link: string) => {
    // getAttachmentUrl()'s token is a secret, and the person's own browser is signed in.
    const address = link.replace(/(\/attachments\/\d+\/download)\?auth=.*$/, "$1")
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
    if (/^_(self|parent|top)$/i.test(target ?? "")) return native.call(window, url, target, features)
    // Asked to keep the new tab apart, the browser returns null whether it opened one or not: done here instead.
    const apart = /noopener|noreferrer/i.test(features ?? "")
    const tab = native.call(window, url, target, apart ? undefined : features)
    if (!tab) copy(String(url ?? ""))
    else if (apart) tab.opener = null
    return apart ? null : tab
  }

  const onClick = (event: MouseEvent) => {
    const link = event.composedPath().find((node) => node instanceof HTMLAnchorElement && node.href !== "") as HTMLAnchorElement | undefined
    if (!link) return
    if (link.hasAttribute("download")) {
      if (downloadsBlocked) afterListeners(event, () => copy(link.dataset.address ?? link.href))
    } else if ((link.target && link.target !== "_self") || /^(mailto|tel):/i.test(link.href)) {
      afterListeners(event, () => window.open(link.href, "_blank", "noopener"))
    }
  }
  window.addEventListener("click", onClick, true)
  // A link made by code and never put in the page: only the link itself hears its click.
  const click = HTMLElement.prototype.click
  HTMLAnchorElement.prototype.click = function () {
    if (!this.isConnected) this.addEventListener("click", onClick, { once: true })
    click.call(this)
  }

  return () => {
    window.removeEventListener("click", onClick, true)
    HTMLAnchorElement.prototype.click = click
    window.open = native
  }
}
