# Hosting, backends, and data infrastructure

OpenSlate is decentralized-first: signing and verifying always happen on the user's device, and the web and desktop apps work against browser storage alone. Optional backends exist only to fetch **public** data (ballot lookups, polls, and election results) on the browser's behalf. Neither backend stores user data, identities, or positions.

## Hosting topologies

You can run OpenSlate as a pure static app, pair it with your own Hono server (`apps/server`), or use the project-operated Cloudflare Worker (`api.openslate.us`).

| Mode | What runs | Sign & verify | Catalog | Polls | Forecasts | Ballot lookup | Results |
| --- | --- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Pure client** (default) | Web SPA or desktop only | Yes | Yes (GH Pages) | — | — | Map, location, OpenStreetMap; Google with your own key | Yes (civicAPI and CA Secretary of State direct) |
| **+ Self-hosted Hono** | Above + your own `apps/server` | Yes | Yes | Yes (VoteHub) | Opt-in (Kalshi, `KALSHI_FORECASTS=true`) | + Census; + Google with `GOOGLE_API_KEY` | Yes (cached) |
| **+ Public Worker** (`openslate.us`) | Above + project-operated Worker | Yes | Yes | Yes (cached) | — | + Census; + Google when Worker has its key | Yes (cached) |

Modes can be mixed. For example, you can run your own Hono server for ballot lookups while pointing `VITE_API_BASE` at the public Worker for cached polls. Both backends expose identical `/api/polls/*`, `/api/results/v2/*`, `/api/geocode/census`, and `/api/civic/*` routes, so the web app treats them identically.

### Why proxies exist (CORS and caching)

- **Shared election-night caching:** civicAPI and the California Secretary of State serve permissive CORS without an API key, but the SPA routes through the backend by default when `VITE_RESULTS_BASE` is set. Every visitor shares the backend's cache, costing upstream sources one request per race per minute instead of one per visitor. A relay outage never silently falls back to direct requests.
- **No-CORS feeds:** Several county feeds (livevoterturnout.com counties, Los Angeles, Sacramento, and Alameda), VoteHub polls, and Kalshi forecasts restrict cross-origin browser requests and require a proxy.
- **Per-provider control:** Where both direct and proxy access are possible, **Settings** lets each user choose per provider.

```mermaid
flowchart LR
  classDef ext fill:#fff7d6,stroke:#7a5500,color:#000
  classDef opt stroke-dasharray:5 5

  Peer["Another OpenSlate user"]

  subgraph Browser["Your browser / desktop"]
    Client["Web SPA / Electrobun<br/>identity · sign · verify<br/>my ballot · sources · share<br/><i>IndexedDB + localStorage</i>"]
  end

  subgraph SelfHost["Optional — self-hosted"]
    Hono["Hono server<br/>apps/server<br/><i>stateless, no user data</i>"]
  end

  subgraph ProjectInfra["Optional — project-operated (api.openslate.us)"]
    Worker["CF Worker poll-cache<br/>apps/poll-cache<br/><i>15min edge cache</i>"]
  end

  GCI[("Google Civic Info<br/>VIP ballot data")]:::ext
  CEN[("US Census geocoder<br/>address → districts")]:::ext
  OSM[("OpenStreetMap Nominatim<br/>address → point")]:::ext
  USGS[("USGS The National Map<br/>street/satellite tiles")]:::ext
  VH[("VoteHub<br/>opinion polls<br/>CC BY 4.0")]:::ext
  CA[("civicAPI<br/>election results")]:::ext
  KS[("Kalshi<br/>market forecasts<br/>(opt-in)")]:::ext
  OPE[("openslate-public-endorsements<br/>signed catalog (GH Pages)")]:::ext
  VG[("openslate-ballot-* repos<br/>signed voter guides (GH Pages)")]:::ext

  Client -.->|"/api/civic/*, opt-in"| Hono
  Client -.->|"/api/civic/*, opt-in"| Worker
  Client -.->|"your own key, opt-in"| GCI
  Client -.->|"/api/polls/*"| Hono
  Client -.->|"/api/polls/*"| Worker
  Client -.->|"/api/results/v2/*"| Hono
  Client -.->|"/api/results/v2/*"| Worker
  Client -.->|"/api/forecasts/v2/*, opt-in"| Hono
  Client -->|"direct (when no proxy, or in Settings)"| CA
  Client -->|"index.json · signed.slate · bundle.json · guides.json"| OPE
  Client -->|"guide.jws · items · photos · PDFs"| VG
  Client -.->|"address, opt-in"| OSM
  Client -.->|"map tiles, on by default"| USGS
  Client -.->|"POST /api/geocode/census, opt-in"| Worker
  Client -.->|"POST /api/geocode/census, opt-in"| Hono

  Hono -->|"address (forwarded, not stored)"| GCI
  Worker -->|"address (forwarded, not stored)"| GCI
  Hono -->|"address (forwarded, not stored)"| CEN
  Hono -->|"subject filter"| VH
  Hono -->|"race id / search"| CA
  Hono -.->|"market lookup, KALSHI_FORECASTS=true"| KS
  Worker -->|"upstream fetch"| VH
  Worker -->|"upstream fetch"| CA
  Worker -->|"address (forwarded, not stored)"| CEN

  Client <-.->|"text block · URL · email · QR · file"| Peer

  class Hono opt
  class Worker opt
```

