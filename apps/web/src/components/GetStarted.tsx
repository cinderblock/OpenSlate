import { parseSlate, type SlatePayload } from "@openslate/core";
import { useLiveQuery } from "@tanstack/react-db";
import { useQueries, useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Code, FlaskConical, Lock, MapPin, Pencil, Server } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { isPublicSite } from "../lib/alpha";
import { catalogEntryUrl, startSetupImport } from "../lib/catalogImport";
import { addScopeRegion, catalogScopeStore } from "../lib/catalogScope";
import {
  basedInArea,
  type EntrySummary,
  isSummarized,
  racesInArea,
  regionsOfSummaries,
  summaryJurisdictions,
  summaryOf,
} from "../lib/catalogSummary";
import { areaOptionsOf } from "../lib/collate";
import { slatesCollection } from "../lib/collections";
import { formatElectionDate } from "../lib/dates";
import { REPO_URL } from "../lib/feedback";
import { httpHref } from "../lib/httpHref";
import {
  type Area,
  areaStates,
  isAreaSet,
  jurisdictionLabel,
  jurisdictionRank,
} from "../lib/jurisdictions";
import { areaStore, defaultToUnfollowed, localToday, myElectionStore } from "../lib/myVote";
import { useSearchBox } from "../lib/pageSearch";
import { DESKTOP_DOWNLOADS_URL, IS_DESKTOP_APP, THIS_DEVICE } from "../lib/platform";
import {
  CATALOG_BUILT_IN,
  type CatalogEntry,
  catalogEntryLogoUrl,
  catalogQueryOptions,
  DEFAULT_PUBLIC_ENDORSEMENTS_CATALOG,
  isArticlesEntry,
  slateFromUrlOptions,
} from "../lib/query";
import { matchesSearch, searchTextOf } from "../lib/search";
import { type Standing, sourceIdOf } from "../lib/sources";
import { track } from "../lib/usage";
import { AreaPicker, describeArea } from "./AreaPicker";
import { isBallotEntry } from "./CatalogBrowser";
import { EndorserAvatar } from "./EndorserAvatar";
import { electionOptions } from "./electionOptions";
import { LeanSummary } from "./LeanMeter";
import { matchCount, PageSearch } from "./PageSearch";
import { StandingToggle } from "./StandingToggle";
import { Checkbox } from "./ui/Checkbox";
import { ProgressBar } from "./ui/ProgressBar";
import { Select } from "./ui/Select";

const CATALOG_URL = DEFAULT_PUBLIC_ENDORSEMENTS_CATALOG;

/** Catalog entry path → how the user picked it. Not in the map = not picked. */
type Picks = ReadonlyMap<string, Exclude<Standing, "off">>;

type HeadingRef = React.RefObject<HTMLHeadingElement>;

/**
 * Getting set up to vote, right on My ballot: where you vote, then whose
 * endorsements you trust. It's the home page until anything is imported, so a
 * visitor lands in it with no choice to make first; `/?setup=true` brings it
 * back later (Sources links there). Publishing lives elsewhere, on purpose.
 */
