// What `release` and `update` share: a change goes into dev as a branch of
// its own and a pull request, never a push to dev (ADR 0026, decisions 3
// and 4), so a person and an agent kept to its own branches do it the same
// way.

/** Why `name` can't be the branch, or null. `flag` names the option in the message. */
export function branchNameProblem(name, flag = "--branch") {
  if (!/^[A-Za-z0-9._/-]+$/.test(name) || name.startsWith("-") || name.startsWith("/") || name.endsWith("/") || name.endsWith(".lock") || name.includes("..") || name.includes("//")) {
    return `${flag} takes a branch name`
  }
  // What git check-ref-format refuses that the pattern above lets through.
  if (name.split("/").some((part) => part.startsWith(".") || part.endsWith(".lock")) || name.endsWith(".")) return `${flag} takes a branch name`
  if (/^(refs|heads|remotes|origin)\//.test(name) || name === "HEAD") return `${flag} takes a plain branch name, without refs/, heads/, remotes/ or origin/`
  if (["main", "dev", "gh-pages"].includes(name)) return `${flag} takes a branch of its own, not main, dev or gh-pages: the change reaches dev by its pull request`
  return null
}

const firstLines = (e, n = 6) =>
  String(e?.stderr || e?.message || e)
    .trim()
    .split("\n")
    .slice(0, n)
    .join("\n")

/**
 * Pushes `branch` and opens its pull request into `base` with gh.
 * `{ pushed, url, error }`: no gh, or gh signed out, leaves `url` null with the branch pushed.
 * `exec(cmd, args)` runs a command in the repository and returns its stdout.
 */
export function pushAndOpenPr(exec, { branch, base = "dev", title, body }) {
  try {
    // Spelled out, so no short-name lookup can land it on another ref.
    exec("git", ["push", "--quiet", "-u", "origin", `refs/heads/${branch}:refs/heads/${branch}`])
  } catch (e) {
    return {
      pushed: false,
      url: null,
      error: `the push of ${branch} was refused:\n${firstLines(e)}\nA branch of that name may already be on origin; a change to .github/workflows/ needs a token with the workflow scope; an agent kept to its own branches passes --branch <one of them>.`,
    }
  }
  // The repository of origin, named: gh would otherwise prefer an upstream remote (the template's, say).
  let repo = null
  try {
    repo = githubRepoUrl(exec("git", ["remote", "get-url", "origin"]).trim())?.replace("https://github.com/", "") ?? null
  } catch {
    // No origin URL: gh picks.
  }
  try {
    const url = exec("gh", ["pr", "create", "--base", base, "--head", branch, "--title", title, "--body", body, ...(repo ? ["--repo", repo] : [])]).trim()
    return { pushed: true, url: url || null, error: null }
  } catch {
    return { pushed: true, url: null, error: null }
  }
}

/** `https://github.com/owner/repo` from a remote URL (https or ssh), or null. */
export function githubRepoUrl(remote) {
  const m = /github\.com[/:]([^/]+)\/([^/]+?)(?:\.git)?\/?$/.exec(remote ?? "")
  return m ? `https://github.com/${m[1]}/${m[2]}` : null
}
