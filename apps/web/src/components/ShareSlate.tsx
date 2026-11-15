import type { SlatePayload } from "@openslate/core";
import { useEffect, useMemo, useState } from "react";
import {
  appBaseUrl,
  fitsQr,
  formatSize,
  hostedSlateLink,
  packedSlateLink,
  packSlate,
  slateFileName,
  utf8Length,
} from "../lib/slateShare";
import { track } from "../lib/usage";
import { QrDialog } from "./Qr";
import { UrlField } from "./ui/TextField";

/** How a check of a posted file went. */
type HostCheck =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "ok" }
  | { state: "different" }
  | { state: "unreadable" };

/**
 * Pass a signed slate on, with no server of ours in between
 * (lib/slateShare.ts): as a file, through the device's share menu, as a link
 * that carries the whole slate, as a QR code when it's small enough, or as a
 * short link to the file posted on the publisher's own site.
 */
export function ShareSlate({ token, payload }: { token: string; payload: SlatePayload }) {
  const fileName = useMemo(() => slateFileName(payload), [payload]);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [hostUrl, setHostUrl] = useState("");
  const [check, setCheck] = useState<HostCheck>({ state: "idle" });

  useEffect(() => {
    let cancelled = false;
    setLink(null);
    packSlate(token).then(
      (packed) => {
        if (!cancelled) setLink(packedSlateLink(packed));
      },
      () => {
        // No CompressionStream (an old browser): the file and block still work.
      },
    );
    return () => {
      cancelled = true;
    };
  }, [token]);

  const file = useMemo(
    // A `.txt` name for the share menu: phones only pass on file types they know.
    () => new File([token], `${fileName}.txt`, { type: "text/plain" }),
    [token, fileName],
  );
  const canShareFile =
    typeof navigator !== "undefined" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] });

  function download() {
    const url = URL.createObjectURL(new Blob([token], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    track({ name: "slate.share", dims: { by: "download" } });
  }

  async function shareFile() {
    try {
      await navigator.share({
        files: [file],
        title: payload.issuer.name ? `${payload.issuer.name}'s endorsements` : "Endorsements",
        text: "A signed OpenSlate slate. Open it in OpenSlate: Sources → Add endorsements → Link, file, QR or paste.",
      });
      track({ name: "slate.share", dims: { by: "share_sheet" } });
    } catch {
      // Closed the menu: nothing to say.
    }
  }

  async function copy(text: string, what: string, by: "link" | "hosted_link") {
    await navigator.clipboard.writeText(text);
    setCopied(what);
    setTimeout(() => setCopied(null), 1500);
    track({ name: "slate.share", dims: { by } });
  }

  function showQr(text: string) {
    setQr(text);
    track({ name: "slate.share", dims: { by: "qr" } });
  }

  async function checkHost() {
    const url = hostUrl.trim();
    if (!url) return;
    setCheck({ state: "checking" });
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) throw new TypeError(`status ${response.status}`);
      const text = (await response.text()).trim();
      setCheck({ state: text === token ? "ok" : "different" });
    } catch {
      setCheck({ state: "unreadable" });
    }
  }

  const linkFitsQr = link !== null && fitsQr(link);
  const hosted = /^https?:\/\/\S+$/i.test(hostUrl.trim())
    ? hostedSlateLink(hostUrl.trim(), appBaseUrl())
    : null;

  return (
    <div className="share-slate">
      <h4>Share it</h4>
      <div className="row">
        <button type="button" className="primary" onClick={download}>
          Download file
        </button>
        {canShareFile && (
          <button type="button" onClick={() => void shareFile()}>
            Share…
          </button>
        )}
        {link && (
          <button type="button" onClick={() => void copy(link, "link", "link")}>
            {copied === "link" ? "Copied!" : "Copy link"}
          </button>
        )}
        {linkFitsQr && link && (
          <button type="button" onClick={() => showQr(link)}>
            Show QR
          </button>
        )}
      </div>
      <p className="hint">
        The file is the slate itself: anyone can open it under Sources → Add endorsements.
        {link && linkFitsQr && (
          <>
            {" "}
            The link and QR code carry the whole slate too ({formatSize(utf8Length(link))}), so
            nothing is stored anywhere.
          </>
        )}
        {link && !linkFitsQr && (
          <>
            {" "}
            The link carries the whole slate, so it's long ({formatSize(utf8Length(link))}): fine in
            email and most chat apps, too long for a text message, and too big for a QR code. For
            those, post the file and share a short link (below).
          </>
        )}
      </p>
      <details className="share-hosted">
        <summary>Post the file on your website for a short link</summary>
        <p className="hint">
          Upload the downloaded file, paste its address here, and share the short link that opens it
          in OpenSlate. Your site has to let other sites read the file: GitHub Pages and a GitHub
          Gist's “Raw” link do; most websites (WordPress included) need the header{" "}
          <code>Access-Control-Allow-Origin: *</code> added. Where they can't read it, voters get a
          link to download it instead.
        </p>
        <div className="row">
          <UrlField
            className="grow"
            aria-label="Address of the posted slate file"
            placeholder="https://example.org/our-slate.slate"
            value={hostUrl}
            onChange={(text) => {
              setHostUrl(text);
              setCheck({ state: "idle" });
            }}
          />
          <button
            type="button"
            onClick={() => void checkHost()}
            disabled={!hosted || check.state === "checking"}
          >
            {check.state === "checking" ? "Checking…" : "Check"}
          </button>
        </div>
        {check.state === "ok" && (
          <p className="hint">
            This browser read it, and it's this slate, so voters' browsers can too.
          </p>
        )}
        {check.state === "different" && (
          <p className="error">
            That address has a different slate, maybe an older one. Upload this one.
          </p>
        )}
        {check.state === "unreadable" && (
          <p className="error">
            This browser couldn't read it: the address may be wrong, or the site doesn't let other
            sites read its files. The link still works, but voters will have to download the file
            and open it.
          </p>
        )}
        {hosted && (
          <>
            <code className="key share-link">{hosted}</code>
            <div className="row">
              <button type="button" onClick={() => void copy(hosted, "hosted", "hosted_link")}>
                {copied === "hosted" ? "Copied!" : "Copy short link"}
              </button>
              {fitsQr(hosted) && (
                <button type="button" onClick={() => showQr(hosted)}>
                  Show QR
                </button>
              )}
            </div>
          </>
        )}
      </details>
      {qr && <QrDialog text={qr} label="Scan to add this slate" onClose={() => setQr(null)} />}
    </div>
  );
}
