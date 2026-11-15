import type { DecodedSlate } from "./collate";
import type { Catalog } from "./query";
import { sourceIdOf } from "./sources";

/**
 * Organizations' own keys, as the public catalog vouches for them.
 *
 * The catalog lists an organization's own signed slate beside the
 * researcher's reports of that organization, after checking that the slate's
 * key is the organization's (`orgs/<slug>/meta.yaml` there). Such an entry
 * says who the key speaks for in `reported_as`: the organization as the
 * reports name it. With that, the organization's own slate and the reports of
 * it are one source here: one follow choice, one count, and where both cover
 * a race, the organization's own words (SPEC §7.1).
 *
 * A key only counts as the organization's when the catalog says so: a slate
 * pasted in that merely names itself after an organization stays a source of
 * its own, so nobody can sign their way into someone else's name. Only the
 * default catalog is believed (query.ts calls `rememberOrgKeys` for it alone).
 *
 * Kept in this browser (orgKeysStore.ts), so a page that never loads the
 * catalog still files the slates the same way. Pure: the catalog worker runs
 * `withOrgKeys` too.
 */
export interface ReportedAs {
  name: string;
  uri?: string;
  kind?: string;
}

/** Issuer key → the organization it is, as the catalog's reports name it. */
export type OrgKeys = Record<string, ReportedAs>;

export function isReportedAs(raw: unknown): raw is ReportedAs {
  if (typeof raw !== "object" || raw === null) return false;
  const r = raw as Partial<ReportedAs>;
  return (
    typeof r.name === "string" &&
    (r.uri === undefined || typeof r.uri === "string") &&
    (r.kind === undefined || typeof r.kind === "string")
  );
}

/**
 * `known` brought up to date with what `catalog` says. A catalog may be only
 * the voter's states' part of the whole, so keys it doesn't mention stay as
 * they were; a key it lists without `reported_as` no longer speaks for anyone.
 * The same object back when nothing changed.
 */
export function orgKeysFrom(catalog: Pick<Catalog, "entries">, known: OrgKeys): OrgKeys {
  const next: OrgKeys = { ...known };
  let changed = false;
  for (const entry of catalog.entries) {
    if (entry.attribution) continue;
    const key = entry.issuer.key;
    const said = entry.reported_as;
    if (said && isReportedAs(said)) {
      const was = next[key];
      if (was?.name === said.name && was.uri === said.uri && was.kind === said.kind) continue;
      next[key] = {
        name: said.name,
        ...(said.uri ? { uri: said.uri } : {}),
        ...(said.kind ? { kind: said.kind } : {}),
      };
      changed = true;
    } else if (next[key]) {
      delete next[key];
      changed = true;
    }
  }
  return changed ? next : known;
}

/**
 * Each organization's own slate filed under the source its reports are
 * filed under, keeping its own name and marked as signed by it.
 */
export function withOrgKeys(slates: DecodedSlate[], orgKeys: OrgKeys): DecodedSlate[] {
  if (Object.keys(orgKeys).length === 0) return slates;
  let changed = false;
  const out = slates.map((slate) => {
    if (slate.source.secondhand) return slate;
    const org = orgKeys[slate.source.signerKey];
    if (!org) return slate;
    changed = true;
    const id = sourceIdOf({ issuer: { key: slate.source.signerKey }, reported_as: org });
    return {
      ...slate,
      source: {
        ...slate.source,
        id,
        name: slate.payload.issuer.name?.trim() || org.name,
        ...(slate.source.uri || !org.uri ? {} : { uri: org.uri }),
        ...(slate.source.kind || !org.kind ? {} : { kind: org.kind }),
      },
    };
  });
  return changed ? out : slates;
}
