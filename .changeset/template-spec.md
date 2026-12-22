---
"create-grist-widget": patch
---

A scaffolded widget starts with a `SPEC.md`: its job, its columns, its access and its acceptance criteria, each named by a test of `src/app/App.test.tsx` (`it("AC-1 …")`), and the standard criteria it answers for (5,000 rows within 3,000 DOM nodes, the keyboard, a narrow panel, a read-only document), to keep or remove. `pnpm spec` checks them, and so does `ci.yml` on every pull request. Existing widgets can run `create-grist-widget upgrade`: it adds the `spec` script and the CI step (and the widget's `AGENTS.md`, a template file, now says changes start in `SPEC.md`), which do nothing until the widget's `SPEC.md` names a criterion (`**AC-1**`): a widget without a `SPEC.md`, or with one that only declares its `csp:`, is left alone (copy the template's sections as a start).
