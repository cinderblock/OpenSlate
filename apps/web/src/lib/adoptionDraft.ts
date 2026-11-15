import type { Adoption, LabelDefinition, Position, SlatePayload } from "@openslate/core";
import { catalogEntryUrl } from "./catalogImport";
import { type DecodedSlate, electionOf } from "./collate";
import type { MyLabel } from "./myLabels";
import type { CatalogEntry } from "./query";
import { isBallotSource, sourceIdOf } from "./sources";
import { subjectKey } from "./subjects";

/**
 * Taking on another slate's positions while composing your own (SPEC §3.10).
 * A publisher picks how, the same three ways as `openslate adopt`. Pure (no
 * React, no storage); unit-tested in test/adoptionDraft.test.ts.
 */
export type AdoptMethod = "reference" | "snapshot" | "copy";

/** What one slate offers for an election: its newest slate per source, on that election. */
export function adoptableSlates(
  slates: DecodedSlate[],
  election: string | undefined,
  ownKey: string | undefined,
): DecodedSlate[] {
  const newest = new Map<string, DecodedSlate>();
  for (const slate of slates) {
    if (!slate.valid || slate.local || isBallotSource(slate.source)) continue;
    if (!slate.source.secondhand && slate.source.signerKey === ownKey) continue;
    if (positionsFor(slate, election).length === 0) continue;
    const current = newest.get(slate.source.id);
    if (!current || slate.payload.issued_at > current.payload.issued_at) {
      newest.set(slate.source.id, slate);
    }
  }
  return [...newest.values()].sort((a, b) => a.source.name.localeCompare(b.source.name));
}

export function positionsFor(slate: DecodedSlate, election: string | undefined): Position[] {
  return slate.payload.positions.filter(
    (p) => !election || electionOf(p.subject, slate.payload) === election,
  );
}

/** Where a slate can be fetched: only its catalog entry is known to stay put. */
export function slateUri(
  slate: DecodedSlate,
  election: string | undefined,
  entries: CatalogEntry[],
  catalogUrl: string,
): string | undefined {
  const entry = entries.find(
    (e) => sourceIdOf(e) === slate.source.id && (!election || e.election === election),
  );
  return entry ? catalogEntryUrl(entry, catalogUrl) : undefined;
}

/** The `adopts` entry for the chosen positions. A reference needs a `uri`, a snapshot doesn't. */
export function adoptionFor(
  slate: DecodedSlate,
  chosen: Position[],
  method: Exclude<AdoptMethod, "copy">,
  uri: string | undefined,
): Adoption {
  const of = slate.payload.attribution?.of.name;
  const election = slate.payload.context?.election;
  const all = chosen.length === slate.payload.positions.length;
  const subjects = [...new Map(chosen.map((p) => [subjectKey(p.subject), p.subject])).values()];
  return {
    issuer: slate.payload.issuer.key,
    ...(of ? { of } : {}),
    ...(election ? { election } : {}),
    ...(uri ? { uri } : {}),
    ...(method === "snapshot" ? { slate: slate.token } : {}),
    ...(all ? {} : { subjects }),
  };
}

/**
 * The positions to add for a copy. They become the publisher's own lines and
 * keep the other slate's words: choice, statement, source and label (whose
 * definitions `copiedLabels` carries into the publisher's labels). A subject
 * that leaned on the other slate's `context` for its place or election gets
 * them written in, since the copy no longer sits under that context.
 */
export function copiedPositions(
  chosen: Position[],
  from: Pick<SlatePayload, "context">,
): Position[] {
  const jurisdiction = from.context?.jurisdiction;
  const election = from.context?.election;
  return chosen.map((position) => {
    const subject = {
      ...position.subject,
      ...(jurisdiction && !position.subject.jurisdiction ? { jurisdiction } : {}),
      ...(election && !position.subject.election ? { election } : {}),
    };
    return { ...position, subject };
  });
}

/**
 * What a copy brings to the publisher's labels (SPEC §3.17): the other slate's
 * definitions of the labels the copied positions use, in its order, then any
 * label it used without defining. A label the publisher already has keeps the
 * publisher's description. A new one gets a default stance only when every
 * copied position with it shares one: read from the positions, never the words.
 */
export function copiedLabels(
  mine: readonly MyLabel[],
  copied: readonly Position[],
  from: Pick<SlatePayload, "labels">,
): MyLabel[] {
  const used = new Set(copied.flatMap((p) => (p.label ? [p.label] : [])));
  const order: LabelDefinition[] = [
    ...(from.labels ?? []).filter((l) => used.has(l.label)),
    ...[...used]
      .filter((label) => !from.labels?.some((l) => l.label === label))
      .map((label) => ({ label })),
  ];
  const next: MyLabel[] = [...mine];
  for (const { label, description } of order) {
    if (next.some((l) => l.label === label)) continue;
    const stances = new Set(copied.filter((p) => p.label === label).map((p) => p.stance));
    const [stance] = stances.size === 1 ? [...stances] : [];
    // As written, not trimmed: the copied positions name it exactly so.
    next.push({ label, ...(description ? { description } : {}), ...(stance ? { stance } : {}) });
  }
  return next;
}

/**
 * The slate-wide `context` a copy suggests: the other slate's title and area,
 * for Compose to offer when the publisher hasn't set their own.
 */
export function copiedContext(from: Pick<SlatePayload, "context">): {
  title?: string;
  jurisdiction?: string;
} {
  const { title, jurisdiction } = from.context ?? {};
  return { ...(title ? { title } : {}), ...(jurisdiction ? { jurisdiction } : {}) };
}
