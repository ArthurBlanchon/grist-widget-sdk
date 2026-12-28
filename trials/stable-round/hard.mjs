// node hard.mjs: the repository's difficult document (scripts/real-grist/record/document.mjs), with a page per widget and mapping, and one with Grist's own grid
import { R, api, ws, docs, address } from "./lib.mjs"
const { COLUMNS, HELPERS, PEOPLE } = await import(R + "/scripts/real-grist/record/document.mjs")
const cellsOf = (c) => Object.entries(c.cells ?? c.formula), LAST = Math.max(...Object.values(COLUMNS).map((c) => cellsOf(c).length)) + 1, NOT_OWNER = "user.Access != OWNER"
const py = (cases) => { const line = (x) => (x.startsWith("raise ") ? x : `return ${x}`), [first] = Object.values(cases); return [...Object.values(cases).map((x, i) => `if $id == ${i + 1}: ${line(x)}`), `if $id == ${LAST}: ${line(first)}`].join("\n") }
const docId = await api("POST", `/api/workspaces/${ws}/docs`, { name: "hard" }), apply = (a) => api("POST", `/api/docs/${docId}/apply?noparse=1`, a), sql = async (q) => (await api("GET", `/api/docs/${docId}/sql?q=${encodeURIComponent(q)}`)).records.map((r) => r.fields)
const form = new FormData(); for (const n of ["one.txt", "two.txt"]) form.append("upload", new Blob([n]), n); await api("POST", `/api/docs/${docId}/attachments`, form)
const data = (id, type, more = {}) => ({ id, type, isFormula: false, formula: "", ...more }), day = 1794441600, OWN = { Cas: "Text", Debut: "Date", Fin: "Date", Un: "Int" }
await apply([["AddTable", "People", Object.entries(PEOPLE.columns).map(([id, t]) => data(id, t))], ["BulkAddRecord", "People", PEOPLE.rows.Name.map((_, i) => i + 1), PEOPLE.rows],
  ["AddTable", "Hard", [...Object.entries(OWN).map(([id, t]) => data(id, t)), ...Object.entries(COLUMNS).map(([id, c]) => data(id, c.type, { ...(c.widgetOptions ? { widgetOptions: JSON.stringify(c.widgetOptions) } : {}), ...(c.formula ? { isFormula: true, formula: py(c.formula) } : {}) })), ...Object.entries(HELPERS).map(([id, { type }]) => data(id, type))]]])
if ((await sql("select id from _grist_Tables where tableId='Table1'")).length) await apply([["RemoveTable", "Table1"]])
const columns = await sql("select c.id, c.colId, t.tableId, t.id tid from _grist_Tables_column c join _grist_Tables t on c.parentId=t.id"), ref = (t, c) => columns.find((x) => x.tableId === t && x.colId === c).id
await apply(Object.entries(COLUMNS).filter(([, c]) => c.shows).flatMap(([id, c]) => [["UpdateRecord", "_grist_Tables_column", ref("Hard", id), { visibleCol: ref("People", c.shows) }], ["SetDisplayFormula", "Hard", null, ref("Hard", id), `$${id}.${c.shows}`]]))
await apply(Array.from({ length: LAST }, (_, i) => ["AddRecord", "Hard", i + 1, { ...Object.fromEntries(Object.entries(HELPERS).map(([id, { value }]) => [id, value])), Hidden: i + 1 === LAST, Cas: `cas ${i + 1}`, Debut: day - 86400 * 5, Fin: day + 86400 * 5, Un: 1, ...Object.fromEntries(Object.entries(COLUMNS).filter(([, c]) => c.cells).flatMap(([id, c]) => { const cell = cellsOf(c)[i + 1 === LAST ? 0 : i]; return cell ? [[id, cell[1]]] : [] })) }]))
const rule = (n, tableId, colIds, aclFormula, permissionsText) => [["AddRecord", "_grist_ACLResources", -n, { tableId, colIds }], ["AddRecord", "_grist_ACLRules", null, { resource: -n, aclFormula, permissionsText }]]
await apply([...rule(1, "Hard", Object.keys(COLUMNS).join(","), `rec.Hidden and ${NOT_OWNER}`, "-R"), ...rule(3, "People", "Name", `rec.Rank == 5 and ${NOT_OWNER}`, "-R"), ...rule(4, "People", "Secret", NOT_OWNER, "-R"), ...rule(5, "People", "*", `rec.Rank == 4 and ${NOT_OWNER}`, "-R")])
const others = ["Int", "Bool", "ChoiceList", "RefNumber", "RefDate", "RefHidden", "RefRowId", "RefList", "RefListDate", "RefListRowId", "Attachments", "Any", "Formula", "FormulaDate", "FormulaRef"]
export const PAGES = {
  kchoice: ["kanban-board", { Title: "Text", Status: "Choice", Notes: "Cas", Position: "Numeric", Fields: [...others, "Ref", "Date"], Due: "DateTime" }],
  kref: ["kanban-board", { Title: "Cas", Status: "Ref", Notes: "Text", Fields: ["Numeric", "DateTime", ...others.slice(0, 3)], Due: "Date", Color: "Choice" }],
  ktext: ["kanban-board", { Title: "Cas", Status: "Text", Position: "Numeric", Due: "FormulaDate", Lane: "Choice" }],
  kformula: ["kanban-board", { Title: "Cas", Status: "FormulaRef", Notes: "Formula" }],
  gstart: ["gantt", { Title: "Text", Start: "Date", End: "Fin", Group: "Ref", Status: "Choice" }],
  gend: ["gantt", { Title: "Cas", Start: "Debut", End: "Date", Group: "Text", Sequence: "Ref", Status: "Choice" }],
  gformula: ["gantt", { Title: "Cas", Start: "FormulaDate", End: "Fin", Group: "Choice", Sequence: "Text" }],
  gall: ["gantt", { Title: "Cas", Start: "Debut", End: "Fin", Group: "Ref", Sequence: "Text", Status: "Choice" }],
  gall2: ["gantt", { Title: "Text", Start: "Debut", End: "Fin", Group: "Choice", Sequence: "Ref" }],
  ...Object.fromEntries(Object.keys(COLUMNS).map((c) => [`c${c}`, ["chart-builder", { Label: c, Values: c === "Numeric" ? ["Un"] : ["Numeric", "Un"] }]])), cValues: ["chart-builder", { Label: "Un", Values: ["Numeric", "Int", "Un"] }],
}
const tid = columns.find((c) => c.tableId === "Hard").tid
for (const [name, [slug, map]] of Object.entries(PAGES)) { const { retValues: [{ sectionRef, viewRef }] } = await apply([["CreateViewSection", tid, 0, "custom", null, null]]), columnsMapping = Object.fromEntries(Object.entries(map).map(([k, v]) => [k, Array.isArray(v) ? v.map((c) => ref("Hard", c)) : ref("Hard", v)])), n = `hard-${name}`
  await apply([["UpdateRecord", "_grist_Views_section", sectionRef, { options: JSON.stringify({ customView: JSON.stringify({ mode: "url", url: address(slug), access: slug === "chart-builder" ? "read table" : "full", columnsMapping, renderAfterReady: false }) }) }]]); docs.set(n, { name: n, slug, map, docId, viewId: viewRef, sectionRef }) }
const [t] = await sql("select primaryViewId v from _grist_Tables where tableId='Hard'"); docs.set("hard-grid", { name: "hard-grid", docId, viewId: t.v })
await api("PATCH", `/api/docs/${docId}/access`, { delta: { users: { "everyone@getgrist.com": "editors" } } }); console.log("ok", docId, LAST, "rows"); process.exit(0)
