# OpenSlate: notes for agents

`README.md` covers what the project is; `docs/` covers using, hosting and
deploying it; `SPEC.md` is the format. Living plans are in `plans/`.

## No central server

OpenSlate has to work with no central server running queries for people.
Voters work on their ballot privately in their own browser and share signed
slates peer to peer. Default every data, storage and fetch decision to the
client (browser storage; SQLite in the desktop app). Any server, the Hono
server or the `api.openslate.us` Worker, is an optional relay for public data
that stores no user data. Prefer frameworks and services that run fully
client-side, static or offline, so they also work in the Electrobun desktop
build. Catalog and guide sources stay user-overridable: never make the
project's own catalog the only one the app can use.

## Pushing

Pushing `master` deploys openslate.us and api.openslate.us
([docs/deployment.md](docs/deployment.md)). Before pushing, run
`git log origin/master..HEAD` in its own call and read it. Other threads' commits riding along are fine: push, and name them
in your report. If a thread's plan says one of them mustn't deploy yet, say so.

## One app for every state

OpenSlate scales as one app at one origin, never per-state deployments:
browser storage is per origin, so `ca.openslate.us` and `ny.openslate.us`
would split a voter's keys, picks and imports. A state's short address is a
path (`openslate.us/va`). The plan is `plans/national-scale.md`.

- What the app knows about a state lives in `apps/web/src/lib/regions/`: one
  table for every state, and a directory for a state with code of its own
  (`us-ca/`). Never add a `"us/ca"` literal to shared code; add to a region's
  profile or one of the seams (`ballotOrder.ts`, `counts.ts`,
  `researchLinks.ts`).
- The catalog is cut by election and state (`shards.json`, core's
  `buildCatalogShards`). A state is the finest grain the host may learn about
  a voter: never fetch per-city or per-race catalog files.
- District keys are the same in every state (`cd`, `sd`, `ad` or `hd`, `ld`);
  ids may be lettered (`35a`) or named (`third-middlesex`), spelled by core's
  `districts.ts`. Signed paths never get renamed.
- A state's own live count: `STATE_FEEDS` in
  `packages/core/src/stateResults.ts`, relayed at `/api/state/<code>/<file>`,
  read by `apps/web/src/lib/stateFeeds.ts`. What a contest is comes from its
  title through core's `contestOffice`.
- **A state feed isn't done until the production relay answers for it.** Bot
  protection treats Cloudflare's addresses differently from a home
  connection, so a host can answer a local run and refuse the relay (522).
  Such feeds go in `UNREACHED_STATE_FEEDS`. After a deploy, request
  `https://api.openslate.us/api/state/<code>/<file>`. On Windows use
  `curl.exe`; Git Bash's curl fails on some Cloudflare hosts with exit 43.
