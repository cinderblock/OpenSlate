# Porting OpenSlate to another language

OpenSlate is intentionally small so you can implement it in any language in an afternoon. This guide is the shortest path from reading the format to passing every conformance test vector.

[SPEC.md](../SPEC.md) is the normative reference; this guide is informative.

## What you need

Four standard primitives:

| Primitive | Used for |
| --- | --- |
| **Ed25519 / EdDSA** ([RFC 8032](https://www.rfc-editor.org/rfc/rfc8032)) | Signing and verifying |
| **JCS canonical JSON** ([RFC 8785](https://www.rfc-editor.org/rfc/rfc8785)) | Deterministic bytes for header and payload |
| **Base64URL without padding** ([RFC 7515 §2](https://www.rfc-editor.org/rfc/rfc7515)) | Encoding token segments |
| **Base58btc** | Encoding `ed25519:<base58>` public and secret keys |

Most languages offer all four in the standard library or one mainstream package. You do not need a JOSE library: the JWS-compact token is just three Base64URL segments joined by `.`.

## Five-minute mental model

A signed OpenSlate token is:

```text
b64u( jcs(header) ) "." b64u( jcs(payload) ) "." b64u( ed25519_sign(secret, ascii(b64u(header) "." b64u(payload))) )
```

The header is a three-field JWS header, and the payload conforms to [`SlatePayload`](../packages/core/schema/openslate.schema.json). Both are canonicalized with JCS before Base64URL encoding.

## Sign (pseudocode)

```text
function sign(payload, secret_key):
    assert payload conforms to SlatePayload         # closed schema
    header = { alg: "EdDSA", typ: "openslate+jws", kid: payload.issuer.key }

    header_jcs  = jcs(header)                       # canonical JSON bytes
    payload_jcs = jcs(payload)
    header_seg  = base64url_no_pad(utf8(header_jcs))
    payload_seg = base64url_no_pad(utf8(payload_jcs))

    signing_input = header_seg + "." + payload_seg  # ASCII string
    signature = ed25519_sign(ascii(signing_input), secret_key)
    sig_seg = base64url_no_pad(signature)

    return signing_input + "." + sig_seg
```

## Verify (pseudocode)

```text
function verify(token):
    segs = token.trim().split(".")
    if len(segs) != 3: reject("expected 3 segments")
    header_seg, payload_seg, sig_seg = segs

    header   = parse_json(utf8_decode(base64url_no_pad_decode(header_seg)))
    payload  = parse_json(utf8_decode(base64url_no_pad_decode(payload_seg)))
    sig      = base64url_no_pad_decode(sig_seg)

    if header.alg != "EdDSA":            reject("unsupported alg")
    if header.typ != "openslate+jws":    warn  ("unexpected typ")    # warn, not reject
    if header.kid != payload.issuer.key: reject("kid does not match issuer.key")

    if not payload matches SlatePayload schema (closed): reject("schema")

    pubkey = decode_ed25519_key(payload.issuer.key)         # "ed25519:" + base58btc(32 bytes)
    signing_input = header_seg + "." + payload_seg          # exact bytes from the wire
    if not ed25519_verify(sig, ascii(signing_input), pubkey): reject("signature")

    if payload.expires_at present and in the past: warn("expired") # still valid
    return ok(payload)
```

Verify over the **exact wire bytes** of `header_seg.payload_seg`. Do not re-canonicalize the parsed header or payload before checking the signature; re-canonicalizing is redundant and would mask sender bugs.

## Common pitfalls

If your conformance tests fail, check these five issues in order:

1. **Object key sort order:** JCS sorts object keys by **UTF-16 code unit**, not by UTF-8 byte value or Unicode code point. ASCII keys match either way, but non-ASCII characters and surrogate pairs can differ. JavaScript's default sort and Python's `sorted` over `str` work on UTF-16/code units as needed (note: Go's `sort.Strings` is byte-wise and needs care for non-ASCII keys).
2. **Base64URL padding:** RFC 7515 forbids trailing `=` characters. Many Base64URL encoders include padding by default, so strip it.
3. **JSON number formatting:** OpenSlate uses only one bounded floating-point number (`weight ∈ [0, 1]`). Format numbers according to ECMAScript `Number.prototype.toString` rules (no trailing zeros, no `+` or leading-zero exponents).
4. **Closed schema:** Verifiers MUST reject payloads with unknown fields. If your validator silently strips extra fields, enable strict mode. The `negative/unknown-payload-field` vector tests this directly.
5. **Exact key match:** `issuer.key` and `header.kid` must be byte-identical. Do not trim or normalize either value; the wire bytes are authoritative.

## Testing against conformance vectors

The [`vectors/`](../vectors/) directory holds JSON test vectors that the TypeScript reference implementation passes byte-for-byte. Run your implementation against both sets:

```text
for each file in vectors/positive/:
    payload = file.payload
    seed    = vectors/keys.json[file.signer].seed_hex
    jcs(file.header)  must equal file.canonical_header
    jcs(file.payload) must equal file.canonical_payload
    sign(payload, seed) must equal file.token
    verify(file.token) must succeed

for each file in vectors/negative/:
    verify(file.token) must fail
    each substring in file.expect.error_contains must appear (case-insensitive) in your errors
```

When every positive vector round-trips byte-for-byte and every negative vector fails with matching errors, your implementation is interoperable with the reference. See [`vectors/README.md`](../vectors/README.md) for the vector file schemas.

## Recommended build order

Build and test each layer in order:

1. **`encode_public_key` / `decode_public_key`:** Implement `ed25519:` + Base58btc round-tripping. Check that every key in `vectors/keys.json` decodes to its documented `public_key_hex`.
2. **`jcs(value)`:** Implement recursive key sorting and minimal JSON serialization. Check that it produces `file.canonical_header` and `file.canonical_payload` for every positive vector.
3. **`sign(payload, seed)`:** Wire JCS output through Ed25519. Check that it reproduces `file.token` for every positive vector.
4. **`verify(token)`:** Implement the verify flow above. Check that every positive vector succeeds and every negative vector fails.

For schema validation, you can validate against the published JSON Schema at [`packages/core/schema/openslate.schema.json`](../packages/core/schema/openslate.schema.json), which has a stable `$id` you can `$ref` in tests.

## Things you do not need

- **A JWS or JOSE library:** Joining and splitting three Base64URL segments on `.` is simpler and avoids library quirks.
- **A JWT library:** OpenSlate uses JWS-compact, not JWT (no JWT `exp` claim format).
- **CBOR or COSE:** Stay in JSON.
- **A revocation system:** v1 has no revocation; publishers use `expires_at` and re-issue, and announce key rotation via `/.well-known/openslate.json` (informative; see SPEC §7).
