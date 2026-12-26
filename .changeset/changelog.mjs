// Changesets' own changelog, without the list of dependencies that moved: every
// package here shares one number (ADR 0038), so each entry would end with it.
import changelog from "@changesets/cli/changelog"

export default { ...changelog, getDependencyReleaseLine: () => "" }
