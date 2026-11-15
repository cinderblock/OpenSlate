import {
  type Adoption,
  type BallotChoice,
  type BallotContest,
  compareDistrictIds,
  type Position,
  type SlatePayload,
  type Stance,
  type Subject,
  verifySlate,
  verifySlateAsync,
} from "@openslate/core";
import type { ChoiceCheck } from "./ballotCheck";
import { ballotOrderFor, type OrderBasis } from "./ballotOrder";
import { compareBallotOrder, sortByBallotOrder } from "./ballotSequence";
import {
  type Area,
  answerFor,
  jurisdictionLabel,
  jurisdictionRank,
  type Placement,
  parseJurisdiction,
  placeRace,
} from "./jurisdictions";
import { type OrderOverrides, overrideKey, reconcileOrder } from "./orderReconcile";
import {
  countOf,
  type Follows,
  isBallotSource,
  isFollowed,
  type Source,
  type Standing,
  sourceOf,
  standingOf,
} from "./sources";
import { subjectKey } from "./subjectKey";

/**
 * Collation for the "My vote" side: imported slates → races → choices → which
 * sources back each choice. Pure (no React, no storage); unit-tested in
 * test/collate.test.ts.
 *
 * Races are keyed by `subjectKey()`, the same key RacePanel looks up, so a race
 * links to its detail page.
 */

export interface DecodedSlate {
  token: string;
  importedAt: string;
  payload: SlatePayload;
  valid: boolean;
  source: Source;
  /**
   * Where each position's choice stands against the ballot listings, by
   * position index (`translateSlates`). Absent on listings themselves, and
   * when no listing is imported.
   */
  checks?: ChoiceCheck[];
  /**
   * The entity each position was adopted from, by position index (SPEC §3.10,
   * `expandAdoptions`); undefined for the slate's own. Absent when it adopts nothing.
   */
  adoptedFrom?: Array<string | undefined>;
  /** Adoptions whose slate isn't imported, so their positions aren't here. */
  unresolved?: Adoption[];
  /**
   * Not a signed slate: a friend's guide from the version that kept them unsigned
   * (`d7b8ace`), waiting for the voter to sign it. `valid` only says nothing's wrong
   * with it. `token` is just its name here, so it can't be shared, adopted or verified.
   */
  local?: true;
}

/** The issuer key of a local guide, which has no key: never a real `ed25519:` one. */
export const LOCAL_GUIDE_KEY = "local";

/** Local guides as the rest of the app reads slates. */
export function decodeLocalGuides(payloads: SlatePayload[]): DecodedSlate[] {
  return payloads.map((payload) => {
    const source = sourceOf(payload);
    return {
      token: `guide:${source.id}|${payload.context?.election ?? ""}`,
      importedAt: payload.issued_at,
      payload,
      valid: true,
      source,
      local: true,
    };
  });
}

/**
 * Verification results by token. A token never changes, so neither does its
 * result, and every page that lists slates decodes the same few hundred.
 */
const verified = new Map<string, Omit<DecodedSlate, "token" | "importedAt"> | null>();

/** Verify and decode imported slates. Unparseable tokens are dropped. */
export function decodeSlates(rows: Array<{ token: string; importedAt: string }>): DecodedSlate[] {
  const out: DecodedSlate[] = [];
  for (const row of rows) {
    let decoded = verified.get(row.token);
    if (decoded === undefined) {
      const result = verifySlate(row.token);
      decoded = result.payload
        ? { payload: result.payload, valid: result.valid, source: sourceOf(result.payload) }
        : null;
      verified.set(row.token, decoded);
    }
    if (!decoded) continue;
    out.push({ token: row.token, importedAt: row.importedAt, ...decoded });
  }
  return out;
}

/**
 * Verify these tokens ahead of `decodeSlates`, all at once, through the
 * browser's own Ed25519 where it has one (`verifySlateAsync`): the same
 * results, kept where `decodeSlates` finds them, in a fraction of the time.
 */
