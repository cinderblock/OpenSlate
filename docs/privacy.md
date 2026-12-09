# Privacy and design principles

OpenSlate is built so you can plan your vote and verify endorsements without handing your picks, identity, or address to a central server.

## No server-side user data

Your signing keys, ballot picks, private notes, contacts, and imported slates live only in your browser (IndexedDB and `localStorage`) or in files you export. You can inspect, back up, or erase all of it in **Settings → Your data**.

OpenSlate's optional backends (the Cloudflare Worker at `api.openslate.us` and the self-hosted Hono server) are stateless. They store no user data, identities, or positions.

## What leaves your browser

Because OpenSlate runs in your browser, you can see exactly when network requests happen:

- **URLs after `#`:** Every route in the app (including individual race pages and shared slate links) sits after `#`. Browsers never send `#` fragments to web servers, so no server learns which races you view or which inline slates you open.
- **Public catalog:** During setup, the app downloads only the slates you choose (plus official ballot lists), or ticks **Download all** to fetch every organization's list in one request so the catalog host cannot tell whose recommendations you follow. In **All races**, catalog files download one state at a time as whole files only when you ask for them, so the host learns only which states you view and nothing finer.
- **Address lookups (opt-in):** Finding districts by map click or device location happens entirely on your device against shipped boundary files. Typing an address is opt-in per provider and asks before first use:
  - **US Census Bureau** goes through OpenSlate's relay (`POST /api/geocode/census`), which forwards the address and never caches, logs, or stores it.
  - **OpenStreetMap** goes straight from your browser to OpenStreetMap.
  - **Google Civic Information API** either goes straight from your browser using your own API key (**Settings → Your Google API key**) or through OpenSlate's relay, which never caches, logs, or stores the address.
- **Map tiles:** The district map overlays street or satellite imagery from the US Geological Survey (USGS). Loading map images shows USGS roughly where you are looking; the map warns you and lets you turn the background off.
- **Polls and election results:** Public polls, state and county results, and WebSocket election-night updates (`/api/live/<feed>`) carry only public election data and nothing about visitors.

## Opt-in anonymous usage statistics

Usage statistics are **off by default**. A toggle in **Settings** and in the app footer lets you opt in to sharing anonymous feature counts.

- **What is collected (when enabled):** Which screen was opened, which features were used, and (for [WebMCP](./webmcp.md) browser agents) which tool ran and whether it succeeded.
- **What is never collected:** No candidate, race, measure, organization, slate, location, or user identifier.
- **Runtime enforcement:** Every event is checked against a closed allowlist at runtime as well as by TypeScript types. You can read the exact allowlist in **Settings → Usage statistics** or in [`apps/web/src/lib/usage.ts`](../apps/web/src/lib/usage.ts).
- **Delivery and opt-out:** Counts are sent in small batches to the developer's own telemetry-collector. Turning the setting off immediately drops anything not yet sent ([`apps/web/src/lib/telemetry.ts`](../apps/web/src/lib/telemetry.ts)).

### Content-Security-Policy

The hosted app's Content-Security-Policy ([`apps/web/public/_headers`](../apps/web/public/_headers)) allows only OpenSlate's own scripts to run, so no third-party analytics scripts can load.

## Feedback

**Send feedback** in the app footer sends information only where you choose:

- **Public GitHub issue:** Opens a prefilled issue on GitHub using the templates in [`.github/ISSUE_TEMPLATE/`](../.github/ISSUE_TEMPLATE/).
- **Private report:** Sends a report to the developer's telemetry-collector containing what you typed, the screen's route template (never a slate from the URL), the build identifier, and (only if you ask for one, after you preview it) a screenshot.

See [`apps/web/src/lib/feedback.ts`](../apps/web/src/lib/feedback.ts) for the implementation. Local builds and forks without a telemetry key offer GitHub issues only.

## Design principles

1. **Decentralized-first.** A slate is fully verifiable offline. Servers exist only for optional discovery and convenience, never for trust.
2. **No server-side user data.** Identities, picks, and slates stay on your device; optional backends are stateless.
3. **One source of truth.** Signing, verification, and the schema live exclusively in `@openslate/core`, shared by the web app, desktop app, CLI, and server.
4. **Reimplementable.** The wire format is plain JSON, Ed25519, and JCS canonicalization, backed by a published JSON Schema and cross-language test vectors so it can be implemented in any language.
5. **Custom accessible form controls.** The web app avoids bare native `<input>`, `<select>`, and `<textarea>` elements so switches, checkboxes, radios, searchable dropdowns, and formatted text fields behave consistently. All controls live in [`apps/web/src/components/ui/`](../apps/web/src/components/ui/) and are built on [React Aria Components](https://react-spectrum.adobe.com/react-aria/) to preserve keyboard and screen-reader accessibility.
