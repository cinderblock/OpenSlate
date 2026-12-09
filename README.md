# OpenSlate

**An open standard and toolkit for sharing verifiable endorsements and using them to plan your own vote.**

> [!WARNING]
> **OpenSlate is alpha software, written by AI with a human watching over it.**
> While it is in alpha, things may be wrong, change, or break: the app, the data it shows, and the slate format itself ([SPEC.md](./SPEC.md) is still a draft). Check anything that matters, such as who is on your ballot or what an endorser actually said, against your official voter guide and the original source. Found a problem? [Open an issue](https://github.com/cinderblock/openslate/issues/new/choose), use **Send feedback** in the app, or send a pull request.

OpenSlate lets anyone publish a tamper-evident list of endorsements (a **slate**) and share it anywhere: on a website, in a social post, or by email. Each slate carries a cryptographic **signature** ([Ed25519](https://ed25519.cr.yp.to/)), so anyone can verify offline who issued it and that nothing was altered. Individuals, organizations, and candidates can publish both who they endorsed and who endorsed them.

Try the hosted web app at **<https://openslate.us>** (no account required). It includes an optional public **catalog** of pre-signed organization endorsements and official voter guides, or you can import slates directly from friends and groups you trust.

## What you can do

### For voters

- **Line up endorsements on your ballot:** Pick your area by map, device location, address, or district list, then follow the people and organizations you trust. **My ballot** lays out your races with official candidate lists, voter guide links, private notes, and side-by-side endorsement counts.
- **Work through races quickly:** Rank candidates by dragging or tapping bubbles, use **One at a time** keyboard triage or **Quick fill**, and **Print** a clean single-sheet paper copy to take to the polls.
- **Compare and explore:** **Compare** shows which endorsers across the catalog match or clash with your picks, right in your browser. **All races** lets you search or follow races anywhere, and **Results** tracks live election-night counts from states' and counties' own feeds and civicAPI.

See [Using the OpenSlate app](./docs/using-the-app.md) for the full feature walkthrough.

### For organizations and publishers

- **Publish in your own words:** Create an individual or organization signing identity (with encrypted passphrase backups for multi-officer teams) and define custom labels such as "Endorsed" or "Recommended" with descriptions.
- **Share with no middleman:** Distribute slates as `.slate` files, phone share links, QR codes, `#`-fragment URLs, or links hosted on your own site (such as GitHub Pages).
- **Adopt without duplicating:** Republish another organization's picks by live reference, embedded snapshot, or copy ([SPEC §3.10](./SPEC.md)).

### For developers

- **Small, open format:** Plain canonical JSON ([RFC 8785 JCS](https://www.rfc-editor.org/rfc/rfc8785)) signed with Ed25519 in a JWS-compact envelope, backed by a JSON Schema and cross-language test vectors in [`vectors/`](./vectors/).
- **Browser and headless tools:** Use `@openslate/core` in TypeScript, the standalone CLI (`openslate.mjs`), optional stateless relays for polls and results, or [WebMCP](./docs/webmcp.md) tools so browser AI agents can assist with **My ballot** locally.

## How OpenSlate compares

OpenSlate works alongside other voter tools rather than replacing them: every race on your ballot links straight to Ballotpedia and your official voter guide.

The difference is how recommendations work. You choose which people and groups to follow, and their recommendations line up side by side on your ballot. Each slate is digitally signed so you can check who wrote it, and your own picks stay private in your browser with no account.

- **[Ballotpedia](https://ballotpedia.org/)** is an encyclopedia of American politics, with a sample ballot lookup by address and pages on candidates and measures. Go there to read up on a race. Endorsements on Ballotpedia arrive through its Endorsement Portal; on OpenSlate, endorsers publish signed slates they can share anywhere.
- **[VOTE411](https://www.vote411.org/)**, from the League of Women Voters Education Fund, gives you a personalized ballot, your polling place, and candidates' answers to the League's questionnaire, in English and Spanish. OpenSlate doesn't cover registration or polling places; it shows where the people and groups you trust land on each race.
- **[Vote Smart](https://votesmart.org/)** tracks voting records, interest-group ratings, campaign finance, and candidates' answers to its Political Courage Test, with VoteEasy to match you to candidates. Go there to dig into a candidate's record and positions. OpenSlate lines up recommendations for the ballot in front of you.
- **[BallotReady](https://www.ballotready.org/)** builds a personalized ballot with candidate info and endorsements from public organizations, collected by its team. OpenSlate's public catalog of endorsements is optional and replaceable, and anyone can publish a slate, including you and your friends.
- **[iSideWith](https://www.isidewith.com/)** matches you to candidates and parties through an issues quiz. OpenSlate skips the quiz and shows what people and groups you already trust recommend.
- **[Sway](https://www.sway.co/)** is the closest in spirit: you "Vote With" leaders to get their ballot recommendations, and a Sway Score of verified voters shows each leader's reach. That means signing in and being checked against state voter rolls. OpenSlate trades that verification for privacy and portability: slates are signed text you can share anywhere and follow without an account.

## How to run

OpenSlate is decentralized-first: signing and verifying always happen on your device, never on a server. Your choice below only affects where *public* data (ballots, polls, and results) is fetched.

### Use the hosted web app

Open **<https://openslate.us>** (or a state short link such as `openslate.us/va`). Your signing keys, picks, and imported slates stay in your browser; nothing is uploaded. Polls and election results are fetched through project-operated Cloudflare Workers at `https://api.openslate.us`.

### Desktop app

Download native builds for Windows (x64), macOS (Apple Silicon), or Linux (x64) from [Releases](https://github.com/cinderblock/openslate/releases). Built with [Electrobun](https://blackboard.sh/electrobun) on each OS's system webview, the app comes in two editions:

- **OpenSlate** reads the public catalog live, like `openslate.us`.
- **OpenSlate Offline** bundles a verified snapshot of the public catalog and official voter guides so ballot planning works completely offline (polls, forecasts, results, and address lookups still require a connection).

The builds are not code-signed yet; release notes explain how to get past SmartScreen and Gatekeeper. Self-updates verify Ed25519 release signatures before installing ([how updates work](./apps/desktop/README.md#updates)). To build locally (each platform builds for itself; CI builds all three in [`.github/workflows/desktop.yml`](./.github/workflows/desktop.yml)):

```sh
bun install
bun run --filter '@openslate/desktop' build                    # → apps/desktop/artifacts/
bun run --filter '@openslate/desktop' build --flavor offline   # with the catalog built in
bun run --filter '@openslate/desktop' dev                      # build and launch
```

### Run locally (Bun)

Run the web app and optional stateless Hono backend locally with [Bun](https://bun.sh):

```sh
bun install
bun run dev:web      # Vite SPA     — http://localhost:5173
bun run dev:server   # Hono backend — http://localhost:8787 (optional)
```

Vite proxies `/api` to `localhost:8787` automatically. Copy `.env.example` to `.env` and set `GOOGLE_API_KEY` to enable relayed Google Civic ballot lookups, or `KALSHI_FORECASTS=true` to opt in to Kalshi market forecasts on your own server (see [Hosting and backends](./docs/hosting.md#opt-in-kalshi-market-forecasts)).

### Self-host on Cloudflare or a static host

```sh
bun install
bun run build                                      # → apps/web/dist
bun run --filter '@openslate/poll-cache' deploy    # → Cloudflare Workers
```

Deploy `apps/web/dist` to Cloudflare Pages, GitHub Pages, Netlify, Vercel, or S3. Point the static build at your own backend with:

```sh
VITE_API_BASE=https://api.yourdomain.dev \
VITE_RESULTS_BASE=https://api.yourdomain.dev/api/results/v2 \
bun run build
```

### CLI and workspace checks

```sh
# Generate a keypair (keep me.identity.json secret)
bun run --filter '@openslate/cli' start -- keygen --name "Me" -o me.identity.json

# Sign a set of positions
bun run --filter '@openslate/cli' start -- sign positions.json --key me.identity.json

# Verify a shared block
bun run --filter '@openslate/cli' start -- verify "<paste block>"
```

Every web build also publishes a standalone, dependency-free CLI at <https://openslate.us/agents/openslate.mjs> (Node 20+ or Bun). Common repo checks: `bun test`, `bun run typecheck`, `bun run lint`, `bun run format`, and `bun run schema`.

## Privacy at a glance

- **No server-side user data:** Your keys, picks, notes, and imported slates stay in browser storage (IndexedDB and `localStorage`), listed under **Settings → Your data**. Optional backends are stateless and store nothing.
- **Opt-in usage statistics only:** Off by default. When turned on, it sends only anonymous screen and feature counts checked against a closed runtime allowlist, never candidates, races, organizations, slates, locations, or user IDs ([`usage.ts`](./apps/web/src/lib/usage.ts), [`telemetry.ts`](./apps/web/src/lib/telemetry.ts)).
- **Strict Content-Security-Policy:** The hosted app's CSP ([`_headers`](./apps/web/public/_headers)) runs only OpenSlate's own scripts, blocking third-party analytics.
- **Feedback goes where you choose:** **Send feedback** either opens a public GitHub issue ([`.github/ISSUE_TEMPLATE/`](./.github/ISSUE_TEMPLATE/)) or sends a private report with only your message, route template, build, and an optional previewed screenshot ([`feedback.ts`](./apps/web/src/lib/feedback.ts)).

Read [Privacy and design principles](./docs/privacy.md) for the full breakdown.

## How the format works

A **slate** is a [JWS-compact](https://www.rfc-editor.org/rfc/rfc7515) token:

```text
base64url(header) . base64url(payload) . base64url(signature)
```

- **Payload:** Canonical JSON ([RFC 8785 JCS](https://www.rfc-editor.org/rfc/rfc8785)) listing positions (`endorse`, `oppose`, `lean_for`, `lean_against`, `neutral`, `abstain`) with optional statements, labels, and ranks.
- **Signature:** Ed25519 (EdDSA, [RFC 8037](https://www.rfc-editor.org/rfc/rfc8037)).
- **Identity:** Your public key (`ed25519:<base58>`) is your identity; real-world trust is an optional layer on top (such as domain attestation via `/.well-known/openslate.json`).
- **Storage and transfer:** Saved as `.slate` files or sent with media type `application/openslate+jws`.
- **Adoptions and voter guides:** Slates can adopt another slate's positions by reference ([SPEC §3.10](./SPEC.md)). Official election voter guides use a separate signed manifest (`typ: openslate-guide+jws`) in [`packages/core/src/guide.ts`](./packages/core/src/guide.ts).

See **[SPEC.md](./SPEC.md)** for the normative specification, **[`vectors/`](./vectors/)** for conformance test vectors, and **[`docs/PORTING.md`](./docs/PORTING.md)** to implement OpenSlate in another language.

## Repository layout

OpenSlate is a [Bun](https://bun.sh) workspaces monorepo. Every app shares `@openslate/core` so blocks stay interoperable across web, desktop, server, and CLI.

| Package | What it is |
| --- | --- |
| [`packages/core`](./packages/core) | `@openslate/core`: reference TypeScript implementation of types, schema, JCS canonicalization, Ed25519 sign/verify, ballot matching, and JSON Schema export. |
| [`packages/cli`](./packages/cli) | `@openslate/cli`: `keygen`, `pubkey`, `sign` (including `--batch`), `validate`, `races`, `check`, `verify`, `inspect`, and `adopt`. |
| [`apps/web`](./apps/web) | Voter-first React + Vite SPA storing all user data in browser storage only, with ballot planning, comparison, live results, and publishing tools. |
| [`apps/server`](./apps/server) | Minimal stateless Hono backend (no user data) relaying polls, results, Census geocoding, optional Google Civic lookups, and opt-in Kalshi forecasts. |
| [`apps/poll-cache`](./apps/poll-cache) | Cloudflare Worker running at `https://api.openslate.us`: caches polls and election results, relays address lookups, and records live election-night feeds. |
| [`apps/desktop`](./apps/desktop) | Electrobun desktop wrapper around the web app for Windows, macOS, and Linux, in standard and offline editions with signed self-updates. |

## Documentation

- [Using the OpenSlate app](./docs/using-the-app.md): Setup, **My ballot**, ranking, printing, **Compare**, **All races**, live **Results**, **Sources**, **Publish**, and data backups.
- [Privacy and design principles](./docs/privacy.md): Local storage, network boundaries, opt-in usage statistics, CSP, feedback, and engineering principles.
- [Hosting, backends, and data infrastructure](./docs/hosting.md): Hosting topologies, self-hosting, Kalshi opt-in, district boundaries, catalog snapshots/shards, signed voter guides, and CLI reference.
- [Deployment](./docs/deployment.md): How pushing `master` builds and deploys `openslate.us` and `api.openslate.us` on Cloudflare Workers.
- [Browser agents (WebMCP)](./docs/webmcp.md): Letting browser AI agents read and mark **My ballot** locally.
- [SPEC.md](./SPEC.md): Normative v1 slate specification.
- [Porting guide](./docs/PORTING.md): Reimplementing the OpenSlate format in another language.

## License and disclaimer

[MIT](./LICENSE).

OpenSlate gathers public voter information and endorsements, plus any shared with you privately, into one format filtered to where you vote. Endorsements are their authors' views: OpenSlate endorses no one, being in the public catalog is not an endorsement, and showing a name or logo does not mean its owner endorses OpenSlate. The app and its data are provided as is, without warranty; its authors and anyone running a copy are not liable for errors or how it is used. It is not legal advice or an official election resource; your official voter guide has the final word. The web app states the same in its footer, and printed picks state they are not an official ballot.

To ask for something to be removed (such as copyrighted text, a logo, or personal information), use the [takedown form](https://github.com/cinderblock/openslate/issues/new?template=takedown.yml), also linked in the app's footer. The public catalog does not publish saved news pages; it keeps only the picks, short quotes, each page's link, and a hash of the copy kept privately.