export async function verifyAhead(tokens: readonly string[]): Promise<void> {
  const todo = [...new Set(tokens)].filter((token) => !verified.has(token));
  await Promise.all(
    todo.map(async (token) => {
      const result = await verifySlateAsync(token);
      if (verified.has(token)) return;
      verified.set(
        token,
        result.payload
          ? { payload: result.payload, valid: result.valid, source: sourceOf(result.payload) }
          : null,
      );
    }),
  );
}

/** Whether `decodeSlates` already has this token's result, so it would cost nothing. */
export function isDecoded(token: string): boolean {
  return verified.has(token);
}

/** A slate verified earlier and kept (catalogCopy.ts), so `decodeSlates` needn't again. */
export function rememberVerified(token: string, payload: SlatePayload): void {
  verified.set(token, { payload, valid: true, source: sourceOf(payload) });
}

/**
 * Slates decoded elsewhere (on the page, for a worker), so `decodeSlates`
 * here gives the same result without checking them again.
 */
export function rememberDecoded(slates: readonly DecodedSlate[]): void {
  for (const { token, payload, valid, source } of slates) {
    if (!verified.has(token)) verified.set(token, { payload, valid, source });
  }
}

/** The election a position belongs to: its subject's, else the slate's context. */
export function electionOf(subject: Subject, payload: SlatePayload): string | undefined {
  return subject.election ?? payload.context?.election;
}

export type StanceTone = "for" | "against" | "neutral";

export function stanceTone(stance: Stance): StanceTone {
  if (stance === "endorse" || stance === "lean_for") return "for";
  if (stance === "oppose" || stance === "lean_against") return "against";
  return "neutral";
}

/**
 * How a position counts on your ballot. A source you disagree with counts the
 * other way: what it backs counts against, what it opposes counts for.
 */
export function countedTone(stance: Stance, standing: Standing): StanceTone {
  const tone = stanceTone(stance);
  if (standing !== "disagree" || tone === "neutral") return tone;
  return tone === "for" ? "against" : "for";
}

/**
 * How a position counts on the choice it's listed under. One moved to the other
 * side of a two-way race (`named`) already stands for the user's side: it
 * counts as the source said it, there.
 */
export function positionTone(
  position: Pick<RacePosition, "stance" | "standing" | "named">,
): StanceTone {
  return position.named === undefined
    ? countedTone(position.stance, position.standing)
    : stanceTone(position.stance);
}

/**
 * Where a source you disagree with counts in a two-way race (a Yes/No measure,
 * two names on the ballot). `choice`: against what it picked (it backs No, so
 * No gets one against). `side`: for the other side (it backs No, so Yes gets
 * one for). Races with more names always count against what it picked:
 * ruling one name out doesn't say who to back.
 */
export type DisagreeMode = "choice" | "side";

/** Followed to agree first, then to disagree, then the rest. */
export const STANDING_ORDER: Record<Standing, number> = { follow: 0, disagree: 1, off: 2 };

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** A choice's positions: by standing, then whoever counts most, then by name. */
export function comparePositions(a: RacePosition, b: RacePosition): number {
  return (
    STANDING_ORDER[a.standing] - STANDING_ORDER[b.standing] ||
    (b.times ?? 1) - (a.times ?? 1) ||
    collator.compare(a.source.name, b.source.name)
  );
}

/** What followed positions add up to, each as many times as the voter counts it. */
export function tallyPositions(
  positions: RacePosition[],
): Pick<ChoiceGroup, "support" | "opposition"> {
  let support = 0;
  let opposition = 0;
  for (const position of positions) {
    if (position.standing === "off") continue;
    const tone = positionTone(position);
    if (tone === "for") support += position.times ?? 1;
    else if (tone === "against") opposition += position.times ?? 1;
  }
  // Fractions don't add cleanly: 0.1 + 0.2 shouldn't show as 0.30000000000000004.
  return {
    support: Number(support.toPrecision(12)),
    opposition: Number(opposition.toPrecision(12)),
  };
}

