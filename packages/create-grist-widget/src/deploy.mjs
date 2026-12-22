// Deploy publisher for GitHub Pages (gh-pages branch), single-widget repo.
//
// Shipped in create-grist-widget and run through its `grist-widget-deploy`
// bin (bin/grist-widget-deploy.mjs) by a widget's .github/workflows/deploy.yml,
// so a fix reaches every widget as a dependency update. The publish job runs
// it next to a `contents: write` token: it imports node builtins only, which
// tests/deploy-imports.test.mjs enforces.
//
// Adapted from the grist-widget-sdk monorepo's scripts/deploy/publish.mjs —
// same two channels, minus the multi-widget folder loop and manifest.json
// (there's only one widget here, so nothing to catalog):
//
//   release (push to main / workflow_dispatch)
//     - immutable  /<repo>/v<version>/   (built once, never overwritten)
//     - mutable    /<repo>/latest/       (alias to newest release)
//     - /<repo>/versions.json            (released-version index, newest first
//                                        -- read by the showcase hub/notice)
//
//   dev (push to dev)
//     - mutable    /<repo>/dev/          (+ version.json + dev-reload.js)
//
// Design notes: dependency-free (node builtins only). Pure helpers are
// exported for testing; the CLI is a thin dispatch in bin/grist-widget-deploy.mjs.
//
// Subcommands:
//   plan     --site <dir> --repo <name> --event <push|workflow_dispatch>
//            --ref <ref> [--force]
//     Prints JSON { context: "release"|"dev", version?, base, skip }.
//     Release is skipped when v<version> already exists on gh-pages
//     (idempotence: re-pushing main without a version bump is a no-op).
//     A repo's first genuine release always resolves to v0.0.1 regardless of
//     package.json's version -- so "Use this template" (whose initial push
//     to main fires this workflow) publishes a clean v0.0.1 straight away.
//
//   place    --site <dir> --repo <name> --channel <release|dev>
//            [--version <v>] --dist <dir> --sha <sha> [--ref <ref>]
//     Copies a freshly built dist into the gh-pages tree.
//
//   remove   --site <dir>
//     Removes dev/ from the gh-pages tree (retire the dev URL when the `dev`
//     branch is deleted). Never touches a release or latest/.
//
//   finalize --site <dir> [--update-versions] [--push] [--commit-message <msg>]
//     Regenerates versions.json (release runs only) and commits + pushes the
//     gh-pages tree with a rebase-and-retry loop.
//
//   reset-branches [--repo-dir <dir>] [--repo <name>] [--owner-repo <owner/name>]
//     On a repo's first genuine release only (caller gates on plan()'s
//     firstRelease): renames the placeholder-identity spots (only if
//     --repo is given and they still carry the template's own placeholder
//     text -- a no-op for a CLI scaffold that already renamed itself), writes
//     the /latest/ install URL into README.md's install-url block (owner/name
//     from --owner-repo, else $GITHUB_REPOSITORY; a no-op without it), resets
//     package.json's version to 0.0.1, deletes the branches whose history is
//     unrelated to main's (a template copy's inherited ones), and moves dev
//     to main's tip when that loses nothing: a fast-forward, or a reset of
//     an unrelated dev. A branch or a dev with work of its own stays.

import {
  existsSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  rmSync,
  mkdirSync,
  cpSync,
} from "node:fs"
import { join, dirname } from "node:path"
import { execFileSync } from "node:child_process"

// ----------------------------------------------------------------------------
// Pure helpers (exported for tests)
// ----------------------------------------------------------------------------

/** Absolute Pages base path for a channel, e.g. "/my-widget/v1.2.0/". */
export function basePathFor(repo, channel, version) {
  const leaf = channel === "dev" ? "dev" : `v${version}`
  return `/${repo}/${leaf}/`
}

/**
 * Was `versionDir` actually published by *this* repo's own pipeline? Checks
 * for a `showcase-meta.json` whose `repo` field matches -- not just that the
 * directory exists. A `gh-pages` branch manually seeded from another repo's
 * export (found live: a freshly-created widget repo's `gh-pages` already
 * contained `v<version>/` directories copied from the template repo it came
 * from, some with no meta file at all, one with a foreign `showcase-meta.json`
 * whose `sha` didn't belong to this repo's own history) would otherwise look
 * indistinguishable from a real prior release and get silently treated as
 * "already published" forever, permanently squatting on that version path.
 */
