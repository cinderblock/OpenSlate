import { describe, expect, test } from "bun:test";
import { createSlate, generateKeyPair, verifySlate } from "@openslate/core";
import {
  fitsQr,
  formatSize,
  hostedSlateLink,
  packedSlateLink,
  packSlate,
  parseSlateLink,
  QR_MAX_BYTES,
  slateFileName,
  unpackSlate,
} from "../src/lib/slateShare";

const E = "2026-11-03";
const positions = Array.from({ length: 40 }, (_, i) => ({
  subject: { title: `Measure ${i}`, kind: "measure", jurisdiction: "us/ca/san-jose", election: E },
  stance: "endorse" as const,
  choice: "Yes",
  label: "Endorsed",
  statement: `Measure ${i} funds the things our chapter has organized around for years.`,
}));
const { token, payload } = createSlate({
  keyPair: generateKeyPair(),
  issuer: { name: "Élm Street Tenants' Association", kind: "organization" },
  context: { election: E },
  labels: [{ label: "Endorsed", description: "A 75% vote." }],
  positions,
});

describe("packSlate / unpackSlate", () => {
  test("round-trips the exact token, which still verifies, and packs it smaller", async () => {
    const packed = await packSlate(token);
    expect(packed.startsWith("o1.")).toBe(true);
    expect(packed).toMatch(/^o1\.[A-Za-z0-9_-]+$/);
    expect(packed.length).toBeLessThan(token.length / 3);
    const back = await unpackSlate(packed);
    expect(back).toBe(token);
    expect(verifySlate(back).valid).toBe(true);
  });

  test("a cut-short or foreign link fails with a reason, not garbage", async () => {
    const packed = await packSlate(token);
    await expect(unpackSlate(packed.slice(0, packed.length / 2))).rejects.toThrow(/cut short/);
    await expect(unpackSlate("o2.abc")).rejects.toThrow(/unknown version/);
    await expect(unpackSlate("o1.!!")).rejects.toThrow(/damaged/);
  });

  test("refuses a link that inflates past the limit", async () => {
    // 20 MB of zeros as a "header" deflates to a few KB.
    const big = new Uint8Array(20 * 1024 * 1024);
    const stream = new Blob([big]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    const deflated = new Uint8Array(await new Response(stream).arrayBuffer());
    const { b64url } = await import("@openslate/core");
    await expect(unpackSlate(`o1.${b64url.encode(deflated)}`)).rejects.toThrow(/too large/);
  });
});

describe("links", () => {
  test("a packed link and a hosted link both read back", async () => {
    const packed = await packSlate(token);
    const link = packedSlateLink(packed, "https://openslate.us/");
    expect(link).toBe(`https://openslate.us/#/sources?slate=${packed}`);
    expect(parseSlateLink(link)).toEqual({ kind: "packed", packed });
    const hosted = hostedSlateLink("https://example.org/guide.slate?v=2", "https://openslate.us/");
    expect(hosted).toBe(
      "https://openslate.us/#/sources?from=https%3A%2F%2Fexample.org%2Fguide.slate%3Fv%3D2",
    );
    expect(parseSlateLink(hosted)).toEqual({
      kind: "hosted",
      url: "https://example.org/guide.slate?v=2",
    });
  });

  test("anything else isn't a slate link", () => {
    expect(parseSlateLink("https://openslate.us/#/sources?add=true")).toBeUndefined();
    expect(
      parseSlateLink("https://openslate.us/#/sources?from=javascript:alert(1)"),
    ).toBeUndefined();
    expect(parseSlateLink("not a url")).toBeUndefined();
    expect(parseSlateLink(token)).toBeUndefined();
  });

  test("QR fit is by bytes", () => {
    expect(fitsQr("a".repeat(QR_MAX_BYTES))).toBe(true);
    expect(fitsQr("a".repeat(QR_MAX_BYTES + 1))).toBe(false);
    expect(fitsQr("é".repeat(QR_MAX_BYTES / 2 + 1))).toBe(false);
  });
});

describe("slateFileName / formatSize", () => {
  test("names the file for its signer and election", () => {
    expect(slateFileName(payload)).toBe("elm-street-tenants-association.2026-11-03.slate");
    expect(slateFileName({ issuer: { key: "ed25519:x" } })).toBe("openslate.slate");
  });

  test("sizes read like people say them", () => {
    expect(formatSize(900)).toBe("900 bytes");
    expect(formatSize(2100)).toBe("2.1 KB");
    expect(formatSize(174014)).toBe("174 KB");
  });
});

describe("QR codes", () => {
  test("too big fails with a reason; just under the limit draws at the lowest correction", async () => {
    const { QrTooBigError, toQrSvg } = await import("../src/lib/qr");
    await expect(toQrSvg("a".repeat(QR_MAX_BYTES + 1))).rejects.toBeInstanceOf(QrTooBigError);
    // More than M holds (2331 bytes), within L.
    expect(await toQrSvg("x".repeat(2900))).toContain("<svg");
  });

  test("a scanned slate link reads as a link", async () => {
    const { parseScanned } = await import("../src/lib/qr");
    const packed = await packSlate(token);
    expect(parseScanned(packedSlateLink(packed, "https://openslate.us/"))).toEqual({
      kind: "link",
      link: { kind: "packed", packed },
    });
    expect(parseScanned(token)).toEqual({ kind: "slate", token });
  });
});