export interface RacePosition {
  source: Source;
  stance: Stance;
  statement?: string;
  /** The page the position (and its statement) came from: the position's own `source` (SPEC §3.4). */
  sourceUrl?: string;
  /** The source's own term for the position, shown in place of a stance word (SPEC §3.17). */
  label?: string;
  /** What the label means, from the slate's `labels`. */
  labelDescription?: string;
  /** Where the source ranks this choice, 1 being its first (SPEC §3.16). */
  rank?: number;
  valid: boolean;
  /** How the user takes the source; `off` positions don't count on My ballot. */
  standing: Standing;
  /** How many times it counts, when the user made that anything but once. */
  times?: number;
  /** The source's own spelling, when it's shown under the ballot's. */
  written?: string;
  /** The entity this was adopted from, when the source took it on by reference (SPEC §3.10). */
  via?: string;
  /**
   * Listed on the other side of a two-way race from the one the source named
   * (a source you disagree with, `DisagreeMode` `side`): the choice it named.
   */
  named?: string;
}

export interface ChoiceGroup {
  /** Candidate or option; "" for a stance on the subject as a whole. */
  choice: string;
  /** Endorsement-type positions, followed sources first. Ballot listings aren't positions. */
  positions: RacePosition[];
  /** Followed sources counting for / against this choice, each as many times as it counts (`tallyPositions`). */
  support: number;
  opposition: number;
  /** Listed by a ballot source: this choice is on the ballot even if nobody backs it. */
  onBallot: boolean;
  /** Not printed on the ballot: a voter writes the name in (SPEC §3.12). */
  writeIn: boolean;
  /**
   * Not on the ballot listing: the listed name it most likely means, for a
   * human to check (a likely typo, an unusual short form).
   */
  suggestion?: string;
  /** Position on the official ballot (0 first), when a ballot source lists the choice. */
  ballotIndex?: number;
  /** How the ballot prints the choice (SPEC §3.14): a ballot source's, else any slate's. */
  ballot?: BallotChoice;
}

/**
 * What the ballot prints with a candidate's name: party, designation, and
 * whether they're the incumbent (`ballot`, SPEC §3.14).
 */
export function designation(choice: Pick<ChoiceGroup, "ballot">): string | undefined {
  const ballot = choice.ballot;
  if (!ballot) return undefined;
  const parts = [ballot.party, ballot.designation, ballot.incumbent ? "incumbent" : undefined];
  return parts.filter(Boolean).join(" · ") || undefined;
}

export interface Race {
  key: string;
  subject: Subject;
  election?: string;
  jurisdiction?: string;
  /** Who votes on it, when narrower than `jurisdiction` (SPEC §3.3): a ballot source's, else any slate's. */
  district?: string;
  /** The jurisdictions that vote on a regional race (SPEC §3.3 `voted_in`): a ballot source's, else any slate's. */
  votedIn?: string[];
  /** How the ballot prints the contest (SPEC §3.14): a ballot source's, else any slate's. */
  ballot?: BallotContest;
  /**
   * The area can't tell whether the race is on the user's ballot (`placeRace`
   * "unknown"): a district it has no boundaries for. Absent: it is.
   */
  maybe?: true;
  /** On the ballot because the user said so, where the area alone couldn't tell (`answerPlacement`). */
  answered?: true;
  /** Ballot order when a ballot source lists the race, else most-backed first. */
  choices: ChoiceGroup[];
  /**
   * How `ballotIndex` relates to this voter's ballot (`ballotOrderFor`):
   * "ballot", worked out from the law, the drawn alphabet and their districts;
   * "yours", the order the voter set by hand from their own ballot;
   * "varies", the order changes across the race's area and theirs can't be
   * told (`orderNote` says why). Absent: as the ballot source lists it.
   */
  orderBasis?: OrderBasis;
  orderNote?: string;
  /** A ballot source lists this race, so `choices` is the whole field. */
  onBallot: boolean;
  /** A ballot source covers this race's jurisdiction but doesn't list it. */
  unlisted: boolean;
  /** Distinct followed sources (to agree or disagree) with a position here; ballot sources excluded. */
  followedSources: number;
  totalSources: number;
}

