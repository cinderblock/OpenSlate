import { FlaskConical } from "lucide-react";
import { forwardRef } from "react";
import { openFeedback, REPO_URL } from "../lib/feedback";

const BANNER_ID = "alpha-banner";

/** The page-top notice: early preview, verify against official voter guide, easy to dismiss. */
export function AlphaBanner({ onClose }: { onClose: () => void }) {
  return (
    <aside id={BANNER_ID} className="alpha-banner" aria-label="Early preview notice">
      <FlaskConical className="alpha-banner-icon" />
      <div className="alpha-banner-text">
        <p>
          <strong>OpenSlate is in early preview.</strong> Always double-check candidate names,
          districts, and endorsements against your official voter guide and the original source.{" "}
          <button type="button" className="link" onClick={openFeedback}>
            Report an issue
          </button>{" "}
          or{" "}
          <a href={REPO_URL} target="_blank" rel="noreferrer">
            contribute on GitHub
          </a>
          .
        </p>
      </div>
      <button type="button" className="alpha-banner-close" onClick={onClose}>
        Got it
      </button>
    </aside>
  );
}

/** Beside the brand: opens or closes the preview notice. */
export const AlphaBadge = forwardRef<HTMLButtonElement, { open: boolean; onToggle: () => void }>(
  function AlphaBadge({ open, onToggle }, ref) {
    return (
      <button
        ref={ref}
        type="button"
        className="alpha-badge"
        aria-expanded={open}
        aria-controls={open ? BANNER_ID : undefined}
        onClick={onToggle}
      >
        Preview
      </button>
    );
  },
);
