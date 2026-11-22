import { decodeToken, type VerifyResult, verifySlate } from "@openslate/core";
import { useLiveQuery } from "@tanstack/react-db";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { slatesCollection, upsertKnownIdentity } from "../lib/collections";
import { parseScanned } from "../lib/qr";
import { slateFromUrlOptions } from "../lib/query";
import { type SlateLink, unpackSlate } from "../lib/slateShare";
import { type SlateImportSource, track } from "../lib/usage";
import { FriendsGuideCard } from "./FriendsGuideCard";
import { ScanQrButton } from "./Qr";
import { STANCE_LABEL } from "./stanceOptions";
import { FileDrop } from "./ui/FileDrop";
import { UrlField } from "./ui/TextField";
import { TokenField } from "./ui/Token";

/**
 * Paste, load or scan a slate, verify it, and save it. Standalone under
 * Publish → Verify; `embedded` under Sources → Add endorsements, where saving it
 * makes its source show on My ballot.
 */
export function ImportVerifyPanel({
  embedded = false,
  incoming,
}: {
  embedded?: boolean;
  /** A slate link someone opened (Sources' `?slate=` / `?from=`), to load on arrival. */
  incoming?: SlateLink;
}) {
  const { data: slates } = useLiveQuery((q) => q.from({ slate: slatesCollection }));
  const queryClient = useQueryClient();
  const [input, setInput] = useState("");
  const [url, setUrl] = useState("");
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  // Where the current block came from, for the anonymous import count.
  const [source, setSource] = useState<SlateImportSource>("paste");
  // A hosted file the browser wasn't allowed to read: offered to download instead.
  const [unreadable, setUnreadable] = useState<string | null>(null);

  function verify(token: string) {
    setSaved(null);
    setResult(verifySlate(token));
  }

  function fail(message: string) {
    setSaved(null);
    setResult({ valid: false, errors: [message], warnings: [] });
  }

  async function loadUrl(address: string, from: SlateImportSource) {
    setUnreadable(null);
    try {
      const text = await queryClient.fetchQuery(slateFromUrlOptions(address));
      setInput(text);
      setSource(from);
      verify(text);
    } catch (err) {
      // A browser hides why a cross-site read failed; a host that doesn't
      // allow it (most websites) looks the same as one that's down.
      if (err instanceof TypeError) {
        setUnreadable(address);
        fail(
          "Couldn't read the slate from that address. The site may not let other sites read its files, or it may be down.",
        );
      } else fail(err instanceof Error ? err.message : String(err));
    }
  }

  async function openLink(link: SlateLink, from: SlateImportSource) {
    if (link.kind === "hosted") {
      setUrl(link.url);
      await loadUrl(link.url, from);
      return;
    }
    try {
      const token = await unpackSlate(link.packed);
      setInput(token);
      setSource(from);
      verify(token);
    } catch (err) {
      fail(err instanceof Error ? err.message : String(err));
    }
  }

  // Once per link: Sources hands it over and drops it from the address.
  const opened = useRef<SlateLink | undefined>(undefined);
  useEffect(() => {
    if (!incoming || opened.current === incoming) return;
    opened.current = incoming;
    void openLink(incoming, "link");
  });

  async function loadFromFile(file: File | undefined) {
    if (!file) return;
    const text = (await file.text()).trim();
    setInput(text);
    setSource("file");
    verify(text);
  }

  function handleQrScan(raw: string) {
    const parsed = parseScanned(raw);
    if (parsed.kind === "slate") {
      setInput(parsed.token);
      setSource("qr");
      verify(parsed.token);
    } else if (parsed.kind === "link") {
      void openLink(parsed.link, "qr");
    } else if (parsed.kind === "contact") {
      setResult({
        valid: false,
        errors: ["Scanned a contact key, not a slate — add contacts on the Sources page."],
        warnings: [],
      });
    } else {
      setResult({
        valid: false,
        errors: ["Couldn't recognise that QR code."],
        warnings: [],
      });
    }
  }

  function save() {
    const token = input.trim();
    if (!token) {
      setSaved("Nothing to save.");
      return;
    }
    if (slates.some((slate) => slate.token === token)) {
      setSaved("Already in your collection.");
      return;
    }
    slatesCollection.insert({ token, importedAt: new Date().toISOString() });
    track({ name: "slate.import", dims: { source } });
    // Auto-register the issuer as a known contact so they show up in the directory
    // and we can recognize their future slates. Only first-time inserts seed a name.
    if (result?.valid && result.issuerKey) {
      upsertKnownIdentity(result.issuerKey, {
        displayName: result.payload?.issuer.name,
        source: "from-slate",
      });
    }
    setSaved("Saved to your endorsers.");
  }

  const Wrapper = embedded ? "div" : "section";
  return (
    <Wrapper className={embedded ? "import-verify" : "panel"}>
      {!embedded && <h2>Verify a voter guide</h2>}
      <p className="hint">
        Open a guide file, load it from a web link, scan a QR code, or paste signed guide text.
        Verification happens privately in your browser.
      </p>

      <div className="card">
        <div className="row">
          <FileDrop
            accept={[".txt", ".json", ".slate", "application/json", "text/plain"]}
            onFile={(file) => void loadFromFile(file)}
            label="Open a guide file"
            hint="or drop it here"
          />
          <ScanQrButton onScan={handleQrScan} label="Scan QR code" />
        </div>
        <div className="row">
          <UrlField
            className="grow"
            aria-label="Guide URL"
            placeholder="https://example.org/voter-guide.slate"
            value={url}
            onChange={setUrl}
          />
          <button type="button" onClick={() => void loadUrl(url, "url")} disabled={!url.trim()}>
            Load from link
          </button>
        </div>
        <TokenField
          label="Or paste signed guide text"
          rows={5}
          placeholder="Paste a shared OpenSlate guide here…"
          value={input}
          onChange={(text) => {
            setInput(text);
            setSource("paste");
          }}
        />
        <div className="row">
          <button type="button" className="primary" onClick={() => verify(input)}>
            Verify guide
          </button>
          <button type="button" onClick={save} disabled={!result?.valid}>
            {embedded ? "Add to my endorsers" : "Save to my endorsers"}
          </button>
        </div>
        {saved && <p className="hint">{saved}</p>}
        {unreadable && (
          <p className="hint">
            You can still import it:{" "}
            <a href={unreadable} target="_blank" rel="noopener noreferrer" download>
              download the file
            </a>
            , then open it above.
          </p>
        )}
      </div>

      {result && <VerifyResultView result={result} token={input.trim()} />}

      {embedded && <FriendsGuideCard />}
    </Wrapper>
  );
}