export interface CollateOptions {
  follows: Follows;
  /** Only races in this election (date string as slates use it). */
  election?: string;
  /** Only races on the ballot for this area. */
  area?: Area;
  /**
   * Also list races that only unfollowed sources cover. Positions from
   * unfollowed sources always stay on a listed race (marked `followed: false`),
   * so a race never hides part of its field.
   */
  includeUnfollowed?: boolean;
  /**
   * Where sources you disagree with count in two-way races. Default `choice`:
   * every position stays under the choice its source named, as a race page
   * shows them.
   */
  disagree?: DisagreeMode;
  /** The voter's own ballot order for races they've fixed by hand (`orderOverrides.ts`). */
  orderOverrides?: OrderOverrides;
  /**
   * Only the race with this key: the same race, worked out without the rest.
   * Nothing about a race depends on any other race's positions.
   */
  only?: string;
}

type Field = Pick<Race, "choices" | "onBallot" | "subject">;

/**
 * The options a voter chooses between: the official field when a ballot
 * source lists the race, else every named choice, else the race itself.
 */
export function optionsOf(race: Field): string[] {
  const named = race.choices.filter((c) => c.choice !== "" && (!race.onBallot || c.onBallot));
  return named.length > 0 ? named.map((c) => c.choice) : [""];
}

/** A race with exactly two known options: a Yes/No measure, or a two-name ballot. */
export function twoWayOptions(race: Field): [string, string] | undefined {
  if (!race.onBallot && race.subject.kind !== "measure") return undefined;
  const options = optionsOf(race);
  return options.length === 2 ? [options[0] as string, options[1] as string] : undefined;
}

/**
 * `DisagreeMode` `side`: in a two-way race, list what a source you disagree
 * with says about one side under the other, marked with the side it named.
 */
function moveToOtherSide(race: Field): void {
  const pair = twoWayOptions(race);
  if (!pair) return;
  const groups = pair.map((choice) => race.choices.find((c) => c.choice === choice));
  const [first, second] = groups;
  if (!first || !second) return;
  const moving = groups.map((g) => g?.positions.filter((p) => p.standing === "disagree") ?? []);
  first.positions = first.positions
    .filter((p) => p.standing !== "disagree")
    .concat((moving[1] ?? []).map((p) => ({ ...p, named: second.choice })));
  second.positions = second.positions
    .filter((p) => p.standing !== "disagree")
    .concat((moving[0] ?? []).map((p) => ({ ...p, named: first.choice })));
}

/**
 * A source can have several slates covering the same race (a reissue, a
 * firsthand slate imported twice, or an organization's own slate beside a
 * researcher's report of it, orgKeys.ts). Only one speaks for it: its own
 * slate over any report (SPEC §7.1), then the newest; the first of those
 * imported, where two were issued at once. Answers whether `slate` speaks for
 * its source on the race keyed `key`.
 *
 * Most sources have one slate, which always speaks for them: only sources with
 * several are compared, race by race. (Comparing every position by a key made
 * of race and source was most of what collating a catalog cost.)
 */
/** Whether `slate` speaks for its source over `other`, where both cover a race. */
function speaksOver(slate: DecodedSlate, other: DecodedSlate): boolean {
  if (slate.source.secondhand !== other.source.secondhand) return !slate.source.secondhand;
  return slate.payload.issued_at > other.payload.issued_at;
}

export function speakingSlates(
  slates: DecodedSlate[],
): (slate: DecodedSlate, key: string) => boolean {
  const bySource = new Map<string, DecodedSlate[]>();
  for (const slate of slates) {
    const same = bySource.get(slate.source.id);
    if (same) same.push(slate);
    else bySource.set(slate.source.id, [slate]);
  }
  /** Race keys each slate doesn't speak for, because a newer one of its source's does. */
  const outdated = new Map<DecodedSlate, Set<string>>();
  for (const same of bySource.values()) {
    if (same.length < 2) continue;
    const newest = new Map<string, DecodedSlate>();
    for (const slate of same) {
      for (const position of slate.payload.positions) {
        const key = subjectKey(position.subject);
        const current = newest.get(key);
        if (!current || speaksOver(slate, current)) newest.set(key, slate);
      }
    }
    for (const slate of same) {
      for (const position of slate.payload.positions) {
        const key = subjectKey(position.subject);
        if (newest.get(key) === slate) continue;
        const keys = outdated.get(slate);
        if (keys) keys.add(key);
        else outdated.set(slate, new Set([key]));
      }
    }
  }
  return (slate, key) => outdated.get(slate)?.has(key) !== true;
}