## Running locally (Bare)

Run everything locally on any laptop, VM, or Raspberry Pi with [Bun](https://bun.sh):

```sh
bun install
bun run dev:web      # Vite SPA       — http://localhost:5173
bun run dev:server   # Hono backend   — http://localhost:8787 (optional)
```

Vite proxies `/api` to `localhost:8787`, so the SPA finds the local backend automatically.

The Hono server relays the US Census address lookup (`POST /api/geocode/census`) and, if configured, Google's Civic Information API (`GET /api/civic/elections`, `POST /api/civic/voterinfo`). To enable Google lookups through your server, copy `.env.example` to `.env` and set `GOOGLE_API_KEY`. Users can also enter their own Google key in **Settings → Your Google API key** with no server involved.

## Self-hosting on Cloudflare or a static host

Build the static web app and deploy the Worker:

```sh
bun install
bun run build                                      # → apps/web/dist
bun run --filter '@openslate/poll-cache' deploy    # → Cloudflare Workers
```

Deploy `apps/web/dist` to Cloudflare Pages, GitHub Pages, Netlify, Vercel, or plain S3. To point the static build at your own backend Worker, set `VITE_API_BASE` and `VITE_RESULTS_BASE`:

```sh
VITE_API_BASE=https://api.yourdomain.dev \
VITE_RESULTS_BASE=https://api.yourdomain.dev/api/results/v2 \
bun run build
```

## Opt-in Kalshi market forecasts

Kalshi market forecasts are disabled on `openslate.us` and off by default in self-hosted servers. Kalshi only accepts browser requests from `kalshi.com`, returns HTTP `429` to every request from Cloudflare Workers' shared egress (observed October 2026), and its terms may not permit a public relay or mirror.

To opt in on your own Hono server, start it with `KALSHI_FORECASTS=true` (in `.env` or your environment). The server then relays Kalshi's public market data at `/api/forecasts/v2/*` and advertises `forecasts: true` in `/api/health`, which enables the Forecast card on race pages. The server never caches Kalshi errors and serves its last good response (marked stale) if Kalshi refuses a request.

Check [Kalshi's terms](https://kalshi.com/legal) before enabling this for anyone other than yourself. See [`plans/kalshi-forecasts-429.md`](../plans/kalshi-forecasts-429.md) for background.

## Public relay and election-night recorder (`apps/poll-cache`)

The Cloudflare Worker in [`apps/poll-cache`](../apps/poll-cache) runs at `https://api.openslate.us` and handles:

- **Polls and civicAPI results:** Caches [VoteHub](https://votehub.com) polls (`/api/polls/*`) and [civicAPI](https://civicapi.org) results (`/api/results/v2/*`) behind permissive CORS.
- **Address lookups:** Relays opt-in Census lookups (`POST /api/geocode/census`) and Google Civic lookups (`GET /api/civic/elections`, `POST /api/civic/voterinfo`, restricted to allowed origins), without caching, logging, or storing addresses.
- **State and county election feeds:** Relays California Secretary of State returns (`GET /api/sos-ca/returns/*`), California county feeds (`GET /api/county-ca/<county>/<file>`, restricted to `CA_COUNTY_FEEDS` in `@openslate/core`), and other state feeds (`GET /api/state/<postal code>/<file>`, restricted to `STATE_FEEDS`, cached for one minute).
- **Election-night recorder:** A Durable Object per feed polls each source with an honest `User-Agent`: every minute on election night, slowing to hourly as a source goes quiet, and every 15 seconds around an announced release, until certification. It saves an exact copy of every report in R2 alongside per-race history (`GET /api/history/<feed>/<race>`, `GET /api/recorder`), serves visitors from that copy so traffic spikes add zero load to county servers, and pushes new reports to open pages over a WebSocket (`/api/live/<feed>`, carrying public results only).

For how the hosted Workers are deployed, see [Deployment](./deployment.md).

## District boundary files and multi-state pages

### District boundaries

Map clicks and device-location lookups run locally using TopoJSON boundary files in `apps/web/public/geo/`:

- `us.topo.json` holds every state's outline so a location identifies its state before any per-state file is downloaded.
- All 56 US states, DC, and territories ship as `us-<code>.topo.json` (~60 MB total, 22 MB gzipped; California is ~1.4 MB gzipped), fetched only when a user opens that state's map.
- Districts reflect what the Census calls current (the 120th Congress and 2026 legislatures, as of this build).

Rebuild boundary files after redistricting:

```sh
bun run --filter '@openslate/web' geo [--state <code>|all] [--out <dir>]
bun run --filter '@openslate/web' geo:regions
```

- `geo` pulls from Census TIGERweb, plus California state, community college, county/registrar, and city GIS sources (`CA_OTHER_SOURCES` in [`apps/web/scripts/build-geo.ts`](../apps/web/scripts/build-geo.ts)) for Board of Equalization, community college, supervisorial, and city council districts. See [`plans/council-districts-lookup.md`](../plans/council-districts-lookup.md) and [`plans/council-maps-missing-cities.md`](../plans/council-maps-missing-cities.md) for how council maps were checked.
- `geo:regions` generates `apps/web/src/lib/regions/usDistricts.gen.ts` with every state's districts and which boundary files are shipped.
- Set `VITE_GEO_BASE` to serve boundary files from a separate host or CDN instead of alongside the app.

State-specific metadata lives in `apps/web/src/lib/regions/`: one shared table for every state's name, codes, and chambers, plus per-state directories where custom code is needed (such as `us-ca/` for California's ballot order, Secretary of State and county counts, and voter guide links). Town and township path handling lives in [`apps/web/src/lib/towns.ts`](../apps/web/src/lib/towns.ts) and [SPEC §3.3](../SPEC.md).

### Multi-state short URLs

One build serves every state. Each state has a short URL such as `openslate.us/va` (or `openslate.us/?state=va`). Because all app routes sit after `#`, the build writes a copy of the entry page as `va.html` for each state (`statePages` in [`apps/web/vite.config.ts`](../apps/web/vite.config.ts)), which static hosts serve at `/va`, and `_redirects` routes uppercase `/VA` there.

## Public catalog, shards, and offline snapshots

The web app imports pre-signed slates directly from the sibling repository [openslate-public-endorsements](https://github.com/cinderblock/openslate-public-endorsements), hosted as static files on GitHub Pages with no server in between.

- The catalog includes each organization's logo and left-to-right counts so the app never contacts endorsers' websites.
- Each entry lists where its races live (`scope`, `jurisdictions`, and `regions`, mapping regions like `us/ca/bay-area` to the counties that vote on them, written by `openslate sign --batch`), alongside a `bundle` file containing every slate in one download.
- Large catalogs also publish `shards.json` (built by `@openslate/core`'s `buildCatalogShards`), splitting entries and bundles by election and region (`us/ca`, plus `us` for nationwide races). The app reads only the shards for the voter's states, falling back to `index.json` when `shards.json` is absent.

### Hosting your own catalog snapshot

To serve the catalog alongside your own copy of the app (for offline use or independence from GitHub Pages), build first and then take a verified snapshot into `dist`:

```sh
VITE_PUBLIC_ENDORSEMENTS_CATALOG=catalog/index.json bun run build
bun run --filter '@openslate/web' snapshot --out "$PWD/apps/web/dist/catalog"
```

The snapshot script ([`apps/web/scripts/snapshot-catalog.ts`](../apps/web/scripts/snapshot-catalog.ts)) downloads and verifies every slate, logo, and voter guide listed in the catalog. Always run it after `bun run build`, because building empties `dist`.

## Signed voter guides

Official voter guide material (candidate statements and photos, measure summaries, analyses, arguments, and full text) is reference data rather than positions, so it uses a separate signed manifest format (`typ: openslate-guide+jws`, canonical JSON, and Ed25519) defined in [`packages/core/src/guide.ts`](../packages/core/src/guide.ts) (not yet part of `SPEC.md`).

- The manifest lists every published file and its SHA-256 hash, so clients fetch and verify only the files a page needs.
- `openslate guide check`, `sign`, and `verify` build and verify guides. `sign` also generates `references.json`, recording cross-references between items (numbered measures, plus candidates' full names in a statewide guide; local measure letters are omitted because letters are reused across elections, such as San Francisco's Prop A citing 2018's Proposition C).
- California's November 3, 2026 guides live in [openslate-ballot-ca-2026-11-03](https://github.com/cinderblock/openslate-ballot-ca-2026-11-03) (one repo per state and election, one manifest per publisher): the state guide; county pamphlets for San Francisco, Los Angeles, Orange, San Diego, Alameda, and Santa Clara; San Mateo's filed measure documents; and official local measure documents across 17 additional counties.
- Large county pamphlet PDFs are linked by page (with the PDF's SHA-256) rather than mirrored. Where no pamphlet is scraped, local measure documents are linked from a hand-checked table per county.
- The catalog's `guides.json` lists each guide's URL, signing key, and the jurisdictions it `covers`, letting race pages match a county's statements to a congressional district.

## CLI and development scripts

The repo includes `@openslate/cli` for scripting and headless workflows:

```sh
# Generate a keypair (keep me.identity.json secret)
bun run --filter '@openslate/cli' start -- keygen --name "Me" -o me.identity.json

# Sign a set of positions
bun run --filter '@openslate/cli' start -- sign positions.json --key me.identity.json

# Verify a shared block
bun run --filter '@openslate/cli' start -- verify "<paste block>"

# Adopt another slate's positions (copy, live reference, or embedded snapshot; see SPEC §3.10)
bun run --filter '@openslate/cli' start -- adopt https://example.org/party.slate \
  --mode reference --match "Governor,Proposition" --into positions.json
```

Every web build also serves the CLI as a single dependency-free file at <https://openslate.us/agents/openslate.mjs> (runs on Node 20+ or Bun). Its `races` command prints the official ballot's exact subjects and names, and `check` reports anything in a `positions.json` file that does not line up with them.

Common workspace scripts:

| Command | What it does |
| --- | --- |
| `bun test` | Run the test suite |
| `bun run typecheck` | Type-check all workspaces |
| `bun run schema` | Emit `packages/core/schema/openslate.schema.json` |
| `bun run lint` | Run Biome checks (format, imports, lint; OS line endings respected so Windows CRLF checkouts pass) |
| `bun run format` | Auto-fix formatting and lint issues where supported |
