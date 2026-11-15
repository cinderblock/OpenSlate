import type { StoredIdentity } from "@openslate/core";
import { useState } from "react";
import { downloadIdentityBackup } from "../lib/identityBackup";
import { TextField } from "./ui/TextField";

/**
 * Back up an identity, encrypted with a passphrase unless the user says
 * otherwise. With one, the file alone can't sign as them, so it's safer to
 * keep in cloud storage or hand to another officer (with the passphrase told
 * separately). `onDownloaded` fires after either download.
 */
export function IdentityBackupForm({
  identity,
  onDownloaded,
}: {
  identity: StoredIdentity;
  onDownloaded?: () => void;
}) {
  const [passphrase, setPassphrase] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<"encrypted" | "plain" | null>(null);
  const mismatch = passphrase !== "" && again !== "" && passphrase !== again;

  async function download(withPassphrase: boolean) {
    setBusy(true);
    setError(null);
    try {
      await downloadIdentityBackup(identity, withPassphrase ? passphrase : undefined);
      setSaved(withPassphrase ? "encrypted" : "plain");
      onDownloaded?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "couldn't make the backup");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="identity-backup">
      <div className="grid">
        <TextField
          type="password"
          autoComplete="new-password"
          label="Passphrase (recommended)"
          value={passphrase}
          onChange={setPassphrase}
        />
        <TextField
          type="password"
          autoComplete="new-password"
          label="Passphrase again"
          value={again}
          onChange={setAgain}
          errorMessage={mismatch ? "The two don't match." : null}
        />
      </div>
      <p className="hint">
        With a passphrase, the file alone can't sign as you: whoever restores it needs both. Tell it
        separately, never in the same message as the file. There's no way to recover a forgotten
        one.
      </p>
      <div className="row">
        <button
          type="button"
          className={saved ? "" : "primary"}
          disabled={busy || !passphrase || passphrase !== again}
          onClick={() => void download(true)}
        >
          {busy ? "Encrypting…" : "Download encrypted backup"}
        </button>
        <button
          type="button"
          className="hollow"
          disabled={busy}
          onClick={() => void download(false)}
        >
          Download without a passphrase
        </button>
      </div>
      {saved && (
        <p className="hint" role="status">
          {saved === "encrypted"
            ? "Downloaded ✓ (encrypted)."
            : "Downloaded ✓, unencrypted: anyone with the file can sign as you, so keep it private."}
        </p>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
