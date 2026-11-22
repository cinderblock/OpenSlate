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
      <h4>Share your guide</h4>
      <div className="row">
        {link && (
          <button type="button" className="primary" onClick={() => void copy(link, "link", "link")}>
            {copied === "link" ? "Link copied!" : "Copy shareable link"}
          </button>
        )}
        <button type="button" className={link ? "" : "primary"} onClick={download}>
          Download file
        </button>
        {canShareFile && (
          <button type="button" onClick={() => void shareFile()}>
            Share…
          </button>
        )}
        {linkFitsQr && link && (
          <button type="button" onClick={() => showQr(link)}>
            Show QR code
          </button>
        )}
      </div>
      <p className="hint">
        {link && linkFitsQr && (
          <>
            The link and QR code contain your entire signed guide ({formatSize(utf8Length(link))}) —
            nothing is uploaded to a server. You can also send the downloaded file directly.
          </>
        )}
        {link && !linkFitsQr && (
          <>
            The link contains your entire guide ({formatSize(utf8Length(link))}): works great in
            email and chat, or send the downloaded file. Need a short link or QR code? Host the file
            on your website below.
          </>
        )}
        {!link && <>Anyone can import the downloaded file under Endorsers → Import a guide.</>}
      </p>
      <details className="share-hosted">
        <summary>Host on your own website for a short link</summary>
        <p className="hint">
          Upload the downloaded file to your website (or a GitHub Gist “Raw” link), paste its URL
          below, and get a short link that opens directly in OpenSlate. Note: your web host needs to
          allow cross-site reads (<code>Access-Control-Allow-Origin: *</code>), or voters will be
          prompted to download the file instead.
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
