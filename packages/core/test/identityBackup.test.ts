import { describe, expect, test } from "bun:test";
import {
  checkStoredIdentity,
  createIdentity,
  decryptIdentityBackup,
  encodeSecretKey,
  encryptIdentityBackup,
  generateKeyPair,
  isEncryptedBackup,
  serializeIdentity,
} from "../src";

// Fewer rounds than a real backup, so the tests stay quick; the floor is 100k.
const FAST = 100_000;
const stored = serializeIdentity(
  createIdentity({ name: "Elm Street Tenants", kind: "organization" }),
);

describe("encrypted identity backups", () => {
  test("round-trip with the passphrase; say who it is without it", async () => {
    const backup = await encryptIdentityBackup(stored, "correct horse battery", FAST);
    expect(isEncryptedBackup(backup)).toBe(true);
    expect(backup.publicKey).toBe(stored.publicKey);
    expect(backup.name).toBe("Elm Street Tenants");
    expect(JSON.stringify(backup)).not.toContain(stored.secretKey);
    const back = await decryptIdentityBackup(
      JSON.parse(JSON.stringify(backup)),
      "correct horse battery",
    );
    expect(back).toEqual(stored);
  });

  test("a wrong passphrase or a changed name fails", async () => {
    const backup = await encryptIdentityBackup(stored, "one", FAST);
    await expect(decryptIdentityBackup(backup, "two")).rejects.toThrow(/wrong passphrase/);
    await expect(decryptIdentityBackup({ ...backup, name: "Someone Else" }, "one")).rejects.toThrow(
      /wrong passphrase/,
    );
  });

  test("refuses settings a crafted file could use against you", async () => {
    const backup = await encryptIdentityBackup(stored, "one", FAST);
    const weak = { ...backup, kdf: { ...backup.kdf, iterations: 1 } };
    await expect(decryptIdentityBackup(weak, "one")).rejects.toThrow(/out of range/);
    await expect(encryptIdentityBackup(stored, "")).rejects.toThrow(/passphrase is required/);
  });
});

describe("checkStoredIdentity", () => {
  test("accepts a real one, refuses mismatched halves", () => {
    expect(checkStoredIdentity(stored)).toBe(stored);
    const other = encodeSecretKey(generateKeyPair().secretKey);
    expect(() => checkStoredIdentity({ ...stored, secretKey: other })).toThrow(/isn't its public/);
    expect(() => checkStoredIdentity({ name: "x" })).toThrow(/no key/);
    expect(() => checkStoredIdentity({ ...stored, secretKey: "ed25519:zz" })).toThrow(/damaged/);
  });
});
