---
"create-grist-widget": patch
---

A widget's build ships Grist's plugin API minified: 157 KB instead of 842 KB (51 KB instead of 165 KB compressed), so a widget opens with about 115 KB less to download. It is the same pinned file, minified by Vite as the widget's own code is, with its libraries' copyright notices kept. Existing widgets have nothing to do: their next build with this version ships it. A widget still on Vite 7 ships the file as before.
