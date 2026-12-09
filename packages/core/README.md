# @openslate/core

The reference TypeScript implementation of the [OpenSlate](../../SPEC.md) standard. It runs anywhere Bun, Node, or browsers run, and serves as the single source of truth imported by every OpenSlate app.

## Quick start

```ts
import { createSlate, verifySlate, generateKeyPair } from "@openslate/core";

const { token } = createSlate({
  keyPair: generateKeyPair(),
  issuer: { name: "Jane Voter", kind: "individual" },
  positions: [
    { subject: { title: "Mayor 2026", kind: "race" }, stance: "endorse", choice: "A. Candidate" },
    { subject: { title: "Prop 12", kind: "measure" }, stance: "oppose" },
  ],
});

const result = verifySlate(token);
// { valid: true, payload: {...}, issuerKey: "ed25519:...", errors: [], warnings: [] }
```

## Core modules

- `schema`: Zod schemas and inferred TypeScript types for the canonical data model.
- `canonical`: RFC 8785 (JCS) canonical JSON serialization and UTF-8 helpers.
- `crypto`: Ed25519 key generation, signing, verification, and `ed25519:<base58>` key encoding.
- `envelope`: JWS-compact encoding, decoding, and signature checking.
- `slate`: High-level `buildSlate`, `signSlate`, `createSlate`, `verifySlate`, and `parseSlate` helpers.
- `identity`: Key pairs, metadata, and storage serialization.
- `ballot`: Ballot listings (SPEC §8.2) and `resolveChoice` for matching choices by `choice_id`, name, nickname rule, suggestion, uncertified write-in, or off-ballot status.
- `names`: Candidate-name matching helpers behind `resolveChoice` (`samePerson`, `matchBallotName`).

## Dependencies

Minimal and audited:

- [`@noble/curves`](https://github.com/paulmillr/noble-curves) (Ed25519)
- [`@scure/base`](https://github.com/paulmillr/scure-base) (Base58 and Base64URL)
- [`zod`](https://zod.dev) (schema validation)

JCS canonicalization is implemented in-house.

## JSON Schema export

Run `bun run schema` to emit `schema/openslate.schema.json` for implementers in other languages.
