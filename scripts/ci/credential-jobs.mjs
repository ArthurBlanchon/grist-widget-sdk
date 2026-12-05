// ADR 0028, decision 2: credentials never meet merged code. A job that holds
// a write token, a secret or an environment's credentials installs no
// dependency and runs no code but the guardrails' own: its workflow's steps,
// pinned actions, the runner's tools, and the scripts listed in
// BUILTINS_ONLY, which import nothing but Node's built-ins (and each other).
//
// credential-jobs.test.mjs reads every workflow with these checks. They read
// the workflows' text, line by line, as this repository writes them (two
// spaces of indent per level, block-style jobs): a job laid out otherwise
// fails the test. What a job runs is checked against a list of what runs
// code (package managers, interpreters on the repository's files, local and
// known actions, require and import in `node -e`): a guard against the
// usual ways, not a proof. The independent review reads the rest of a
// change to `.github/`. Node's built-ins only.

/** The scripts a credential-holding job may run: each imports only Node's built-ins and this list. */
export const BUILTINS_ONLY = [
  "scripts/widgets/unreleased-branch.mjs",
  "scripts/widgets/dist.mjs",
  "scripts/widgets/labels-sync.mjs",
  "scripts/widgets/release-check.mjs",
]

const WRITE = /^\s*(actions|attestations|checks|contents|deployments|discussions|id-token|issues|packages|pages|pull-requests|repository-projects|security-events|statuses):\s*write\b|permissions:\s*write-all\b|permissions:\s*\{[^}\n]*\bwrite\b/m

