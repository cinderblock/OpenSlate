import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  allProviders,
  getRoutingMode,
  type ProviderInfo,
  type RoutingMode,
  setRoutingMode,
} from "../lib/routing";

/**
 * Settings panel: lets the user pick, per upstream provider, whether queries
 * go direct to the provider or through our backend proxy.
 *
 * Trade-off the panel surfaces:
 * - Direct: provider sees your IP and request pattern. No backend in the loop.
 * - Proxy: only our backend sees your IP; provider sees the backend instead.
 *
 * Some providers don't permit browser-direct (their CORS doesn't allow it);
 * the toggle is disabled for those, with the reason inline.
 */
export function RoutingPanel() {
  return (
    <section className="panel">
      <h2>Network routing</h2>
      <p className="hint">
        Choose whether live election data and polls connect <strong>directly</strong> from your
        browser or through <strong>OpenSlate's relay</strong> (which shares one cache and hides your
        IP from the data provider).
      </p>
      <div className="card">
        <ul className="position-list">
          {allProviders().map((provider) => (
            <ProviderRow key={provider.key} provider={provider} />
          ))}
        </ul>
      </div>
    </section>
  );
}

function ProviderRow({ provider }: { provider: ProviderInfo }) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<RoutingMode>(getRoutingMode(provider.key));

  function pick(next: RoutingMode) {
    try {
      setRoutingMode(provider.key, next);
      setMode(next);
      // Invalidate everything so in-flight queries re-issue with the new base.
      queryClient.invalidateQueries();
    } catch (err) {
      console.warn(err);
    }
  }

  const baseUrl = mode === "direct" ? provider.directUrl : provider.proxyUrl || "(same-origin)";

  return (
    <li>
      <span className="position-subject">
        <div className="row" style={{ gap: "0.5rem", alignItems: "center" }}>
          <strong>
            <a href={provider.homepage} target="_blank" rel="noreferrer">
              {provider.name}
            </a>
          </strong>
          <div role="radiogroup" aria-label={`${provider.name} routing`}>
            <button
              type="button"
              className={`tag${mode === "direct" ? " active" : ""}`}
              onClick={() => pick("direct")}
              disabled={!provider.canDirect}
              aria-pressed={mode === "direct"}
              title={
                provider.canDirect
                  ? "Connect directly from your browser. The provider sees your IP address."
                  : "Not supported directly from a browser; must use OpenSlate's relay."
              }
              style={{ cursor: provider.canDirect ? "pointer" : "not-allowed" }}
            >
              Direct
            </button>{" "}
            <button
              type="button"
              className={`tag${mode === "proxy" ? " active" : ""}`}
              onClick={() => pick("proxy")}
              aria-pressed={mode === "proxy"}
              title="Connect through OpenSlate's relay. The provider does not see your IP address."
            >
              Via OpenSlate relay
            </button>
          </div>
        </div>
        <div className="hint">{provider.privacyNote}</div>
        <div className="hint">
          Endpoint: <code className="key">{baseUrl}</code>
        </div>
      </span>
    </li>
  );
}
