import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Download, Plus, RefreshCw } from "lucide-react";
import { memo, useCallback, useMemo, useRef, useState } from "react";
import { adoptedCount } from "../lib/adoptions";
import { type BallotProblem, ballotProblems, problemReport } from "../lib/ballotCheck";
import { importCatalogEntry, importForComparison } from "../lib/catalogImport";
import { electionOf } from "../lib/collate";
import { formatLocalDate } from "../lib/dates";
import { reportFeedback } from "../lib/feedback";
import { httpHref } from "../lib/httpHref";
import {
  defaultToUnfollowed,
  localToday,
  setRemoved,
  setStanding,
  useDecodedSlates,
  useFollows,
} from "../lib/myVote";
import {
  CATALOG_BUILT_IN,
  type CatalogEntry,
  catalogEntryEvidenceUrl,
  catalogEntryLogoUrl,
  catalogQueryOptions,
  DEFAULT_PUBLIC_ENDORSEMENTS_CATALOG,
  isArticlesEntry,
  PUBLIC_ENDORSEMENTS_CATALOG,
  SUBMIT_GUIDE,
} from "../lib/query";
import { matchesSearch, searchTerms, searchTextOf } from "../lib/search";
import { ELECTION_AUTHORITY, type Standing, sourceIdOf, standingOf } from "../lib/sources";
import { track } from "../lib/usage";
import { useGrowingCount } from "../lib/useGrowingCount";
import { CatalogRegions } from "./CatalogRegions";
import { EndorserAvatar } from "./EndorserAvatar";
import { electionOptions } from "./electionOptions";
import { LeanMeter } from "./LeanMeter";
import { StandingToggle } from "./StandingToggle";
import { Select } from "./ui/Select";
import { SearchField, UrlField } from "./ui/TextField";

/** An entry's own key: an organization's own slate and the report of it share slug and election. */
function entryKey(entry: CatalogEntry): string {
  return entry.path;
}

/** Who an entry speaks for, by name. */
function entryName(entry: CatalogEntry): string {
  return entry.attribution?.of.name ?? entry.reported_as?.name ?? entry.issuer.name ?? entry.slug;
}

/** The entry's organization's site. */
function entryUri(entry: CatalogEntry): string | undefined {
  return entry.attribution?.of.uri ?? entry.reported_as?.uri;
}

/** An official candidate list: imported like a slate, but not something to follow. */
export function isBallotEntry(entry: CatalogEntry): boolean {
  return entry.attribution?.of.kind === ELECTION_AUTHORITY;
}

/**
 * A curated index of publicly-attributed slates. Most entries are secondhand
 * reports signed by the catalog's researcher, not by the named organization;
 * an organization that signed its own slate is listed by that instead, and
 * the report of it steps aside (orgKeys.ts). "Follow" or "Disagree" imports
 * the entry and puts its organization on My ballot, counted for or against
 * what it backs.
 */