function VerifyResultView({ result, token }: { result: VerifyResult; token: string }) {
  return (
    <div className={`card result ${result.valid ? "ok" : "bad"}`}>
      <div className="card-title">
        <strong>{result.valid ? "Verified signature" : "Could not verify"}</strong>
        {result.issuerKey && <code className="key">{result.issuerKey}</code>}
      </div>
      {result.payload?.issuer.name && (
        <div>
          {result.payload.issuer.name} <span className="hint">(name set by author)</span>
        </div>
      )}
      {result.errors.map((error) => (
        <p key={error} className="error">
          {error}
        </p>
      ))}
      {result.warnings.map((warning) => (
        <p key={warning} className="warning">
          {warning}
        </p>
      ))}
      {result.payload && (
        <ul className="position-list">
          {result.payload.positions.map((position, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a static list that never reorders; titles can repeat
            <li key={`${position.subject.title}-${index}`}>
              <span className={`stance stance-${position.stance}`}>
                {position.label ?? STANCE_LABEL[position.stance]}
              </span>
              <span className="position-subject">
                {position.subject.title}
                {position.choice ? ` → ${position.choice}` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
      {token && <RawInspector token={token} />}
    </div>
  );
}

/** Collapsible peek at the JWS decoded header + payload, for the curious. */
export function RawInspector({ token }: { token: string }) {
  let decoded: string;
  try {
    const { header, payload, signature } = decodeToken(token);
    decoded = JSON.stringify(
      {
        header,
        payload,
        signatureBytes: signature.length,
      },
      null,
      2,
    );
  } catch (err) {
    decoded = `Could not decode: ${err instanceof Error ? err.message : String(err)}`;
  }
  return (
    <details>
      <summary>Show raw decoded data</summary>
      <pre className="token raw-decoded">{decoded}</pre>
    </details>
  );
}