export function isGenuineRelease(versionDir, repo) {
  const metaPath = join(versionDir, "showcase-meta.json")
  if (!existsSync(metaPath)) return false
  try {
    const meta = JSON.parse(readFileSync(metaPath, "utf8"))
    return meta.repo === repo
  } catch {
    return false
  }
}

/**
 * Whether this repo has ever genuinely published a release (a v<version>/
 * dir whose showcase-meta.json names this repo). Shared by `plan()` (forces
 * the first release to 0.0.1) and `cleanupForeignVersionsIfFirstRelease()`
 * (clears inherited v<version>/ noise) -- both need the exact same signal.
 */
function hasGenuineRelease(siteDir, repo) {
  return buildVersionsManifest(siteDir, repo).length > 0
}

/**
 * Why the deploy refuses `owner/repo`, or null. A repository named
 * `<owner>.github.io` is the account's own Pages site, served at the
 * domain's root: the deploy builds under `/<repo>/…` and writes its root
 * page, which would replace the account's home page, so it doesn't run there.
 */
export function userSiteProblem(ownerRepo) {
  const [owner, repo] = String(ownerRepo || "").split("/")
  if (!owner || !repo || repo.toLowerCase() !== `${owner.toLowerCase()}.github.io`) return null
  return (
    `${ownerRepo} is the account's own GitHub Pages site (served at https://${owner.toLowerCase()}.github.io/, not under /${repo}/), ` +
    "and a widget's deploy would replace its home page. Move the widget to a new repository, with any other name. " +
    "Rename this one only if it holds nothing but the widget: renaming it takes the account's home page offline."
  )
}

/** The refusal of a `<owner>.github.io` repository: told apart from other errors, so the bin reports it as such. */
export class UserSiteError extends Error {}

/**
 * The refusal, as an error, for `ownerRepo` (the workflow's
 * GITHUB_REPOSITORY, or --owner-repo) and for `repo` (--repo) under the
 * same owner, so neither flag alone gets past it.
 */
export function assertNotUserSite(ownerRepo, repo = null) {
  const owner = String(ownerRepo || "").split("/")[0]
  const problem = userSiteProblem(ownerRepo) ?? (owner && repo ? userSiteProblem(`${owner}/${repo}`) : null)
  if (problem) throw new UserSiteError(problem)
}

/**
 * Build the release/dev plan from this repo's own package.json + the current
 * gh-pages tree. Release is skipped when its immutable v<version> dir was
 * genuinely published by this repo before (unless force), so re-pushing main
 * without a version bump is a no-op.
 */
