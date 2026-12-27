---
"@grist-widgets/bulk-editor": patch
"@grist-widgets/duplicate-finder": patch
"@grist-widgets/file-uploader": patch
"@grist-widgets/record-editor": patch
"@grist-widgets/schema-viewer": patch
"@grist-widgets/signature-pad": patch
---

From Grist 1.7.22 on, the widget saves itself in your document when you give it full access, and says so. It then works without our site, and keeps its version until someone installs a newer one; a dot on its gear says when one changes something in it. Its settings return it to its address, as does one Undo right after. A widget installed before stays at its address until you click "Save in the document" in its settings. [More](https://gristwidgets.com/docs/use#saved-in-your-document).
