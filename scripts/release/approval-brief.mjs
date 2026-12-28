#!/usr/bin/env node
// The approval brief (ADR 0034, amended): what the maintainer reads before
// approving the `npm` or `publication` environment. The agent launches
// release.yml and publish.yml; their `brief` job runs this and appends it
// to its job summary, which the run page shows above "Review deployments",
// where GitHub's notification takes the reviewer. That job installs
// nothing and runs only this commit's scripts, on the build's artifacts
// once their digests are checked: no code the build ran can write it.
//
//   node scripts/release/approval-brief.mjs npm --packed <dir of tarballs>
//   node scripts/release/approval-brief.mjs widgets --dist <widgets-dist checkout> --new <the build's archive>
//
// Environment: GITHUB_REPOSITORY, SHA (the commit
// released), GITHUB_SHA (the run's own, main's tip at launch, which may be
// later: launch.mjs), GH_TOKEN for gh, MAINTAINER and
// RELEASE_AGENT (whose `## Release review` comments count), DEV_URL
// (unset: https://dev.gristwidgets.com), GITHUB_STEP_SUMMARY (unset: the
// brief goes to stdout).
//
// It says what is released and where it comes from, what users will read,
// what can't be taken back, and where to try it. Each fact it can't fetch
// says so in the brief; a fault in the brief itself is written there too
// and never fails the run: the maintainer then reads a warning, and rejects.
// Network and git sit behind `io`, so the rest is tested with plain inputs.
// Node's built-ins only.

import { execFileSync } from "node:child_process"
import { appendFileSync, existsSync, readdirSync, readFileSync } from "node:fs"
import { basename, join } from "node:path"
import { gunzipSync, gzipSync } from "node:zlib"
import { fileURLToPath } from "node:url"

import { jsGzipBytes, PLUGIN_API } from "../ci/size-budget.mjs"
import { changelogEntries, columnsSection, columnSpec, parseFrontMatter } from "../widgets/check-widgets.mjs"
import { ADDRESS, compareVersions, latestVersion, releasedWidgets, SEMVER } from "../widgets/dist.mjs"
import { CI_WORKFLOW, ciVerdict, findCiRun, ghApi } from "./main-ci.mjs"
import { changelogSection } from "./notes.mjs"
import { PUBLISHED } from "./release-plan.mjs"

const DEPENDENCY_FIELDS = ["dependencies", "peerDependencies", "optionalDependencies"]
/** A change in size worth a line under "Irreversible": a tenth either way. */
const NOTABLE = 0.1
/** A changelog longer than this many lines is folded. */
const FOLD_LINES = 12
/** The access levels a widget asks for, least first. */
const ACCESS = ["none", "read table", "full"]

// ── The pure parts ──────────────────────────────────────────────────────

/** The bump from one x.y.z to the next, as the brief writes it: during 0.x an npm minor may break (releasing.md). */
export function bumpLabel(from, to) {
  if (!from) return "first release"
  const [a, b] = [from, to].map((v) => SEMVER.exec(v))
  if (!a || !b) return "unknown"
  if (a[1] !== b[1]) return "major"
  if (a[2] !== b[2]) return b[1] === "0" ? "minor (0.x: may break)" : "minor"
  return "patch"
}

/** The highest of `versions` below `version`, or null. */
export function previousVersion(versions, version) {
  return latestVersion(versions.filter((v) => SEMVER.test(v) && compareVersions(v, version) < 0))
}

/** `[{ field, name, from, to }]`: what a manifest's dependencies gain, lose or change (from or to null). */
export function dependencyChanges(before, after) {
  const out = []
  for (const field of DEPENDENCY_FIELDS) {
    const a = before?.[field] ?? {}
    const b = after?.[field] ?? {}
    for (const name of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
      if (a[name] !== b[name]) out.push({ field, name, from: a[name] ?? null, to: b[name] ?? null })
    }
  }
  return out
}

/** `{ files, unpackedSize }` of a gzipped tarball, as npm counts them: regular files and their bytes. */
export function tarballStats(gz) {
  const tar = gunzipSync(gz)
  let files = 0
  let unpackedSize = 0
  for (let at = 0; at + 512 <= tar.length; ) {
    const header = tar.subarray(at, at + 512)
    if (header.every((b) => b === 0)) break
    const size = parseInt(header.subarray(124, 136).toString("latin1").replace(/\0.*$/s, "").trim() || "0", 8)
    const type = String.fromCharCode(header[156] || 48)
    if (type === "0" || type === "7") {
      files++
      unpackedSize += size
    }
    at += 512 + Math.ceil(size / 512) * 512
  }
  return { files, unpackedSize }
}

