import {
  b64url,
  decodePublicKey,
  decodeSecretKey,
  encodePublicKey,
  publicKeyFromSecret,
} from "./crypto";
import type { StoredIdentity } from "./identity";

/**
 * A passphrase-encrypted identity backup: what an officer can hand another
 * without emailing a raw secret key. The whole `StoredIdentity` is encrypted
 * with AES-256-GCM under a key stretched from the passphrase with PBKDF2-SHA256
 * (WebCrypto, so it runs the same in browsers, Bun and Node). Who it is
 * (public key, name, kind) stays readable, so an import can say whose key it
 * is before asking for the passphrase; it's bound into the ciphertext as
 * associated data, so it can't be swapped without the passphrase failing.
 */
export interface EncryptedIdentityBackup {
  openslate: "identity-backup";
  v: 1;
  publicKey: string;
  name?: string;
  kind?: string;
  kdf: { name: "PBKDF2"; hash: "SHA-256"; iterations: number; salt: string };
  cipher: { name: "AES-GCM"; iv: string };
  /** base64url ciphertext (with its tag) of the `StoredIdentity` JSON. */
  data: string;
}

/** OWASP's 2023 figure for PBKDF2-HMAC-SHA256. */
export const BACKUP_ITERATIONS = 600_000;

/** The fewest stretching rounds an import accepts, so a crafted file can't weaken it. */
const MIN_ITERATIONS = 100_000;
/** And the most, so a crafted file can't hang the page. */
const MAX_ITERATIONS = 10_000_000;

export function isEncryptedBackup(value: unknown): value is EncryptedIdentityBackup {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { openslate?: unknown }).openslate === "identity-backup"
  );
}

function associated(backup: Pick<EncryptedIdentityBackup, "publicKey" | "name" | "kind">) {
  return new TextEncoder().encode(
    JSON.stringify([backup.publicKey, backup.name ?? null, backup.kind ?? null]),
  );
}

async function keyFrom(
  passphrase: string,
  salt: Uint8Array,
  iterations: number,
): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passphrase.normalize("NFC")),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: new Uint8Array(salt), iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encryptIdentityBackup(
  identity: StoredIdentity,
  passphrase: string,
  iterations = BACKUP_ITERATIONS,
): Promise<EncryptedIdentityBackup> {
  if (!passphrase) throw new Error("a passphrase is required");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const head = {
    publicKey: identity.publicKey,
    ...(identity.name ? { name: identity.name } : {}),
    ...(identity.kind ? { kind: identity.kind } : {}),
  };
  const key = await keyFrom(passphrase, salt, iterations);
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: associated(head) },
    key,
    new TextEncoder().encode(JSON.stringify(identity)),
  );
  return {
    openslate: "identity-backup",
    v: 1,
    ...head,
    kdf: { name: "PBKDF2", hash: "SHA-256", iterations, salt: b64url.encode(salt) },
    cipher: { name: "AES-GCM", iv: b64url.encode(iv) },
    data: b64url.encode(new Uint8Array(data)),
  };
}

/** The identity in an encrypted backup. Throws "wrong passphrase" when it doesn't open. */
export async function decryptIdentityBackup(
  backup: EncryptedIdentityBackup,
  passphrase: string,
): Promise<StoredIdentity> {
  if (backup.v !== 1 || backup.kdf?.name !== "PBKDF2" || backup.cipher?.name !== "AES-GCM")
    throw new Error("not a backup this version of OpenSlate can read");
  const { iterations } = backup.kdf;
  if (!Number.isInteger(iterations) || iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS)
    throw new Error("this backup's settings are out of range");
  const key = await keyFrom(passphrase, b64url.decode(backup.kdf.salt), iterations);
  let plain: ArrayBuffer;
  try {
    plain = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: new Uint8Array(b64url.decode(backup.cipher.iv)),
        additionalData: associated(backup),
      },
      key,
      new Uint8Array(b64url.decode(backup.data)),
    );
  } catch {
    throw new Error("wrong passphrase, or the backup was changed");
  }
  const identity = JSON.parse(new TextDecoder().decode(plain)) as StoredIdentity;
  if (identity.publicKey !== backup.publicKey)
    throw new Error("this backup's key doesn't match what it says it is");
  return checkStoredIdentity(identity);
}

/**
 * A plain backup checked before it's trusted: both halves present, and the
 * secret one the public one's.
 */
export function checkStoredIdentity(value: unknown): StoredIdentity {
  const identity = value as StoredIdentity;
  if (typeof identity?.secretKey !== "string" || typeof identity?.publicKey !== "string")
    throw new Error("not an identity backup: no key in it");
  let derived: string;
  try {
    decodePublicKey(identity.publicKey);
    derived = encodePublicKey(publicKeyFromSecret(decodeSecretKey(identity.secretKey)));
  } catch {
    throw new Error("this backup's keys are damaged");
  }
  if (derived !== identity.publicKey)
    throw new Error("this backup's secret key isn't its public key's");
  return identity;
}
