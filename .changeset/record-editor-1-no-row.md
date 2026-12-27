---
"@grist-widgets/record-editor": patch
---

On a page where you choose a client in a list, the form stayed on the previous client's row when the one you chose had none yet, and Save wrote there. It now says that no row is selected, and keeps what you had typed for when you come back to its row. If you have such a page, check its rows.