export function GetStarted({ again }: { again: boolean }) {
  const navigate = useNavigate();
  const [election, setElection] = useState("");
  const [area, setArea] = useState<Area>(() => areaStore.get());
  const [areaDone, setAreaDone] = useState(false);
  const [selected, setSelected] = useState<Picks>(new Map());
  const [downloadAll, setDownloadAll] = useState(false);
  const areaHeading = useRef<HTMLHeadingElement>(null);
  const sourcesHeading = useRef<HTMLHeadingElement>(null);

  const catalog = useQuery(catalogQueryOptions(CATALOG_URL));
  const { data: imported } = useLiveQuery((q) => q.from({ slate: slatesCollection }));

  const today = localToday();
  const elections = useMemo(
    () => electionsOf(catalog.data?.entries ?? [], today),
    [catalog.data, today],
  );

  // The next upcoming election, as soon as the catalog is in, so anything the
  // area step needs about it starts loading right away.
  useEffect(() => {
    if (!election && elections[0]) setElection(elections[0][0]);
  }, [election, elections]);

  // The catalog comes a state at a time (catalogScope.ts). The area here is a
  // draft until it's confirmed, so its state is asked for as soon as it's
  // known: the organizations to choose from are that state's.
  useEffect(() => {
    const scope = catalogScopeStore.get();
    const next = [...areaStates(area)].reduce(addScopeRegion, scope);
    if (next !== scope) catalogScopeStore.set(next);
  }, [area]);

  const summaries = useElectionSummaries(catalog.data?.entries, election);

  // Move focus to the card that just opened (or reopened), so keyboard and
  // screen-reader users land on it. Not on the first render: the page's own
  // heading comes first.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    (areaDone ? sourcesHeading : areaHeading).current?.focus();
  }, [areaDone]);

  function confirmArea() {
    areaStore.set(area);
    myElectionStore.set(election);
    setAreaDone(true);
  }

  /**
   * Start downloading the picks: the import carries on in the background,
   * with a banner over the ballot until it's done.
   */
  function followSelected() {
    areaStore.set(area);
    myElectionStore.set(election);
    const entries = summaries.entries.map((s) => s.entry);
    const picked = (entry: CatalogEntry) =>
      selected.has(entry.path) && !isBallotEntry(entry) && !isArticlesEntry(entry);
    // Official candidate lists always come along: they're the ballot itself. So
    // does news coverage of races on it (SPEC §3.15): reference, not a pick.
    const news = new Set(
      summaries.entries
        .filter((s) => isArticlesEntry(s.entry) && racesInArea(s, area) > 0)
        .map((s) => s.entry.path),
    );
    const chosen = downloadAll
      ? entries
      : entries.filter((e) => selected.has(e.path) || isBallotEntry(e) || news.has(e.path));

    if (downloadAll) {
      // The ones you didn't pick come along for comparison, not to trust:
      // sources new to this browser start unfollowed.
      const importedSources = new Set(imported.flatMap((s) => sourceIdOfToken(s.token) ?? []));
      defaultToUnfollowed(
        entries
          .filter((e) => !isBallotEntry(e) && !isArticlesEntry(e) && !picked(e))
          .map(sourceIdOf)
          .filter((id) => !importedSources.has(id)),
      );
    }

    if (catalog.data && chosen.length > 0) {
      void startSetupImport({
        catalog: catalog.data,
        catalogUrl: CATALOG_URL,
        entries: chosen,
        picks: Object.fromEntries(
          chosen.filter(picked).map((e) => [e.path, selected.get(e.path) ?? "follow"]),
        ),
        label: downloadAll ? `Adding all ${chosen.length} lists` : importLabel(chosen, picked),
        bundle: downloadAll,
      });
    }
    track({ name: "setup.finish" });
    window.scrollTo({ top: 0 });
    if (again) void navigate({ to: "/", search: {} });
  }

  return (
    <section className="panel get-started">
      <h2>{again ? "Set up an election" : "Plan your vote"}</h2>
      <p className="get-started-lead">
        Enter where you vote and choose the endorsers you trust to see all their recommendations
        side by side on your ballot. No account needed — everything stays{" "}
        {IS_DESKTOP_APP ? "on" : "in"} {THIS_DEVICE}.
      </p>
      {again ? (
        <p>
          <Link to="/" search={{}}>
            ← Back to my ballot
          </Link>
        </p>
      ) : (
        <AboutOpenSlate />
      )}

      <section className="card setup-step" aria-labelledby="setup-area-heading">
        <h3 id="setup-area-heading" ref={areaHeading} tabIndex={-1}>
          <span className="setup-step-number">1</span> Where do you vote?
        </h3>
        {areaDone ? (
          <p className="setup-step-done">
            <MapPin className="icon" />{" "}
            <span className="grow">
              {isAreaSet(area) ? describeArea(area) : "All races"}
              {election && <span className="hint"> · {formatElectionDate(election)}</span>}
            </span>
            <button type="button" className="link" onClick={() => setAreaDone(false)}>
              <Pencil className="icon" /> Change
            </button>
          </p>
        ) : (
          <AreaStep
            catalogLoading={catalog.isLoading}
            catalogError={catalog.error}
            elections={elections}
            today={today}
            election={election}
            setElection={setElection}
            summaries={summaries}
            area={area}
            setArea={setArea}
            onNext={confirmArea}
          />
        )}
      </section>

      {areaDone && catalog.data && (
        <section className="card setup-step" aria-labelledby="setup-sources-heading">
          <SourcesStep
            headingRef={sourcesHeading}
            summaries={summaries}
            election={election}
            area={area}
            selected={selected}
            setSelected={setSelected}
            downloadAll={downloadAll}
            setDownloadAll={setDownloadAll}
            onNext={followSelected}
          />
        </section>
      )}

      <p className="hint">
        Have a voter guide from a friend, or want to browse all endorsers?{" "}
        <Link to="/sources" search={{ add: true }}>
          Go to Endorsers →
        </Link>
      </p>
    </section>
  );
}

