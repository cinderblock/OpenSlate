import {
  buildSlate,
  decodeToken,
  deserializeIdentity,
  identityToIssuer,
  type Position,
  type SlatePayload,
  type Stance,
  type Subject,
  signSlate,
} from "@openslate/core";
import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { listingOf, withBallotIds } from "../lib/ballotCheck";
import {
  type DraftRow,
  NOTE_CHOICE,
  rankingKeyFor,
  useBallotDraft,
  useRankings,
} from "../lib/ballotDraft";
import { defaultElection, type ElectionSummary, electionsOf } from "../lib/collate";
import { rememberPublished } from "../lib/collections";
import { formatElectionDate } from "../lib/dates";
import { useActiveIdentity } from "../lib/identities";
import { jurisdictionLabel, jurisdictionRank } from "../lib/jurisdictions";
import { labelsFor, type MyLabel, useMyLabels } from "../lib/myLabels";
import { localToday, useDecodedSlates, useFollows, useMyElection } from "../lib/myVote";
import { usePageSearch } from "../lib/pageSearch";
import { publishedRanks } from "../lib/ranking";
import { matchesSearch, positionSearchText } from "../lib/search";
import { subjectKey, useImportedSubjects } from "../lib/subjects";
import { track } from "../lib/usage";
import { AdoptCard, type ComposedAdoption } from "./AdoptCard";
import { electionOptions } from "./electionOptions";
import { RawInspector } from "./ImportVerifyPanel";
import { MyLabelsCard } from "./MyLabelsCard";
import { matchCount, PageSearch } from "./PageSearch";
import { RaceLink } from "./RaceLink";
import { ShareSlate } from "./ShareSlate";
import { SigningAs } from "./SigningAs";
import { SubjectPicker } from "./SubjectPicker";
import { STANCE_LABEL, STANCE_OPTIONS } from "./stanceOptions";
import { Checkbox } from "./ui/Checkbox";
import { Select, type SelectOption } from "./ui/Select";
import { TextArea, TextField } from "./ui/TextField";
import { TokenBox } from "./ui/Token";

/** The label select's "none". Never a label: labels are trimmed, and this is a control character. */
const NO_LABEL = "\u0000none";

/** A pick's label choices: none, the user's labels, and the pick's own if it's no longer one of them. */
function labelOptions(labels: readonly MyLabel[], current: string | undefined): SelectOption[] {
  const options: SelectOption[] = [
    { id: NO_LABEL, label: "No label" },
    ...labels.map((l) => ({
      id: l.label,
      label: l.label,
      ...(l.stance ? { badge: STANCE_LABEL[l.stance] } : {}),
    })),
  ];
  if (current && !labels.some((l) => l.label === current))
    options.push({ id: current, label: current });
  return options;
}

interface OtherEntry {
  id: string;
  subject: Subject;
  stance: Stance;
  choice?: string;
  label?: string;
  statement?: string;
}

/** Draft rows are keyed by election date; anything else is from before that (ignored). */
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * Compose: turn My-ballot picks into a signed slate. Publishing isn't tied to
 * where you vote, so any race can be added here too, on the ballot or not.
 */