export function plan(siteDir, repo, event, ref, { force = false, ownerRepo = null } = {}) {
  assertNotUserSite(ownerRepo, repo)
  const isRelease = event === "workflow_dispatch" || ref === "refs/heads/main" || ref === "main"
  if (!isRelease) {
    return { context: "dev", base: basePathFor(repo, "dev") }
  }
  const pkg = JSON.parse(readFileSync("package.json", "utf8"))
  // A repo's first genuine release always starts at 0.0.1, regardless of
  // whatever package.json's version field says -- found live: a repo copied
  // via GitHub's "Use this template" inherited "0.2.18" from the source
  // template repo's own main branch (itself a canary-stamped scaffold that
  // had been promoted there), instead of starting fresh. This is what makes
  // "Use this template" publish a clean v0.0.1 the moment the repo is
  // created (GitHub's own initial push to main fires this workflow): the
  // copy's inherited canary version is ignored for that first release. To
  // keep the *next* release clean too, the workflow's first-release reset
  // step rewrites package.json's version back to 0.0.1 in the repo itself
  // (see `resetBranchesIfFirstRelease`), so the second release naturally
  // bumps from 0.0.1 rather than the inherited canary number. Once a repo
  // has a genuine release, this override no longer applies -- its own
  // version bumps are its own responsibility from then on.
  const firstRelease = !hasGenuineRelease(siteDir, repo)
  const version = firstRelease ? "0.0.1" : pkg.version
  if (!version) throw new Error("package.json has no version")
  const versionDir = join(siteDir, `v${version}`)
  const exists = isGenuineRelease(versionDir, repo)
  const skip = exists && !force
  // T-07: "merging without bumping the version publishes nothing" was a
  // silent no-op, documented in two places (this file's own header comment,
  // and AGENTS.md's Anti-patterns) instead of made unrepresentable. Turn it
  // loud for the one case that actually means "I meant to publish and
  // didn't": a genuine `push` to main (not `workflow_dispatch`, which has
  // its own explicit --force for intentional rebuilds) landed on a repo
  // that's already released before, and the version it resolved to was
  // already published. If HEAD's parent had the *same* version, nothing
  // about this push looks like an intentional re-run -- fail the workflow
  // step instead of quietly reporting success. Falls back to today's silent
  // skip if HEAD~1 doesn't resolve (e.g. a squashed/rebased history, or
  // this being the repo's very first commit) -- this is a backstop for the
  // common case, not a guarantee for every git topology.
  if (event === "push" && !firstRelease && skip) {
    try {
      const previousPkgJson = execFileSync("git", ["show", "HEAD~1:package.json"], {
        encoding: "utf8",
      })
      const previousVersion = JSON.parse(previousPkgJson).version
      if (previousVersion === version) {
        throw new Error(
          `deploy: this push to main would publish nothing -- v${version} was already released and ` +
            `package.json's version is unchanged from the previous commit. Bump "version" in package.json ` +
            `before merging if you meant to publish new content (see AGENTS.md's Anti-patterns).`
        )
      }
    } catch (err) {
      // Re-throw our own message; swallow only git/JSON failures (HEAD~1
      // missing, package.json didn't exist at that commit, etc.) and fall
      // through to the existing silent-skip behavior for those cases.
      if (err instanceof Error && err.message.startsWith("deploy: this push")) throw err
    }
  }
  return {
    context: "release",
    version,
    base: basePathFor(repo, "release", version),
    skip,
    reason: exists ? (force ? "force-rebuild" : "already-published") : "new-version",
    // Exposed so the workflow can gate a one-time repo cleanup (prune stray
    // branches, reset dev to main) on exactly this signal -- see
    // `resetBranchesIfFirstRelease`.
    firstRelease,
  }
}

/** The dev channel's reload script, a file next to its page: a page's Content Security Policy refuses an inline one. */
export const DEV_RELOAD_FILE = "dev-reload.js"

/**
 * That file: the same in every deploy. The build it runs in is the
 * `data-sha` of the tag that loads it.
 */
export function selfReloadScript() {
  return `/* grist-widget-sdk dev channel: auto-reload when a newer build is published. */
(function () {
  var CURRENT = document.currentScript && document.currentScript.dataset.sha;
  if (!CURRENT) return;
  var POLL_MS = 5000;
  async function check() {
    try {
      var res = await fetch("version.json?ts=" + Date.now(), { cache: "no-store" });
      if (!res.ok) return;
      var data = await res.json();
      if (data && data.sha && data.sha !== CURRENT) {
        var url = new URL(location.href);
        url.searchParams.set("__dev", data.sha); // unique => busts Pages CDN + browser cache
        location.replace(url.toString());        // preserves Grist's own iframe query params
      }
    } catch (e) { /* transient offline / 404 during publish: keep polling */ }
  }
  check(); // don't wait a full POLL_MS for the first check -- a plain
           // (non-cache-busted) request for this very page can hit a stale
           // CDN-cached index.html referencing JS assets a newer deploy
           // already deleted, producing a blank/black screen until this
           // fires; found live, waiting the full interval left that
           // black screen up for ~5s on a fresh visit.
  setInterval(check, POLL_MS);
})();
`
}

/**
 * What marks a page as the dev channel's: the smokes and the canary look for
 * it in the page, as they did in the inline script the deploy wrote up to 0.11.
 */
export const DEV_CHANNEL_MARKER = "grist-widget-sdk dev channel"

