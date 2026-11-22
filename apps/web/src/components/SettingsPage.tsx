import { Link } from "@tanstack/react-router";
import { Database, PenLine } from "lucide-react";
import { AddressLookupsPanel } from "./AddressLookupsPanel";
import { AppearancePanel } from "./AppearancePanel";
import { BallotSettingsPanel } from "./BallotSettingsPanel";
import { GoogleKeyPanel } from "./GoogleKeyPanel";
import { RoutingPanel } from "./RoutingPanel";
import { UsageStatsPanel } from "./UsageStatsPanel";

export function SettingsPage() {
  return (
    <div className="settings-page">
      <div className="card-columns">
        <AppearancePanel />
        <BallotSettingsPanel />
        <YourDataPanel />
        <AddressLookupsPanel />
        <UsageStatsPanel />
        <PublishPanel />
      </div>
      <details className="card settings-advanced">
        <summary>Advanced & developer settings</summary>
        <p className="hint">
          Optional network routing and custom API key settings. Most voters don't need to change
          these.
        </p>
        <div className="card-columns">
          <GoogleKeyPanel />
          <RoutingPanel />
        </div>
      </details>
    </div>
  );
}

/** The way into Settings → Your data (BrowserDataPage). */
function YourDataPanel() {
  return (
    <section className="panel">
      <h2>Your data & backups</h2>
      <p className="hint">
        Everything OpenSlate saves stays on this device: your ballot picks, endorsers, location,
        profiles, and settings. Back it up, move it to another device, or start over.
      </p>
      <Link to="/settings/data" className="button-link">
        <Database className="icon" /> Manage data & backups
      </Link>
    </section>
  );
}

/** One of the quiet ways into Publish, for whoever comes looking for it here. */
function PublishPanel() {
  return (
    <section className="panel">
      <h2>Publish a voter guide</h2>
      <p className="hint">
        Want to share your picks with friends, neighbors, or an organization? Sign your
        recommendations so anyone can verify them, then share via link, file, or QR code.
      </p>
      <Link to="/publish" className="button-link">
        <PenLine className="icon" /> Write a guide
      </Link>
    </section>
  );
}
