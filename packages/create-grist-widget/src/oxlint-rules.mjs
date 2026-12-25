// The lint rules Oxlint has no version of, as its plugin `grist`: what lets a
// document's content attack its reader. A rule is an ESLint-style one.

/** A rule refusing every node `selector` (esquery) matches. */
const refuse = (selector, message) => ({
  create: (context) => ({ [selector]: (node) => context.report({ node, message }) }),
})

export default {
  meta: { name: "grist" },
  rules: {
    "no-html": refuse(
      "JSXAttribute[name.name=/^(dangerouslySetInnerHTML|srcDoc)$/]",
      "A widget never renders data as HTML: no dangerouslySetInnerHTML, no srcDoc."
    ),
    // A link or a source from data can be javascript: or data:. httpUrl()
    // keeps http(s) only. On HTML elements only (a lowercase tag): a
    // component's `data` or `src` prop (Recharts' data) is no URL.
    "http-url": refuse(
      "JSXOpeningElement[name.name=/^[a-z]/] > JSXAttribute[name.name=/^(href|src|srcSet|action|formAction|poster|data|xlinkHref)$/] > JSXExpressionContainer > :not(CallExpression[callee.name='httpUrl'], Literal, JSXEmptyExpression)",
      "A computed href or src goes through httpUrl() from grist-widget-sdk. A URL the widget made itself: disable this line, with the reason."
    ),
    // The rule above trusts the name: only the SDK's httpUrl may carry it.
    "own-http-url": refuse(
      "VariableDeclarator[id.name='httpUrl'], FunctionDeclaration[id.name='httpUrl']",
      "httpUrl is grist-widget-sdk's: import it, don't declare one."
    ),
  },
}