/** `{ directive: [sources] }` of a Content-Security-Policy's text. */
export function parsePolicy(text) {
  const out = {}
  for (const part of String(text ?? "").split(";").map((p) => p.trim()).filter(Boolean)) {
    const [directive, ...sources] = part.split(/\s+/)
    out[directive] = sources
  }
  return out
}

/** The policy a built widget page declares (its `<meta http-equiv="Content-Security-Policy">`), or null; one with a backtick, which no policy has, would write past its own in the brief. */
export function pagePolicy(html) {
  const m = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"`]*)"/i.exec(String(html ?? ""))
  return m ? m[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&") : null
}

/** `["connect-src adds grist.example.com", …]`: how one policy differs from another, directive by directive. */
export function policyChanges(before, after) {
  const a = parsePolicy(before)
  const b = parsePolicy(after)
  const out = []
  for (const d of [...new Set([...Object.keys(a), ...Object.keys(b)])]) {
    const added = (b[d] ?? []).filter((s) => !(a[d] ?? []).includes(s))
    const removed = (a[d] ?? []).filter((s) => !(b[d] ?? []).includes(s))
    if (!(d in a)) out.push(`\`${d}\` added: ${(b[d] ?? []).map((s) => `\`${s}\``).join(" ")}`)
    else if (!(d in b)) out.push(`\`${d}\` removed`)
    else {
      if (added.length) out.push(`\`${d}\` adds ${added.map((s) => `\`${s}\``).join(" ")}`)
      if (removed.length) out.push(`\`${d}\` drops ${removed.map((s) => `\`${s}\``).join(" ")}`)
    }
  }
  return out
}

/** A spec's access and columns, read as check-widgets reads them (which holds them to the declaration). */
function specDeclaration(text) {
  const { data, body } = parseFrontMatter(String(text ?? ""))
  const columns = new Map(columnsSection(body).rows.map(columnSpec).map((c) => [c.name, c]))
  return { access: data?.access ?? "read table", saved: data?.saved, columns }
}

/**
 * `{ breaking, notes }`: what changed in a widget's declaration between two
 * versions of its SPEC.md, whose access and Columns table check-widgets
 * holds to the declaration. Breaking (risk 3 in AGENTS.md: a document using
 * the widget breaks): a column removed or renamed, a type narrowed, one
 * column where it took several, a column now required, access raised.
 */
export function declarationChanges(beforeSpec, afterSpec) {
  const a = specDeclaration(beforeSpec)
  const b = specDeclaration(afterSpec)
  const breaking = []
  const notes = []
  if (a.access !== b.access) {
    const raised = ACCESS.indexOf(b.access) > ACCESS.indexOf(a.access)
    ;(raised ? breaking : notes).push(`access ${raised ? "raised" : "lowered"}: \`${a.access}\` → \`${b.access}\``)
  }
  if (a.saved !== b.saved) notes.push(a.saved ? `saved: \`${a.saved}\` → \`${b.saved || "none"}\`` : `a document can now hold the widget, saved ${b.saved}: an update then reaches it when someone installs it`)
  const accepts = (c, type) => c.types.includes("Any") || c.types.includes(type)
  for (const [name, old] of a.columns) {
    const now = b.columns.get(name)
    if (!now) {
      breaking.push(`column **${name}** removed or renamed: a document mapping it loses that mapping`)
      continue
    }
    const lost = old.types.includes("Any") && !now.types.includes("Any") ? ["Any"] : old.types.filter((t) => !accepts(now, t))
    if (lost.length) breaking.push(`column **${name}** narrowed: ${old.types.join(", ")} → ${now.types.join(", ")}`)
    if (!old.required && now.required) breaking.push(`column **${name}** now required`)
    if (old.multiple && !now.multiple) breaking.push(`column **${name}** takes one column, no longer several`)
  }
  for (const [name, now] of b.columns) {
    if (a.columns.has(name)) continue
    ;(now.required ? breaking : notes).push(`column **${name}** added${now.required ? ", required: a document must map it" : ""}`)
  }
  return { breaking, notes }
}

const kb = (bytes) => `${(bytes / 1000).toFixed(1)} KB`
const mb = (bytes) => (bytes >= 1e6 ? `${(bytes / 1e6).toFixed(2)} MB` : kb(bytes))
const short = (sha) => String(sha ?? "").slice(0, 7)

/** "2.52 MB (+3.1 %)" and whether the change is notable. */
export function sizeChange(before, after, unit = kb) {
  if (after == null) return { text: "unknown", notable: false }
  if (before == null || before === 0) return { text: unit(after), notable: false }
  const ratio = (after - before) / before
  const pct = `${ratio >= 0 ? "+" : ""}${(ratio * 100).toFixed(1)} %`
  return { text: `${unit(after)} (${pct}, was ${unit(before)})`, notable: Math.abs(ratio) >= NOTABLE }
}