/** The tag that loads it, naming this build's short SHA, after a comment carrying the marker. */
export function selfReloadTag(sha) {
  const value = String(sha).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")
  return `<!-- ${DEV_CHANNEL_MARKER}: reloads when a newer build is published -->\n<script src="${DEV_RELOAD_FILE}" data-sha="${value}"></script>`
}

/**
 * Insert the tag just before </body> (or append if none), in place of an
 * earlier one, or of the inline script the deploy wrote up to 0.11.
 */
export function injectSelfReload(html, sha) {
  const out = html
    .replace(/<script>\s*\/\* grist-widget-sdk dev channel[\s\S]*?<\/script>\s*/g, "")
    .replace(new RegExp(`(<!-- ${DEV_CHANNEL_MARKER}[^>]*-->\\s*)?<script src="${DEV_RELOAD_FILE.replace(".", "\\.")}" data-sha="[^"]*"></script>\\s*`, "g"), "")
  const tag = selfReloadTag(sha) + "\n"
  if (out.includes("</body>")) return out.replace("</body>", tag + "</body>")
  return out + tag
}

/**
 * Scan siteDir for previously-released v<version>/showcase-meta.json files
 * and assemble the versions.json manifest, newest first. Read by the
 * release page grist-widget-sdk/app shows outside Grist (useReleasedVersions)
 * to list this widget's own release history -- not the grist-widget-sdk
 * monorepo's (found live: every scaffolded widget's version index showed
 * the monorepo's versions instead of its own, since the template's version
 * list used to hardcode that URL). Entries whose meta has no `repo` field, or a
 * `repo` that doesn't match this repo, are skipped -- a `gh-pages` branch
 * manually seeded from another repo's export (found live) would otherwise
 * leak that repo's own version history into this one's index.
 */
export function buildVersionsManifest(siteDir, repo) {
  const entries = []
  for (const name of existsSync(siteDir) ? readdirSync(siteDir) : []) {
    if (!/^v\d+\.\d+\.\d+/.test(name)) continue
    const metaPath = join(siteDir, name, "showcase-meta.json")
    if (!existsSync(metaPath)) continue
    const meta = JSON.parse(readFileSync(metaPath, "utf8"))
    if (meta.repo !== repo) continue
    entries.push({ version: meta.version, publishedAt: meta.publishedAt })
  }
  entries.sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt))
  return entries
}

// ----------------------------------------------------------------------------
// Filesystem / git effects
// ----------------------------------------------------------------------------

function replaceDir(dest, srcDist) {
  if (existsSync(dest)) rmSync(dest, { recursive: true, force: true })
  mkdirSync(dirname(dest), { recursive: true })
  cpSync(srcDist, dest, { recursive: true })
}

/**
 * If this repo has never genuinely published a release before (no
 * v<version>/ directory whose showcase-meta.json matches this repo), *every*
 * top-level entry except `dev/` (the mutable dev channel, legitimately this
 * repo's own regardless of release history) and a small set of
 * pipeline-managed files is provably inherited noise -- e.g. from copying
 * this template repo including its gh-pages branch (GitHub's "Use this
 * template" -> "Include all branches"): stray `v<version>/` directories,
 * but also a root `index.html`/`latest/` still referencing the *source*
 * repo's own base path (found live: a fresh copy's root and `latest/`
 * pointed at `/grist-widget-template/v0.2.22/assets/...`, which 404s on
 * this repo's own Pages site). Called by `placeTarget` right before it
 * writes this repo's own first release, so the inherited noise is replaced
 * rather than layered under. Safe to clear unconditionally: a repo with
 * zero genuine releases can't have any of its own history to lose. Once a
 * genuine release exists for this repo, buildVersionsManifest is non-empty
 * and this is permanently a no-op.
 */
export function cleanupForeignVersionsIfFirstRelease(siteDir, repo) {
  if (hasGenuineRelease(siteDir, repo)) return { cleaned: [] }
  const PROTECTED = new Set([".nojekyll", "dev", "versions.json", ".git"])
  const cleaned = []
  for (const name of existsSync(siteDir) ? readdirSync(siteDir) : []) {
    if (PROTECTED.has(name)) continue
    rmSync(join(siteDir, name), { recursive: true, force: true })
    cleaned.push(name)
  }
  return { cleaned }
}