export function ComposePanel() {
  const { active: identity } = useActiveIdentity();
  const { slates } = useDecodedSlates();
  const listing = useMemo(() => listingOf(slates), [slates]);
  const [follows] = useFollows();
  const [chosenElection, setChosenElection] = useMyElection();
  const draft = useBallotDraft();
  const imported = useImportedSubjects();
  const [myLabels] = useMyLabels();

  const today = localToday();
  const elections = useMemo(() => {
    const list: ElectionSummary[] = electionsOf(slates, follows);
    const known = new Set(list.map((e) => e.date));
    for (const row of Object.values(draft.rows)) {
      if (!row.stance || !DATE.test(row.electionId) || known.has(row.electionId)) continue;
      known.add(row.electionId);
      list.push({ date: row.electionId, races: 0, sources: 0, followedSources: 0 });
    }
    return list.sort((a, b) => a.date.localeCompare(b.date));
  }, [slates, follows, draft.rows]);
  const election = elections.some((e) => e.date === chosenElection)
    ? chosenElection
    : defaultElection(elections, today);

  const picks = useMemo(
    () =>
      Object.values(draft.rows)
        .filter((row) => row.electionId === election && row.stance && row.choice !== NOTE_CHOICE)
        .sort(
          (a, b) =>
            jurisdictionRank(a.subject.jurisdiction) - jurisdictionRank(b.subject.jurisdiction) ||
            collator.compare(
              jurisdictionLabel(a.subject.jurisdiction),
              jurisdictionLabel(b.subject.jurisdiction),
            ) ||
            collator.compare(a.subject.title, b.subject.title) ||
            collator.compare(a.choice ?? "", b.choice ?? ""),
        ),
    [draft.rows, election],
  );
  const [leftOut, setLeftOut] = useState<ReadonlySet<string>>(new Set());
  // Where the user ranked each pick (lib/ranking.ts), by race.
  const rankings = useRankings();
  const ranks = useMemo(() => {
    const byRace = new Map<string, DraftRow[]>();
    // Ranked among what's published, so leaving a pick out leaves no gap.
    for (const row of picks.filter((r) => !leftOut.has(r.id))) {
      const key = rankingKeyFor(row.electionId, row.subject);
      byRace.set(key, [...(byRace.get(key) ?? []), row]);
    }
    return new Map(
      [...byRace].map(([key, rows]) => [key, publishedRanks(rankings[key], rows)] as const),
    );
  }, [picks, leftOut, rankings]);

  // The search box only narrows the list: a pick it hides is still signed.
  const search = usePageSearch("/publish");
  const shownPicks = useMemo(
    () =>
      search.searching
        ? picks.filter((row) => matchesSearch(positionSearchText(row), search.terms))
        : picks,
    [picks, search.searching, search.terms],
  );

  const [others, setOthers] = useState<OtherEntry[]>([]);
  const [pickedSubject, setPickedSubject] = useState<Subject | null>(null);
  const [otherStance, setOtherStance] = useState<Stance>("endorse");
  const [otherChoice, setOtherChoice] = useState("");
  const [otherLabel, setOtherLabel] = useState<string>(NO_LABEL);
  const [otherStatement, setOtherStatement] = useState("");
  const [pickerSeq, setPickerSeq] = useState(0);
  const [fromSlates, setFromSlates] = useState<ComposedAdoption[]>([]);
  // The slate-wide context (SPEC §3.7) beyond its election: a title, and the
  // area it speaks for. A copy offers the other slate's.
  const [title, setTitle] = useState("");
  const [area, setArea] = useState("");

  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const signedPayload = useMemo(
    () => (token ? decodeToken<SlatePayload>(token).payload : undefined),
    [token],
  );

  const positions = useMemo<Position[]>(() => {
    const fromPicks = picks
      .filter((row): row is DraftRow & { stance: Stance } => Boolean(row.stance))
      .filter((row) => !leftOut.has(row.id))
      .map((row) =>
        withBallotIds(
          {
            subject: row.subject,
            stance: row.stance,
            ...(row.choice ? { choice: row.choice } : {}),
            ...(row.choice && row.writeIn ? { write_in: true as const } : {}),
            ...rankOf(row),
            ...(row.label ? { label: row.label } : {}),
            ...(row.statement?.trim() ? { statement: row.statement.trim() } : {}),
          },
          listing,
          row.electionId,
        ),
      );
    const fromOthers = others.map((entry) => ({
      subject: entry.subject,
      stance: entry.stance,
      ...(entry.choice ? { choice: entry.choice } : {}),
      ...(entry.label ? { label: entry.label } : {}),
      ...(entry.statement?.trim() ? { statement: entry.statement.trim() } : {}),
    }));
    return [...fromPicks, ...fromOthers, ...fromSlates.flatMap((entry) => entry.positions ?? [])];

    function rankOf(row: DraftRow): { rank?: number } {
      const rank = row.choice
        ? ranks.get(rankingKeyFor(row.electionId, row.subject))?.get(row.choice)
        : undefined;
      return rank === undefined ? {} : { rank };
    }
  }, [picks, leftOut, others, fromSlates, listing, ranks]);

  const adopts = useMemo(
    () => fromSlates.flatMap((entry) => (entry.adoption ? [entry.adoption] : [])),
    [fromSlates],
  );
  const adoptedCount = fromSlates.reduce((n, e) => n + (e.adoption ? e.count : 0), 0);

  function toggleLeftOut(id: string) {
    setLeftOut((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setToken("");
  }

  function addOther() {
    if (!pickedSubject) {
      setError("Pick or enter a race or measure first.");
      return;
    }
    setOthers((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        subject: pickedSubject,
        stance: otherStance,
        ...(otherChoice.trim() ? { choice: otherChoice.trim() } : {}),
        ...(otherLabel === NO_LABEL ? {} : { label: otherLabel }),
        ...(otherStatement.trim() ? { statement: otherStatement.trim() } : {}),
      },
    ]);
    setPickedSubject(null);
    setOtherStance("endorse");
    setOtherChoice("");
    setOtherLabel(NO_LABEL);
    setOtherStatement("");
    setPickerSeq((n) => n + 1);
    setError(null);
    setToken("");
  }

  function removeOther(id: string) {
    setOthers((current) => current.filter((e) => e.id !== id));
    setToken("");
  }

  function sign() {
    if (!identity) {
      setError("Create a publishing profile above before signing.");
      return;
    }
    if (positions.length === 0 && adopts.length === 0) {
      setError("Pick at least one race on My ballot, or add one under Add another race or issue.");
      return;
    }
    try {
      const id = deserializeIdentity(identity);
      const labels = labelsFor(myLabels, positions);
      const context = {
        ...(election ? { election } : {}),
        ...(area.trim() ? { jurisdiction: area.trim().toLowerCase() } : {}),
        ...(title.trim() ? { title: title.trim() } : {}),
      };
      const payload = buildSlate({
        issuer: identityToIssuer(id),
        ...(Object.keys(context).length > 0 ? { context } : {}),
        positions,
        ...(adopts.length > 0 ? { adopts } : {}),
        ...(labels.length > 0 ? { labels } : {}),
      });
      const signed = signSlate(payload, id.keyPair.secretKey);
      setToken(signed);
      rememberPublished({
        token: signed,
        issuerKey: payload.issuer.key,
        publishedAt: new Date().toISOString(),
      });
      track({ name: "slate.sign" });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "failed to sign");
    }
  }

  async function copyToken() {
    await navigator.clipboard.writeText(token);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <section className="panel">
      <h2>Write a voter guide</h2>
      <p className="hint">
        Turn your ballot picks into a signed voter guide you can share with friends or your
        community. Your private notes are never included.
      </p>

      {/* On a wide screen: who's signing and the picks on the left; other
          positions, Sign and the result on the right. Same order on a phone. */}
      <div className="card-columns">
        <div>
          <div className="card signing-as">
            <SigningAs />
          </div>

          <div className="card">
            <div className="card-title">
              <h3>Your ballot picks</h3>
              <span className="grow" />
              {elections.length > 0 && (
                <Select
                  className="ballot-election"
                  label="Election"
                  value={election}
                  onChange={setChosenElection}
                  options={electionOptions(elections, today)}
                />
              )}
            </div>
            {picks.length === 0 ? (
              <p className="hint">
                No picks{election ? ` for ${formatElectionDate(election)}` : ""} yet.{" "}
                <Link to="/">Make picks on My ballot</Link>, or add races on the right.
              </p>
            ) : (
              <>
                <p className="hint">
                  Uncheck any pick to keep it private. Edit your picks on{" "}
                  <Link to="/">My ballot</Link>.
                </p>
                <PageSearch
                  search={search}
                  label="Search your picks"
                  placeholder="Search your picks by race, candidate, area, or note…"
                >
                  {matchCount(shownPicks.length, picks.length, "picks", search.query)} Checked picks
                  not shown in search are still included.
                </PageSearch>
                <ul className="pick-list">
                  {shownPicks.map((row) => (
                    <PickRow
                      key={row.id}
                      row={row}
                      labels={myLabels}
                      included={!leftOut.has(row.id)}
                      onToggle={() => toggleLeftOut(row.id)}
                      onChange={(fields) => {
                        draft.patch(row.electionId, row.subject, row.choice, fields);
                        setToken("");
                      }}
                    />
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>

        <div>
          <div className="card">
            <h3>Add another race or issue</h3>
            <p className="hint">Include any race or measure — even ones not on your own ballot.</p>
            <SubjectPicker key={pickerSeq} imported={imported} onChange={setPickedSubject} />
            <div className="grid">
              <Select
                label="Recommendation"
                value={otherStance}
                onChange={setOtherStance}
                options={STANCE_OPTIONS}
              />
              <TextField
                label="Candidate or choice (optional)"
                placeholder="e.g. Jane Doe, or Yes"
                value={otherChoice}
                onChange={setOtherChoice}
              />
              {(myLabels.length > 0 || otherLabel !== NO_LABEL) && (
                <Select
                  label="Custom label"
                  value={otherLabel}
                  onChange={(label) => {
                    setOtherLabel(label);
                    const stance = myLabels.find((l) => l.label === label)?.stance;
                    if (stance) setOtherStance(stance);
                  }}
                  options={labelOptions(myLabels, undefined)}
                />
              )}
            </div>
            <TextArea
              label="Why you recommend this (optional, public)"
              placeholder="A short explanation readers will see…"
              value={otherStatement}
              onChange={setOtherStatement}
            />
            <button type="button" onClick={addOther} disabled={!pickedSubject}>
              Add to guide
            </button>
            {others.length > 0 && (
              <ul className="position-list">
                {others.map((entry) => (
                  <li key={entry.id}>
                    <span className={`stance stance-${entry.stance}`}>
                      {entry.label ?? STANCE_LABEL[entry.stance]}
                    </span>
                    <span className="position-subject">
                      {entry.subject.title}
                      {entry.choice ? ` → ${entry.choice}` : ""}
                    </span>
                    <button
                      type="button"
                      className="link danger"
                      onClick={() => removeOther(entry.id)}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="card">
            <h3>Guide details</h3>
            <p className="hint">
              Optional — give your guide a title and area so voters know what it covers.
            </p>
            <TextField
              label="Guide title"
              placeholder="e.g. Elm Street Neighbors' November Voter Guide"
              value={title}
              onChange={(text) => {
                setTitle(text);
                setToken("");
              }}
            />
            <TextField
              label="Area code (optional)"
              placeholder="e.g. us/ca/sf for San Francisco"
              description={area.trim() ? jurisdictionLabel(area.trim().toLowerCase()) : undefined}
              value={area}
              onChange={(text) => {
                setArea(text);
                setToken("");
              }}
            />
          </div>

          <details className="card" open={myLabels.length > 0}>
            <summary>Custom endorsement labels (optional)</summary>
            <MyLabelsCard onChange={() => setToken("")} />
          </details>

          <details className="card" open={fromSlates.length > 0}>
            <summary>Include endorsements from another guide (optional)</summary>
            <AdoptCard
              slates={slates}
              election={election}
              ownKey={identity?.publicKey}
              added={fromSlates}
              onAdd={(entry) => {
                setFromSlates((current) => [...current, entry]);
                // A copy's title and area fill in only what's still blank.
                if (entry.context?.title && !title.trim()) setTitle(entry.context.title);
                if (entry.context?.jurisdiction && !area.trim())
                  setArea(entry.context.jurisdiction);
                setToken("");
              }}
              onRemove={(id) => {
                setFromSlates((current) => current.filter((e) => e.id !== id));
                setToken("");
              }}
            />
          </details>

          <div className="row">
            <button type="button" className="primary" onClick={sign}>
              Sign & create guide ({positions.length} pick{positions.length === 1 ? "" : "s"}
              {adoptedCount > 0 && ` + ${adoptedCount} linked`})
            </button>
          </div>
          {error && <p className="error">{error}</p>}

          {token && (
            <div className="card">
              {signedPayload && <ShareSlate token={token} payload={signedPayload} />}
              <p className="hint">
                Saved under <Link to="/publish/identities">My profile</Link> and shown beside your
                picks on My ballot.
              </p>
              <details>
                <summary>Advanced: copy raw signed text</summary>
                <TokenBox label="Signed guide text" text={token} />
                <div className="row">
                  <button type="button" onClick={copyToken}>
                    {copied ? "Copied!" : "Copy raw text"}
                  </button>
                </div>
                <RawInspector token={token} />
              </details>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function PickRow({
  row,
  labels,
  included,
  onToggle,
  onChange,
}: {
  row: DraftRow;
  labels: readonly MyLabel[];
  included: boolean;
  onToggle: () => void;
  onChange: (fields: { stance?: Stance; statement?: string; label?: string }) => void;
}) {
  const [statement, setStatement] = useState(row.statement ?? "");
  const place = jurisdictionLabel(row.subject.jurisdiction);
  return (
    <li className={`pick-row${included ? "" : " left-out"}`}>
      <Checkbox className="pick-include" isSelected={included} onChange={onToggle}>
        <span>
          <RaceLink raceKey={subjectKey(row.subject)} className="race-link" title={place}>
            {row.subject.title}
          </RaceLink>
          {row.choice ? (
            <>
              {" → "}
              <strong>{row.choice}</strong>
              {row.writeIn && <span className="tag tag-inline">write-in</span>}
            </>
          ) : (
            <em> (as a whole)</em>
          )}
        </span>
      </Checkbox>
      <Select
        className="pick-stance"
        value={row.stance ?? "endorse"}
        isDisabled={!included}
        onChange={(stance) => onChange({ stance })}
        aria-label={`Stance on ${row.choice || row.subject.title}`}
        options={STANCE_OPTIONS}
      />
      {(labels.length > 0 || row.label) && (
        <Select
          className="pick-label"
          value={row.label ?? NO_LABEL}
          isDisabled={!included}
          onChange={(label) => {
            if (label === NO_LABEL) {
              onChange({ label: undefined });
              return;
            }
            // A label can bring its stance with it (My labels).
            const stance = labels.find((l) => l.label === label)?.stance;
            onChange({ label, ...(stance ? { stance } : {}) });
          }}
          aria-label={`Label on ${row.choice || row.subject.title}`}
          options={labelOptions(labels, row.label)}
        />
      )}
      <TextField
        className="pick-statement"
        placeholder="public statement (optional)"
        value={statement}
        isDisabled={!included}
        onChange={setStatement}
        onBlur={() => {
          if ((row.statement ?? "") !== statement) onChange({ statement: statement || undefined });
        }}
        aria-label={`Statement on ${row.choice || row.subject.title}`}
      />
    </li>
  );
}