/**
 * The jurisdiction of each race `collateRaces` would list with no area set,
 * by race key, without collating them: for counting what an area hides, which
 * needs no choices, tallies or ballot order.
 */
export function listedJurisdictions(
  slates: DecodedSlate[],
  options: Pick<CollateOptions, "follows" | "election" | "includeUnfollowed">,
): Map<string, string | undefined> {
  const speaksFor = speakingSlates(slates);
  const seen = new Map<string, string | undefined>();
  const listed = new Set<string>();
  for (const slate of slates) {
    const counted =
      options.includeUnfollowed ||
      isBallotSource(slate.source) ||
      standingOf(options.follows, slate.source.id) !== "off";
    for (const position of slate.payload.positions) {
      const key = subjectKey(position.subject);
      if (!speaksFor(slate, key)) continue;
      if (options.election && electionOf(position.subject, slate.payload) !== options.election)
        continue;
      if (!seen.has(key))
        seen.set(key, position.subject.jurisdiction ?? slate.payload.context?.jurisdiction);
      if (counted) listed.add(key);
    }
  }
  return new Map([...seen].filter(([key]) => listed.has(key)));
}

/**
 * Imported slates → races → choices → who backs each. Ballot sources (election
 * authorities) contribute the field and its order but never count as sources;
 * follow state doesn't apply to them.
 */
