import { describe, expect, test } from "bun:test";
import { createSlate, generateKeyPair, parseSlate } from "@openslate/core";
import { collateRaces, decodeSlates } from "../src/lib/collate";
import { orgKeysFrom, withOrgKeys } from "../src/lib/orgKeys";
import type { CatalogEntry } from "../src/lib/query";
import { sourceIdOf } from "../src/lib/sources";

const E = "2026-11-03";
const ORG = {
  name: "Silicon Valley DSA",
  uri: "https://siliconvalleydsa.org/",
  kind: "organization",
};
const orgKey = generateKeyPair();
const researcher = generateKeyPair();

function token(input: {
  keyPair: ReturnType<typeof generateKeyPair>;
  name: string;
  picks: Array<[string, string]>;
  reported?: boolean;
  issuedAt: string;
}): string {
  return createSlate({
    keyPair: input.keyPair,
    issuer: { name: input.name, kind: input.reported ? "researcher" : "organization" },
    issuedAt: input.issuedAt,
    context: { election: E, jurisdiction: "us/ca" },
    positions: input.picks.map(([title, choice]) => ({
      subject: { title, jurisdiction: "us/ca", election: E },
      stance: "endorse" as const,
      choice,
    })),
    ...(input.reported
      ? { attribution: { of: ORG, mode: "scraped" as const, retrieved_at: "2026-10-01T00:00:00Z" } }
      : {}),
  }).token;
}

// The researcher's report, made after the org signed: the org's own slate still wins.
const report = token({
  keyPair: researcher,
  name: "OpenSlate Public Endorsements",
  picks: [
    ["Governor", "Report's pick"],
    ["Prop 1", "Yes"],
  ],
  reported: true,
  issuedAt: "2026-11-01T00:00:00Z",
});
const own = token({
  keyPair: orgKey,
  name: "Silicon Valley DSA",
  picks: [["Governor", "Own pick"]],
  issuedAt: "2026-10-20T00:00:00Z",
});
const ORG_KEY = parseSlate(own).payload.issuer.key;
const RESEARCHER_KEY = parseSlate(report).payload.issuer.key;
const orgKeys = { [ORG_KEY]: ORG };

function entry(more: Partial<CatalogEntry>): CatalogEntry {
  return {
    slug: "dsa-silicon-valley",
    election: E,
    path: "x",
    issuer: { key: ORG_KEY },
    positions: 1,
    issued_at: E,
    ...more,
  };
}

describe("orgKeysFrom", () => {
  test("learns the keys the catalog vouches for", () => {
    const known = orgKeysFrom({ entries: [entry({ reported_as: ORG })] }, {});
    expect(known).toEqual(orgKeys);
  });

  test("the same object back when nothing changed, so readers don't re-render", () => {
    const known = { ...orgKeys };
    expect(orgKeysFrom({ entries: [entry({ reported_as: ORG })] }, known)).toBe(known);
  });

  test("a key listed without reported_as speaks for no one any more", () => {
    expect(orgKeysFrom({ entries: [entry({})] }, { ...orgKeys })).toEqual({});
  });

  test("keys a partial catalog doesn't mention stay", () => {
    const known = { "ed25519:other": { name: "Other" } };
    expect(orgKeysFrom({ entries: [] }, known)).toBe(known);
  });

  test("a report never vouches for its signer", () => {
    const reportEntry = entry({
      issuer: { key: RESEARCHER_KEY },
      attribution: { of: ORG, mode: "scraped", retrieved_at: E },
      reported_as: ORG,
    });
    expect(orgKeysFrom({ entries: [reportEntry] }, {})).toEqual({});
  });
});

describe("an organization's own slate beside the report of it", () => {
  const slates = () => decodeSlates([report, own].map((t) => ({ token: t, importedAt: "" })));

  test("without the catalog's word, they are two sources", () => {
    const ids = new Set(withOrgKeys(slates(), {}).map((s) => s.source.id));
    expect(ids.size).toBe(2);
  });

  test("with it, one source, the org's own slate signed by them", () => {
    const merged = withOrgKeys(slates(), orgKeys);
    const ids = new Set(merged.map((s) => s.source.id));
    expect(ids).toEqual(new Set([sourceIdOf({ issuer: { key: "" }, attribution: { of: ORG } })]));
    const mine = merged.find((s) => s.token === own);
    expect(mine?.source.secondhand).toBe(false);
    expect(mine?.source.name).toBe("Silicon Valley DSA");
  });

  test("a catalog entry for the org's own slate has the same source id", () => {
    expect(sourceIdOf(entry({ reported_as: ORG }))).toBe(
      sourceIdOf({ issuer: { key: RESEARCHER_KEY }, attribution: { of: ORG } }),
    );
  });

  test("counts once per race, the org's own pick over the report's", () => {
    const races = collateRaces(withOrgKeys(slates(), orgKeys), { follows: {} });
    const governor = races.find((r) => r.subject.title === "Governor");
    expect(governor?.totalSources).toBe(1);
    const backed = governor?.choices.filter((c) => c.positions.length > 0).map((c) => c.choice);
    expect(backed).toEqual(["Own pick"]);
    expect(
      governor?.choices.find((c) => c.choice === "Own pick")?.positions[0]?.source.secondhand,
    ).toBe(false);
    // A race the org's own slate doesn't cover keeps the report's pick.
    const prop = races.find((r) => r.subject.title === "Prop 1");
    expect(prop?.totalSources).toBe(1);
    expect(prop?.choices.find((c) => c.choice === "Yes")?.positions[0]?.source.secondhand).toBe(
      true,
    );
  });
});
