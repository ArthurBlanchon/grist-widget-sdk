---
"create-grist-widget": patch
---

The template's shadcn components are on Base UI, as the catalog's are: `components.json` has the `base-nova` style, `src/components/ui/button.tsx` and `tabs.tsx` are that style's, and `@base-ui/react` replaces `radix-ui` in `package.json`. A new widget's `shadcn add` writes Base UI components, which compose with `render` where Radix's took `asChild`.

Existing widgets have nothing to do: `components.json` and `src/components/ui/` are the widget's own, and `upgrade` leaves them and `radix-ui` as they are. It adds `@base-ui/react` to `package.json`, as it adds every dependency of the template; a widget that stays on Radix can remove the line. To move one, set `"style": "base-nova"` in `components.json`, run `shadcn add --overwrite` for each component in `src/components/ui/`, and then:

- replace each `asChild` with `render`;
- give `type="submit"` to each `Button` that submits a form: Base UI's is `type="button"` unless told, where the Radix one was a plain `<button>`, and nothing but the form no longer saving says so;
- put `activateOnFocus` back on `TabsList` in `tabs.tsx` if an arrow key should still show the tab it reaches: shadcn's version leaves it out;
- pass `orientation={orientation}` to `TabsPrimitive.Root` in `tabs.tsx` if the widget has vertical tabs: shadcn's version only writes it as a data attribute, and the arrow keys then follow the horizontal order.
