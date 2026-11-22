import { createIdentity, serializeIdentity } from "@openslate/core";
import { useState } from "react";
import { addIdentity } from "../lib/collections";
import { useActiveIdentity } from "../lib/identities";
import { IS_DESKTOP_APP, THIS_DEVICE } from "../lib/platform";
import { track } from "../lib/usage";
import { IdentityBackupForm } from "./IdentityBackupForm";
import { Radio, RadioGroup } from "./ui/Radio";
import { TextField } from "./ui/TextField";

/**
 * Make a signing identity, then back it up before signing anything with it:
 * a publisher's first step in Compose, and "New identity" on Identities.
 * `onCreated` fires as soon as the key exists (so the caller keeps this on
 * screen for the backup step), `onDone` once they move on, `onCancel` (when
 * given) if they back out before creating one.
 */
export function CreateIdentity({
  onCreated,
  onDone,
  onCancel,
  doneLabel = "Continue to signing →",
}: {
  onCreated: () => void;
  onDone: () => void;
  onCancel?: () => void;
  doneLabel?: string;
}) {
  const { all, setActiveKey } = useActiveIdentity();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"individual" | "organization">("individual");
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const created = all.find((i) => i.publicKey === createdKey);
  const [backedUp, setBackedUp] = useState(false);

  function create() {
    const stored = serializeIdentity(
      createIdentity(name.trim() ? { name: name.trim(), kind } : { kind }),
    );
    addIdentity(stored);
    setActiveKey(stored.publicKey);
    track({ name: "identity.create" });
    setCreatedKey(stored.publicKey);
    onCreated();
  }

  if (created) {
    return (
      <div className="create-identity">
        <h3>Save a backup of your profile</h3>
        <p>
          Created <strong>{created.name ?? "your publishing profile"}</strong>. Save a backup file
          now: if {IS_DESKTOP_APP ? "app" : "browser"} data is cleared, this backup is the only way
          to keep publishing as {created.name ?? "yourself"} (or share publishing access with
          another device or team member).
        </p>
        <IdentityBackupForm identity={created} onDownloaded={() => setBackedUp(true)} />
        <div className="row">
          <button type="button" className={backedUp ? "primary" : "hollow"} onClick={onDone}>
            {doneLabel}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="create-identity">
      <h3>Create a publishing profile</h3>
      <p>
        Your profile signs your voter guides so anyone can verify they came from you and weren't
        altered. Your private signing key stays on {THIS_DEVICE}.
      </p>
      <TextField
        label="Display name (optional)"
        value={name}
        placeholder="e.g. Jamie Rivera, or Elm Street Neighbors"
        onChange={setName}
      />
      <RadioGroup
        aria-label="Who is publishing"
        className="create-identity-kind"
        orientation="horizontal"
        value={kind}
        onChange={(value) => setKind(value as typeof kind)}
      >
        <Radio value="individual" variant="card">
          <span>
            <strong>Just me</strong>
            <span className="hint ui-option-note">My personal voter guide</span>
          </span>
        </Radio>
        <Radio value="organization" variant="card">
          <span>
            <strong>An organization</strong>
            <span className="hint ui-option-note">A group or club's endorsements</span>
          </span>
        </Radio>
      </RadioGroup>
      <div className="row">
        <button type="button" className="primary" onClick={create}>
          Create profile
        </button>
        {onCancel && (
          <button type="button" className="hollow" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}
