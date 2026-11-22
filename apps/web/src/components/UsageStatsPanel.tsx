import { USAGE_EVENT_DESCRIPTIONS, useUsageEnabled } from "../lib/usage";
import { Switch } from "./ui/Switch";

/**
 * Settings panel for anonymous usage statistics: one switch, plus an exact
 * list of what is collected. The footer has the same switch. See
 * lib/usage.ts for the rules behind it.
 */
export function UsageStatsPanel() {
  const [enabled, setEnabled] = useUsageEnabled();

  return (
    <section className="panel">
      <h2>Anonymous usage statistics</h2>
      <p className="hint">
        Off by default. If you opt in, OpenSlate sends anonymous feature counts (never your
        candidates, picks, endorsers, location, or any personal identifier) so we know what's
        useful.
      </p>
      <div className="card">
        <Switch isSelected={enabled} onChange={setEnabled}>
          Share anonymous usage statistics
        </Switch>
      </div>
      <details className="card">
        <summary>What is collected</summary>
        <p className="hint">
          Only counts of the events below, with no IP address stored and no third-party analytics
          scripts.
        </p>
        <ul>
          {Object.entries(USAGE_EVENT_DESCRIPTIONS).map(([name, description]) => (
            <li key={name}>{description}</li>
          ))}
        </ul>
        <p className="hint">Turning this off stops them immediately.</p>
      </details>
    </section>
  );
}
