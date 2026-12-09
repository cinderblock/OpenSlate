# Docs rewrite (Gemini 4 Neon)

## Goal
Rewrite README.md and the other docs so they scan: short paragraphs, clear
headings, bullets, no walls of text. Same facts, nothing invented.

## Scope
- README.md (root): full rewrite; deep detail moves to `docs/` pages, not deleted.
- apps/desktop/README.md, apps/server/README.md, packages/core/README.md, docs/PORTING.md: rewrite.
- SPEC.md: editorial only (structure, shorter sentences); no normative change.

## Decisions already made
- Neon writes the copy (user, 2026-12-08). Claude reviews the diff for accuracy and commits.
- Runs in a dedicated worktree so the shared tree's other threads aren't touched.

## Must keep accurate
Alpha warning, privacy/usage-statistics and feedback disclosures, license and
disclaimer, deployment and run commands, the "How OpenSlate compares" facts.

## Findings
- Neon invented feed counts ("25 state feeds", "15 county feeds") in the
  README; replaced with a count-free phrase so it can't go stale.
- SPEC: "statewide district families" changed meaning; restored. RFC 2119
  keyword counts match the original (MUST 49, MUST NOT 17, SHOULD 46,
  SHOULD NOT 7, MAY 24).
- Neon flagged, untouched (spec vs code, needs a decision, not a doc edit):
  SPEC §6.2 rejects `typ != "openslate+jws"`, but core and PORTING only warn;
  SPEC §4's value-type list predates integer/boolean fields (`rank`,
  `vote_for`, `retention`, `incumbent`).

## Progress
- [x] Neon rewrite in worktree
- [x] Claude accuracy review of the diff (facts, links, endpoints)
- [x] Commit, push, confirm checks