/** Place a freshly built dist into the gh-pages tree. */
export function placeTarget({ siteDir, channel, version, distDir, sha, ref, repo }) {
  if (!existsSync(distDir)) throw new Error(`dist not found: ${distDir}`)
  if (channel === "dev") {
    const devDir = join(siteDir, "dev")
    replaceDir(devDir, distDir)
    writeFileSync(
      join(devDir, "version.json"),
      JSON.stringify({ sha, builtAt: new Date().toISOString(), ref: ref || null }, null, 2) + "\n",
    )
    const indexPath = join(devDir, "index.html")
    if (existsSync(indexPath)) {
      writeFileSync(join(devDir, DEV_RELOAD_FILE), selfReloadScript())
      writeFileSync(indexPath, injectSelfReload(readFileSync(indexPath, "utf8"), sha))
    }
    return { placed: "dev" }
  }
  // release: immutable v<version>/, mutable latest/, and the same build
  // placed directly at the site root too. main.tsx renders the showcase hub
  // (TemplateLanding) at any URL with no recognized channel suffix — the
  // bare root included — so without this, a real scaffolded repo's own
  // https://owner.github.io/repo/ has nothing deployed there at all and
  // 404s instead of ever reaching that hub. Reusing the release dist here is
  // exactly like latest/ reusing it: the asset URLs it references (under
  // v<version>/assets/) already exist from the versionDir placement above,
  // so nothing 404s.
  cleanupForeignVersionsIfFirstRelease(siteDir, repo)
  const versionDir = join(siteDir, `v${version}`)
  replaceDir(versionDir, distDir)
  writeFileSync(
    join(versionDir, "showcase-meta.json"),
    JSON.stringify({ version, publishedAt: new Date().toISOString(), sha, repo }, null, 2) + "\n",
  )
  const latestDir = join(siteDir, "latest")
  replaceDir(latestDir, distDir)
  mkdirSync(siteDir, { recursive: true })
  cpSync(distDir, siteDir, { recursive: true })
  return { placed: `v${version}`, latest: "latest", root: true }
}

/**
 * Remove the mutable dev dir from the gh-pages tree (retire the dev URL when
 * the `dev` branch is deleted). Only ever touches `dev/` — never a versioned
 * release or `latest/`. No-op if absent.
 */
export function removeDevDir(siteDir) {
  const devDir = join(siteDir, "dev")
  if (!existsSync(devDir)) return { removed: false }
  rmSync(devDir, { recursive: true, force: true })
  return { removed: true, path: "dev" }
}

function git(args, cwd) {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim()
}

function sleep(ms) {
  // synchronous backoff (deploy step is not latency-sensitive)
  const end = Date.now() + ms
  while (Date.now() < end) {
    // busy-wait: the retry loop runs synchronously
  }
}

/** Regenerate versions.json (release runs only), then commit + push with rebase-retry. */
export function finalize({ siteDir, updateVersions, push, commitMessage, remoteBranch = "gh-pages", repo }) {
  if (updateVersions) {
    const versions = buildVersionsManifest(siteDir, repo)
    writeFileSync(join(siteDir, "versions.json"), JSON.stringify(versions, null, 2) + "\n")
  }
  git(["add", "-A"], siteDir)
  const status = git(["status", "--porcelain"], siteDir)
  if (!status) {
    console.log("deploy: nothing to commit (no-op)")
    return { committed: false }
  }
  git(["commit", "-m", commitMessage || "deploy: publish widget"], siteDir)
  if (!push) return { committed: true, pushed: false }

  let lastErr
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      git(["push", "origin", `HEAD:${remoteBranch}`], siteDir)
      return { committed: true, pushed: true, attempts: attempt }
    } catch (err) {
      lastErr = err
      console.warn(`deploy: push attempt ${attempt} failed, rebasing on origin/${remoteBranch}`)
      try {
        git(["fetch", "origin", remoteBranch], siteDir)
        git(["rebase", `origin/${remoteBranch}`], siteDir)
      } catch (rebaseErr) {
        git(["rebase", "--abort"], siteDir)
        throw rebaseErr
      }
      if (attempt < 4) sleep(2000 * 2 ** (attempt - 1)) // 2s,4s,8s
    }
  }
  throw lastErr
}

