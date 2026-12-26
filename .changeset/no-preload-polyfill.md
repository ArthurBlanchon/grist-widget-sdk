---
"create-grist-widget": patch
---

A widget's build is 0.3 KB lighter (gzipped): it leaves out Vite's polyfill for `modulepreload`, a hint to load files early. A browser from before autumn 2023 loads the same files without it, at most a little later.