export function CatalogBrowser() {
  const queryClient = useQueryClient();
  const [catalogUrl, setCatalogUrl] = useState(DEFAULT_PUBLIC_ENDORSEMENTS_CATALOG);
  // A built-in copy's address isn't one to type; offer the live catalog instead.
  const [pendingUrl, setPendingUrl] = useState(
    CATALOG_BUILT_IN ? PUBLIC_ENDORSEMENTS_CATALOG : catalogUrl,
  );
  const showingBuiltIn = CATALOG_BUILT_IN && catalogUrl === DEFAULT_PUBLIC_ENDORSEMENTS_CATALOG;
  const {
    data: catalog,
    isLoading,
    error,
    refetch,
    isFetching,
  } = useQuery(catalogQueryOptions(catalogUrl));
  const { slates } = useDecodedSlates();
  const [follows] = useFollows();

  const [election, setElection] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null);
  const [bulkSummary, setBulkSummary] = useState<string | null>(null);

  // `<source id>|<election>` for every imported slate, to mark catalog rows.
  const imported = useMemo(() => {
    const set = new Set<string>();
    for (const slate of slates) {
      const elections = new Set(
        slate.payload.positions.map((p) => electionOf(p.subject, slate.payload)),
      );
      for (const e of elections) {
        set.add(`${slate.source.id}|${e ?? ""}`);
        if (!slate.source.secondhand) set.add(`signer:${slate.source.signerKey}|${e ?? ""}`);
      }
    }
    return set;
  }, [slates]);
  const knownTokens = useMemo(() => new Set(slates.map((s) => s.token)), [slates]);

  // `<source id>|<election>` → what its endorsements name that the ballot
  // listing doesn't have: likely an import that didn't go cleanly.
  const offBallot = useMemo(() => {
    const by = new Map<string, BallotProblem[]>();
    for (const problem of ballotProblems(slates)) {
      if (problem.kind === "write-in") continue;
      const key = `${problem.sourceId}|${problem.election ?? ""}`;
      by.set(key, [...(by.get(key) ?? []), problem]);
    }
    return by;
  }, [slates]);

  const elections = useMemo(
    () => [...new Set(catalog?.entries.map((e) => e.election))].sort(),
    [catalog],
  );
  const today = localToday();
  const activeElection = election ?? elections.find((e) => e >= today) ?? elections.at(-1) ?? "";

  // A report whose organization signed its own slate: listed under that slate instead.
  const reportsOf = useMemo(() => {
    const paths = new Set((catalog?.entries ?? []).map((entry) => entry.path));
    const by = new Map<string, CatalogEntry[]>();
    for (const entry of catalog?.entries ?? []) {
      if (!entry.superseded_by || !paths.has(entry.superseded_by)) continue;
      by.set(entry.superseded_by, [...(by.get(entry.superseded_by) ?? []), entry]);
    }
    return by;
  }, [catalog]);
  const isSuperseded = useCallback(
    (entry: CatalogEntry) =>
      entry.superseded_by !== undefined && reportsOf.get(entry.superseded_by)?.includes(entry),
    [reportsOf],
  );
  /**
   * What following an entry imports: an organization's own slate brings the
   * report of it along, for the races its own slate doesn't cover.
   */
  const withReports = (entries: CatalogEntry[]) =>
    entries.flatMap((entry) => [entry, ...(reportsOf.get(entry.path) ?? [])]);

  const rows = useMemo(() => {
    const terms = searchTerms(search);
    return (catalog?.entries ?? [])
      .filter((entry) => !activeElection || entry.election === activeElection)
      .filter((entry) => !isSuperseded(entry))
      .filter(
        (entry) =>
          terms.length === 0 ||
          matchesSearch(
            searchTextOf([entryName(entry), entryUri(entry), entry.issuer.name, entry.slug]),
            terms,
          ),
      )
      .sort(
        (a, b) =>
          // Ballot lists first: they're the frame the endorsements hang on.
          Number(isBallotEntry(b)) - Number(isBallotEntry(a)) ||
          entryName(a).localeCompare(entryName(b)),
      );
  }, [catalog, activeElection, search, isSuperseded]);

  // Each entry's source id once per catalog: it parses a URL, and every
  // render asked it of all several hundred entries, the list growing a few
  // dozen rows a turn included.
  const sourceIds = useMemo(
    () => new Map((catalog?.entries ?? []).map((entry) => [entry, sourceIdOf(entry)])),
    [catalog],
  );
  const idOf = (entry: CatalogEntry) => sourceIds.get(entry) ?? sourceIdOf(entry);

  function isImported(entry: CatalogEntry): boolean {
    // An organization's own slate shares its source with the report of it, so
    // having the report isn't having the slate.
    if (entry.reported_as) return imported.has(`signer:${entry.issuer.key}|${entry.election}`);
    return imported.has(`${idOf(entry)}|${entry.election}`);
  }

  async function follow(entry: CatalogEntry, standing: Standing = "follow") {
    const key = entryKey(entry);
    const sourceId = idOf(entry);
    if (isImported(entry)) {
      setStanding(sourceId, standing);
      return;
    }
    setBusy((prev) => new Set(prev).add(key));
    let result: Awaited<ReturnType<typeof importCatalogEntry>> | undefined;
    for (const each of withReports([entry])) {
      const imported = await importCatalogEntry(each, catalogUrl, knownTokens, queryClient);
      // The entry itself decides how it went; a report that won't come along costs only its extra races.
      if (each === entry) result = imported;
    }
    setBusy((prev) => {
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
    if (!result) return;
    if (result.kind === "error") {
      const { error } = result;
      setErrors((prev) => ({ ...prev, [key]: error }));
    } else {
      setRemoved(sourceId, false);
      if (!isBallotEntry(entry) && !isArticlesEntry(entry)) setStanding(sourceId, standing);
    }
  }

  /** Import every shown entry without following the ones you haven't chosen. */
  async function importAll() {
    track({ name: "catalog.import_all" });
    const pending = withReports(rows.filter((entry) => !isImported(entry)));
    const alreadyImported = new Set(slates.map((s) => s.source.id));
    // Sources new to this browser start unfollowed: comparing isn't trusting.
    defaultToUnfollowed(
      pending
        .filter((entry) => !isBallotEntry(entry) && !isArticlesEntry(entry))
        .map(idOf)
        .filter((id) => !alreadyImported.has(id) && !(id in follows)),
    );
    setBulkSummary(null);
    setBulk({ done: 0, total: pending.length });
    let done = 0;
    let failed = 0;
    if (catalog) {
      await importForComparison({
        catalog,
        catalogUrl,
        entries: pending,
        onImported: () => setBulk({ done: ++done, total: pending.length }),
        onFailed: (entry, problem) => {
          failed++;
          setBulk({ done: ++done, total: pending.length });
          setErrors((prev) => ({ ...prev, [entryKey(entry)]: problem }));
        },
      });
    }
    setBulk(null);
    setBulkSummary(
      `Imported ${pending.length - failed} for comparison${failed ? `, ${failed} failed` : ""}. Follow the ones you trust.`,
    );
  }

  const pendingCount = rows.filter((entry) => !isImported(entry)).length;
  const { count: shownCount, sentinel } = useGrowingCount(rows);
  // The same function every render, so memoized rows stay put.
  const followRef = useRef(follow);
  followRef.current = follow;
  const onFollow = useCallback((entry: CatalogEntry, standing?: Standing) => {
    void followRef.current(entry, standing);
  }, []);

  return (
    <div className="catalog-browser">
      <p className="hint">
        Most entries are <strong>secondhand reports</strong>: a researcher's signed record of what
        the organization published, not a slate the organization signed itself. The source page is
        linked from each one. An organization that signed its own slate is listed as{" "}
        <strong>signed by them</strong>, and its own picks replace the report's.{" "}
        <a href={SUBMIT_GUIDE} target="_blank" rel="noreferrer">
          How an organization adds its own
        </a>
      </p>

      {isLoading && <p className="hint">Loading catalog…</p>}
      {error && (
        <p className="error">
          Could not load catalog: {error instanceof Error ? error.message : String(error)}
        </p>
      )}

      {catalog && (
        <>
          <div className="row">
            <Select
              label="Election"
              value={activeElection}
              onChange={setElection}
              options={electionOptions(
                elections.map((date) => ({ date })),
                today,
              )}
            />
            <SearchField
              className="grow"
              label="Search"
              placeholder="organization name, site or reporter…"
              value={search}
              onChange={setSearch}
            />
          </div>

          <ul className="catalog-list">
            {rows.slice(0, shownCount).map((entry) => {
              const key = entryKey(entry);
              const sourceId = idOf(entry);
              const has = isImported(entry);
              return (
                <CatalogRow
                  key={key}
                  entry={entry}
                  catalogUrl={catalogUrl}
                  has={has}
                  standing={has ? standingOf(follows, sourceId) : "off"}
                  busy={busy.has(key)}
                  bulkRunning={bulk !== null}
                  error={errors[key]}
                  problems={has ? offBallot.get(`${sourceId}|${entry.election}`) : undefined}
                  onFollow={onFollow}
                />
              );
            })}
            {shownCount < rows.length && <li ref={sentinel} className="growing-end" aria-hidden />}
          </ul>
          {rows.length === 0 && <p className="hint">No entries match.</p>}

          <div className="row">
            <button
              type="button"
              onClick={importAll}
              disabled={bulk !== null || pendingCount === 0}
            >
              <Download className="icon" />{" "}
              {bulk
                ? `Importing ${bulk.done}/${bulk.total}…`
                : pendingCount === 0
                  ? "All shown are imported"
                  : `Import the other ${pendingCount} to compare`}
            </button>
            {bulkSummary && <span className="hint">{bulkSummary}</span>}
          </div>
        </>
      )}

      <details>
        <summary>Use a different catalog</summary>
        <div className="row">
          <UrlField
            className="grow"
            aria-label="Catalog URL"
            value={pendingUrl}
            onChange={setPendingUrl}
            placeholder="https://example.org/index.json"
          />
          <button
            type="button"
            onClick={() => {
              setCatalogUrl(pendingUrl.trim());
              setElection(null);
            }}
            disabled={!pendingUrl.trim() || pendingUrl.trim() === catalogUrl}
          >
            Load
          </button>
          {CATALOG_BUILT_IN && !showingBuiltIn && (
            <button
              type="button"
              onClick={() => {
                setCatalogUrl(DEFAULT_PUBLIC_ENDORSEMENTS_CATALOG);
                setElection(null);
              }}
            >
              Use the built-in copy
            </button>
          )}
          <button type="button" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className="icon" /> {isFetching ? "Refreshing…" : "Refresh"}
          </button>
        </div>
        {catalog && (
          <p className="hint">
            {showingBuiltIn && "A copy built into this app, for use offline · "}
            {catalog.entries.length} entries · generated {formatLocalDate(catalog.generated_at)}
          </p>
        )}
        <CatalogRegions catalogUrl={catalogUrl} />
      </details>
    </div>
  );
}

/** Under an imported entry: the names it gives that aren't on the ballot. */
/**
 * One catalog entry. Memoized: a page of a few hundred, each with real toggle
 * buttons, re-rendered whole on every change took seconds on a phone.
 */
const CatalogRow = memo(function CatalogRow({
  entry,
  catalogUrl,
  has,
  standing,
  busy,
  bulkRunning,
  error,
  problems,
  onFollow,
}: {
  entry: CatalogEntry;
  catalogUrl: string;
  has: boolean;
  standing: Standing;
  busy: boolean;
  bulkRunning: boolean;
  error: string | undefined;
  problems: BallotProblem[] | undefined;
  onFollow: (entry: CatalogEntry, standing?: Standing) => void;
}) {
  const sourceId = sourceIdOf(entry);
  const ballot = isBallotEntry(entry);
  const news = isArticlesEntry(entry);
  // Reference, not recommendations: added, never followed.
  const reference = ballot || news;
  const name = entryName(entry);
  const firsthand = !entry.attribution;
  const rowClass =
    has && (reference || standing === "follow")
      ? "following"
      : standing === "disagree"
        ? "disagreeing"
        : "";
  return (
    <li className={rowClass}>
      <EndorserAvatar
        sourceId={sourceId}
        name={name}
        size="md"
        logo={catalogEntryLogoUrl(entry, catalogUrl)}
        logoBackground={entry.logo_background}
      />
      <div className="grow">
        {httpHref(entryUri(entry)) ? (
          <a href={httpHref(entryUri(entry))} target="_blank" rel="noreferrer">
            {name}
          </a>
        ) : (
          name
        )}
        {ballot && <span className="tag tag-inline">official candidate list</span>}
        {news && <span className="tag tag-inline">news coverage</span>}
        <div className="hint">
          {news
            ? `${entry.articles} ${entry.articles === 1 ? "article" : "articles"}`
            : `${entry.positions} ${ballot ? "candidates" : "positions"}`}
          {adoptedCount(entry) > 0 && ` + ${adoptedCount(entry)} adopted`} ·{" "}
          {firsthand ? (
            <strong>signed by them</strong>
          ) : (
            `reported by ${entry.issuer.name ?? "a researcher"}`
          )}
          {entry.attribution &&
            ` · ${entry.attribution.mode} ${formatLocalDate(entry.attribution.retrieved_at)}`}
          {catalogEntryEvidenceUrl(entry, catalogUrl) && (
            <>
              {" · "}
              <a href={catalogEntryEvidenceUrl(entry, catalogUrl)} target="_blank" rel="noreferrer">
                what was captured
              </a>
            </>
          )}
        </div>
        {!reference && entry.lean && (
          <LeanMeter
            sourceId={sourceId}
            name={name}
            lean={{ ...entry.lean, via: "catalog" }}
            withWord
          />
        )}
        {error && <div className="error">{error}</div>}
        {has && <OffBallotLine problems={problems} />}
      </div>
      {reference ? (
        has ? (
          <span className="hint">
            <Check className="icon" /> Added
          </span>
        ) : (
          <button type="button" onClick={() => onFollow(entry)} disabled={busy || bulkRunning}>
            {busy ? (
              "Importing…"
            ) : (
              <>
                <Plus className="icon" /> Add
              </>
            )}
          </button>
        )
      ) : busy ? (
        <span className="hint">Importing…</span>
      ) : (
        // Releasing both keeps the slate imported, just off My ballot.
        <StandingToggle
          name={name}
          value={standing}
          isDisabled={bulkRunning}
          onChange={(next) =>
            next === "off" ? setStanding(sourceId, "off") : onFollow(entry, next)
          }
        />
      )}
    </li>
  );
});

function OffBallotLine({ problems }: { problems: BallotProblem[] | undefined }) {
  if (!problems?.length) return null;
  return (
    <div className="warning">
      {problems.length === 1 ? "1 name" : `${problems.length} names`} here{" "}
      {problems.length === 1 ? "isn't" : "aren't"} on the official ballot list, so{" "}
      {problems.length === 1 ? "it" : "they"} may not have imported cleanly.{" "}
      <button
        type="button"
        className="link"
        onClick={() => reportFeedback("wrong-info", problemReport(problems))}
      >
        Report {problems.length === 1 ? "it" : "them"}
      </button>
    </div>
  );
}
