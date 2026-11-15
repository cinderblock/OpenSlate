# Org-signed slates in the public catalog

## Goal

Let an organization get **its own signed slate** into the public catalog
(`openslate-public-endorsements`, published at `catalog.openslate.us`), so it
replaces the researcher's secondhand report of that same organization. Before
this, the catalog held researcher-signed reports only, so an org that signed
its own slate got nothing visible for it. This was the #1 blocker for the
first group signing its own slate (Silicon Valley DSA is the test case; found
in the 2026-11-14 signing run-through).

Done means:

- An org has a documented, volunteer-friendly way to submit a signed slate.
- The catalog verifies it against the org's key and lists it as signed by the org.
- The researcher report for the same org and election is marked superseded.
- The app shows the org-signed entry as "signed by them" and stops counting the
  report twice.
- No central server (static files plus CI), signed data keeps its paths, and
  existing apps keep working.

Tracked by the OpenSlate `ISSUES.md` entry "An organization can't get its own
signed slate into the public catalog" (claimed in `405d93b`, removed when done).

## Environment / context

- OpenSlate: `C:\Users\camer\git\Personal Projects\OpenSlate` (app `apps/web`,
  `packages/core`, `packages/cli`). Shared working tree: other threads have
  uncommitted edits; stage only this thread's hunks.
- Catalog: `C:\Users\camer\git\Personal Projects\openslate-public-endorsements`.
  CI (`publish.yml`) clones OpenSlate at `.openslate-version`, runs
  `sign --batch`, `firsthand.ts --index`, `keep-unchanged.ts`,
  `verify-signed.ts`, `build-site.ts`, then deploys Pages and commits the
  `catalog-site` branch (Cloudflare Workers Builds deploys it). Both repos are
  public, so Actions are free.
- SPEC §3.9 (consumer requirements: prefer a firsthand slate from
  `attribution.of`, offer to supersede) and §7.1 (a firsthand slate SHOULD
  supersede secondhand reports for the same (election, jurisdiction, subject)).

## Decisions already made (don't re-ask)

- **Submission route: a pull request that adds one file**,
  `orgs/<slug>/<election>/firsthand.slate` (the signed token), made from
  GitHub's web UI (new file, paste, Propose changes), with the app's private
  feedback as the no-GitHub fallback. Why: the signed token lives in git with
  history, the maintainer's merge is the human check that the key is really
  the org's, and it needs no server. Rejected: an issue with the token (GitHub
  caps an issue body at 65,536 characters; SVDSA's token is 174,014) and a URL
  the catalog's CI fetches (siliconvalleydsa.org is WordPress behind
  Cloudflare and answers bots 403; fetched content would change without
  review). A scheduled URL follower can be added later on the same layout.
- **The org's key is pinned in `orgs/<slug>/meta.yaml`** under `keys:`, each
  with how the maintainer confirmed it. CI refuses a `firsthand.slate` whose
  signer isn't listed. A new key needs out-of-band confirmation in review.
- **The researcher report stays published and is marked, not dropped.** Its
  `signed.slate` keeps its path (other slates may adopt it by reference), and
  its catalog entry gains `superseded_by` naming the firsthand entry's path.
- **The app merges the org's own slate and the reports of it into one
  source**, keyed by the reports' `of:` id, using the keys the *default*
  catalog vouches for (`reported_as` on the org's entry, kept in
  localStorage `openslate.orgKeys.v1`). Follow choices carry over. A pasted
  slate merely claiming an org's name stays its own source, so nobody can
  sign their way into an org's name. Within one source the org's own slate
  speaks over a report on every race both cover; the report fills the rest
  (SPEC §7.1's per-subject rule).

## Plan / steps

All done; see "What shipped".

## What shipped

- OpenSlate `e737104`: core `catalogEntry()` (shared by `sign --batch` and
  the catalog) and `CatalogIndexEntry` with `reported_as` / `superseded_by`.
- OpenSlate `3706fa0`: `apps/web/src/lib/orgKeys.ts` (+ `orgKeysStore.ts`),
  `withOrgKeys` in the three slate pipelines (My ballot, the catalog worker's
  lineUp, WebMCP), `speakingSlates` in collate (own slate over report, then
  newest), lean and Sources panel counting each race once, Sources row
  "signed by them, with N more from …'s report of them", catalog browser
  rows keyed by path, superseded report hidden, following the org's slate
  imports its report too, header links SUBMIT.md.
- Catalog `914664f`: `scripts/firsthand.ts` (check + `--index`), wired into
  `verify.yml` and `publish.yml`; `verify-signed.ts`; extras/evidence keyed
  by path; index.html wording; `SUBMIT.md` (volunteer guide + maintainer
  checklist); README section "Organizations' own slates"; OpenSlate pinned
  at `3706fa0`.

## Findings / gotchas

- `catalog-extras.ts` keyed logo and lean by `${slug}/${election}`, which a
  firsthand entry for the same org and election collides with: now by path.
- The app keyed every count and follow on a source id: `of:<uri>` for a
  report, `key:<issuer>` for a firsthand slate, so without the merge the org
  counted twice and the voter's follow choice didn't carry over.
- CatalogBrowser's `isImported` matched by source id, so with the merge,
  having the report looked like having the org's slate: firsthand entries
  are now matched by signer key.
- The catalog worker can't read localStorage (`test/catalogWorker.test.ts`
  forbids `localStore.ts`), so org keys are passed into `lineUp` in the ask.
- Old app builds still see both SVDSA entries and would count the org twice
  until they reload; the web app deploys from master, so that's cached tabs
  and the desktop build only.
- End-to-end check (2026-11-14, scratchpad copy of the catalog, throwaway
  "SVDSA" key signing 120 of the report's 158 picks): CI steps all pass;
  index and the `us/ca` shard list both entries, the report `superseded_by`
  the org's; a headless browser on the dev app pointed at that catalog shows
  one catalog row "120 positions · signed by them", and after Follow one
  Sources row "158 positions · signed by them, with 38 more from … report of
  them".

## Progress log

- [x] 2026-11-14 Claimed the ISSUES.md entry (`405d93b`).
- [x] Core entry builder (`e737104`)
- [x] App supersession + wording (`3706fa0`)
- [x] Catalog intake + CI + docs (`914664f`)
- [x] End-to-end check (above); pushed both repos; pin bumped
- [x] Catalog publish run on `914664f` green (run 43689511779: 413
      verified, 0 org slates yet; Pages deployed; `catalog-site` got
      `794312c` for Cloudflare Workers Builds to deploy)
- [x] ISSUES.md entry removed

## Follow-ups (not in scope here)

- Domain attestation in the app: its own ISSUES.md entry. The catalog's PR
  check already looks for the key in the org's `/.well-known/openslate.json`.
- A "Download .slate" file / short link (gap 3 of the run-through) would let
  SUBMIT.md say "upload the file" instead of "paste the text".
- Optionally an issue form whose workflow takes an attached file and opens
  the PR for the org.

## Open questions for the user

(none)

## Things not to do

- Don't copy the 2028 strategy plan (on the Desktop) into the repo.
- Don't move or rename any existing `signed.slate`.
- Don't take on domain attestation here; it has its own ISSUES.md entry.
- Don't believe `reported_as` from a catalog the voter typed in.