export function collateRaces(slates: DecodedSlate[], options: CollateOptions): Race[] {
  const { only } = options;
  const speaksFor = speakingSlates(slates);

  interface Building extends Race {
    sourceIds: Set<string>;
    followedIds: Set<string>;
    /** Choice → position on the ballot, for ballot order. */
    ballotOrder: Map<string, number>;
  }
  const districts = placesOf(slates, (subject) => subject.district);
  const votedIns = placesOf(slates, (subject) => subject.voted_in);
  const races = new Map<string, Building>();
  // Where each race is, against the area: once per race, not per position.
  // Its district and voted-in are the race's; a position's jurisdiction can
  // differ only for a race keyed by id, so that's checked.
  const placements = new Map<string, { jurisdiction: string | undefined; placement: Placement }>();
  const placed = (
    key: string,
    jurisdiction: string | undefined,
    district: string | undefined,
    votedIn: string[] | undefined,
  ): Placement => {
    const known = placements.get(key);
    if (known && known.jurisdiction === jurisdiction) return known.placement;
    const placement = placeRace(jurisdiction, district, options.area as Area, votedIn);
    placements.set(key, { jurisdiction, placement });
    return placement;
  };
  for (const slate of slates) {
    const ballot = isBallotSource(slate.source);
    const standing = standingOf(options.follows, slate.source.id);
    const times = Math.abs(countOf(options.follows, slate.source.id));
    const followed = ballot || standing !== "off";
    const labelDescriptions = new Map(
      slate.payload.labels?.map((definition) => [definition.label, definition.description]),
    );
    const { positions } = slate.payload;
    for (let index = 0; index < positions.length; index++) {
      const position = positions[index] as Position;
      const check = slate.checks?.[index];
      const key = subjectKey(position.subject);
      if (only !== undefined && key !== only) continue;
      if (!speaksFor(slate, key)) continue;
      const election = electionOf(position.subject, slate.payload);
      if (options.election && election !== options.election) continue;
      const jurisdiction = position.subject.jurisdiction ?? slate.payload.context?.jurisdiction;
      const district = districts.get(key);
      const votedIn = votedIns.get(key);
      const placement = options.area ? placed(key, jurisdiction, district, votedIn) : "in";
      if (placement === "out") continue;

      let race = races.get(key);
      if (!race) {
        race = {
          key,
          subject: position.subject,
          ...(election ? { election } : {}),
          ...(jurisdiction ? { jurisdiction } : {}),
          ...(district ? { district } : {}),
          ...(votedIn ? { votedIn } : {}),
          ...(placement === "unknown" ? { maybe: true as const } : {}),
          ...(placement === "in" && options.area && answerFor(options.area, district)
            ? { answered: true as const }
            : {}),
          choices: [],
          onBallot: false,
          unlisted: false,
          followedSources: 0,
          totalSources: 0,
          sourceIds: new Set(),
          followedIds: new Set(),
          ballotOrder: new Map(),
        };
        races.set(key, race);
      }

      const choiceName = position.choice ?? "";
      let group = race.choices.find((c) => c.choice === choiceName);
      if (!group) {
        group = {
          choice: choiceName,
          positions: [],
          support: 0,
          opposition: 0,
          onBallot: false,
          writeIn: false,
        };
        race.choices.push(group);
      }
      if (position.write_in) group.writeIn = true;
      // How the ballot prints it: a ballot source's wins over whatever came first.
      if (position.subject.ballot && (ballot || !race.ballot))
        race.ballot = position.subject.ballot;
      if (position.ballot && (ballot || !group.ballot)) group.ballot = position.ballot;
      if (check?.resolution.status === "race-unlisted") race.unlisted = true;
      if (
        !group.suggestion &&
        (check?.resolution.status === "unlisted" || check?.resolution.status === "write-in") &&
        check.resolution.suggestion
      )
        group.suggestion = check.resolution.suggestion.name;

      if (ballot) {
        race.onBallot = true;
        group.onBallot = true;
        if (!race.ballotOrder.has(choiceName))
          race.ballotOrder.set(choiceName, race.ballotOrder.size);
        continue;
      }

      race.sourceIds.add(slate.source.id);
      if (followed) race.followedIds.add(slate.source.id);
      // Fields set one by one, in this order, rather than spread: spreading
      // the optional ones was a fifth of collating a catalog.
      const entry: RacePosition = { source: slate.source, stance: position.stance } as RacePosition;
      if (position.statement) entry.statement = position.statement;
      if (position.source) entry.sourceUrl = position.source;
      if (position.label) {
        entry.label = position.label;
        const description = labelDescriptions.get(position.label);
        if (description) entry.labelDescription = description;
      }
      if (position.rank !== undefined) entry.rank = position.rank;
      entry.valid = slate.valid;
      entry.standing = standing;
      if (times !== 0 && times !== 1) entry.times = times;
      if (check?.written) entry.written = check.written;
      const via = slate.adoptedFrom?.[index];
      if (via) entry.via = via;
      group.positions.push(entry);
    }
  }

  const collated: Race[] = [...races.values()]
    .filter((race) => race.onBallot || race.followedIds.size > 0 || options.includeUnfollowed)
    .map(({ sourceIds, followedIds, ballotOrder, ...race }) => {
      if (options.disagree === "side") moveToOtherSide(race);
      // Tallied once every position is where it counts.
      for (const group of race.choices) Object.assign(group, tallyPositions(group.positions));
      return { race, followedIds, sourceIds, ballotOrder };
    })
    .map(({ race, followedIds, sourceIds, ballotOrder: listed }) => {
      const { ballotOrder, basis, note } = printedOrder(
        race,
        listed,
        options.area,
        options.orderOverrides?.[overrideKey(race)],
      );
      return { race, followedIds, sourceIds, ballotOrder, basis, note };
    })
    .map(({ race, followedIds, sourceIds, ballotOrder, basis, note }) => ({
      ...race,
      ...(basis ? { orderBasis: basis } : {}),
      ...(note ? { orderNote: note } : {}),
      followedSources: followedIds.size,
      totalSources: sourceIds.size,
      choices: race.choices
        .map((group) => ({
          ...group,
          ...(ballotOrder.has(group.choice) ? { ballotIndex: ballotOrder.get(group.choice) } : {}),
          positions: [...group.positions].sort(comparePositions),
        }))
        .sort(
          (a, b) =>
            b.support - a.support ||
            a.opposition - b.opposition ||
            (ballotOrder.get(a.choice) ?? Number.POSITIVE_INFINITY) -
              (ballotOrder.get(b.choice) ?? Number.POSITIVE_INFINITY) ||
            collator.compare(a.choice, b.choice),
        ),
    }));
  return sortByBallotOrder(collated, options.area, (race) => race);
}

