import { QueryClient } from "@tanstack/react-query";
import type { PersistedClient, Persister } from "@tanstack/react-query-persist-client";
import { del, get, set } from "idb-keyval";
import { scopeRegions } from "./catalogScope";
import { type FetchJson, loadCatalog } from "./catalogShards";
import { rememberOrgKeys } from "./orgKeysStore";
import { throttleWrites } from "./throttleWrites";

const CACHE_KEY = "openslate.query-cache";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { gcTime: 1000 * 60 * 60 * 24, staleTime: 1000 * 60, retry: 1 },
  },
});

// The whole cache is rewritten on every change to any query, a fetch starting
// included; with the catalog's list in it (about 600 KB) each write cost a
// phone tens of milliseconds of the page's time.
const persistLater = throttleWrites((client: PersistedClient) => set(CACHE_KEY, client), 1000);

// Persist the query cache to IndexedDB so fetched data survives reloads / offline.
export const persister: Persister = {
  persistClient: (client: PersistedClient) => persistLater(client),
  restoreClient: () => get<PersistedClient>(CACHE_KEY),
  removeClient: () => del(CACHE_KEY),
};

/** Fetch raw slate text from a URL, cached by URL. Used on demand via fetchQuery. */
export function slateFromUrlOptions(url: string) {
  return {
    queryKey: ["slate-url", url] as const,
    queryFn: async (): Promise<string> => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`fetch failed: ${response.status}`);
      return (await response.text()).trim();
    },
  };
}

/** One entry in a public-endorsements catalog (index.json from `openslate sign --batch`). */
export interface CatalogEntry {
  slug: string;
  election: string;
  /** Slate file path, relative to the catalog URL. */
  path: string;
  issuer: { key: string; name?: string; kind?: string };
  attribution?: {
    of: { name: string; uri?: string; kind?: string };
    mode: "scraped" | "transcribed" | "inferred";
    retrieved_at: string;
    sources?: string[];
  };
  positions: number;
  /** What the slate adopts by reference (SPEC §3.10), when it does; `subjects` is a count. */
  adopts?: Array<{ issuer: string; of?: string; election?: string; subjects?: number }>;
  /** Articles attached to ballot items (SPEC §3.15), when there are any. */
  articles?: number;
  /** The slate's `context.jurisdiction`: where it publishes for. */
  scope?: string;
  /**
   * Races per jurisdiction, by positions and articles alike (core's
   * `racesByJurisdiction`; `""` for none). With it setup matches the entry
   * to an area without fetching the slate. Older catalogs leave it out.
   */
  jurisdictions?: Record<string, number>;
  /**
   * Each region the slate's contests are filed under, with where they're
   * voted (core's `regionsOf`), so setup can tell whether a source based in a
   * region is local to a voter. Left out when there are none, and by older
   * catalogs.
   */
  regions?: Record<string, string[]>;
  issued_at: string;
  /** The endorser's logo, relative to the catalog URL. */
  logo?: string;
  /** `"dark"` when the logo is white-only and needs a dark tile (set by hand in the catalog). */
  logo_background?: "dark";
  /**
   * Subjects where the endorser took the Democratic (`left`) or Republican
   * (`right`) side, counted by the catalog with core's `leanOf`.
   */
  lean?: { left: number; right: number };
  /**
   * What the slate was built from: a page listing the captured pages and
   * notes, relative to the catalog URL. Older catalogs leave it out.
   */
  evidence?: string;
  /**
   * On an organization's own slate: the organization as the catalog's reports
   * of it name it. The catalog checked the key is the organization's, so the
   * slate and those reports are one source (orgKeys.ts).
   */
  reported_as?: { name: string; uri?: string; kind?: string };
  /**
   * On a researcher's report: the path of the organization's own slate for
   * the same election, which speaks for it on every race both cover.
   */
  superseded_by?: string;
}

export function catalogEntryLogoUrl(entry: CatalogEntry, catalogUrl: string): string | undefined {
  return entry.logo ? catalogPathUrl(entry.logo, catalogUrl) : undefined;
}

export function catalogEntryEvidenceUrl(
  entry: CatalogEntry,
  catalogUrl: string,
): string | undefined {
  return entry.evidence ? catalogPathUrl(entry.evidence, catalogUrl) : undefined;
}

