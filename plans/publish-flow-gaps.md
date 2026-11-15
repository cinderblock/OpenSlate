# Publish flow gaps (from the 2026-11-14 signing run-through)

## Goal

Fix three gaps a chapter hit when taking over its catalog report and signing it with its own
key (Silicon Valley DSA was the test case). Each has an `ISSUES.md` entry:

1. **Copying another slate in Compose drops its labels and context.** A copy should keep the
   group's own words: each position's `label`, the label definitions, and the slate context
   where it makes sense.
2. **A full slate can only be shared as a 174 KB block of text.** Add a file download, a
   shareable link that needs no central server, and a QR that fails gracefully when the slate
   won't fit. (Lower priority: a passphrase-encrypted identity backup.)
3. **The Identities page only makes unnamed individual keys, with no backup prompt.** Reuse
   Compose's `CreateIdentity`.

Background: the "Signing run-through" section of `C:\Users\camer\Desktop\plans\openslate-2028.md`
(kept outside the repo).

## Environment / context

- Web app: `apps/web` (React, TanStack Router with **hash history**, so every app URL is
  `https://openslate.us/#/…` and the fragment never reaches a server).
- Run-through scripts (headless Playwright against live openslate.us):
  `C:\Users\camer\AppData\Local\Temp\claude\6c5ca3f7572ec4e4\ca966580-89c1-4f0f-ad5d-e2e05dc007af\scratchpad\runthrough\`
  (`lib.mjs`, `step1.mjs`–`step5.mjs`, `compare.ts`, `theirs.slate`, `officerA-token.txt`).
  Verification here runs the same steps against a local `vite` build, headless only.
- Another thread owns catalog intake for org-signed slates (catalog repo, the app's catalog
  and supersession code: `CatalogBrowser`, `catalog*.ts`, `supersession`). Stay out of it.

## Decisions already made (don't re-ask)

- No central server, hard rule. A share link can't point at storage we run.
- Plan doc lives here in the repo; the 2028 plan stays outside.

## Design

### 1. Copy keeps labels and context

- `copiedPositions(chosen, slate)` keeps `label`. A position that leaned on the source slate's
  `context` for its `subject.jurisdiction` / `subject.election` gets them written into its
  subject, since the copy no longer sits under that context.
- On Add (copy), the source slate's label definitions join **My labels** (`myLabelsStore`):
  new ones appended in the source's order, with their descriptions. A label the user already has
  keeps the user's own description. A new label's local default stance is set only when every
  copied position with it shares one stance (it's never read out of the label's words, SPEC
  §3.17). Labels that the copy uses but the source never defined still publish via `labelsFor`.
- Slate context: Compose gets an "About this slate" title and area (`context.title`,
  `context.jurisdiction`). A copy fills them from the source's context when they're empty; the
  signer sees and can change them before signing.

### 2. Sharing a big slate

- **Download**: a `.slate` file (the token as text, which Sources → "open a file" already
  reads). Name from the issuer and election.
- **Share sheet**: `navigator.share({ files })` where the browser supports it, so phones can
  hand the file to Messages, email or chat directly.
- **Link that carries the slate**: `https://openslate.us/#/sources?slate=<packed>`, where
  `packed` is the token's three parts as bytes, deflate-raw compressed, base64url, with a
  version prefix. Lives in the fragment, so no server sees it. The run-through slate packs to
  about 32 KB (from 174 KB): fine in email and most chats, too long for SMS. The page says so.
- **Short link to a hosted file**: `https://openslate.us/#/sources?from=<url>`. The org posts
  the downloaded file anywhere that allows cross-origin reads (GitHub Pages, a Gist, Netlify,
  Cloudflare Pages); Compose checks the address from the browser before offering the link.
  If a voter's fetch fails, Sources says why and links to the file to download and open.
- **QR**: encodes the link (so a phone camera opens the app), only offered when it fits.
  When it doesn't, the button says why and points at download/link. `QrDialog` also catches
  the "too big" error instead of showing an empty box.
- Sources opens on `?slate=` / `?from=` with the Add section's paste tab, pre-filled and
  verified, ready for "Add to my sources".

### 3. Identities page

- Replace the name box + `generate()` with `CreateIdentity` (name, kind, backup step).

## Progress log

- [x] Plan written, three issues claimed in `ISSUES.md`
- [x] 1. Copy keeps labels, label definitions, context (+ tests): `8e72e20`. Verified headless
  on a local dev build: 158/158 labels, 8/8 definitions with descriptions, context title and
  area, signature valid (`rt/copy.mjs` + `compare.ts`).
- [x] 3. Identities page uses `CreateIdentity`: `9a995f9`. Verified headless
  (`rt/identities.mjs`): named organization key, backup download, Done, "+ New identity" with
  Cancel.
- [ ] 2. Download, share sheet, packed link, hosted-file link, QR fallback (+ tests)
- [ ] Headless run-through against a local build
- [ ] README / SPEC touch-ups, issues closed
- [ ] (lower priority) Passphrase-encrypted identity backup

## Findings / gotchas

- Run-through token: 174,014 chars; payload JSON 130,346 bytes; deflate-raw of the payload
  24,102 bytes (about 32 KB as base64url). Deflating the base64 token instead gives 38.5 KB, so
  pack the decoded bytes.
- The SVDSA report's `context`: election `2026-11-03`, jurisdiction `us/ca/santa-clara-county`,
  a title. Its positions all carry their own jurisdictions (34 distinct, some outside the
  county), so the context jurisdiction is the org's home area, not a bound on its positions.
- Its 8 labels map one-to-one onto stances in practice (e.g. all 119 "Recommended" are
  `lean_for`).

- `openslate adopt --mode copy --into` (CLI) keeps labels but doesn't carry the source's
  `labels` definitions or context. Not fixed here: another thread has uncommitted edits in
  `packages/cli/src/index.ts`. Logged in `ISSUES.md`.
- Headless scripts for this thread live in this session's scratchpad `rt/`
  (`C:\Users\camer\AppData\Local\Temp\claude\6c5ca3f7572ec4e4\348bff96-bbc5-4b7f-8785-fcd864f2af35\scratchpad\rt\`).
  The `BASE` env var picks the site (default: a local `vite --port 5391`).

## Open questions for the user

(none yet)

## Things not to do

- Don't add a relay or link shortener: that's a central server.
- Don't touch the catalog intake/supersession code (other thread).