/** What the import bar says it's fetching: your picks, and what comes along with them. */
function importLabel(chosen: CatalogEntry[], picked: (entry: CatalogEntry) => boolean): string {
  const picks = chosen.filter(picked).length;
  const along = [
    chosen.some(isBallotEntry) && "the official ballot lists",
    chosen.some(isArticlesEntry) && "news coverage",
  ].filter((part): part is string => Boolean(part));
  const parts = [
    ...(picks === 0 ? [] : [picks === 1 ? "your pick" : `your ${picks} picks`]),
    ...along,
  ];
  return parts.length > 0 ? `Downloading ${parts.join(" and ")}` : "Downloading";
}

/** The source a stored slate speaks for, or undefined if it doesn't parse. */
function sourceIdOfToken(token: string): string | undefined {
  try {
    return sourceIdOf(parseSlate(token).payload);
  } catch {
    return undefined;
  }
}

/** A step's buttons. `sticky`: kept in view under a long list, so going on is one click away. */
function StepActions({ sticky, children }: { sticky?: boolean; children: React.ReactNode }) {
  return <div className={`setup-actions${sticky ? " sticky" : ""}`}>{children}</div>;
}

/** "What is this, and do I have to use this website?", folded away under the lead. */
function AboutOpenSlate() {
  return (
    <details className="setup-about">
      <summary>How OpenSlate works</summary>
      <p>
        OpenSlate is a free, non-partisan tool that puts endorsements from newspapers, parties,
        civic groups, and friends right onto your personal ballot. Every guide is digitally signed
        so you can see where it came from and know it hasn't been tampered with.
      </p>
      <ul>
        {!isPublicSite() && (
          <li>
            <FlaskConical className="icon" />
            <span>
              <strong>Early preview.</strong> Always double-check names, districts, and endorsements
              against your official voter guide.
            </span>
          </li>
        )}
        <li>
          <Lock className="icon" />
          <span>
            <strong>Private by design.</strong> No accounts, no tracking. Your picks, notes, and
            saved location stay {IS_DESKTOP_APP ? "on" : "in"} {THIS_DEVICE} unless you choose to
            share them.
          </span>
        </li>
        <li>
          <Code className="icon" />
          <span>
            <strong>Free & open source.</strong> Anyone can inspect the code on GitHub or help
            improve it.
          </span>
        </li>
        <li>
          <Server className="icon" />
          {IS_DESKTOP_APP ? (
            <span>
              <strong>Works offline.</strong>{" "}
              {CATALOG_BUILT_IN
                ? "Includes a built-in copy of public endorsements and voter guides so you can plan your ballot without internet. "
                : ""}
              Live election counts and polls still need a connection.
            </span>
          ) : (
            <span>
              <strong>Prefer an offline app?</strong> You can download the OpenSlate desktop app for
              Windows, macOS, or Linux to plan your ballot offline.
            </span>
          )}
        </li>
      </ul>
      <p className="setup-about-links">
        <a href={REPO_URL} target="_blank" rel="noreferrer">
          Source code on GitHub
        </a>
        {" · "}
        {IS_DESKTOP_APP ? (
          <a href={DESKTOP_DOWNLOADS_URL} target="_blank" rel="noreferrer">
            Check for updates
          </a>
        ) : (
          <>
            <a href={DESKTOP_DOWNLOADS_URL} target="_blank" rel="noreferrer">
              Download desktop app
            </a>
            {" · "}
            <a href={`${REPO_URL}#how-to-run`} target="_blank" rel="noreferrer">
              Self-host guide
            </a>
          </>
        )}
      </p>
    </details>
  );
}

/**
 * The catalog's elections with how many organizations publish for each (a
 * ballot list keeps an election on the menu without counting as one).
 * Upcoming first (soonest first), then past (latest first).
 */
function electionsOf(entries: CatalogEntry[], today: string): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    counts.set(entry.election, (counts.get(entry.election) ?? 0) + (isBallotEntry(entry) ? 0 : 1));
  }
  return [...counts.entries()].sort(([a], [b]) => {
    const ap = a < today;
    const bp = b < today;
    return ap !== bp ? Number(ap) - Number(bp) : ap ? b.localeCompare(a) : a.localeCompare(b);
  });
}