/**
 * The order the voter's ballot prints a race's listed names in: the ballot
 * source's order, rotated per California law where it applies (`ballotOrderFor`).
 * Write-ins, which the ballot doesn't print, stay after the printed names.
 */
function printedOrder(
  race: Pick<Race, "election" | "jurisdiction" | "district" | "subject" | "ballot" | "choices">,
  listed: Map<string, number>,
  area: Area | undefined,
  saved: string[] | undefined,
): { ballotOrder: Map<string, number>; basis?: OrderBasis; note?: string } {
  if (listed.size === 0) return { ballotOrder: listed };
  const writeIns = new Set(race.choices.filter((c) => c.writeIn).map((c) => c.choice));
  const inListing = [...listed.keys()].sort((a, b) => (listed.get(a) ?? 0) - (listed.get(b) ?? 0));
  const printed = inListing.filter((name) => name !== "" && !writeIns.has(name));
  const computed = ballotOrderFor(
    {
      ...(race.election ? { election: race.election } : {}),
      ...(race.jurisdiction ? { jurisdiction: race.jurisdiction } : {}),
      ...(race.district ? { district: race.district } : {}),
      title: race.subject.title,
      ...(race.subject.kind ? { kind: race.subject.kind } : {}),
      ...(race.ballot?.retention ? { retention: true } : {}),
    },
    printed,
    area,
  );
  // The voter's own order wins: they've looked at their ballot.
  const order = saved
    ? { basis: "yours" as const, names: reconcileOrder(saved, computed?.names ?? printed) }
    : computed;
  if (!order) return { ballotOrder: listed };
  const rest = inListing.filter((name) => !order.names.includes(name));
  return {
    ballotOrder: new Map([...order.names, ...rest].map((name, index) => [name, index])),
    basis: order.basis,
    ...("reason" in order && order.reason ? { note: order.reason } : {}),
  };
}

/**
 * Each race's `district` or `voted_in` (`field`), by subject key: a ballot
 * source's (it says what's on whose ballot, SPEC §8.2), else the first slate's
 * that gives one.
 */
function placesOf<T>(
  slates: DecodedSlate[],
  field: (subject: Subject) => T | undefined,
): Map<string, T> {
  const out = new Map<string, T>();
  const fromBallot = new Set<string>();
  for (const slate of slates) {
    const ballot = isBallotSource(slate.source);
    for (const { subject } of slate.payload.positions) {
      const value = field(subject);
      if (value === undefined) continue;
      const key = subjectKey(subject);
      if (fromBallot.has(key) || (!ballot && out.has(key))) continue;
      out.set(key, value);
      if (ballot) fromBallot.add(key);
    }
  }
  return out;
}

/**
 * What a race asks within its section: whom to elect, whether to keep a judge
 * (a retention question, SPEC §3.14), or a measure. Ballot order is this order.
 */
export const CONTEST_GROUPS = ["office", "retention", "measure"] as const;
export type ContestGroup = (typeof CONTEST_GROUPS)[number];

export function contestGroup(race: Pick<Race, "subject" | "ballot">): ContestGroup {
  if (race.ballot?.retention) return "retention";
  return race.subject.kind === "measure" ? "measure" : "office";
}

/**
 * Ballot order (`compareBallotOrder`): the order the voter's paper ballot
 * prints its contests in, across jurisdictions, so they can copy it down.
 */
