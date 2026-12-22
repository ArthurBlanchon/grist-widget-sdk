// The CLI's help, printed by `create-grist-widget --help` and shown as the
// docs' CLI reference (apps/www's <CliHelp />): one text, so the two can't
// disagree. The site bundles this file: keep it a plain string, with no
// import, or the docs' build breaks.

export const HELP = `create-grist-widget — scaffold a Grist custom widget, offline

Usage:
  npm create grist-widget <name> [options]       Scaffold into ./<name>
  create-grist-widget create <name> [options]    Same as above, explicit
  create-grist-widget init [options]             Scaffold into the current directory
  create-grist-widget update [--dry-run] [--no-pr] [--branch <name>] [--min-age-days <n>] [--json] [--try]
                                                 At origin/dev: the newest create-grist-widget and
                                                 grist-widget-sdk at least 7 days old, installed exactly,
                                                 upgrade run, committed on a branch and opened as one pull
                                                 request into dev (with gh). --min-age-days only waits
                                                 longer. --try (sdk-update.yml): commits kept local,
                                                 no origin check, no push
  create-grist-widget upgrade [--force] [--json] Bring the template's files up to this CLI's
                                                 (run it on dev, in a widget: pnpm exec create-grist-widget upgrade);
                                                 --force overwrites a src/main.tsx or file of the widget's own;
                                                 --json prints its report as one JSON line
  create-grist-widget demo [--port <n>]          Open the widget in a real Grist on this machine
                                                 (needs Docker; in a widget: pnpm demo)
  create-grist-widget demo --save                Write public/demo/: the widget's demo page and
                                                 document, a real Grist from static files (Docker)
  create-grist-widget release <patch|minor|major> [--branch <name>] [--no-pr]
                                                 At origin/dev: bump the version, write CHANGELOG.md from
                                                 what dev has that main doesn't, commit on release/v<version>
                                                 and open its pull request into dev (with gh); merging it,
                                                 then dev into main, releases (in a widget: pnpm release minor)
  create-grist-widget protect [--dry-run]        After the first release: the repository's rulesets
                                                 (main, dev, tags), private vulnerability reporting
                                                 and GitHub Pages, with your gh CLI
  create-grist-widget check [<widget dir>...] [--axe] [--themes] [--strict-console] [--standard]
                           [--baseline <dir>] [--browser chromium|firefox] [--build] [--out <dir>]
                                                 The widget's build (dist/) in a real Grist (Docker):
                                                 it renders, with no uncaught error; --axe, --themes,
                                                 --strict-console and --standard add the catalog's
                                                 criteria, --baseline <gh-pages checkout> compares it
                                                 with its last release, pixel by pixel; --browser firefox
                                                 opens it in Firefox instead of Chromium. Needs
                                                 playwright and axe-core in the widget's devDependencies
  create-grist-widget spec [<widget dir>...]     The widget's SPEC.md against its tests and its declaration:
                                                 every acceptance criterion (**AC-1**) is named by a test
                                                 (it("AC-1 …")) or says "(no test: <why>; proof: <where>)";
                                                 its Columns table, title and access are the declaration's;
                                                 AC-volume, when the spec lists it, has a test that calls
                                                 expectVolume() (in a widget: pnpm spec)
  create-grist-widget verify-release <version url> [--channel <url>]... [--version <x.y.z>] [--wait <s>]
                                                 After a deploy: the version's folder and the files it
                                                 references answer, each channel (/latest/) serves the
                                                 same build, and its metadata names --version
  create-grist-widget release-check [--site <gh-pages checkout>] [--head <sha>] [--base-ref <ref>]
                           [--repo <name>] [--owner-repo <owner/repo>]
                                                 On a pull request into main (ci.yml runs it): a build
                                                 that differs from the published v<version>/ needs a
                                                 new version, and the version's commit comes last
  create-grist-widget manifest --base <path> [--dist <dir>] [--owner-repo <owner/repo>]
                                                 Write <dist>/grist-widget.json (default dist/), the
                                                 widget's Grist manifest (run by the deploy workflow
                                                 after vite build; --owner-repo defaults to
                                                 $GITHUB_REPOSITORY)

Options (create / init):
  --yes            Skip interactive prompts, use defaults/flags only
  --no-install     Don't run the package manager install automatically
  --pm <name>      Install with this package manager instead of pnpm (the
                    widget's workflows use pnpm and only read its lockfile)
  --name <name>    (init only) Widget name — default: the current directory's name
  --force          (init only) Overwrite files that already exist and differ
                    from the template

  --help, -h       Show this help
  --version, -v    Show this CLI's version

Every widget starts from the template. For patterns (drag and drop, writes,
attachments, maps…), read a catalog widget's spec, code and tests:
https://gristwidgets.com/widgets/

Note: "create", "init", "upgrade", "demo", "release", "protect", "manifest",
"list" and "use" are themselves valid widget names: use
"create-grist-widget create <name>" for one of those.`