/** A changelog entry verbatim, folded when long. */
export function changelogBlock(title, text) {
  const body = String(text ?? "").trim() || "_No entry._"
  const lines = body.split("\n").length
  // Quoted, so its own headings stay inside it.
  const quoted = body.split("\n").map((l) => (l ? `> ${l}` : ">")).join("\n")
  if (lines <= FOLD_LINES) return `**${title}**\n\n${quoted}\n`
  return `<details><summary><b>${title}</b> (${lines} lines)</summary>\n\n${quoted}\n\n</details>\n`
}

/** "Where it comes from": the pull request, its release review, main's ci. */
export function originSection(origin) {
  const lines = ["### Where it comes from", ""]
  const { pr, review, ci } = origin
  if (pr?.number) lines.push(`- Pull request [#${pr.number}](${pr.url}): ${pr.title}`)
  else {
    const contains = pr?.contains?.length ? `; ${pr.contains.map((n) => `#${n}`).join(", ")} only contains it` : ""
    lines.push(`- ⚠ **No pull request merged at this commit**${pr?.error ? ` (${pr.error})` : ""}${contains}`)
  }
  if (review?.url) {
    const head = review.namesHead ? `, naming the head merged (${short(pr.head)})` : `. ⚠ **It doesn't name the head merged (${pr?.head ?? "unknown"})**`
    lines.push(`- [Its release review](${review.url}), by ${review.author}${head}`)
  } else if (pr?.number) lines.push(`- ⚠ **No release review found**${review?.error ? ` (${review.error})` : ` on #${pr.number} by the maintainer or the release agent`}`)
  for (const other of review?.others ?? []) lines.push(`- ⚠ **A [\`## Release review\` comment](${other.url}) by ${other.author}**, neither the maintainer nor the release agent: not the review`)
  if (ci?.ok) lines.push(`- main's ci at this commit: green ([run](${ci.url}))`)
  else lines.push(`- ⚠ **main's ci at this commit: ${ci?.message ?? "unknown"}**`)
  const { moved, reds } = origin
  if (moved?.error) lines.push(`- ⚠ **What merged into main since this commit: unknown** (${moved.error})`)
  else if (moved) lines.push(`- main moved on since, by ${moved.count} merge(s) this release doesn't hold: ${moved.titles.join("; ")}${moved.count > moved.titles.length ? "; …" : ""}`)
  if (reds?.error) lines.push(`- ⚠ **\`supply-chain\` on main since the last release: unknown** (${reds.error})`)
  else if (reds?.list.length === 0 && !reds.unjudged?.length) lines.push("- `supply-chain` on main since the last release: green at every push")
  if (reds?.unjudged?.length) lines.push(`- ⚠ **\`supply-chain\` didn't judge ${reds.unjudged.length} push(es) to main since the last release** (missing, cancelled or still running): ${reds.unjudged.map(short).join(", ")}`)
  for (const r of reds?.list ?? []) {
    const pr = r.pr ? `#${r.pr}, merged by ${r.mergedBy ?? "unknown"}` : "no pull request found"
    lines.push(`- ⚠ **\`supply-chain\` red on main at ${short(r.sha)}** ([run](${r.url})): ${pr}. Unless you merged it past the block, ask the agent before approving`)
  }
  return `${lines.join("\n")}\n`
}

/** "Irreversible, look here first": the lines given, or that nothing applies. */
function irreversibleSection(lines) {
  return ["### Irreversible: look here first", "", ...(lines.length ? lines.map((l) => `- ${l}`) : ["- Nothing unusual."]), ""].join("\n")
}

const REJECT = "**If anything surprises you: Reject.** Nothing is published; tell the agent why.\n"

/** What main's ci jobs prove, by the job's name. */
const PROOFS = {
  "external-install": "the packed SDK installed into the template outside the workspace, which then built",
  "create-widget": "`npm create grist-widget` with the packed CLI scaffolded a widget that built against the packed SDK",
  "template-deploy": "a scaffold's two-channel deploy (release, re-release, dev channel)",
  "core-react18": "the SDK's tests on React 18",
  size: "the template's JavaScript within its size budget",
}

/** One line per job of main's ci run that proves `names`, with its conclusion. */
function proofLines(jobs, names) {
  if (!jobs) return ["main's ci jobs couldn't be read: open the run"]
  return names.map((name) => {
    const found = jobs.filter((j) => j.name === name || j.name.startsWith(`${name} (`))
    if (!found.length) return `\`${name}\`: not in main's run`
    const ok = found.every((j) => j.conclusion === "success")
    return `\`${name}\`${found.length > 1 ? ` (${found.length} jobs)` : ""}: ${ok ? "passed" : `⚠ **${found.map((j) => j.conclusion ?? j.status).join(", ")}**`}, ${PROOFS[name] ?? ""}`.replace(/, $/, "")
  })
}

/** The npm release's brief. */
export function npmBrief({ sha, packages: all, origin }) {
  const packages = all.filter((p) => !p.onNpm)
  const head = all.map((p) => {
    if (p.onNpm) return `- **${p.name}** ${p.to}: already on npm, not published by this run`
    const from = p.from ? `${p.from} → ` : ""
    const size = sizeChange(p.size?.from?.unpackedSize, p.size?.to?.unpackedSize, mb)
    const files = p.size?.to ? `, ${p.size.to.files} files${p.size.from && p.size.from.files !== p.size.to.files ? ` (was ${p.size.from.files})` : ""}` : ""
    return `- **${p.name}** ${from}**${p.to}**: ${bumpLabel(p.from, p.to)}. Unpacked ${size.text}${files}`
  })
  const sources = [...new Set(packages.map((p) => p.fromSource))]
  const risks = []
  for (const p of packages) {
    if (!p.from) risks.push(`**${p.name}**: no previous version found (${p.fromSource}): nothing to compare with`)
    if (p.deps === null) risks.push(`**${p.name}**: its previous package.json couldn't be read: compare its dependencies by hand`)
    for (const d of p.deps ?? []) {
      const what = d.from === null ? `added \`${d.to}\`` : d.to === null ? `removed (was \`${d.from}\`)` : `\`${d.from}\` → \`${d.to}\``
      risks.push(`**${p.name}** ${d.field}: \`${d.name}\` ${what}`)
    }
    const size = sizeChange(p.size?.from?.unpackedSize, p.size?.to?.unpackedSize, mb)
    if (size.notable) risks.push(`**${p.name}** unpacked size ${size.text}`)
    if (p.size?.from && p.size?.to && p.size.from.files !== p.size.to.files) risks.push(`**${p.name}** ships ${p.size.to.files} files, was ${p.size.from.files}`)
  }
  return [
    `## Approve or reject: npm release at ${short(sha)}`,
    "",
    ...head,
    "",
    `Previous versions from ${sources.join(", ")}. A version on npm is published for good.`,
    ...(origin.moved ? ["", `Built at ${short(origin.moved.run)}, main's tip at launch, whose packages are this commit's: npm's provenance, the tags and the releases name it.`] : []),
    "",
    originSection(origin),
    irreversibleSection(risks),
    "### What users will read",
    "",
    ...packages.map((p) => changelogBlock(`${p.name} ${p.to}`, p.changelog)),
    "### Try it before approving",
    "",
    ...proofLines(origin.jobs, ["external-install", "create-widget", "template-deploy", "core-react18", "size"]).map((l) => `- ${l}`),
    "- This run's `npm-packages` artifact holds the tarballs: `pnpm add <tarball>` in a throwaway widget tries one (releasing.md).",
    "",
    REJECT,
  ].join("\n")
}

/** `[[title, text]]`: the changelog entries of the site and the widgets, one block for each distinct text. */
export function sameEntries(site, widgets) {
  const groups = new Map()
  for (const w of [{ ...site, slug: "The site" }, ...widgets]) {
    const text = String(w.changelog ?? "").trim()
    groups.set(text, [...(groups.get(text) ?? []), `${w.slug} ${w.to}`])
  }
  return [...groups].map(([text, names]) => [names.join(", "), text])
}

/** The publication's brief. */
export function widgetsBrief({ sha, site, widgets, origin, devUrl }) {
  const head = widgets.length
    ? [
        "JavaScript counts the files that all the widgets share, which a browser downloads once. A document that holds the widget sends all of it each time it opens.",
        "",
        "| Widget | Version | JavaScript (gzip) | Held in a document | Try it on dev |",
        "| --- | --- | --- | --- | --- |",
        ...widgets.map((w) => {
          const version = w.from ? `${w.from} → **${w.to}**` : `**${w.to}** (first release)`
          const tryIt = `[build](${devUrl}/widgets/${w.slug}/dev/) · [page](${devUrl}/widgets/${w.slug}/)`
          return `| ${w.slug} | ${version} | ${sizeChange(w.bundle?.from, w.bundle?.to).text} | ${w.saved?.to ? sizeChange(w.saved.from, w.saved.to).text : "no"} | ${tryIt} |`
        }),
      ]
    : ["The widgets are in `widgets-dist` already, at this number: an earlier run at this commit put them there and stopped before the site. Its brief lists them; this run serves them."]
  const risks = []
  // widgets-dist is pushed before the site: a run that stopped between them left there what no one was served.
  const unseen = [...new Set(widgets.filter((w) => w.atAddress && site.from && w.from !== site.from).map((w) => w.from))]
  if (unseen.length) risks.push(`⚠ **The widgets of ${unseen.join(", ")} were never served**: the site is at ${site.from}. What they changed reaches people with this one: read that run's brief too`)
  // The same line for several widgets is one line.
  const lines = new Map()
  const say = (line, { slug }) => lines.set(line, [...(lines.get(line) ?? []), slug])
  for (const w of widgets) {
    const breaking = w.declaration?.breaking ?? []
    if (breaking.length) say("⚠ **breaks documents**: every document that opens it at its address gets it", w)
    for (const line of [...breaking, ...(w.declaration?.notes ?? [])]) say(line, w)
    if (w.declaration === null) say("its last release's SPEC.md couldn't be read: compare its declaration by hand", w)
    for (const line of w.policy ?? []) say(`policy (CSP): ${line}`, w)
  }
  for (const [line, slugs] of lines) risks.push(`**${slugs.join(", ")}**: ${line}`)
  const quiet = widgets.filter((w) => w.untold)
  const rebuilt = quiet.filter((w) => w.rebuilt).map((w) => w.slug)
  if (rebuilt.length) risks.push(`⚠ **${rebuilt.join(", ")}: what a document saves changed, and the changelog doesn't say so.** Their saved copies aren't told. Right for what nobody notices; a fix that reaches them, a security one above all, needs its changeset to name them`)
  const siteFrom = site.from ? `${site.from} → ` : ""
  return [
    `## Approve or reject: publication of the site ${site.to} at ${short(sha)}`,
    "",
    ...head,
    "",
    `The site: ${siteFrom}**${site.to}** (previous from ${site.fromSource}). A version is never built again. Every document that opens a widget at its address gets the new one; a document that holds its widget doesn't.`,
    ...(quiet.length ? ["", `The changelog says nothing of these widgets, so their copies saved in a document aren't told of it: ${quiet.map((w) => w.slug).join(", ")}.`] : []),
    "",
    originSection(origin),
    irreversibleSection(risks),
    "### What users will read",
    "",
    ...sameEntries(site, widgets).map(([title, text]) => changelogBlock(title, text)),
    "### Try it before approving",
    "",
    `- [${devUrl.replace(/^https?:\/\//, "")}](${devUrl}/) builds \`main\`${origin.moved ? ", **which moved past this commit**: each widget's **build** link above holds what merged since too" : ", which is this commit until anything else merges: each widget's **build** link above is this commit's widget"}. Paste it as a custom widget URL in a Grist document.`,
    ...proofLines(origin.jobs, ["widgets"]).map((l) => `- ${l}: each widget in a real Grist, both themes, axe, compared with its last release in the jobs' summaries`),
    "",
    REJECT,
  ].join("\n")
}

// ── What it reads: git, GitHub, npm and the disk ───────────────────────

/** The real `io`: git in `root`, `gh api`, npm. */
export function realIo(root, repo) {
  const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 })
  return {
    repo,
    api: ghApi,
    /** A file at a commit or tag: from git, or GitHub's contents API on a shallow checkout. */
    readAt(ref, path) {
      try {
        return run("git", ["show", `${ref}:${path}`])
      } catch {
        return run("gh", ["api", "-H", "Accept: application/vnd.github.raw", `repos/${repo}/contents/${path}?ref=${encodeURIComponent(ref)}`])
      }
    },
    npmJson(args) {
      return JSON.parse(run("npm", [...args, "--json"]) || "null")
    },
  }
}

