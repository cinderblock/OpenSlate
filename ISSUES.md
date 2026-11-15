# Issues

## Sources: 9 catalog entries never count as imported

Seen 2026-11-06, about 2:25 PM PST (22:25Z), on a fresh profile against the
local build. Sources → "Import the other 383 to compare" finishes with
"Imported 383", then offers "Import the other 9 to compare"; pressing it says
"Imported 9" and still offers the same 9, every time. `CatalogBrowser.tsx`
`isImported` keys an entry by `sourceIdOf(entry)|entry.election` and the
imported side by each slate's `source.id|electionOf(position)`, so an entry
whose slate's id or elections don't match its index entry never shows as
imported. Matters because the button never reaches "All shown are imported",
and those rows keep offering Follow for something already there.

## Cited endorsement sources already gone, or answering a bot page

Seen 2026-10-30, about 3:15 AM PDT (10:15Z), by `experiments/signed-source-capture/03-survey-hosts.ts`
(one GET, honest user agent; full results in that directory's `results/host-survey.json`). These are
URLs cited in `openslate-public-endorsements`, whose slates are live:

- 404 from two clients: `cragop.org/2026/03/21/california-republican-assembly-june-2026-primary-election-endorsements/`
  (94 positions), `sfgop.org/nov-2026-endorsements` (25), `sfyimby.org/endorsements/2026-primary-election/` (10).
- 404 from one client, the second failed to connect: `oaklandrisingaction.org/homepage/2026-oakland-progressive-voter-guide/`
  (20), `www.peaceandfreedom.us/index.php/news/elections-campaigns/november-2026-voting-guide` (22).
- 403: `www.nfib.com`, `www.plannedparenthoodaction.org`.
- 200 with a 212-byte body instead of the page: `www.sierraclub.org`.

Why it matters: a voter following `source` finds nothing, or a different page. Four of the five
404s have Wayback copies, so `source` could fall back to them. A 403 or a stub may be aimed at
scripts only.

## The publish workflows write the signing key to the runner's disk

`openslate-public-endorsements/.github/workflows/publish.yml`, step "Stage signing key from secret",
writes `OPENSLATE_SIGNING_KEY` to `$RUNNER_TEMP/signing/key.json` so `sign --key` can read it. The
project rule is that the key never touches disk, and `sign` only accepts a path today. The runner is
ephemeral, so this is lower risk than it sounds, but the rule and the workflow disagree. The ballot
repo's `publish.yml` does the same with `OPENSLATE_GUIDE_SIGNING_KEY`.

## The catalog files many parties and papers as plain `organization`

Seen 2026-10-30 in `bundle.json`: 339 of 390 entries say
`attribution.of.kind: "organization"`, among them dozens of county parties
("Alameda County Democratic Party", "Republican Party of Orange County"),
editorial boards ("Los Angeles Times Editorial Board") and papers ("The Press
Democrat", "Marin Independent Journal", "San Mateo Daily Journal"). The web app
works around it with name rules in `apps/web/src/lib/raceTally.ts`
(`sourceGroup`), but a paper with no "editorial board" in its name lands in
*Other groups* on All slates, and the rules are a guess at what the data should
say. Fix it in `openslate-public-endorsements`, where each org is scraped.

## The archive workflow's hourly schedule skips slots

Seen 2026-10-30, about 8:50 PM PDT (2026-10-31 03:50Z), in `gh run list` for
`openslate-source-captures`. `archive.yml` has fired on schedule at 3:33 PM and 7:37 PM PDT
(22:33Z, 02:37Z). The 4:30, 5:30 and 6:30 PM PDT slots (23:30Z, 00:30Z, 01:30Z) left no run, each
falling inside another run. The 8:30 PM PDT slot (03:30Z) had none 18 minutes later, with nothing
running. `plans/archive-org-snapshots.md` forecasts the first pass from hourly runs.

## June primary slates quote nothing and cite nothing

Seen 2026-11-03 in `openslate-public-endorsements`. `orgs/courage-california/2026-06-02`,
`orgs/la-forward/2026-06-02` and `orgs/reform-california/2026-06-02` have no `evidence/` and no
`source` on any position (17, 36 and 27). Five of their statements are the researcher's own words
("Dual endorsement with Chad Bianco.", "Recommended to block Spencer Pratt."). `verify-positions`
requires a source, and checks quoting, only in bundles with evidence, so these pass.

Why it matters: a statement with no source can't be checked or read in full, which is what
`plans/statement-truncation.md` set out to rule out. The election is past, but the slates are
still published.

## Statements the quoting check can't see

Seen 2026-11-03: `verify-positions` with the private store reports 1,345 statements "not found in
the evidence text". Without it (CI), saved news pages are skipped, and it's 1,829. The
whole-passage check (`scripts/lib/quote-bounds.ts`) only judges quotes it can find, so a cut quote
whose words differ slightly from the evidence (a typo, a different capture, a paraphrase in quotation
marks) isn't checked. Neither is a hard wrap just before a capitalised word in unfenced evidence
(`scripts/lib/evidence-text.ts`).

Why it matters: these are the gaps left in "a statement can't cut its source short". Listing the
not-found statements per bundle, as `review/unanchored.md` does for anchoring, would show which
are quotes.

## Local contest order is guessed outside San Mateo, and San Mateo's is hand-entered

Seen 2026-11-03, checking a San Mateo County ballot (`plans/ballot-order-san-mateo-check.md`).
Local measures sort by letter, except San Mateo, whose order is typed into
`apps/web/src/lib/regions/us-ca/countyDrawings.ts` (`measures`) from the county's drawing PDF. San Mateo's
ballot printed L, AA, J, U, so letter order is wrong there, and likely in other counties. Local
offices use §13109 patterns, also unchecked against a real ballot.

Why it matters: the voter copies picks down in this order. The user, as site manager, never wants to
maintain it by hand: the order should come from official data, carried in the signed ballot
listings (a contest's place in the county's ballot, SPEC §3.14), not from app code. Candidate
sources: each county's sample ballots (PDF per ballot type, or the voter-guide lookup), the county's
election-night results / Statement of Votes Cast (exported from the election system in its contest
order), and the Civic/VIP feed's `ballotPlacement` (already found wrong for LA: `plans/ballot-order.md`).


## A county's "County" results group pulls every local contest onto a place (Sonoma, Ventura)

Seen 12:29 PM PST 2026-11-04 (20:29Z), headless on openslate.us (`plans/county-results.md`).
`contestsForPlace` (`apps/web/src/lib/regions/us-ca/countyResults.ts`) takes any contest whose category is
`County` as one the whole county votes on (added in `f918124` for LA's groups). But Sonoma's
Clarity feed files all 37 non-state contests under `County` (Calistoga, Two Rock, Windsor school
boards, Santa Rosa council districts, supervisors), so a Santa Rosa place got 41 local races.
Ventura's `County` group holds "Kern County Board of Education Trustee Area 7" and trustee-area
seats, which an Oxnard place got. Reproduce: a place `{ localities: ["us/ca/santa-rosa",
"us/ca/sonoma-county"] }` with county Sonoma on the Results page, or `contestsForPlace` on
Sonoma's `summary.json`.

Why it matters: the matcher is meant to be over-inclusive, but here the voter has to remove dozens
of races that aren't theirs. LA's `County Measures` / `Sheriff` groups are truly countywide;
a bare `County` category isn't.


## Iowa's townships aren't found

Seen 2026-11-10 (`plans/national-scale.md`). Towns and townships are found in twenty states now
(`apps/web/src/lib/towns.ts`): the county subdivisions the Census marks as governments of their
own (`FUNCSTAT` `A` or `B`). Iowa's 1,598 townships are marked `G` (subordinate to the county),
so `apps/web/scripts/build-geo.ts` and the address relay leave them out, though Iowa elects
township trustees and clerks. New York City's five boroughs are `G` too, and must stay out.

Why it matters: a race filed under an Iowa township's path isn't placed on anyone's ballot by a
lookup. Taking `G` for Iowa alone (state FIPS 19) would do it; check a real Iowa ballot first.


## The desktop app's offline catalog copy reads the catalog whole

`apps/web/scripts/snapshot-catalog.ts` downloads `index.json` and `bundle.json` and every entry.
The catalog also publishes `shards.json` now (one shard per election and state), and the web app
reads only that. The whole files are still published, so the snapshot works today.

Why it matters: once the catalog covers more than California the whole files have to stop
growing or go, and the snapshot then needs to take the shards for chosen states. It also copies
no boundary files beyond what's in `public/geo`.


## California's Live page and the other states' are two pages

`apps/web/src/components/LivePanel.tsx` and `apps/web/src/lib/watch.ts` keep what a voter
watches as the California Secretary of State's contest ids (`governor`, `us-rep/district/16`)
and its counties' feeds: places, a watch list, a sort order, each race's history. The states read
from one feed (`StateLivePanel.tsx`, `apps/web/src/lib/stateFeeds.ts`, 2026-11-10) get a simpler
page: statewide, the voter's districts, the rest behind a search. No watch list, no "another
place", no history, and no push from the relay's recorder (they are polled each minute).

Why it matters: a voter who watches a parent's races in Virginia from California can't put them
on one page. Unifying them means watch-list ids that say whose count a contest is from
(`st-va:us-house/11` already does, as a race id), and the recorder taking state feeds.


## Other states have no ballot listings or endorsements: the data work needs its own reviewer

Set aside 2026-11-10 by the user ("I'll need someone else to do that. stash for another thread
and/or crowdsourcing"); `plans/national-scale.md` steps 6 and 7. The app works in every state
now (districts, towns, maps, 16 states' live counts), and the catalog
(`openslate-public-endorsements`) is cut by state, but everything in it is California's. A voter
in Virginia sees their districts and their state's count, and no races to plan.

What is missing, each a piece someone can take:

- **Ballot listings** (SPEC §8.2) for another state's next election: what's on the ballot, by
  jurisdiction path (SPEC §3.3, towns included). Virginia and New Jersey vote 2027-11-02.
- **National organizations' House and Senate endorsements**, filed under `us/<st>/cd-<n>` and
  `us/<st>`: one source reaches every state.
- **A state's own endorsers** (papers, parties, unions, clubs), as California's are
  (`.claude/skills/endorsement-scraper`).

Why it isn't just run: the catalog signs what it is given, in CI, with the project's key. Every
source California has was read by a person before it was signed. Nobody is set to do that for
49 more states, so nothing was imported. It needs either a reviewer per state, or a way for
strangers to propose sources that keeps the review (pull requests against the catalog repo, one
source each, with the evidence the scraper skill already saves) and a public statement of what
"reviewed" means there.


## State results: the states not read yet, and why each

As of 2026-11-10 (`plans/national-scale.md` step 9; what every state publishes is in
`plans/state-results/<code>.json`). The app reads California and the states in `STATE_FEEDS`
(`packages/core/src/stateResults.ts`). Not read:

- **A feed exists and the code doesn't read it yet.** Ohio (one IEEE 1622 XML document, 1.2 MB:
  needs an XML reader that runs in a worker and in Bun), Indiana (Civix "FirstTuesday": a
  settings file names a version, then a file per office category), Connecticut (a version
  pointer, then a lookup file joined to votes; the lookup file carries candidates' home
  addresses, so the relay should pass through only what is read), Nevada (a manifest naming
  files by their SHA-256; needs a relay rule for `objects/<hash>.json`), Vermont (its legislative
  districts are named, `ADDISON-1`, and `contestOffice` reads numbered and lettered ones only).
- **A feed exists and can't be fetched.** Florida: `flelectionfiles.floridados.gov` has served
  an expired TLS certificate since 2026-11-09. Minnesota: its file host answers a home
  connection and refuses Cloudflare, where the public relay runs (HTTP 522), and sends no CORS
  header; its parser is written and tested (`parseMnFile`, `UNREACHED_STATE_FEEDS`). Alaska:
  its server leaves the intermediate certificate out of its chain, which Cloudflare's `fetch`
  and Bun's reject (HTTP 526 from the public relay); its parser is written and tested too
  (`parseAkPrecincts`). Kentucky
  and Oklahoma refuse every automated reader; New Hampshire publishes spreadsheets behind a
  block.
- **Only web pages.** Alabama, Kansas (behind a Cloudflare challenge), Maryland, Missouri, New
  York, Oregon, Tennessee. California's Alameda and San Joaquin counties are read this way
  (`parseAcvoteHtml`), with a daily CI check that says when a page stops parsing; the user
  agreed to that for those two on 2026-11-04, not for states.
- **No live statewide count.** Illinois, Maine, Massachusetts, Mississippi, New Jersey,
  Wisconsin: election night is the counties' or towns', and the state posts certified totals
  weeks later. Wyoming posts spreadsheets.

Why it matters: a voter in one of these is told their state isn't read yet
(`ResultsView.tsx`). Check a new state through the production relay after deploying it, not
only from a development machine: a state's bot protection can treat Cloudflare's addresses
differently (Minnesota), and Bun's `fetch` rejects a certificate chain that Windows and
browsers complete (Alaska).


## `packages/core/src/stateResults.ts` holds the registry and every parser

About 1,500 lines after twenty-five states and the District (2026-11-10): the `STATE_FEEDS` table and a parser per
platform in one module, with one test file to match.

Why it matters: the next platforms (see above) make it longer, and the web bundle carries every
parser to show one state. Split it by platform (`stateResults/<kind>.ts`, a registry that names
its parser), and consider loading a parser with the state that needs it.


## State results feeds are one election's, entered by hand

`STATE_FEEDS` in `packages/core/src/stateResults.ts` holds each state's feed for the 2026-11-03
general: an Enhanced Voting election id (`2026-November-General`) or a Clarity election number
(`CO/127407`). The next election has new ones. Each platform lists a state's elections
(Enhanced Voting: `…/results/public/api/jurisdictions/<slug>`; Clarity: `…/<ST>/elections.json`,
though West Virginia's is empty), noted per state in `plans/state-results/<code>.json`.

Why it matters: after certification the pages keep showing November 2026, and the next
election's count needs someone to enter its ids, or code that finds them by date.

## `bun run lint` fails on `apps/web/scripts/ca-district-overlaps/2-classify.ts`

Seen 2026-11-10 on `origin/master` at `2fa7d4f` ("Regions: a registry of every state,
California behind it"). Biome reports `noExplicitAny` at 19:72 and a run of `noNonNullAssertion`
from line 26 on. Reproduce: `bun run lint` at the repo root.

Why it matters: a whole-repo lint run fails, so it can hide new lint failures in other files.

## An organization can't get its own signed slate into the public catalog

*In progress — org-signed catalog thread, plan in `plans/org-signed-slates.md`.*

Found 2026-11-14 in a run-through of a chapter signing its own slate. The catalog
(`openslate-public-endorsements`) holds researcher-signed bundles only (`orgs/<slug>/<election>/`),
and its Sources panel says every entry is "not a slate the organization signed itself". Its
README says a firsthand slate should supersede the secondhand one, but there's no way for an org
to submit one. A chapter-signed slate reaches voters only if each voter pastes it in.

Why it matters: the org gets nothing visible for signing its own slate, so there's no reason
to sign. This blocks the first org that signs for itself.

## Copying another slate in Compose drops its labels and context (in progress — publish-flow-gaps thread, `plans/publish-flow-gaps.md`)

Found 2026-11-14 in the same run-through. Copying the 158-position Silicon Valley DSA report
("From another slate" → Copy) and signing kept every stance, choice, statement and source, but
lost all 158 `label`s, the 8 label definitions ("Endorsed", "Recommended", …), and
`context.jurisdiction` / `context.title`. `copiedPositions` in
`apps/web/src/lib/adoptionDraft.ts` strips `label`.

Why it matters: an org taking over a report of its own guide loses its own words for its picks,
and has to re-create every label and re-apply it pick by pick.

## The Identities page only makes unnamed individual keys, with no backup prompt (in progress — publish-flow-gaps thread, `plans/publish-flow-gaps.md`)

Found 2026-11-14. Publish → Identities → "+ Generate new identity" (`generate()` in
`apps/web/src/components/IdentityPanel.tsx`) hardcodes `kind: "individual"`, takes the name
from a separate optional box, and skips the "Back up your identity" step that Compose's
`CreateIdentity` shows. An org officer who starts on Identities gets an "(unnamed)" individual
key and no prompt to save it.

Why it matters: the page named for keys is the wrong place to make an org's key.

## Domain attestation (`/.well-known/openslate.json`) isn't checked, and identities can't carry a `uri`

Found 2026-11-14. SPEC §7 describes an org proving its key with
`https://<domain>/.well-known/openslate.json`, but nothing in `apps/web/src` or
`packages/core/src` fetches or checks it. `CreateIdentity` has no field for `uri`, though
`identityToIssuer` passes one through.

Why it matters: a voter can't tell a chapter's real key from someone else claiming its name.
"Signed by them" proves only the key, not who holds it.

## A full slate can only be shared as a 174 KB block of text (in progress — publish-flow-gaps thread, `plans/publish-flow-gaps.md`)

Found 2026-11-14. After signing 158 positions, Compose offers Copy and Show QR on a
174,014-character token. No QR can hold that, and there's no download or link. "Load from URL"
on Sources needs the host to allow cross-origin reads: the Silicon Valley DSA site (WordPress
behind Cloudflare) sends no `Access-Control-Allow-Origin`. The identity backup an org has to
pass between officers is also a plain JSON file holding the secret key.

Why it matters: an org has no practical way to hand its slate to voters, and sharing a key means
emailing an unencrypted private key.
