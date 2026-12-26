---
"grist-widget-sdk": minor
---

A widget saved in the document says when a newer version is out. Once it has drawn, it asks its site for its versions, and nothing of the document leaves with the request. If there is a newer one, `useGrist().updateAvailable` turns `true`, for a mark on the widget's settings button, and the first line of the settings leads to the update. Only someone who can install it is told, except in a widget without full access, which can't know who that is and says so. A switch in the settings turns it off.

With full access, such a widget also knows as it opens who can only read the document: `readOnly` is `true` at once, and no longer from the first refused write.