const reason = (e) => String(e?.stderr || e?.message || e).trim().split("\n")[0].slice(0, 160)

/** Every page of a list endpoint (`per_page=100`). */
function pages(api, path) {
  const out = []
  for (let page = 1; page <= 10; page++) {
    const got = api(`${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`)
    out.push(...got)
    if (got.length < 100) break
  }
  return out
}

/**
 * The pull request merged at `sha` (only one whose merge commit it is),
 * its release review (the last `## Release review` comment by one of
 * `reviewers`, the maintainer and the release agent; any other author's is
 * listed apart), main's ci run and its jobs.
 */
export function gatherOrigin(io, sha, reviewers = []) {
  const origin = { pr: null, review: null, ci: null, jobs: null }
  const trusted = new Set(reviewers.filter(Boolean).map((r) => r.toLowerCase()))
  try {
    const pulls = io.api(`repos/${io.repo}/commits/${sha}/pulls`)
    const pr = pulls.find((p) => p.merge_commit_sha === sha)
    origin.pr = pr ? { number: pr.number, title: pr.title, url: pr.html_url, head: pr.head?.sha } : { contains: pulls.map((p) => p.number) }
  } catch (e) {
    origin.pr = { error: reason(e) }
  }
  if (origin.pr?.number) {
    try {
      const comments = pages(io.api, `repos/${io.repo}/issues/${origin.pr.number}/comments`)
      const reviews = comments.filter((c) => String(c.body ?? "").trimStart().startsWith("## Release review"))
      const author = (c) => c.user?.login ?? "unknown"
      const found = reviews.filter((c) => trusted.has(author(c).toLowerCase())).at(-1)
      const others = reviews.filter((c) => !trusted.has(author(c).toLowerCase())).map((c) => ({ url: c.html_url, author: author(c) }))
      // The whole head, never a prefix anyone can type.
      const namesHead = Boolean(found) && /^[0-9a-f]{40}$/.test(origin.pr.head ?? "") && found.body.includes(origin.pr.head)
      origin.review = { ...(found ? { url: found.html_url, author: author(found), namesHead } : {}), others }
    } catch (e) {
      origin.review = { error: reason(e) }
    }
  }
  try {
    const run = findCiRun(io.repo, sha, io.api)
    const verdict = ciVerdict(run, sha)
    origin.ci = { ok: verdict.ok, url: run?.html_url, message: verdict.message }
    if (run) origin.jobs = pages((p) => io.api(p).jobs, `repos/${io.repo}/actions/runs/${run.id}/jobs`).map((j) => ({ name: j.name, conclusion: j.conclusion, status: j.status }))
  } catch (e) {
    origin.ci = { ok: false, message: `unknown (${reason(e)})` }
  }
  return origin
}

