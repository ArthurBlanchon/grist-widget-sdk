---
"grist-widget-sdk": patch
---

A form works in a widget saved in the document. Grist 1.7.22 runs such a widget in a frame where the browser submits no form and says so in the console only: "Save" did nothing. `mountGristWidget()` now submits the form there as the browser would, from a button, Enter or `requestSubmit()`, with its fields checked first; anywhere else nothing changes. In that frame, which opens no tab either, "Report a problem" shows its address, to copy. The new page *A widget saved in the document* lists what else is refused there.
