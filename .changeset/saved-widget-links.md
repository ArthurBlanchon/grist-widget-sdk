---
"grist-widget-sdk": patch
---

A link and a download say what to do in a widget saved in the document, whose frame opens no tab and, in Grist 1.7.22, saves no file: they did nothing. `mountGristWidget()` copies the address there, without the document's access token, and says to paste it in a new tab; Firefox refuses the copy of a link it couldn't open, and the address is shown instead. Ctrl+click (⌘ on a Mac), Shift+click and the middle button on an address are left to the browser, which opens the link, or saves the file, there too. Anywhere else nothing changes. `fetchAttachmentBlob()` also returns the file's `address`, for the `data-address` of a link to a `blob:`, which has no address of its own. A button that stops being a submit button in its own click no longer submits its form there.
