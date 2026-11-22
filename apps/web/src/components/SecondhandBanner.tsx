import type { Attribution } from "@openslate/core";
import { formatLocalDate } from "../lib/dates";
import { openFeedback } from "../lib/feedback";

interface SecondhandBannerProps {
  attribution: Attribution;
  /** Display name of the slate's actual signer (the researcher), for the lede. */
  signerDisplay: string;
}

const MODE_LABEL: Record<Attribution["mode"], string> = {
  scraped: "collected from public web pages",
  transcribed: "transcribed from a published document",
  inferred: "inferred from public statements",
};

/**
 * Per SPEC §3.9 verifiers MUST surface attribution prominently so the viewer
 * sees "secondhand by <signer> about <of>" — not "from <of>". This banner is
 * the consumer-facing version of the CLI's "SECONDHAND REPORT" warning.
 */
export function SecondhandBanner({ attribution, signerDisplay }: SecondhandBannerProps) {
  const { of, mode, retrieved_at, sources } = attribution;
  const reportedName = of.name;
  return (
    <div className="card secondhand-banner">
      <p>
        <strong>Collected from public endorsements.</strong> Compiled by{" "}
        <strong>{signerDisplay}</strong> based on{" "}
        {of.uri ? (
          <a href={of.uri} target="_blank" rel="noreferrer">
            <strong>{reportedName}</strong>
          </a>
        ) : (
          <strong>{reportedName}</strong>
        )}
        's published guide — not signed directly by {reportedName}.
      </p>
      <p className="hint">
        {MODE_LABEL[mode]} · updated {formatLocalDate(retrieved_at)}
      </p>
      {sources && sources.length > 0 && (
        <p className="hint">
          Original source{sources.length === 1 ? "" : "s"}:{" "}
          {sources.map((url, i) => (
            <span key={url}>
              {i > 0 && " · "}
              <a href={url} target="_blank" rel="noreferrer">
                {hostnameOf(url)}
              </a>
            </span>
          ))}
        </p>
      )}
      <p className="hint">
        Spot an error in {reportedName}'s picks?{" "}
        <button type="button" className="link" onClick={openFeedback}>
          Report it
        </button>{" "}
        so we can fix it.
      </p>
    </div>
  );
}

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}