export function compareRaces(a: Race, b: Race, area?: Area): number {
  return compareBallotOrder(a, b, area);
}

export interface ElectionSummary {
  date: string;
  races: number;
  sources: number;
  followedSources: number;
}

/** Every election the imported slates cover, oldest first. Ballot sources count as races, not sources. */
export function electionsOf(slates: DecodedSlate[], follows: Follows): ElectionSummary[] {
  const by = new Map<string, { races: Set<string>; sources: Set<string>; followed: Set<string> }>();
  for (const slate of slates) {
    const ballot = isBallotSource(slate.source);
    for (const position of slate.payload.positions) {
      const date = electionOf(position.subject, slate.payload);
      if (!date) continue;
      const entry = by.get(date) ?? { races: new Set(), sources: new Set(), followed: new Set() };
      entry.races.add(subjectKey(position.subject));
      if (!ballot) {
        entry.sources.add(slate.source.id);
        if (isFollowed(follows, slate.source.id)) entry.followed.add(slate.source.id);
      }
      by.set(date, entry);
    }
  }
  return [...by.entries()]
    .map(([date, e]) => ({
      date,
      races: e.races.size,
      sources: e.sources.size,
      followedSources: e.followed.size,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * The election to show when the user hasn't picked one: the next upcoming one
 * their followed sources cover, else the next upcoming one, else the latest.
 */
export function defaultElection(elections: ElectionSummary[], today: string): string | undefined {
  const upcoming = elections.filter((e) => e.date >= today);
  return (
    upcoming.find((e) => e.followedSources > 0)?.date ?? upcoming[0]?.date ?? elections.at(-1)?.date
  );
}

export interface AreaOptions {
  /** Locality paths, most races first (the big cities lead), then by label. */
  localities: string[];
  /** `<state>/<family>` → district numbers present, ascending. */
  districts: Record<string, string[]>;
}

/**
 * The localities and districts that races in these slates (optionally one
 * election) cover. Each item counts once, or `count` times when it stands for
 * several races (a catalog's per-jurisdiction summary).
 */
export function areaOptionsOf(
  positions: Iterable<{ jurisdiction?: string; count?: number }>,
): AreaOptions {
  const localities = new Map<string, number>();
  const districts = new Map<string, Set<string>>();
  for (const { jurisdiction, count = 1 } of positions) {
    const part = parseJurisdiction(jurisdiction);
    if (part.kind === "local") {
      localities.set(part.path, (localities.get(part.path) ?? 0) + count);
    }
    if (part.kind === "district") {
      const family = `${part.state}/${part.family}`;
      const set = districts.get(family) ?? new Set();
      set.add(part.number);
      districts.set(family, set);
    }
  }
  return {
    localities: [...localities.entries()]
      .sort(
        ([a, an], [b, bn]) =>
          bn - an || collator.compare(jurisdictionLabel(a), jurisdictionLabel(b)),
      )
      .map(([path]) => path),
    districts: Object.fromEntries(
      [...districts.entries()]
        .sort(([a], [b]) => jurisdictionRank(`${a}-1`) - jurisdictionRank(`${b}-1`))
        .map(([family, numbers]) => [family, [...numbers].sort(compareDistrictIds)]),
    ),
  };
}

/**
 * Position jurisdictions of some slates, for `areaOptionsOf`: where each is
 * voted, so a regional race offers the counties that vote on it
 * (`voted_in`), not the region as a place to live.
 */
export function positionJurisdictions(
  slates: DecodedSlate[],
  election?: string,
): Array<{ jurisdiction?: string }> {
  const out: Array<{ jurisdiction?: string }> = [];
  for (const slate of slates) {
    for (const position of slate.payload.positions) {
      if (election && electionOf(position.subject, slate.payload) !== election) continue;
      const { subject } = position;
      for (const jurisdiction of subject.voted_in ?? [
        subject.jurisdiction ?? slate.payload.context?.jurisdiction,
      ]) {
        out.push({ jurisdiction });
      }
    }
  }
  return out;
}
