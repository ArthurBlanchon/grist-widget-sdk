---
"@grist-widgets/record-editor": patch
---

Save waits for every file on its way. If you left a row while a large file was uploading, came back to it and added a small one, Save was offered as soon as the small one arrived: pressed then, it saved the row without the large file, and nothing said so.
