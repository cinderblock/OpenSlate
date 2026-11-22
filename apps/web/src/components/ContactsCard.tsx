import { useMemo, useState } from "react";
import { removeKnownIdentity, upsertKnownIdentity } from "../lib/collections";
import type { KnownIdentity } from "../lib/db";
import { shortKey, useKnownIdentities } from "../lib/identities";
import { parseScanned } from "../lib/qr";
import { isPublicKey, PublicKeyField } from "./PublicKeyField";
import { ScanQrButton } from "./Qr";
import { SearchField, TextField } from "./ui/TextField";

/**
 * Other people's public keys, with private nicknames and notes. Moved here from
 * the Identity page: these are sources, not the user's own signing keys.
 */
export function ContactsCard() {
  const knownIdentities = useKnownIdentities();
  const [contactSearch, setContactSearch] = useState("");
  const [newContactKey, setNewContactKey] = useState("");
  const [newContactName, setNewContactName] = useState("");
  const [contactError, setContactError] = useState<string | null>(null);

  function handleContactScan(raw: string) {
    const parsed = parseScanned(raw);
    if (parsed.kind === "contact") {
      upsertKnownIdentity(parsed.publicKey, {
        displayName: parsed.name,
        source: "manual",
      });
      setContactError(null);
    } else if (parsed.kind === "slate" || parsed.kind === "link") {
      setContactError("That QR code is a slate. Import it under “Add endorsements” above.");
    } else {
      setContactError("Couldn't recognise that QR code.");
    }
  }

  function addContact() {
    const key = newContactKey.trim();
    if (!isPublicKey(key)) {
      setContactError("That doesn't look like a valid signing ID.");
      return;
    }
    upsertKnownIdentity(key, {
      displayName: newContactName.trim() || undefined,
      source: "manual",
    });
    setNewContactKey("");
    setNewContactName("");
    setContactError(null);
  }

  const filteredContacts = useMemo(() => {
    if (!contactSearch.trim()) return knownIdentities;
    const q = contactSearch.toLowerCase();
    return knownIdentities.filter(
      (c) =>
        (c.displayName ?? "").toLowerCase().includes(q) ||
        c.publicKey.toLowerCase().includes(q) ||
        (c.notes ?? "").toLowerCase().includes(q),
    );
  }, [knownIdentities, contactSearch]);

  return (
    <div className="contacts-inner">
      <p className="hint">
        People and groups whose guides you've imported. Add private nicknames or notes here to help
        you recognize them — these stay on your device and are never shared.
      </p>
      <SearchField
        placeholder={`Search ${knownIdentities.length} saved contact${knownIdentities.length === 1 ? "" : "s"}…`}
        value={contactSearch}
        onChange={setContactSearch}
      />
      {filteredContacts.length === 0 ? (
        <p className="hint">{contactSearch ? "No matching contacts." : "No saved contacts yet."}</p>
      ) : (
        <ul className="identity-list">
          {filteredContacts.map((contact) => (
            <ContactRow key={contact.publicKey} contact={contact} />
          ))}
        </ul>
      )}
      <details>
        <summary>+ Add a person or group by ID</summary>
        <div className="grid">
          <PublicKeyField label="Signing ID" value={newContactKey} onChange={setNewContactKey} />
          <TextField
            label="Nickname (optional)"
            placeholder="e.g. Alex from book club"
            value={newContactName}
            onChange={setNewContactName}
          />
        </div>
        <div className="row">
          <button type="button" onClick={addContact}>
            Add contact
          </button>
          <ScanQrButton onScan={handleContactScan} label="Scan contact QR" />
        </div>
        {contactError && <p className="error">{contactError}</p>}
      </details>
    </div>
  );
}

function ContactRow({ contact }: { contact: KnownIdentity }) {
  const [name, setName] = useState(contact.displayName ?? "");
  const [notes, setNotes] = useState(contact.notes ?? "");

  function saveName() {
    if ((contact.displayName ?? "") !== name.trim()) {
      upsertKnownIdentity(contact.publicKey, { displayName: name.trim() || undefined });
    }
  }
  function saveNotes() {
    if ((contact.notes ?? "") !== notes.trim()) {
      upsertKnownIdentity(contact.publicKey, { notes: notes.trim() || undefined });
    }
  }

  return (
    <li className="identity-row">
      <div className="grow">
        <div className="contact-head">
          <TextField
            quiet
            className="contact-name"
            aria-label="Nickname"
            placeholder="nickname"
            value={name}
            onChange={setName}
            onBlur={saveName}
          />
          <code className="key">{shortKey(contact.publicKey)}</code>
          <span className="tag">{contact.source === "from-slate" ? "from guide" : "added"}</span>
        </div>
        <TextField
          quiet
          aria-label="Private notes"
          placeholder="Private note (never shared)"
          value={notes}
          onChange={setNotes}
          onBlur={saveNotes}
        />
      </div>
      <button
        type="button"
        className="link danger"
        onClick={() => removeKnownIdentity(contact.publicKey)}
      >
        Remove
      </button>
    </li>
  );
}
