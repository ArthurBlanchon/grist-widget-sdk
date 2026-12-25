// The lint rules Oxlint has no version of, as its plugin `grist`: what lets a
// document's content attack its reader, and what misreads its cells. A rule is
// an ESLint-style one.

/** A rule refusing every node `selector` (esquery) matches. */
const refuse = (selector, message) => ({
  create: (context) => ({ [selector]: (node) => context.report({ node, message }) }),
})

/** A column's value or its cell: `row.Price` (only a column's id starts with a capital), `row.cells.price`, `mappedRecord.price`. */
const COLUMN = "MemberExpression:matches([computed=false][property.name=/^[A-Z]\\w*[a-z]/], [object.property.name=/^(cells|mappedRecord)$/])"
/** The same as an argument: `row?.Price`, `row.Price!`, `row.Price as string`, `row.Price ?? 0`. */
const GIVEN = `:matches(${COLUMN}, :matches(ChainExpression, TSNonNullExpression, TSAsExpression, LogicalExpression):has(${COLUMN}))`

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
    // Number(null) is 0: a hidden or a failed amount would count as nothing.
    // new Date("2026-01-05") is midnight UTC: still the 4th in America.
    "no-hand-parsing": refuse(
      [
        `CallExpression[callee.name=/^(Number|parseFloat|parseInt)$/] > ${GIVEN}`,
        `CallExpression[callee.object.name=/^(Number|Date)$/][callee.property.name=/^parse/] > ${GIVEN}`,
        `NewExpression[callee.name='Date'][arguments.length=1] > ${GIVEN}`,
        // As Grist stores a day (in seconds), and a list or a hidden cell (["L", 1, 2], ["C"]).
        "NewExpression[callee.name='Date'] > BinaryExpression[operator='*'][right.value=1000]",
        "BinaryExpression[operator=/^[!=]==?$/][left.property.value=0][right.value=/^[A-Za-z]$/]",
      ].join(", "),
      'grist-widget-sdk has read this cell already: use the value it gives, null when there is none. A Date column gives its day, "2026-01-05": new Date(`${day}T00:00`) is that day here.'
    ),
  },
}