/** `{ run, count, titles }`: what merged into main after `sha`, up to the run's own commit `run`; null when they are the same. A title may be an outsider's: made inert. */
export function gatherMoved(io, sha, run) {
  if (!run || run === sha) return null
  try {
    const { total_commits, commits } = io.api(`repos/${io.repo}/compare/${sha}...${run}`)
    return { run, count: total_commits, titles: commits.slice(0, 10).map((c) => c.commit.message.split("\n")[0].replace(/[\u0000-\u001f`*<>[\]|\\]/g, " ")) }
  } catch (e) {
    return { run, error: reason(e) }
  }
}

/**
 * `{ list, unjudged }` since the last release: each push to `main` whose
 * `ci` run's `supply-chain` job failed in any attempt (guardrails.md; a
 * re-run gone green still counts), with its pull request and who merged
 * it, and the pushes it hasn't judged green (missing, cancelled, still
 * running); `{ error }` when it can't be read. The last release is the
 * newest successful run of `workflow` (release.yml or publish.yml),
 * counted from the push of the commit it released, which its name ends
 * with (the run's own commit may be later), up to `sha`'s.
 */
export function gatherSupplyChainReds(io, sha, workflow) {
  try {
    const previous = io.api(`repos/${io.repo}/actions/workflows/${workflow}/runs?status=success&per_page=1`).workflow_runs?.[0]
    const released = previous && (/ at ([0-9a-f]{40})$/.exec(previous.display_title ?? "")?.[1] ?? previous.head_sha)
    const since = previous ? (findCiRun(io.repo, released, io.api)?.created_at ?? previous.created_at) : null
    const until = findCiRun(io.repo, sha, io.api)?.created_at
    const created = since ? `&created=${encodeURIComponent(`>${since}`)}` : ""
    const runs = pages((p) => io.api(p).workflow_runs, `repos/${io.repo}/actions/workflows/${CI_WORKFLOW}/runs?branch=main&event=push${created}`)
    const list = []
    const unjudged = []
    for (const run of runs) {
      if ((previous && run.head_sha === released) || (until && run.created_at > until)) continue
      const jobs = pages((p) => io.api(p).jobs, `repos/${io.repo}/actions/runs/${run.id}/jobs?filter=all`).filter((j) => j.name === "supply-chain")
      if (!jobs.some((j) => j.conclusion === "failure")) {
        if (!jobs.some((j) => j.conclusion === "success")) unjudged.push(run.head_sha)
        continue
      }
      const r = { sha: run.head_sha, url: run.html_url, pr: null, mergedBy: null }
      const pr = io.api(`repos/${io.repo}/commits/${run.head_sha}/pulls`).find((p) => p.merge_commit_sha === run.head_sha)
      if (pr) {
        r.pr = pr.number
        r.mergedBy = io.api(`repos/${io.repo}/pulls/${pr.number}`).merged_by?.login ?? null
      }
      list.push(r)
    }
    return { list, unjudged: [...new Set(unjudged)] }
  } catch (e) {
    return { error: reason(e) }
  }
}

/** Each published package: its versions, dependencies, sizes and changelog entry. */
export function gatherNpm(io, sha, packedDir) {
  return PUBLISHED.map((dir) => {
    const manifest = JSON.parse(io.readAt(sha, `${dir}/package.json`))
    const { name, version: to } = manifest
    const p = { name, to, from: null, fromSource: "unknown", deps: null, size: { from: null, to: null }, changelog: null, onNpm: false }
    try {
      const versions = [].concat(io.npmJson(["view", name, "versions"]) ?? [])
      // release.yml's publish skips it: nothing of it is released here.
      if (versions.includes(to)) return { ...p, onNpm: true, fromSource: "npm" }
      p.from = previousVersion(versions, to)
      p.fromSource = "npm"
    } catch {
      try {
        const tags = io.api(`repos/${io.repo}/git/matching-refs/tags/${name}@`).map((r) => r.ref.slice(`refs/tags/${name}@`.length))
        p.from = previousVersion(tags, to)
        p.fromSource = "the git tags (npm unreachable)"
      } catch {
        p.fromSource = "nowhere (npm and the tags unreachable)"
      }
    }
    if (p.from) {
      try {
        p.deps = dependencyChanges(JSON.parse(io.readAt(`${name}@${p.from}`, `${dir}/package.json`)), manifest)
      } catch {
        p.deps = null
      }
      try {
        const d = io.npmJson(["view", `${name}@${p.from}`, "dist.unpackedSize", "dist.fileCount"])
        if (d) p.size.from = { unpackedSize: d["dist.unpackedSize"], files: d["dist.fileCount"] }
      } catch {
        // npm unreachable: the previous size is left out.
      }
    } else p.deps = []
    const tarball = packedDir && join(packedDir, `${name}-${to}.tgz`)
    if (tarball && existsSync(tarball)) p.size.to = tarballStats(readFileSync(tarball))
    try {
      p.changelog = changelogSection(io.readAt(sha, `${dir}/CHANGELOG.md`), to)
    } catch {
      p.changelog = null
    }
    return p
  })
}

/** The release.json in a released widget's folder; empty when it can't be read. */
function recorded(root, dir) {
  try {
    return JSON.parse(readFileSync(join(root, dir, "release.json"), "utf8"))
  } catch {
    return {}
  }
}

/** A file of a/ that a release loads, in the first of `dirs` that has it. */
const held = (dirs, file) => readFileSync(join(dirs.find((d) => existsSync(join(d, file))), file))

/**
 * What a document that saves the widget runs: its scripts, and the page around
 * them. Without what follows every release: its version, the scripts' names in
 * one another (one class added to one widget renames them all) and hashes.
 */
function savedCode(dirs, dir) {
  try {
    const scripts = recorded(dirs[0], dir).files.filter((file) => file.endsWith(".js"))
    const page = JSON.parse(readFileSync(join(dirs[0], dir, "saved.json"), "utf8")).html
    return [
      ...scripts.map((file) => String(held(dirs, file)).replace(/-[\w-]{8}\.(js|css)/g, "")).sort(),
      page.replace(/ data-version="[^"]*"|atob\("[^"]*"\)|'sha256-[^']*'/g, ""),
    ].join("\0")
  } catch {
    return null
  }
}

/**
 * A released widget's JavaScript, gzipped, without Grist's plugin API it ships
 * (check-widgets' measure): the files its page loads, each in the first of
 * `dirs` that has it. One released in the folder of its number holds them all.
 */
function bundleBytes(dirs, dir) {
  try {
    const { files } = JSON.parse(readFileSync(join(dirs[0], dir, "release.json"), "utf8"))
    if (!files) return jsGzipBytes(join(dirs[0], dir))
    const scripts = files.filter((file) => file.endsWith(".js") && !PLUGIN_API.test(basename(file)))
    return scripts.reduce((total, file) => total + gzipSync(held(dirs, file), { level: 9 }).length, 0)
  } catch {
    return null
  }
}

/** What a document that holds a released widget holds: its page, in bytes. Null when none can. */
function savedBytes(root, dir) {
  try {
    return Buffer.byteLength(JSON.parse(readFileSync(join(root, dir, "saved.json"), "utf8")).html)
  } catch {
    return null
  }
}

/**
 * What `dir`'s CHANGELOG.md at `sha` says of `to`, and of each version after
 * `from`: what a refused release changed reaches people with the next one.
 * Null when `to` has no entry, or it can't be read.
 */
function entriesAt(io, sha, dir, from, to) {
  try {
    const all = changelogEntries(io.readAt(sha, `${dir}/CHANGELOG.md`))
    const unread = all.filter(([v]) => v === to || (from && compareVersions(v, from) > 0 && compareVersions(v, to) < 0))
    if (unread.length < 2) return unread[0]?.[1] ?? null
    return unread.map(([v, entry]) => `**${v}**\n\n${entry}`).join("\n\n")
  } catch {
    return null
  }
}

/** Each widget the build's archive, in `newDir`, releases, next to the one before it in a widgets-dist checkout. `served` is the site's version until now. */
export function gatherWidgets(io, sha, distDir, newDir, served) {
  const before = releasedWidgets(distDir)
  return Object.entries(releasedWidgets(newDir)).map(([slug, { version: to, dir }]) => {
    const entries = (from) => entriesAt(io, sha, `widgets/${slug}`, from, to)
    const w = { slug, to, from: null, bundle: { from: null, to: bundleBytes([newDir, distDir], dir) }, saved: { from: null, to: savedBytes(newDir, dir) }, declaration: { breaking: [], notes: [] }, policy: [], changelog: entries() }
    if (!before[slug]) return w
    const { version, dir: old } = before[slug]
    w.from = version
    w.atAddress = old.endsWith(`/${ADDRESS}`)
    w.bundle.from = bundleBytes([distDir], old)
    w.saved.from = savedBytes(distDir, old)
    // The one people were served: not `version` when its run stopped before the site, but the site's, or the last folder named by its own number.
    const last = w.atAddress && served && compareVersions(served, version) < 0 ? latestVersion([served, ...readdirSync(join(distDir, slug)).filter((v) => SEMVER.test(v))]) : version
    w.changelog = entries(last)
    // A copy saved from it is told only of a version whose changelog says something of the widget (dist.mjs's lastChange).
    const { changed } = recorded(newDir, dir)
    w.untold = existsSync(join(newDir, dir, "saved.json")) && SEMVER.test(changed ?? "") && compareVersions(changed, last) <= 0
    const code = savedCode([newDir, distDir], dir)
    w.rebuilt = !code || code !== savedCode([distDir], old)
    const page = (path) => (existsSync(path) ? pagePolicy(readFileSync(path, "utf8")) : null)
    const [policyBefore, policyAfter] = [page(join(distDir, old, "index.html")), page(join(newDir, dir, "index.html"))]
    w.policy = policyBefore && policyAfter ? policyChanges(policyBefore, policyAfter) : ["one of the two pages has no policy: compare them by hand"]
    try {
      const { commit } = JSON.parse(readFileSync(join(distDir, old, "release.json"), "utf8"))
      w.declaration = declarationChanges(io.readAt(commit, `widgets/${slug}/SPEC.md`), io.readAt(sha, `widgets/${slug}/SPEC.md`))
    } catch {
      w.declaration = null
    }
    return w
  })
}

/** The site's version at `sha`, its changelog entry, and the version the `site` branch publishes. */
export function gatherSite(io, sha) {
  const to = JSON.parse(io.readAt(sha, "apps/www/package.json")).version
  const changelog = (from) => entriesAt(io, sha, "apps/www", from, to)
  try {
    const message = io.api(`repos/${io.repo}/commits?sha=site&per_page=1`)[0].commit.message
    const from = /^Publish the site (\S+)/.exec(message)?.[1] ?? null
    return { to, from, changelog: changelog(from), fromSource: from ? "the `site` branch" : "nowhere (the `site` branch names none)" }
  } catch (e) {
    return { to, from: null, changelog: changelog(null), fromSource: `nowhere (${reason(e)})` }
  }
}

function main() {
  const [what, ...args] = process.argv.slice(2)
  const flag = (name) => {
    const i = args.indexOf(name)
    return i >= 0 ? args[i + 1] : null
  }
  const root = fileURLToPath(new URL("../..", import.meta.url))
  const repo = process.env.GITHUB_REPOSITORY
  const sha = process.env.SHA || process.env.GITHUB_SHA
  if (!["npm", "widgets"].includes(what) || !repo || !/^[0-9a-f]{40}$/.test(sha ?? "")) {
    console.error("Usage: GITHUB_REPOSITORY=<owner/repo> SHA=<sha> node scripts/release/approval-brief.mjs npm --packed <dir> | widgets --dist <dir> --new <dir>")
    process.exit(2)
  }
  let brief
  try {
    const io = realIo(root, repo)
    const origin = gatherOrigin(io, sha, [process.env.MAINTAINER, process.env.RELEASE_AGENT])
    origin.moved = gatherMoved(io, sha, process.env.GITHUB_SHA)
    origin.reds = gatherSupplyChainReds(io, sha, what === "npm" ? "release.yml" : "publish.yml")
    if (what === "npm") brief = npmBrief({ sha, packages: gatherNpm(io, sha, flag("--packed")), origin })
    else {
      const devUrl = (process.env.DEV_URL || "https://dev.gristwidgets.com").replace(/\/+$/, "")
      const site = gatherSite(io, sha)
      brief = widgetsBrief({ sha, site, widgets: gatherWidgets(io, sha, flag("--dist"), flag("--new"), site.from), origin, devUrl })
    }
  } catch (e) {
    brief = `## ⚠ The approval brief failed\n\n${reason(e)}\n\nDon't approve on this page alone: ask the agent, or reject.\n`
    console.error(e)
  }
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${brief}\n`)
  process.stdout.write(`${brief}\n`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