/** Each of the election's catalog entries, summarized; `done` of `total` slates read so far. */
interface ElectionSummaries {
  entries: EntrySummary[];
  /** Slates read so far, for entries the catalog doesn't summarize. */
  done: number;
  total: number;
}

/**
 * Where each of the election's organizations has races, for both steps. A
 * current catalog says so per entry, so this is immediate and downloads
 * nothing. For an older catalog's entries it fetches the slates, and reads them
 * without checking signatures: it's only a preview, and the import checks
 * every slate it keeps.
 */
function useElectionSummaries(
  entries: CatalogEntry[] | undefined,
  election: string,
): ElectionSummaries {
  const forElection = useMemo(
    () => (entries ?? []).filter((e) => e.election === election),
    [entries, election],
  );
  const unsummarized = useMemo(() => forElection.filter((e) => !isSummarized(e)), [forElection]);
  const results = useQueries({
    queries: unsummarized.map((entry) => ({
      ...slateFromUrlOptions(catalogEntryUrl(entry, CATALOG_URL)),
      staleTime: 1000 * 60 * 5,
    })),
  });
  // Each slate is read once, however many times the list re-renders as the
  // rest arrive.
  const payloads = useRef(new Map<string, SlatePayload | undefined>());
  const tokens = results.map((r) => r.data);
  // useQueries returns new objects every render; key the memo on what matters.
  const resultKey = results.map((r) => `${r.status}:${r.data ?? ""}`).join("\n");
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on result contents
  return useMemo<ElectionSummaries>(() => {
    const tokenOf = new Map(unsummarized.map((entry, i) => [entry.path, tokens[i]]));
    const payloadOf = (token: string) => {
      if (!payloads.current.has(token)) {
        let payload: SlatePayload | undefined;
        try {
          payload = parseSlate(token).payload;
        } catch {
          payload = undefined;
        }
        payloads.current.set(token, payload);
      }
      return payloads.current.get(token);
    };
    return {
      entries: forElection.map((entry) => {
        const token = tokenOf.get(entry.path);
        return summaryOf(entry, token ? payloadOf(token) : undefined);
      }),
      done: results.filter((r) => r.status !== "pending").length,
      total: unsummarized.length,
    };
  }, [forElection, unsummarized, resultKey]);
}

/**
 * Shown while an older catalog's slates load: a bar, and a firm word against
 * moving on, since without them nobody can be matched to your ballot.
 */
function SummariesWait({ summaries }: { summaries: ElectionSummaries }) {
  if (summaries.done >= summaries.total) return null;
  return (
    <div className="setup-wait">
      <ProgressBar label="Loading endorsements" value={summaries.done} maxValue={summaries.total} />
      <p>
        <strong>Please wait for this to finish.</strong> This catalog doesn't say where each
        organization's endorsements are, so we read them all to match them to your ballot.
      </p>
    </div>
  );
}

function AreaStep({
  catalogLoading,
  catalogError,
  elections,
  today,
  election,
  setElection,
  summaries,
  area,
  setArea,
  onNext,
}: {
  catalogLoading: boolean;
  catalogError: Error | null;
  elections: Array<[string, number]>;
  today: string;
  election: string;
  setElection: (next: string) => void;
  summaries: ElectionSummaries;
  area: Area;
  setArea: (next: Area) => void;
  onNext: () => void;
}) {
  const options = useMemo(
    () => areaOptionsOf(summaryJurisdictions(summaries.entries)),
    [summaries],
  );

  if (catalogLoading) return <ProgressBar label="Loading available elections…" value={0} />;
  if (catalogError) {
    return (
      <>
        <p className="error">Couldn't load the endorsement directory: {catalogError.message}</p>
        <p>You can still add a voter guide from a friend using a link, file, or QR code.</p>
        <StepActions>
          <Link to="/sources" search={{ add: true }} className="button-link primary">
            Import a guide
          </Link>
        </StepActions>
      </>
    );
  }

  const loading = summaries.done < summaries.total;

  return (
    <>
      <p className="hint">
        We use this to show only the races on your ballot. It stays {IS_DESKTOP_APP ? "on" : "in"}{" "}
        {THIS_DEVICE}, and you can change it anytime.
      </p>
      {/* The next upcoming election is picked already; a choice only when there is one. */}
      {elections.length > 1 && (
        <Select
          className="setup-election"
          label="Election"
          value={election}
          onChange={setElection}
          options={electionOptions(
            elections.map(([date]) => ({ date })),
            today,
          ).map((option, i) => ({
            ...option,
            badge: `${elections[i]?.[1] ?? 0} endorsers`,
          }))}
        />
      )}
      {loading ? (
        <SummariesWait summaries={summaries} />
      ) : (
        <AreaPicker options={options} area={area} election={election} onChange={setArea} />
      )}
      <StepActions>
        <span className="grow" />
        {/* Picking an area is the way through; showing everything stays a quiet
            way out, and only once there's a picker to pass up. */}
        {!loading && !isAreaSet(area) && (
          <button type="button" className="hollow" onClick={onNext}>
            Skip — show all races
          </button>
        )}
        <button
          type="button"
          className="primary"
          onClick={onNext}
          disabled={loading || !isAreaSet(area)}
        >
          Continue →
        </button>
      </StepActions>
    </>
  );
}