/**
 * Derive an npm-safe package name and a human title from a real GitHub repo
 * name -- which allows characters (uppercase, underscores, periods) npm
 * package names don't. Mirrors the title-casing
 * `packages/create-grist-widget/bin/create-grist-widget.mjs` already applies
 * to its own CLI-provided `rawName`, so a repo named e.g. `Ask-Genial_Widget`
 * produces the same shape of package name / title a CLI user typing
 * `ask-genial-widget` would have gotten.
 */
export function deriveIdentity(repoName) {
  const packageName =
    (repoName || "")
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "grist-widget"
  const title = packageName
    .split("-")
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ")
  return { packageName, title }
}

// README.md's install-URL block. awesome-grist-widgets only registers a
// widget whose install URL its own repo states explicitly, so the first
// release writes it there (docs/history/2026-11-01-widget-lifecycle-plan.md,
// R1). A README without these markers is left alone.
const INSTALL_URL_START = "<!-- install-url:start -->"
const INSTALL_URL_END = "<!-- install-url:end -->"

/**
 * The GitHub Pages URL of the `/latest/` channel for `owner/repo`, the same
 * path plan() builds the release under. A `<owner>.github.io` repo would be
 * served at the domain's root, but the deploy refuses one
 * (`userSiteProblem`): that branch only names it. A custom Pages domain
 * isn't known here: edit the README line if the widget uses one.
 */
export function latestPagesUrl(ownerRepo) {
  const [owner, repo] = String(ownerRepo || "").split("/")
  if (!owner || !repo) return null
  const host = `${owner.toLowerCase()}.github.io`
  const base = repo.toLowerCase() === host ? `https://${host}/` : `https://${host}/${repo}/`
  return `${base}latest/`
}

/** README text with its install-URL block set to `url`; unchanged without the markers. */
export function withInstallUrl(readme, url) {
  const start = readme.indexOf(INSTALL_URL_START)
  const end = readme.indexOf(INSTALL_URL_END, start)
  if (start < 0 || end < 0) return readme
  const block = [
    INSTALL_URL_START,
    `**Install URL**, to paste into a Grist custom widget's URL field: <${url}>`,
    INSTALL_URL_END,
  ].join("\n")
  return readme.slice(0, start) + block + readme.slice(end + INSTALL_URL_END.length)
}

/**
 * The placeholder-identity edits, parameterized by a derived identity: the
 * ones `packages/create-grist-widget/bin/create-grist-widget.mjs` applies at
 * scaffold time, and the distribution repository's own name (below).
 * Each substitution is a plain string replace, so it's naturally a no-op
 * wherever the placeholder text is already gone -- a CLI-scaffolded repo
 * (whose name may legitimately differ from its GitHub repo name) is never
 * touched by this.
 *
 * Two placeholders: the template's own (`grist-widget-template-vite`, in a
 * copy of the template source), and the distribution repository's
 * (`grist-widget-template`, scaffolded under that name, in a "Use this
 * template" copy of it). The second is matched only where it names the
 * widget -- package.json's name, the README and CHANGELOG headings, the
 * page titles -- never in the README's link to the template repository.
 *
 * These edits are committed to `main` after the first release is built: the
 * widget's pages and manifest carry the new name from its next release.
 */
function identityEdits({ packageName, title }) {
  const heading = (name) => [`# ${name}\n`, `# ${packageName}\n`]
  return [
    ["package.json", [["grist-widget-template-vite", packageName], ['"name": "grist-widget-template"', `"name": "${packageName}"`]]],
    ["README.md", [["grist-widget-template-vite", packageName], heading("grist-widget-template")]],
    ["CHANGELOG.md", [["grist-widget-template-vite", packageName], heading("grist-widget-template")]],
    [
      "index.html",
      [
        ["<title>Grist Widget</title>", `<title>${title}</title>`],
        ["<title>Grist Widget Template</title>", `<title>${title}</title>`],
      ],
    ],
    ["src/app/App.tsx", [['title: "Grist Widget Template",', `title: "${title}",`]]],
    // The spec's title is the declaration's (create-grist-widget spec).
    ["SPEC.md", [["Grist Widget Template", title]]],
    // The page's title and the demo section's.
    ["public/demo/index.html", [["Grist Widget Template", title]]],
    // Where the widget lived before the src/app/ layout: a repo copied from
    // an older template repository still has it there.
    ["src/App.tsx", [['title: "Grist Widget Template",', `title: "${title}",`]]],
  ]
}

