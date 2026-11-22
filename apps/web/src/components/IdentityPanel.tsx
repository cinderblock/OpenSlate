import type { EncryptedIdentityBackup, StoredIdentity } from "@openslate/core";
import { useState } from "react";
import { addIdentity, forgetIdentity, forgetPublished } from "../lib/collections";
import { formatElectionDate, formatLocalDate } from "../lib/dates";
import { shortKey, useActiveIdentity } from "../lib/identities";
import { openBackup, readBackup } from "../lib/identityBackup";
import { usePublishedSlates } from "../lib/published";
import { contactToQrText } from "../lib/qr";
import { track } from "../lib/usage";
import { CreateIdentity } from "./CreateIdentity";
import { IdentityBackupForm } from "./IdentityBackupForm";
import { QrDialog } from "./Qr";
import { ShareSlate } from "./ShareSlate";
import { FileDrop } from "./ui/FileDrop";
import { Radio, RadioGroup } from "./ui/Radio";
import { TextArea, TextField } from "./ui/TextField";

export function IdentityPanel() {
  const { all: myIdentities, activeKey, setActiveKey } = useActiveIdentity();

  // The create-and-back-up steps stay open from "New identity" until Done,
  // and whenever there's no identity yet.
  const [creating, setCreating] = useState(false);
  // The identity whose backup form is open, by public key.
  const [exporting, setExporting] = useState<string | null>(null);
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  // An encrypted backup waiting on its passphrase.
  const [locked, setLocked] = useState<EncryptedIdentityBackup | null>(null);
  const [passphrase, setPassphrase] = useState("");
  const [opening, setOpening] = useState(false);
  const [imported, setImported] = useState<string | null>(null);

  const [qrShare, setQrShare] = useState<{ text: string; label: string } | null>(null);

  function shareIdentity(identity: StoredIdentity) {
    setQrShare({
      text: contactToQrText(identity.publicKey, identity.name),
      label: `Share ${identity.name ?? "identity"} as a contact`,
    });
  }

  const effectiveActive =
    activeKey || (myIdentities.length === 1 ? (myIdentities[0]?.publicKey ?? "") : "");

  function restore(identity: StoredIdentity) {
    addIdentity(identity);
    track({ name: "identity.import" });
    setImportText("");
    setImportError(null);
    setLocked(null);
    setPassphrase("");
    setImported(identity.name ?? shortKey(identity.publicKey));
    if (!activeKey) setActiveKey(identity.publicKey);
  }

  function readImport(text: string) {
    setImported(null);
    try {
      const read = readBackup(text.trim());
      if (read.kind === "plain") restore(read.identity);
      else {
        setLocked(read.backup);
        setImportError(null);
      }
    } catch (err) {
      setLocked(null);
      setImportError(err instanceof Error ? err.message : "not an identity backup");
    }
  }

  async function unlock() {
    if (!locked) return;
    setOpening(true);
    try {
      restore(await openBackup(locked, passphrase));
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "couldn't open the backup");
    } finally {
      setOpening(false);
    }
  }

  function forget(identity: StoredIdentity) {
    forgetIdentity(identity.publicKey);
    if (activeKey === identity.publicKey) setActiveKey("");
  }

  return (
    <section className="panel">
      <h2>My publishing profile</h2>
      <p className="hint">
        Profiles let you sign voter guides so readers know they're authentic. Your signing key stays
        on this device — save a password-protected backup file so you never lose access.
      </p>

      <div className="card-columns">
        <div className="card">
          <h3>Your profiles</h3>
          {myIdentities.length === 0 ? null : (
            <RadioGroup
              aria-label="Publishing as"
              value={effectiveActive || null}
              onChange={setActiveKey}
              className="identity-list"
            >
              {myIdentities.map((identity) => (
                <div key={identity.publicKey} className="identity-row">
                  <Radio value={identity.publicKey} variant="card" className="identity-radio">
                    <span className="grow">
                      <strong>{identity.name ?? "(unnamed)"}</strong>{" "}
                      <span className="tag">{identity.kind ?? "individual"}</span>
                      {effectiveActive === identity.publicKey && (
                        <span className="tag tag-inline tag-on">active</span>
                      )}
                      <br />
                      <code className="key" title={identity.publicKey}>
                        ID: {shortKey(identity.publicKey)}
                      </code>
                    </span>
                  </Radio>
                  <div className="row">
                    <button type="button" onClick={() => shareIdentity(identity)}>
                      Share QR
                    </button>
                    <button
                      type="button"
                      aria-expanded={exporting === identity.publicKey}
                      onClick={() =>
                        setExporting(exporting === identity.publicKey ? null : identity.publicKey)
                      }
                    >
                      Back up
                    </button>
                    <button type="button" className="danger" onClick={() => forget(identity)}>
                      Remove
                    </button>
                  </div>
                  {exporting === identity.publicKey && <IdentityBackupForm identity={identity} />}
                </div>
              ))}
            </RadioGroup>
          )}

          {creating || myIdentities.length === 0 ? (
            <CreateIdentity
              onCreated={() => setCreating(true)}
              onDone={() => setCreating(false)}
              {...(myIdentities.length > 0 ? { onCancel: () => setCreating(false) } : {})}
              doneLabel="Done"
            />
          ) : (
            <div className="row">
              <button type="button" onClick={() => setCreating(true)}>
                + New profile
              </button>
            </div>
          )}
          <details>
            <summary>Restore a profile from a backup</summary>
            <p className="hint">
              Drop or select your backup file, or paste its contents below. Encrypted backups will
              ask for your passphrase.
            </p>
            <FileDrop
              accept={[".json", "application/json"]}
              onFile={(file) => void file.text().then(readImport)}
            />
            <TextArea
              monospace
              rows={4}
              aria-label="Profile backup text"
              placeholder="Or paste backup contents here…"
              value={importText}
              onChange={(text) => {
                setImportText(text);
                setLocked(null);
              }}
            />
            <button
              type="button"
              onClick={() => readImport(importText)}
              disabled={!importText.trim()}
            >
              Restore
            </button>
            {locked && (
              <div className="identity-unlock">
                <p>
                  Encrypted backup for <strong>{locked.name ?? "a profile"}</strong>{" "}
                  <code className="key">{shortKey(locked.publicKey)}</code>
                </p>
                <div className="row">
                  <TextField
                    className="grow"
                    type="password"
                    autoComplete="off"
                    label="Passphrase"
                    value={passphrase}
                    onChange={setPassphrase}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && passphrase) void unlock();
                    }}
                  />
                  <button
                    type="button"
                    className="primary"
                    disabled={!passphrase || opening}
                    onClick={() => void unlock()}
                  >
                    {opening ? "Unlocking…" : "Unlock & restore"}
                  </button>
                </div>
              </div>
            )}
            {imported && (
              <p className="hint" role="status">
                Restored {imported}.
              </p>
            )}
            {importError && <p className="error">{importError}</p>}
          </details>
        </div>

        <MySlatesCard identities={myIdentities} />
      </div>

      {qrShare && (
        <QrDialog text={qrShare.text} label={qrShare.label} onClose={() => setQrShare(null)} />
      )}
    </section>
  );
}

