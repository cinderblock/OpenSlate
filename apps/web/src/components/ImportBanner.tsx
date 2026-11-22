import { Link } from "@tanstack/react-router";
import { CircleCheck, CloudDownload, TriangleAlert } from "lucide-react";
import { useEffect } from "react";
import { ADDING_NEWS, backgroundImports } from "../lib/catalogImport";
import { type ImportStatus, useImportStatus } from "../lib/importQueue";
import { ProgressBar } from "./ui/ProgressBar";

/** How long "all in" stays up once an import finishes cleanly. */
const DONE_SHOWN_MS = 6000;

/**
 * Over every page while setup's import carries on in the
 * background: a bar, and a note that the ballot is still filling in. Says when
 * it's done, and lists what didn't import. Nothing is lost if the tab closes
 * part way: the next visit picks it up again (pendingSetup.ts). Also shows
 * sources being updated from the catalog (CatalogUpdater), more quietly.
 */
export function ImportBanner() {
  const status = useImportStatus(backgroundImports);
  const running = status?.state === "running";
  const clean = status?.state === "done" && status.errors.length === 0;
  const update = status?.kind === "update";

  useEffect(() => {
    if (!clean) return;
    const timer = setTimeout(backgroundImports.dismiss, DONE_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [clean]);

  if (!status) return null;
  const Icon = running ? CloudDownload : clean ? CircleCheck : TriangleAlert;
  const guides = (n: number) => (n === 1 ? "1 endorser" : `${n} endorsers`);

  return (
    <aside
      className={`import-banner${running ? "" : clean ? " done" : " failed"}`}
      aria-label={update ? "Updating endorsers" : "Loading endorsers"}
    >
      <Icon className="import-banner-icon" />
      <div className="import-banner-text">
        {running && (
          <ProgressBar label={status.label} value={status.value} maxValue={status.maxValue} />
        )}
        {/* A live region: screen readers hear each change of state, not every tick of the bar. */}
        <output>
          {update ? (
            <UpdateText status={status} />
          ) : running ? (
            <>
              <strong>Loading your endorsers…</strong> Your ballot fills in as each guide arrives.
              If you close this tab, it picks up where it left off next time.
              {status.queued > 0 && " More picks are queued next."}
            </>
          ) : clean ? (
            <>
              <strong>All set.</strong> Added {guides(status.imported)} to your ballot.
            </>
          ) : (
            <>
              <strong>
                {status.errors.length === 1
                  ? "1 guide couldn't be loaded."
                  : `${status.errors.length} guides couldn't be loaded.`}
              </strong>{" "}
              {status.imported > 0 &&
                `${guides(status.imported)} loaded and ${status.imported === 1 ? "is" : "are"} on your ballot. `}
              You can retry from <Link to="/sources">Endorsers</Link>.
            </>
          )}
        </output>
        {!running && !clean && !update && (
          <ul className="error">
            {status.errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        )}
      </div>
      {!running && (
        <button type="button" className="import-banner-close" onClick={backgroundImports.dismiss}>
          {clean ? "Done" : "Dismiss"}
        </button>
      )}
    </aside>
  );
}

/** The banner's words while sources update from the catalog. */
function UpdateText({ status }: { status: ImportStatus }) {
  const guides = (n: number) => (n === 1 ? "1 endorser" : `${n} endorsers`);
  if (status.label === ADDING_NEWS) {
    return status.state === "running" ? (
      <strong>Adding news articles for your races…</strong>
    ) : (
      <>
        <strong>Added news coverage from {guides(status.imported)}.</strong> Open any race to read
        linked articles.
      </>
    );
  }
  if (status.state === "running") {
    return (
      <>
        <strong>Refreshing your endorsers…</strong> Checking for newer endorsement updates.
      </>
    );
  }
  const failed = status.errors.length;
  return (
    <>
      <strong>
        {failed === 0
          ? `Updated ${guides(status.imported)}.`
          : `${guides(failed)} couldn't be refreshed.`}
      </strong>{" "}
      {failed === 0
        ? "Your ballot has their latest endorsements."
        : "Your saved copy is untouched; we'll try again next visit."}
    </>
  );
}