function SourcesStep({
  headingRef,
  summaries,
  election,
  area,
  selected,
  setSelected,
  downloadAll,
  setDownloadAll,
  onNext,
}: {
  headingRef: HeadingRef;
  summaries: ElectionSummaries;
  election: string;
  area: Area;
  selected: Picks;
  setSelected: (next: Picks) => void;
  downloadAll: boolean;
  setDownloadAll: (next: boolean) => void;
  onNext: () => void;
}) {
  const [showOthers, setShowOthers] = useState(false);
  const search = useSearchBox();

  // Each organization with how many races on *your* ballot it weighs in on,
  // grouped by where it publishes for (statewide, a city…).
  const ballots = summaries.entries.filter((s) => isBallotEntry(s.entry));
  const organizations = summaries.entries.filter(
    (s) => !isBallotEntry(s.entry) && !isArticlesEntry(s.entry),
  ).length;
  const { groups, others } = useMemo(() => {
    const scored = summaries.entries
      .filter((s) => !isBallotEntry(s.entry) && !isArticlesEntry(s.entry))
      .map((s) => ({
        entry: s.entry,
        races: racesInArea(s, area),
        scope: s.scope,
        // Found by its name, its site, and where it publishes for.
        searchText: searchTextOf([
          s.entry.attribution?.of.name ?? s.entry.slug,
          s.entry.attribution?.of.uri,
          jurisdictionLabel(s.scope),
        ]),
      }));
    // A group that publishes for another city still weighs in on statewide
    // races, but it isn't "yours": list it under "based elsewhere". One based
    // in a region is yours when the region's contests are voted where you are.
    const regions = regionsOfSummaries(summaries.entries);
    const elsewhere = (s: (typeof scored)[number]) =>
      isAreaSet(area) && (s.races === 0 || !basedInArea(s.scope, area, regions));
    const relevant = scored.filter((s) => !elsewhere(s));
    const byScope = new Map<string, typeof scored>();
    for (const s of relevant) {
      const label = jurisdictionLabel(s.scope);
      byScope.set(label, [...(byScope.get(label) ?? []), s]);
    }
    return {
      groups: [...byScope.entries()]
        .map(([label, items]) => ({
          label,
          rank: jurisdictionRank(items[0]?.scope),
          items: items.sort(
            (a, b) =>
              b.races - a.races ||
              (a.entry.attribution?.of.name ?? "").localeCompare(
                b.entry.attribution?.of.name ?? "",
              ),
          ),
        }))
        .sort((a, b) => a.rank - b.rank || b.items.length - a.items.length),
      others: scored.filter(elsewhere).sort((a, b) => b.races - a.races),
    };
  }, [summaries, area]);

  // The search narrows each group; groups with nothing left go, and the
  // "based elsewhere" ones show without a click.
  const matches = (item: { searchText: string }) => matchesSearch(item.searchText, search.terms);
  const shownGroups = search.searching
    ? groups
        .map((group) => ({ ...group, items: group.items.filter(matches) }))
        .filter((group) => group.items.length > 0)
    : groups;
  const shownOthers = search.searching ? others.filter(matches) : others;
  const shownCount = shownGroups.reduce((n, g) => n + g.items.length, 0) + shownOthers.length;

  function pick(path: string, standing: Standing) {
    const next = new Map(selected);
    if (standing === "off") next.delete(path);
    else next.set(path, standing);
    setSelected(next);
  }

  const following = [...selected.values()].filter((s) => s === "follow").length;
  const disagreeing = selected.size - following;
  const followLabel = [
    following > 0 ? `follow ${following}` : "",
    disagreeing > 0 ? `disagree with ${disagreeing}` : "",
  ]
    .filter(Boolean)
    .join(", ");

  function renderItem(item: { entry: CatalogEntry; races: number }) {
    const { entry } = item;
    const standing = selected.get(entry.path) ?? "off";
    const name = entry.attribution?.of.name ?? entry.slug;
    return (
      <div key={entry.path} className={`setup-source standing-${standing}`}>
        <EndorserAvatar
          sourceId={sourceIdOf(entry)}
          name={name}
          size="md"
          logo={catalogEntryLogoUrl(entry, CATALOG_URL)}
          logoBackground={entry.logo_background}
        />
        <span className="grow">
          <strong>{name}</strong>
          {httpHref(entry.attribution?.of.uri) && (
            <>
              {" "}
              <a href={httpHref(entry.attribution?.of.uri)} target="_blank" rel="noreferrer">
                site
              </a>
            </>
          )}
        </span>
        <span className="hint setup-source-meta">
          {item.races} race{item.races === 1 ? "" : "s"}
          {isAreaSet(area) ? " on your ballot" : ""}
          {entry.lean && (
            <LeanSummary sourceId={sourceIdOf(entry)} lean={{ ...entry.lean, via: "catalog" }} />
          )}
        </span>
        <StandingToggle name={name} value={standing} onChange={(next) => pick(entry.path, next)} />
      </div>
    );
  }

  return (
    <>
      <h3 id="setup-sources-heading" ref={headingRef} tabIndex={-1}>
        <span className="setup-step-number">2</span> Whose endorsements do you trust?
      </h3>
      <p className="hint">
        Follow a few groups for {formatElectionDate(election)} — a newspaper, party, union, or local
        club. Mark groups you disagree with too to flip their recommendations on your ballot. You
        can update these anytime under Endorsers.
      </p>
      <SummariesWait summaries={summaries} />
      {organizations > 0 && (
        <PageSearch
          search={search}
          label="Search endorsers"
          placeholder="Search organizations, newspapers, or cities…"
        >
          {matchCount(shownCount, organizations, "endorsers", search.query)}
        </PageSearch>
      )}
      <div className="setup-sources">
        {shownGroups.map((group) => (
          <fieldset key={group.label} className="setup-group">
            <legend>{group.label}</legend>
            {group.items.map(renderItem)}
          </fieldset>
        ))}
        {shownOthers.length > 0 &&
          (search.searching ? (
            <fieldset className="setup-group">
              <legend>Based in other areas</legend>
              {shownOthers.map(renderItem)}
            </fieldset>
          ) : (
            <fieldset className="setup-group">
              <legend>
                <button type="button" className="link" onClick={() => setShowOthers((v) => !v)}>
                  {showOthers ? "▾" : "▸"} {others.length} more based in other areas
                </button>
              </legend>
              {showOthers && others.map(renderItem)}
            </fieldset>
          ))}
      </div>
      <p className="hint">
        Endorsements are collected from each organization's public guide, with links to the original
        source.
        {ballots.length > 0 && (
          <>
            {" "}
            Official candidate lists from{" "}
            {ballots.map((s) => s.entry.attribution?.of.name ?? s.entry.slug).join(" and ")} are
            included automatically so you see every candidate on your ballot.
          </>
        )}
      </p>
      {organizations > 0 && (
        <details className="setup-about">
          <summary>Extra privacy option</summary>
          <Checkbox
            className="setup-download-all"
            isSelected={downloadAll}
            onChange={setDownloadAll}
          >
            <span>
              <strong>Download all {organizations} guides instead of only my picks</strong>
              <span className="hint ui-option-note">
                Hides which specific groups you chose from the web server. Only the groups you
                selected above will be followed; the rest stay saved for comparison.
              </span>
            </span>
          </Checkbox>
        </details>
      )}
      <StepActions sticky>
        <span className="grow" />
        {/* Following someone is the way through; going on without is the quiet
            way out, and only when there's still something to download. */}
        {selected.size === 0 && (ballots.length > 0 || downloadAll) && (
          <button type="button" className="hollow" onClick={onNext}>
            {downloadAll ? "Download all without following" : "Skip — just show my ballot"}
          </button>
        )}
        <button type="button" className="primary" onClick={onNext} disabled={selected.size === 0}>
          {selected.size === 0
            ? "Follow & see my ballot →"
            : `${followLabel.charAt(0).toUpperCase()}${followLabel.slice(1)} & see my ballot →`}
        </button>
      </StepActions>
    </>
  );
}