/** Slates signed in this browser, newest first. */
function MySlatesCard({ identities }: { identities: StoredIdentity[] }) {
  const { slates, isReady } = usePublishedSlates();
  const [copied, setCopied] = useState<string | null>(null);
  // The slate whose share options are open, by token.
  const [sharing, setSharing] = useState<string | null>(null);
  if (!isReady) return null;

  const nameOf = (key: string) =>
    identities.find((i) => i.publicKey === key)?.name ?? shortKey(key);

  async function copy(token: string) {
    await navigator.clipboard.writeText(token);
    setCopied(token);
    setTimeout(() => setCopied(null), 1500);
  }

  return (
    <div className="card">
      <h3>Guides you've published</h3>
      {slates.length === 0 ? (
        <p className="hint">
          Nothing published yet. Go to Write a guide to turn your ballot picks into a shareable
          voter guide.
        </p>
      ) : (
        <>
          <p className="hint">
            Guides signed on this device, newest first. For any race, your most recent guide is the
            one shown.
          </p>
          <ul className="position-list">
            {slates.map((slate) => (
              <li key={slate.token}>
                <span className="position-subject">
                  <strong>{nameOf(slate.issuerKey)}</strong> · {formatLocalDate(slate.publishedAt)}
                  {slate.payload.context?.election &&
                    ` · ${formatElectionDate(slate.payload.context.election)}`}
                  {" · "}
                  {slate.payload.positions.length} pick
                  {slate.payload.positions.length === 1 ? "" : "s"}
                </span>
                <button
                  type="button"
                  aria-expanded={sharing === slate.token}
                  onClick={() => setSharing(sharing === slate.token ? null : slate.token)}
                >
                  Share
                </button>
                <button type="button" onClick={() => void copy(slate.token)}>
                  {copied === slate.token ? "Copied!" : "Copy text"}
                </button>
                <button
                  type="button"
                  className="link danger"
                  onClick={() => forgetPublished(slate.token)}
                >
                  Remove
                </button>
                {sharing === slate.token && (
                  <ShareSlate token={slate.token} payload={slate.payload} />
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
