import { useEffect, useRef, useState } from "react";
import { Button, FileTrigger } from "react-aria-components";
import { QrTooBigError, scanImageFile, toQrSvg } from "../lib/qr";
import { formatSize, QR_MAX_BYTES } from "../lib/slateShare";
import { TokenBox } from "./ui/Token";

/**
 * Modal-style QR display. Renders the QR for `text` plus a collapsible raw-text
 * fallback for users whose scanner can't decode (or to copy/paste manually).
 */
export function QrDialog({
  text,
  label,
  onClose,
}: {
  text: string;
  label?: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [svg, setSvg] = useState("");
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setSvg("");
    setFailed(null);
    toQrSvg(text).then(
      (s) => {
        if (!cancelled) setSvg(s);
      },
      (err: unknown) => {
        if (cancelled) return;
        setFailed(
          err instanceof QrTooBigError
            ? `This is ${formatSize(err.bytes)}, and a QR code holds at most ${formatSize(QR_MAX_BYTES)}. Share it as a file or a link instead.`
            : "Couldn't draw a QR code for this. Share it as a file or a link instead.",
        );
      },
    );
    return () => {
      cancelled = true;
    };
  }, [text]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    function handleClose() {
      onClose();
    }
    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onClose]);

  return (
    <dialog ref={ref} className="qr-dialog">
      <div className="qr-dialog-inner">
        {label && <h3>{label}</h3>}
        {failed && <p className="error">{failed}</p>}
        <div
          hidden={Boolean(failed)}
          className="qr-canvas"
          // qrcode generates trusted SVG output we just rendered above.
          // biome-ignore lint/security/noDangerouslySetInnerHtml: SVG is generated locally by qrcode lib
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        <details>
          <summary>Raw text</summary>
          <TokenBox text={text} copyable />
        </details>
        <div className="row">
          <button type="button" onClick={() => ref.current?.close()}>
            Close
          </button>
        </div>
      </div>
    </dialog>
  );
}

/**
 * A button that opens the file picker (or camera on mobile via `capture`).
 * On a successful decode, calls onScan with the raw decoded text.
 */
export function ScanQrButton({
  onScan,
  label = "Scan QR",
  className = "",
}: {
  onScan: (text: string) => void;
  label?: string;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function pickFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const text = await scanImageFile(file);
      if (text) onScan(text);
      else setError("No QR code found in that image.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "scan failed");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <>
      <FileTrigger
        ref={inputRef}
        acceptedFileTypes={["image/*"]}
        defaultCamera="environment"
        onSelect={(files) => pickFile(files?.[0])}
      >
        <Button className={className} isDisabled={busy}>
          {busy ? "Scanning…" : label}
        </Button>
      </FileTrigger>
      {error && <p className="error">{error}</p>}
    </>
  );
}
