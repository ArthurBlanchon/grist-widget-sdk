# A widget saved in the document (/docs/sdk/guide/saved-in-the-document)

Grist 1.7.22 can keep a widget's whole HTML in the document, rather than an
address to load it from. The widget then works without its site, in every
copy of the document.

## Save it there [#save-it-there]

A widget whose `SPEC.md` says `saved: on a click` or `saved: by itself` (see
[the build](/docs/cli#the-build)) ends its settings with its version, and
**Save in the document**. Once saved, the same place looks for an update,
installs it, and returns the widget to its address. Each is one change of the
document, which one Undo takes back; the mapping, the settings and the access
stay. It needs full access: a widget that only reads is given it for that, and
the save lowers it again.

Saving reaches every copy of the widget at its address, on any page of the
document; updating or returning, those saved together. The screen a widget
shows when it stops working offers the update and the return too.

With `saved: by itself`, a widget that needs full access also saves itself the
moment someone gives it that access. It then says so, once. It never does on
opening a document, nor when the widget is there twice, nor when it was added
with its access already given, as a script or the assistant of Grist's full
edition may do: the button remains.

A widget with [a first screen of its
own](/docs/sdk/guide/column-mapping#a-first-screen-of-your-own) waits for its
columns. The click that keeps them saves it too, in one change, whichever of the
two lines its `SPEC.md` has, and also when it only reads; not when it is there
twice.

With several people on the page, the save can come from another's browser. If
the person who gave the access then clicks Undo, the widget is left empty. The
other person's Undo brings it back.

- **It keeps its version** until someone installs a newer one, a security fix
  included.
- **Give the widget its own button** to its settings, calling
  [`w.openConfiguration()`](/docs/sdk/guide/widget-options): in the document,
  Grist's **Open configuration** does nothing. Mark it while
  `w.updateAvailable` is `true` ([below](#a-newer-version)).
- **An older Grist shows nothing in its place.** Before opening the document
  in a Grist older than 1.7.22, return the widget to its address.
- **A widget that only reads keeps its columns' names and number formats** in
  its options, if it calls `listColumns()` or has a first screen. Everyone who
  can open the document can read those, and so can anyone with the link of a
  form it publishes. So it keeps none that an access rule can hide from
  someone, and none at all while a form is published. After adding a rule or a
  form, save it again or return it to its address: until the next save, the
  ids of the table and the column, the label and the number format stay
  readable, never the values.
- **It weighs in the document:** a few hundred kilobytes, sent at each
  opening, and twice as much in the document's history. Each **Save** of its
  settings, however many changed, then adds three times as much to the history,
  and so does each change of [theme](/docs/sdk/guide/linking-and-theme#a-theme-for-one-document).
  Grist keeps about the last 1,000 changes, up to 1 GB, and leaves them out of
  the document's data size and of what an opening sends.

A script or an agent does the same with the document's API. `section` is a
custom widget's row in `_grist_Views_section`, already added by its address:

```js title="save.mjs"
const [grist, doc, section] = process.argv.slice(2) // https://docs.getgrist.com <document id> <section>
const api = async (path, body) => {
  const headers = { Authorization: `Bearer ${process.env.GRIST_API_KEY}`, "Content-Type": "application/json" }
  const answer = await fetch(`${grist}/api/docs/${doc}/${path}`, { headers, ...(body && { method: "POST", body: JSON.stringify(body) }) })
  if (!answer.ok) throw new Error(await answer.text())
  return answer.json()
}
const { records } = await api(`sql?q=${encodeURIComponent(`select options from _grist_Views_section where id = ${Number(section)}`)}`)
const options = JSON.parse(records[0].fields.options)
const address = JSON.parse(options.customView).url // ends with "/"
const { html } = await (await fetch(`${address}saved.json`)).json()
// The page's room for its site, in its policy, then for its address and the time.
const page = html.replace("https://site.invalid", new URL(address).origin).replace('data-saved="', `$&${address} ${Date.now()}`)
await api("apply", [["UpdateRecord", "_grist_Views_section", Number(section), { parentKey: "creator", options: JSON.stringify({ ...options, html: page }) }]])
```

## A newer version [#a-newer-version]

Two seconds after it opens, a saved widget asks its site whether a newer
version is out. If one is, `w.updateAvailable` turns `true`, and the first line
of its settings leads to the update. Nothing shows over the data. Without an
answer, nothing is said.

- **Only someone who can install it is told.** Grist's access token says who
  that is, and the SDK keeps nothing of it. A widget that needs no full access
  can't know: it tells everyone, and says that someone who can edit the document
  can install it.
- **Widgets that share a number** can say which release changed them: with
  `"changed": "1.4.0"` in its entry of `versions.json`, a release `1.4.2` is told
  to copies older than `1.4.0` only. Someone who looks for an update finds it.
- **Nothing of the document leaves it.** The request is for the widget's
  `versions.json`, without a cookie or the page it comes from. The site sees the
  person's IP address and which widget it is, as when it serves the widget.
- **The site must let any page read it,** with `Access-Control-Allow-Origin: *`,
  as GitHub Pages and Cloudflare Pages do: the saved widget has no origin.
- **Its settings turn it off** for everyone, once kept with Grist's **Save**. The
  widget then asks its site nothing until someone looks for an update.

## What the browser refuses it there [#what-the-browser-refuses-it-there]

It runs in a closed frame
(`sandbox="allow-scripts"`), without an origin: it can't read Grist's page,
nor another widget. The browser also refuses it what is below, often with a
line in the console only.

| In that frame | |
| --- | --- |
| A form | Works: `mountGristWidget()` submits it as the browser would. Only the CSS `:user-invalid` ignores a refused submit. |
| A link to a new tab, `window.open()` | Nothing opens. `mountGristWidget()` copies the address, and says to paste it in a new tab. In Firefox, and on a Grist served over plain `http`, it shows the address, to copy. Ctrl+click (⌘ on a Mac), Shift+click and the middle button open a link, a `mailto:` or `tel:` one too, as anywhere. |
| A download | A click saves nothing: the link's address is copied, without its token. Ctrl+click (⌘ on a Mac), Shift+click and the middle button are left to the browser, which asks for the file in a new tab. A `blob:` link has no address that works elsewhere: give the link the file's, in `data-address`, which any of these clicks copies. Without one, the widget says it can't. In WebKit (Safari's engine), on Grist 1.7.22, a click on a download says nothing, and a `blob:` link's address is never copied. |
| A PDF in a frame | Not shown. Offer it as a download. |
| `alert()`, `confirm()`, `prompt()`, `print()` | Nothing shows, and `confirm()` returns `false`. Draw the dialog in the widget. |
| `localStorage`, `sessionStorage`, cookies, IndexedDB | Throws. Catch it, or use the [widget's options](/docs/sdk/guide/widget-options). |
| A link to `#part` | Leaves the widget. Use `element.scrollIntoView()`. |
| `new URL(path, location.href)` | Throws: the page's address is `about:srcdoc`. |
| Grist's **Open configuration** | Does nothing. Give the widget its own button, which calls [`w.openConfiguration()`](/docs/sdk/guide/widget-options). |
| `w.readOnly` | `false` until a write, even in a document open read-only. The first write or upload Grist refuses makes it `true`, and the alert says why. |
| The document's locale and currency, to read [typed text](/docs/sdk/api/helpers#text-typed-for-a-cell) | Known once `listColumns()` has answered, which needs full access. |

Grist 1.7.23 gives forms, downloads and dialogs back, not new tabs nor a
PDF in a frame.

An attachment's address comes with its bytes:

```tsx
import { useState } from "react"
import { useGrist } from "grist-widget-sdk"

export function Download({ id, name }: { id: number; name: string }) {
  const w = useGrist()
  const [file, setFile] = useState<{ url: string; address: string } | null>(null)

  async function load() {
    const { blob, address } = await w.fetchAttachmentBlob(id)
    setFile({ url: URL.createObjectURL(blob), address })
  }

  if (!file) return <button onClick={load}>Get {name}</button>
  return (
    <a href={file.url} download={name} data-address={file.address}>
      Download {name}
    </a>
  )
}
```

It holds no token: it works in the browser of a person signed in to Grist
who may read the document.

File inputs, drag and drop, `navigator.clipboard.writeText()`,
`crypto.subtle`, attachments and `fetchWithAuth()` work as they do from an
address.