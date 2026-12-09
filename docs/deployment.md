# Deployment

The hosted OpenSlate deployment runs as two Cloudflare Workers, each built and deployed automatically by **Cloudflare Workers Builds** on every push to `master`.

| Worker | Serves | Config |
| --- | --- | --- |
| `openslate-web` | `https://openslate.us` (static web build) | [`apps/web/wrangler.jsonc`](../apps/web/wrangler.jsonc), [`apps/web/.env.production`](../apps/web/.env.production) |
| `openslate-poll-cache` | `https://api.openslate.us` | [`apps/poll-cache/wrangler.toml`](../apps/poll-cache/wrangler.toml) |

The Workers themselves, custom domains, the `www` redirect, Web Analytics, and zone settings are managed in [cinderblock/ops](https://github.com/cinderblock/ops) (`cloudflare/config/projects/openslate.yaml`). No Cloudflare credentials live in this repository.

## Cloudflare Workers Builds settings

Configure one Git connection per Worker pointing at this repository, with production branch `master` and non-production branch builds turned off:

| Setting | `openslate-web` | `openslate-poll-cache` |
| --- | --- | --- |
| Root directory | `apps/web` | `apps/poll-cache` |
| Build command | `bun install --frozen-lockfile && bun run build` | `bun install --frozen-lockfile` |
| Deploy command | `bunx wrangler deploy` | `bunx wrangler deploy` |
| Build watch paths | `apps/web/*`, `packages/core/*`, `bun.lock` | `apps/poll-cache/*`, `bun.lock` |
| Build variables | `SKIP_DEPENDENCY_INSTALL=1`, `BUN_VERSION=1.4.2`, `TELEMETRY_COLLECTOR_APP_SECRET` (secret) | `SKIP_DEPENDENCY_INSTALL=1`, `BUN_VERSION=1.4.2` |

`SKIP_DEPENDENCY_INSTALL=1` prevents the build image from running its own install with a different package manager. Keep `BUN_VERSION` aligned with the Bun version that generated `bun.lock`, because the build image's default Bun is older.

## Environment variables and secrets

### Telemetry and private feedback (`openslate-web`)

[`apps/web/.env.production`](../apps/web/.env.production) is committed intentionally because everything in it ships in the public bundle anyway.

- Opt-in usage statistics and private feedback are sent to the telemetry-collector at `VITE_TELEMETRY_ENDPOINT` using its public ingest key.
- That ingest key is not committed. [`apps/web/vite.config.ts`](../apps/web/vite.config.ts) derives it at build time from the `TELEMETRY_COLLECTOR_APP_SECRET` build variable (app `openslate`, channel `web`), and fails the build if the secret itself ever appears in the output.
- Any build without that secret (such as local builds or forks) reports nowhere: usage statistics are disabled, and the feedback dialog offers GitHub issues only.
- A self-hosted build can set `VITE_TELEMETRY_KEY` in an `.env` file instead.

### Google Civic relay (`openslate-poll-cache`)

The hosted app supports four address lookup options: the Census relay on `api.openslate.us`, OpenStreetMap, Google with the visitor's own API key, and Google relayed through `api.openslate.us`.

- The relayed Google option requires the Worker secret `GOOGLE_CIVIC_API_KEY` (a Google Cloud API key restricted to the Civic Information API), set manually with `wrangler secret put`. Without it, the relay returns `501` and the app hides that option.
- Its CORS allows only origins listed in `CIVIC_ALLOWED_ORIGINS` ([`apps/poll-cache/wrangler.toml`](../apps/poll-cache/wrangler.toml)) plus `localhost`.
- Cloudflare rate-limits `/api/civic/*` per IP at the edge (10 requests per 10 seconds, configured in the `cinderblock/ops` repo).

For what `openslate-poll-cache` relays and records on election night, see [Hosting, backends, and data infrastructure](./hosting.md#public-relay-and-election-night-recorder-appspoll-cache).
