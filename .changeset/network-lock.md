---
"grist-widget-sdk": minor
---

A widget built with `csp: connect-src grist` holds itself, as it starts, to the document's Grist, its own site and the hosts its `SPEC.md` names: until now its policy allowed any server. It does so with full access, where Grist's API is at the address of its pages, and not on getgrist.com; elsewhere nothing changes. A widget that used `grist` to reach another server must now name that server in `csp:`.
