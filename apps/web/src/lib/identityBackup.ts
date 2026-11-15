import {
  checkStoredIdentity,
  decryptIdentityBackup,
  type EncryptedIdentityBackup,
  encryptIdentityBackup,
  isEncryptedBackup,
  type StoredIdentity,
} from "@openslate/core";
import { track } from "./usage";

function save(text: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

function fileStem(identity: StoredIdentity): string {
  return (identity.name ?? "anon").replace(/[^a-z0-9]+/gi, "_");
}

/**
 * Download an identity backup. With a passphrase it's encrypted (core's
 * `encryptIdentityBackup`); without one it's the plain JSON, secret key and all.
 */
export async function downloadIdentityBackup(
  identity: StoredIdentity,
  passphrase?: string,
): Promise<void> {
  const stem = fileStem(identity);
  if (passphrase) {
    const backup = await encryptIdentityBackup(identity, passphrase);
    save(JSON.stringify(backup, null, 2), `openslate.identity.${stem}.encrypted.json`);
  } else {
    save(JSON.stringify(identity, null, 2), `openslate.identity.${stem}.json`);
  }
  track({ name: "identity.export" });
}

/** What a pasted or opened backup is: plain and ready, or encrypted and waiting on a passphrase. */
export type ReadBackup =
  | { kind: "plain"; identity: StoredIdentity }
  | { kind: "encrypted"; backup: EncryptedIdentityBackup };

export function readBackup(text: string): ReadBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("not an identity backup: it isn't JSON");
  }
  if (isEncryptedBackup(parsed)) return { kind: "encrypted", backup: parsed };
  return { kind: "plain", identity: checkStoredIdentity(parsed) };
}

export function openBackup(backup: EncryptedIdentityBackup, passphrase: string) {
  return decryptIdentityBackup(backup, passphrase);
}
