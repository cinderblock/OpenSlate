# @openslate/desktop

The OpenSlate web app packaged in a native window for Windows, macOS, and Linux, built with [Electrobun](https://blackboard.sh/electrobun) on each OS's system webview (WebView2, WKWebView, and WebKitGTK).

The desktop wrapper contains **no OpenSlate logic**. It loads the web app, which imports `@openslate/core` just like every other surface, keeping signing, verification, and the wire format in one place. The main process only opens the window, routes external links to the system browser, and installs signed updates.

## Editions

| Edition | Name | Identifier | Public catalog |
| --- | --- | --- | --- |
| Standard | OpenSlate | `us.openslate.desktop` | Read live, like `openslate.us` |
| Offline | OpenSlate Offline | `us.openslate.desktop.offline` | Verified snapshot built in (slates, logos, and voter guides) |

The offline edition lets you plan your ballot with no internet connection at all. Polls, forecasts, results, address lookups, and map tiles still require a connection and say so. Both editions store their data separately, so you can install both side by side.

## Downloads

Download installers from [GitHub Releases](https://github.com/cinderblock/openslate/releases). Builds are not code-signed yet, so your OS will show a warning on first launch:

- **Windows (x64):** Unzip `…-windows-x64-Setup.zip` and run `Setup.exe`, keeping the `.installer` folder beside it. Installs for the current user (no admin required) with Start menu and desktop shortcuts. At the SmartScreen prompt, choose **More info → Run anyway**.
- **macOS (Apple Silicon):** Open the `.dmg`, drag the app into **Applications**, and launch it from there (it unpacks itself on first run and cannot run from the disk image). If macOS reports the unsigned app as damaged, run `xattr -cr "/Applications/OpenSlate.app"` (or `"/Applications/OpenSlate Offline.app"`) once and open it again.
- **Linux (x64, Ubuntu 24.04+ or equivalent):** Extract `…-linux-x64-Setup.tar.gz` and run `installer`. Requires `libwebkit2gtk-4.1-0` and `libgtk-3-0`.

**Uninstalling:** The uninstaller offers **App** or **App and Data**. Choosing **App and Data** also deletes your signing keys, picks, and notes, so download a backup of any identity you want to keep first (**Publish → Identities**).

## Updates

The app checks its edition's update feed shortly after launch and every six hours after that. When a newer version is available, it downloads it (typically a small patch of a few KB, or the full bundle if needed) and shows a **Restart to update** button at the top of the window.

### How updates are verified

Electrobun's built-in updater does not verify downloads, so OpenSlate verifies them in [`src/bun/update.ts`](./src/bun/update.ts). Every release includes a per-platform statement naming the exact update (app, platform, version, and build) and the SHA-256 hash of its unpacked bundle, signed with an Ed25519 key compiled into the app ([`src/bun/update-keys.ts`](./src/bun/update-keys.ts)).

An update is installed only when all three checks pass:

- A trusted key signed the statement, and the statement matches the update offered by the feed.
- The update is newer than the running version (preventing downgrade attacks).
- The bundle Electrobun prepared matches the signed SHA-256 hash, checked after download and again right before installation. A mismatched bundle is deleted; the app retries one full download before giving up until the next check.

### Release and recovery keys

Two Ed25519 keys are trusted:

- **Release key:** Stored in the `OPENSLATE_UPDATE_SIGNING_KEY` secret of the `desktop-release` GitHub Actions environment, restricted to `desktop-v*` tags.
- **Recovery key:** Stored in the `OPENSLATE_UPDATE_RECOVERY_KEY` secret of a separate `desktop-recovery` environment that no workflow uses, so normal release jobs never see it. If the release key is ever leaked, a new workflow or step naming `desktop-recovery` can sign an update that replaces it.

Because GitHub secrets cannot be read back, neither key exists anywhere else.

### Update feeds

Electrobun names its `update.json` only by channel and platform, so each edition uses its own dedicated GitHub release as its feed (`release.baseUrl`): `desktop-updates-standard` and `desktop-updates-offline`.

Pushing a `desktop-v*` tag builds, signs, and *stages* update files under `v<version>-…` names that live installs ignore. Publishing the versioned release triggers [`desktop-publish.yml`](../../.github/workflows/desktop-publish.yml), which copies the staged files to the live names (bundle, then signature, then `update.json`) so users only receive updates once a release is published. See [`scripts/feed.ts`](./scripts/feed.ts).

To verify a feed's files manually, download them into a directory and run:

```sh
bun scripts/verify-update.ts <folder>
```

### Testing updates locally

1. Build and install an initial version with `OPENSLATE_UPDATE_BASE_URL` pointing to a local server and `OPENSLATE_TEST_UPDATE_KEY` set to a throwaway public key (the build then trusts only that key).
2. Build a newer version the same way, sign it with [`scripts/sign-update.ts`](./scripts/sign-update.ts), and serve its updater files from your local server.
3. Optional debugging variables: `OPENSLATE_UPDATE_LOG=<file>` logs each step, and `OPENSLATE_UPDATE_AUTO_APPLY=1` installs without requiring a click.

## Building

```sh
bun install
bun run --filter @openslate/desktop build                     # standard → apps/desktop/artifacts/
bun run --filter @openslate/desktop build --flavor offline    # offline edition
bun run --filter @openslate/desktop dev [--flavor offline]    # build and launch a dev copy
```

[`scripts/build.ts`](./scripts/build.ts) runs `vite build --mode desktop` (using `apps/web/.env.desktop`, without a service worker) into `web/`, adds a fresh verified catalog snapshot for the offline edition (`apps/web/scripts/snapshot-catalog.ts`; pass `--snapshot <dir>` to reuse an existing one), and runs `electrobun build`. Electrobun builds only for the host OS; CI builds all three platforms in [`.github/workflows/desktop.yml`](../../.github/workflows/desktop.yml).

The first build downloads Electrobun's toolchain (Hutch) into `~/.hutch` (and adds `~/.hutch/bin` to `PATH` on Windows). Running `bun run typecheck` runs `electrobun prepare` first to project SDK types into `.hutch/devkit`.

App icons are generated from `apps/web/public/icon.svg`. After changing the SVG, run `bun run --filter @openslate/desktop icons` (requires the `resvg` CLI) and commit `icons/`.

## Self-test

Set `OPENSLATE_SELFTEST=<report.json>` to make the app test itself in its own window, write a JSON report, and exit. The self-test checks page rendering, `localStorage`, IndexedDB, SHA-256, bundled assets, and external link handling (recording links rather than opening them while ensuring the window stays on the app).

Run the self-test twice: the second report's `previous` values confirm that storage persisted across restarts.

## How links work

The window only ever loads the app's own `views://` pages. Because WebView2 runs with web security disabled, no remote web content is allowed to load inside the app window. A preload script forwards `target=_blank` links and `window.open` calls to the main process, navigation rules block everything else, and the main process opens approved external links in the system browser ([`src/bun/index.ts`](./src/bun/index.ts)).