/** `{ top, jobs: [{ name, text }] }`: the text before `jobs:`, and each job's block. */
export function splitJobs(workflow) {
  const lines = workflow.split("\n")
  const start = lines.findIndex((l) => /^jobs:\s*$/.test(l))
  if (start === -1) throw new Error("no `jobs:` line")
  const jobs = []
  for (const line of lines.slice(start + 1)) {
    const header = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(line)
    if (header) jobs.push({ name: header[1], lines: [] })
    else if (/^\S/.test(line) && !line.startsWith("#")) throw new Error(`a top-level key after jobs: ${line}`)
    else if (/^ {2}[^\s#]/.test(line)) throw new Error(`a job not written as a block: ${line}`)
    else if (jobs.length) jobs.at(-1).lines.push(line)
    else if (line.trim() && !line.trim().startsWith("#")) throw new Error(`a line before the first job: ${line}`)
  }
  return { top: lines.slice(0, start).join("\n"), jobs: jobs.map(({ name, lines }) => ({ name, text: lines.join("\n") })) }
}

/**
 * A job's text without its comment lines, which may name what the job must
 * not run, and without the paths of its `sparse-checkout: |` lists, which
 * name files to check out, not commands.
 */
function code(text) {
  const out = []
  let list = -1
  for (const line of text.split("\n")) {
    const indent = line.length - line.trimStart().length
    if (list >= 0 && line.trim() && indent > list) continue
    list = -1
    if (line.trim().startsWith("#")) continue
    const m = /^(\s*)sparse-checkout:\s*\|\s*$/.exec(line)
    if (m) list = m[1].length
    out.push(line)
  }
  return out.join("\n")
}

/** Whether a job holds a credential: a write permission (its own, or the workflow's it inherits), a secret or an environment. */
export function holdsCredential(job, top) {
  const text = code(job.text)
  const ownPermissions = /^ {4}permissions:/m.test(text)
  return WRITE.test(text) || (!ownPermissions && WRITE.test(code(top))) || /\bsecrets\./.test(text) || /\bsecrets\./.test(code(top)) || /^ {4}environment:/m.test(text) || /^ {4}secrets:\s*inherit/m.test(text)
}

/** What a credential-holding job runs that it may not, as messages. */
export function forbiddenRuns(job) {
  const text = code(job.text)
  const found = []
  const forbid = (re, what) => {
    for (const m of text.matchAll(re)) found.push(`${what}: ${m[0].trim()}`)
  }
  forbid(/\bpnpm\b[^\n]*/g, "pnpm (an install, or the repository's scripts)")
  forbid(/\b(npx|yarn|bun|corepack)\b[^\n]*/g, "a package runner")
  forbid(/\bnpm\s+(ci|install|i|add|create|init|exec|x|run|run-script|test|start|rebuild|pack)\b[^\n]*/g, "npm running package code")
  for (const m of text.matchAll(/\bnpm\s+publish\b[^\n]*/g)) {
    if (!/--ignore-scripts\b/.test(m[0])) found.push(`npm publish without --ignore-scripts: ${m[0].trim()}`)
  }
  for (const m of text.matchAll(/\bnode\s+(?!-e\b|-p\b|--version\b)("[^"]*"|'[^']*'|\S+)/g)) {
    const script = m[1].replace(/^["']|["']$/g, "").replace(/^\.\//, "")
    // A listed script, from whichever checkout of the commit (src/scripts/...).
    if (!BUILTINS_ONLY.some((allowed) => script === allowed || script.endsWith(`/${allowed}`))) {
      found.push(`node running ${script}, not in BUILTINS_ONLY`)
    }
  }
  // Code loaded another way: node's preload flags, NODE_OPTIONS, and in a
  // `node -e`, an import() or a require() of anything but a built-in.
  forbid(/\bnode\b[^\n]*\s(-r|--require|--import|--loader|--experimental-loader)\b[^\n]*/g, "node preloading a module")
  forbid(/\bNODE_OPTIONS\b[^\n]*/g, "NODE_OPTIONS")
  forbid(/\bimport\s*\([^\n]*/g, "an import()")
  for (const m of text.matchAll(/\brequire\s*\(([^)]*)\)/g)) {
    if (!/^\s*["'](node:)?[a-z_]+["']\s*$/.test(m[1])) found.push(`a require of anything but a built-in: ${m[0]}`)
  }
  forbid(/(^|[\s;&|(])(bash|sh|source|\.)\s+\S*scripts\/[^\n]*/g, "a shell script of the repository's")
  // At a command's start: a line's, or after run:, ;, &, | or (.
  forbid(/(^|run:|[;&|(])[ \t]*\.?\/?scripts\/\S+\.(sh|mjs|cjs|js|ts)\b[^\n]*/gm, "a script of the repository's run directly")
  forbid(/^\s*-?\s*uses:\s*\.\/[^\n]*/gm, "a local action or workflow")
  // Actions known to run the repository's scripts (changesets/action runs its
  // version and publish scripts).
  forbid(/^\s*-?\s*uses:\s*(changesets\/action|actions\/github-script)\b[^\n]*/gm, "an action that runs the repository's scripts")
  forbid(/(^|run:|[;&|(])[ \t]*make\b[^\n]*/gm, "make")
  forbid(/(^|run:|[;&|(]|\$\()[ \t]*(python3?|perl|ruby|deno|tsx|ts-node)\s[^\n]*/gm, "another interpreter")
  forbid(/\bhooksPath\b[^\n]*/g, "git hooks of the repository's")
  return found
}

/** The relative and bare imports of a module's source, to check BUILTINS_ONLY against. */
export function importsOf(source) {
  const specs = [
    ...source.matchAll(/\bfrom\s*["']([^"']+)["']/g),
    ...source.matchAll(/^\s*import\s*["']([^"']+)["']/gm),
    ...source.matchAll(/\bimport\s*\(\s*["']([^"']*)["']/g),
    ...source.matchAll(/\brequire\s*\(\s*["']([^"']*)["']/g),
  ].map((m) => m[1])
  const problems = []
  if (/\bimport\s*\(\s*[^"'\s]/.test(source)) problems.push("an import() of a computed name")
  if (/\bcreateRequire\b|\brequire\s*\(\s*[^"'\s]/.test(source)) problems.push("createRequire, or a require of a computed name")
  return { specs, problems }
}
