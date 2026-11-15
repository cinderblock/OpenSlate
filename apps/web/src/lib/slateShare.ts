import { b64url, type SlatePayload } from "@openslate/core";
import { IS_DESKTOP_APP } from "./platform";

/**
 * Getting a signed slate to people without a server of ours in between
 * (plans/publish-flow-gaps.md). Three ways, all pure here:
 *
 * - a file: the token as text, which Sources → "open a file" reads back;
 * - a link that carries the whole slate, packed into the URL's fragment
 *   (never sent to any server) as `#/sources?slate=…`;
 * - a short link to a file the publisher hosts, `#/sources?from=<url>`,
 *   for a host that lets other sites read it.
 *
 * A packed slate is the token's three parts as bytes (not as base64, which
 * compresses badly), each but the last behind its length, deflated, in
 * base64url, after a version prefix: `o1.<data>`. The prefix also keeps the
 * router from reading the value as JSON. Unpacking gives back the exact token,
 * so it verifies exactly as the token does.
 */

const PREFIX = "o1.";

/** The most a packed slate may inflate to: a guard against a crafted link. */
const MAX_UNPACKED_BYTES = 16 * 1024 * 1024;

/**
 * The most a QR code holds: version 40, byte mode, error correction L. A link
 * longer than this can't be one, whatever the drawing library says.
 */
export const QR_MAX_BYTES = 2953;

export function utf8Length(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function fitsQr(text: string): boolean {
  return utf8Length(text) <= QR_MAX_BYTES;
}

async function pipe(bytes: Uint8Array, stream: GenericTransformStream): Promise<Uint8Array> {
  const out = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(stream);
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = out.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_UNPACKED_BYTES) {
      await reader.cancel();
      throw new Error("this link's slate is too large to open");
    }
    chunks.push(value);
  }
  const joined = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    joined.set(chunk, at);
    at += chunk.length;
  }
  return joined;
}

/** Pack a token for a link: `o1.` + base64url(deflate-raw(framed parts)). */
export async function packSlate(token: string): Promise<string> {
  const parts = token.trim().split(".");
  if (parts.length !== 3) throw new Error("not an OpenSlate token");
  const [header, payload, signature] = parts.map((p) => b64url.decode(p)) as [
    Uint8Array,
    Uint8Array,
    Uint8Array,
  ];
  const framed = new Uint8Array(8 + header.length + payload.length + signature.length);
  const view = new DataView(framed.buffer);
  let at = 0;
  for (const part of [header, payload]) {
    view.setUint32(at, part.length);
    framed.set(part, at + 4);
    at += 4 + part.length;
  }
  framed.set(signature, at);
  const deflated = await pipe(framed, new CompressionStream("deflate-raw"));
  return PREFIX + b64url.encode(deflated);
}

/** The token a packed slate holds. Throws on anything that isn't one. */
export async function unpackSlate(packed: string): Promise<string> {
  const text = packed.trim();
  if (!text.startsWith(PREFIX)) throw new Error("not an OpenSlate link (unknown version)");
  let framed: Uint8Array;
  try {
    framed = await pipe(
      b64url.decode(text.slice(PREFIX.length)),
      new DecompressionStream("deflate-raw"),
    );
  } catch (cause) {
    if (cause instanceof Error && cause.message.includes("too large")) throw cause;
    throw new Error("this link is damaged: it may have been cut short", { cause });
  }
  const view = new DataView(framed.buffer, framed.byteOffset, framed.byteLength);
  const parts: Uint8Array[] = [];
  let at = 0;
  for (let i = 0; i < 2; i++) {
    if (at + 4 > framed.length) throw new Error("this link is damaged: it may have been cut short");
    const length = view.getUint32(at);
    if (at + 4 + length > framed.length)
      throw new Error("this link is damaged: it may have been cut short");
    parts.push(framed.subarray(at + 4, at + 4 + length));
    at += 4 + length;
  }
  parts.push(framed.subarray(at));
  return parts.map((part) => b64url.encode(part)).join(".");
}

/**
 * Where links point: this copy of the app, or the public site from the desktop
 * app (whose pages have no web address to share).
 */
export function appBaseUrl(): string {
  if (IS_DESKTOP_APP || typeof location === "undefined" || !/^https?:$/.test(location.protocol))
    return "https://openslate.us/";
  return `${location.origin}${location.pathname}`;
}

/** A link that opens Sources with this packed slate ready to add. */
export function packedSlateLink(packed: string, base = appBaseUrl()): string {
  return `${base}#/sources?slate=${packed}`;
}

/** A link that opens Sources and loads the slate file at `url`. */
export function hostedSlateLink(url: string, base = appBaseUrl()): string {
  return `${base}#/sources?from=${encodeURIComponent(url)}`;
}

/** A file name for a slate: its signer and election, e.g. `elm-street-tenants.2026-11-03.slate`. */
export function slateFileName(payload: Pick<SlatePayload, "issuer" | "context">): string {
  const who =
    (payload.issuer.name ?? "")
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "openslate";
  const election = payload.context?.election;
  return `${who}${election ? `.${election}` : ""}.slate`;
}

/** Roughly how big, for people: "174 KB", "2.1 KB", "900 bytes". */
export function formatSize(bytes: number): string {
  if (bytes < 1000) return `${bytes} bytes`;
  const kb = bytes / 1000;
  return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
}

export type SlateLink = { kind: "packed"; packed: string } | { kind: "hosted"; url: string };

/** A slate link from this app (or any copy of it): its packed slate or hosted address. */
export function parseSlateLink(text: string): SlateLink | undefined {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return undefined;
  }
  const hash = url.hash.replace(/^#/, "");
  const query = hash.startsWith("/sources?") ? hash.slice("/sources?".length) : undefined;
  if (query === undefined) return undefined;
  const params = new URLSearchParams(query);
  const packed = params.get("slate");
  if (packed?.startsWith(PREFIX)) return { kind: "packed", packed };
  const from = params.get("from");
  if (from && /^https?:\/\//i.test(from)) return { kind: "hosted", url: from };
  return undefined;
}