/** `text`, the content of `file`, with its placeholder identity replaced by `identity`'s. */
export function personalized(file, text, identity) {
  const subs = identityEdits(identity).find(([f]) => f === file)?.[1] ?? []
  return subs.reduce((out, [search, replace]) => out.split(search).join(replace), text)
}

/**
 * Establish the state every widget repo should start from, on its first
 * genuine release only (gated by the caller on `plan()`'s `firstRelease`):
 *
 *   0. If `repo` is given, rewrite the placeholder-identity spots (see
 *      `identityEdits`) to match the real repo name -- the piece "Use this
 *      template" skips entirely, since it copies the repo verbatim and never
 *      runs the CLI's own rename step. Folded into the same commit as the
 *      version reset below, not a separate one.
 *   1. Reset package.json's version to 0.0.1. The first release already
 *      published v0.0.1 (forced by plan() regardless of package.json), but a
 *      repo copied via GitHub's "Use this template" still carries the source
 *      template's inherited canary version in the file (found live: a copy
 *      shipped 0.2.23) -- so its *next* release would jump straight to
 *      v0.2.24 instead of a clean v0.0.2. Rewriting the file to 0.0.1 here,
 *      committed to main, makes the next bump land on 0.0.2. A CLI scaffold
 *      already ships 0.0.1, so this is a no-op there.
 *   2. Branches that aren't the widget's own history go: a "Use this
 *      template" copy inherits the source template's branches, each with a
 *      history of its own, unrelated to this repository's `main`. So:
 *      - a branch other than main, dev and gh-pages is deleted only when it
 *        shares no history with `main`; one that does is someone's work
 *        (a person's, an agent's), and stays;
 *      - `dev` moves to `main`'s tip when that is a fast-forward (a CLI
 *        scaffold: dev == main before the version-reset commit), is
 *        force-reset only when its history is unrelated to `main`'s, and
 *        otherwise stays as it is, with commits of its own that the next
 *        release brings to `main` (ADR 0026, decision 4: no push that
 *        loses work).
 *
 * Operates on `repoDir`, the repo's own checkout -- a different directory
 * than the gh-pages `siteDir` every other function here works with. The
 * version-reset commit re-triggers this workflow on main, but that run sees
 * a genuine release already published (firstRelease=false) and skips both
 * the release and this reset, so there's no loop.
 */