/** A path the catalog gives, as a URL, when it's one the app may load or link. */
function catalogPathUrl(path: string, catalogUrl: string): string | undefined {
  try {
    const url = new URL(path, catalogUrl);
    // http(s), or the catalog's own scheme: a copy built into the desktop app
    // lives at views://.
    const ok =
      url.protocol === "https:" ||
      url.protocol === "http:" ||
      url.protocol === new URL(catalogUrl).protocol;
    return ok ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export interface Catalog {
  version: number;
  generated_at: string;
  entries: CatalogEntry[];
  /**
   * Every entry with its slate inline, in one file: the catalog's entries plus
   * a `token` each. `bytes` is its uncompressed size, for a progress bar when
   * the transfer is compressed.
   */
  bundle?: { path: string; bytes?: number };
  /**
   * A catalog put together from shards (catalogShards.ts): each shard's
   * bundle, in place of `bundle`.
   */
  bundles?: Array<{ path: string; bytes?: number }>;
  /**
   * What the catalog holds, as a string that changes when any of it does. A
   * catalog put together from shards has one; the rest go by `generated_at`
   * (`catalogRevision`).
   */
  revision?: string;
  /** The regions it was put together for, when it came from shards; none: all of them. */
  regions?: string[];
  /**
   * Set on a catalog that came from shards: how much there is beyond what was
   * loaded. `waiting`: no state has been asked for and there are too many to
   * load them all, so only what the whole country votes on is here.
   */
  sharded?: { shards: number; regions: string[]; waiting?: true };
}

/** One entry of a catalog bundle: the entry plus its signed slate. */
export interface CatalogBundleEntry extends CatalogEntry {
  token: string;
}

/** The curated public-endorsements catalog, live. */
export const PUBLIC_ENDORSEMENTS_CATALOG = "https://catalog.openslate.us/index.json";

/** How an organization gets the slate it signed into the public catalog. */
export const SUBMIT_GUIDE =
  "https://github.com/cinderblock/openslate-public-endorsements/blob/master/SUBMIT.md";

const configuredCatalog = import.meta.env.VITE_PUBLIC_ENDORSEMENTS_CATALOG as string | undefined;

/**
 * Whether a build's catalog is a copy shipped with the app (a URL relative to
 * the page, from scripts/snapshot-catalog.ts) rather than one on the web: the
 * desktop app's offline flavor, or a self-hosted copy that works offline.
 */
export function isBuiltInCatalog(configured: string | undefined): boolean {
  return configured !== undefined && !/^[a-z][a-z0-9+.-]*:/i.test(configured);
}

export const CATALOG_BUILT_IN = isBuiltInCatalog(configuredCatalog);

/**
 * The catalog this build reads by default: the live one, unless the build
 * names another (VITE_PUBLIC_ENDORSEMENTS_CATALOG). A relative one resolves
 * against the page, since everything in a catalog is fetched relative to it.
 */
export const DEFAULT_PUBLIC_ENDORSEMENTS_CATALOG =
  typeof location === "undefined" || !configuredCatalog
    ? (configuredCatalog ?? PUBLIC_ENDORSEMENTS_CATALOG)
    : new URL(configuredCatalog, location.href).href;

/**
 * News coverage: a slate of articles and no positions (SPEC §3.15). Like a
 * ballot list it's reference, not a recommendation, so it comes along
 * without being followed.
 */
export function isArticlesEntry(entry: CatalogEntry): boolean {
  return entry.positions === 0 && (entry.articles ?? 0) > 0;
}

const fetchJson: FetchJson = async (url) => {
  const response = await fetch(url);
  if (!response.ok) return { ok: false, status: response.status };
  return { ok: true, data: await response.json() };
};

/**
 * Fetch a catalog listing publicly-attributed slates available for import:
 * its `index.json`, or, for a catalog cut into shards, the part for this
 * browser's regions (catalogScope.ts, catalogShards.ts). The key doesn't name
 * the regions: when they change, `keepCatalogScope` marks this stale and
 * every page reading it gets the new part.
 */
export function catalogQueryOptions(catalogUrl: string) {
  return {
    queryKey: ["catalog", catalogUrl] as const,
    queryFn: async (): Promise<Catalog> => {
      const catalog = await loadCatalog(catalogUrl, scopeRegions(), fetchJson);
      // Which organizations' own keys the catalog vouches for: only the
      // default catalog's word is taken (orgKeys.ts).
      if (catalogUrl === DEFAULT_PUBLIC_ENDORSEMENTS_CATALOG) rememberOrgKeys(catalog);
      return catalog;
    },
    staleTime: 1000 * 60 * 5,
  };
}