export function resetBranchesIfFirstRelease(
  repoDir,
  repo,
  keep = ["main", "dev", "gh-pages"],
  ownerRepo = process.env.GITHUB_REPOSITORY,
) {
  const changedFiles = new Set()
  const renamedFiles = []

  if (repo) {
    const identity = deriveIdentity(repo)
    for (const [file] of identityEdits(identity)) {
      const p = join(repoDir, file)
      if (!existsSync(p)) continue
      const before = readFileSync(p, "utf8")
      const after = personalized(file, before, identity)
      if (after !== before) {
        writeFileSync(p, after)
        changedFiles.add(file)
        renamedFiles.push(file)
      }
    }
  }
  const identityReset = renamedFiles.length > 0

  // The install URL, for registries and for whoever reads the README.
  let installUrl = null
  const readmePath = join(repoDir, "README.md")
  const url = latestPagesUrl(ownerRepo)
  if (url && existsSync(readmePath)) {
    const before = readFileSync(readmePath, "utf8")
    const after = withInstallUrl(before, url)
    if (after !== before) {
      writeFileSync(readmePath, after)
      changedFiles.add("README.md")
      installUrl = url
    }
  }

  let versionReset = false
  const pkgPath = join(repoDir, "package.json")
  if (existsSync(pkgPath)) {
    // Re-read after any identity edit above, so a rewritten `name` survives
    // this JSON round-trip instead of being clobbered by it.
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8"))
    if (pkg.version !== "0.0.1") {
      pkg.version = "0.0.1"
      writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n")
      changedFiles.add("package.json")
      versionReset = true
    }
  }

  if (changedFiles.size > 0) {
    const parts = []
    if (identityReset) parts.push("personalize scaffold")
    if (installUrl) parts.push("write install URL")
    if (versionReset) parts.push("reset version to 0.0.1")
    git(["add", ...changedFiles], repoDir)
    git(
      [
        "-c", "user.name=github-actions[bot]",
        "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com",
        "commit", "-m", `chore: ${parts.join(" + ")} for a clean first release`,
      ],
      repoDir,
    )
    git(["push", "origin", "HEAD:refs/heads/main"], repoDir)
  }

  // The whole history, to tell the widget's own branches from inherited ones.
  if (git(["rev-parse", "--is-shallow-repository"], repoDir) === "true") git(["fetch", "--quiet", "--unshallow", "origin"], repoDir)
  git(["fetch", "--quiet", "--prune", "origin", "+refs/heads/*:refs/remotes/origin/*"], repoDir)
  // "unrelated" only when git says there is no common ancestor (exit 1):
  // any other failure keeps the branch.
  // GitHub's template copy starts each copied branch as one parentless
  // commit: only that is the source template's, and only that goes. An
  // unrelated branch with more (someone's work on an inherited dev, a
  // deliberate orphan branch) stays.
  const history = (ref) => {
    try {
      execFileSync("git", ["merge-base", "HEAD", ref], { cwd: repoDir, stdio: "ignore" })
      return "shared"
    } catch (e) {
      if (e?.status !== 1) return "unknown"
      try {
        return git(["rev-list", "--count", ref], repoDir) === "1" ? "inherited" : "unrelated-with-work"
      } catch {
        return "unknown"
      }
    }
  }
  // The branches as this fetch saw them, each with the commit it was at: a
  // push after the fetch makes the lease below refuse, and the branch stays.
  const branches = new Map(
    git(["for-each-ref", "--format=%(refname:lstrip=3) %(objectname)", "refs/remotes/origin"], repoDir)
      .split("\n")
      .filter(Boolean)
      .map((line) => line.split(" "))
      .filter(([name]) => name && name !== "HEAD"),
  )
  const leased = (args) => {
    try {
      git(args, repoDir)
      return true
    } catch {
      return false
    }
  }
  const deletedBranches = []
  const keptBranches = []
  for (const [b, sha] of branches) {
    if (keep.includes(b)) continue
    if (history(`refs/remotes/origin/${b}`) === "inherited" && leased(["push", `--force-with-lease=refs/heads/${b}:${sha}`, "origin", `:refs/heads/${b}`])) {
      deletedBranches.push(b)
    } else {
      keptBranches.push(b)
    }
  }
  let dev
  let devKeptBecause = null
  if (!branches.has("dev")) {
    dev = leased(["push", "origin", "HEAD:refs/heads/dev"]) ? "created" : "kept"
    if (dev === "kept") devKeptBecause = "push-refused"
  } else {
    const devHistory = history("refs/remotes/origin/dev")
    let ancestor = false
    if (devHistory === "shared") {
      try {
        execFileSync("git", ["merge-base", "--is-ancestor", "refs/remotes/origin/dev", "HEAD"], { cwd: repoDir, stdio: "ignore" })
        ancestor = true
      } catch {
        ancestor = false
      }
    }
    if (devHistory === "inherited") {
      dev = leased(["push", `--force-with-lease=refs/heads/dev:${branches.get("dev")}`, "origin", "HEAD:refs/heads/dev"]) ? "reset" : "kept"
      if (dev === "kept") devKeptBecause = "push-refused"
    } else if (ancestor) {
      dev = leased(["push", "origin", "HEAD:refs/heads/dev"]) ? "fast-forwarded" : "kept"
      if (dev === "kept") devKeptBecause = "push-refused"
    } else {
      dev = "kept"
      devKeptBecause = devHistory === "unknown" ? "history-unknown" : "own-commits"
    }
  }
  return { deletedBranches, keptBranches, dev, devKeptBecause, devReset: dev !== "kept", versionReset, identityReset, renamedFiles, installUrl }
}
