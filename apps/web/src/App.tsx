import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import {
  CalendarDays,
  ChartColumn,
  Eye,
  Globe,
  KeyRound,
  ListChecks,
  type LucideIcon,
  MessageSquare,
  PenLine,
  Scale,
  Settings,
  ShieldCheck,
  SquarePen,
  Users,
  Vote,
} from "lucide-react";
import { useRef } from "react";
import { ProgressBar } from "react-aria-components";
import { AlphaBadge, AlphaBanner } from "./components/AlphaNotice";
import { CatalogUpdater } from "./components/CatalogUpdater";
import { DesktopUpdateBanner } from "./components/DesktopUpdate";
import { FeedbackHost } from "./components/FeedbackHost";
import { ImportBanner } from "./components/ImportBanner";
import { Switch } from "./components/ui/Switch";
import { WebUpdateBanner } from "./components/WebUpdate";
import { useAlphaBannerOpen } from "./lib/alpha";
import { useDbStatus } from "./lib/dbStatus";
import { EndorsersContext, useEndorserDirectory } from "./lib/endorsers";
import { openFeedback, REPO_URL, TAKEDOWN_URL } from "./lib/feedback";
import { useUsageEnabled } from "./lib/usage";

type Mode = "vote" | "publish";

interface NavItem {
  to:
    | "/"
    | "/races"
    | "/sources"
    | "/compare"
    | "/results"
    | "/publish"
    | "/publish/identities"
    | "/publish/elections"
    | "/publish/verify"
    | "/publish/viewer";
  label: string;
  icon: LucideIcon;
  /** Also active under these path prefixes (e.g. a race page belongs to My ballot). */
  prefixes?: string[];
}

/**
 * Voting is what visitors come for, so it's the whole front of the app.
 * Publishing is a quiet link in the header (and the footer, and Settings) for
 * those who go looking.
 */
const MODES: Record<
  Mode,
  { label: string; icon: LucideIcon; home: NavItem["to"]; nav: NavItem[] }
> = {
  vote: {
    label: "My vote",
    icon: Vote,
    home: "/",
    nav: [
      { to: "/", label: "My ballot", icon: ListChecks, prefixes: ["/race/"] },
      { to: "/sources", label: "Endorsers", icon: Users },
      { to: "/compare", label: "Compare", icon: Scale },
      { to: "/races", label: "All races", icon: Globe },
      { to: "/results", label: "Results", icon: ChartColumn, prefixes: ["/results/"] },
    ],
  },
  publish: {
    label: "Publish a guide",
    icon: PenLine,
    home: "/publish",
    nav: [
      { to: "/publish", label: "Write a guide", icon: SquarePen },
      { to: "/publish/identities", label: "My profile", icon: KeyRound },
      { to: "/publish/verify", label: "Verify", icon: ShieldCheck },
      { to: "/publish/elections", label: "Elections", icon: CalendarDays },
      { to: "/publish/viewer", label: "Inspector", icon: Eye },
    ],
  },
};

function modeOf(pathname: string): Mode | null {
  if (pathname === "/publish" || pathname.startsWith("/publish/")) return "publish";
  if (pathname === "/settings" || pathname.startsWith("/settings/")) return null;
  return "vote";
}

function isActive(item: NavItem, pathname: string): boolean {
  return pathname === item.to || (item.prefixes?.some((p) => pathname.startsWith(p)) ?? false);
}

/**
 * A thin bar across the top while the router is between pages (fetching the
 * next page's code, say), so a tap visibly did something. It fades in after a
 * moment (styles.css), so quick switches don't flash it.
 */
function RouteLoadingBar() {
  const pending = useRouterState({ select: (s) => s.status === "pending" });
  if (!pending) return null;
  return (
    <ProgressBar isIndeterminate aria-label="Loading the page" className="route-loading">
      <span className="route-loading-fill" />
    </ProgressBar>
  );
}

export function RootLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const mode = modeOf(pathname);
  const endorsers = useEndorserDirectory();
  const [alphaOpen, setAlphaOpen] = useAlphaBannerOpen();
  const alphaBadge = useRef<HTMLButtonElement>(null);

  return (
    <EndorsersContext.Provider value={endorsers}>
      <div className="app">
        <RouteLoadingBar />
        <DesktopUpdateBanner />
        <WebUpdateBanner />
        {alphaOpen && (
          <AlphaBanner
            onClose={() => {
              setAlphaOpen(false);
              alphaBadge.current?.focus();
            }}
          />
        )}
        <header className="app-header">
          <span className="brand-group">
            <Link to="/" className="brand">
              <h1>OpenSlate</h1>
            </Link>
            <AlphaBadge
              ref={alphaBadge}
              open={alphaOpen}
              onToggle={() => setAlphaOpen(!alphaOpen)}
            />
          </span>
          <span className="grow" />
          <span className="header-links">
            {/* The way between the two: to Publish from anywhere else, and back. */}
            {mode === "publish" ? (
              <Link to={MODES.vote.home} className="header-link" activeProps={{}}>
                <Vote className="icon" /> Back to my ballot
              </Link>
            ) : (
              <Link to={MODES.publish.home} className="header-link" activeProps={{}}>
                <PenLine className="icon" /> {MODES.publish.label}
              </Link>
            )}
            <Link
              to="/settings"
              className={`header-link${pathname === "/settings" || pathname.startsWith("/settings/") ? " active" : ""}`}
              activeProps={{}}
            >
              <Settings className="icon" /> Settings
            </Link>
          </span>
        </header>
        <p className="tagline">
          {mode === "publish"
            ? "Create and share a signed voter guide anyone can verify."
            : "See recommendations from groups and people you trust — right on your ballot."}
        </p>

        {mode && (
          <nav className="tabs" aria-label={MODES[mode].label}>
            {MODES[mode].nav.map((item) => {
              const TabIcon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`tab${isActive(item, pathname) ? " active" : ""}`}
                  // We decide "active" ourselves. Link's default adds an `active`
                  // class on any prefix match, so Compose (/publish) would light
                  // up on every Publish page.
                  activeProps={{}}
                >
                  <TabIcon className="icon" /> {item.label}
                </Link>
              );
            })}
          </nav>
        )}

        <DbStatusBanner />
        <ImportBanner />
        <CatalogUpdater />

        <main>
          <Outlet />
        </main>

        <FeedbackHost />

        <footer>
          <span>Private by design — your picks and data stay on your device.</span>
          {" · "}
          <Link to="/publish">Publish your own guide</Link>
          {" · "}
          <button type="button" className="link" onClick={openFeedback}>
            <MessageSquare className="icon" /> Send feedback
          </button>
          {" · "}
          <a href={TAKEDOWN_URL} target="_blank" rel="noreferrer">
            Request a takedown
          </a>
          {" · "}
          <a href={REPO_URL} target="_blank" rel="noreferrer">
            Open source on GitHub
          </a>
          <UsageFooterToggle />
          <p className="footer-legal">
            OpenSlate brings public voter information, endorsements, and guides shared with you into
            one ballot view tailored to where you vote. Endorsements reflect their authors' views
            only — OpenSlate endorses no candidates or measures, and displaying a name or logo does
            not imply endorsement of OpenSlate. Provided as is, without warranty. Not legal advice
            or an official election resource; always confirm details with your official voter guide.
          </p>
        </footer>
      </div>
    </EndorsersContext.Provider>
  );
}

/** Says why nothing loads when this browser's database can't be opened. */
function DbStatusBanner() {
  const status = useDbStatus();
  if (status.state === "ok") return null;
  return (
    <div className="card db-status-banner" role="alert">
      {status.state === "blocked" && (
        <p>
          OpenSlate was updated, and another tab is still running the older version. Close or reload
          that other tab to finish loading.
        </p>
      )}
      {status.state === "outdated" && (
        <p>
          A newer version of OpenSlate opened in another tab. Reload this page to continue.{" "}
          <button type="button" onClick={() => window.location.reload()}>
            Reload
          </button>
        </p>
      )}
      {status.state === "failed" && (
        <p>
          We couldn't open local storage in this browser, so your saved ballot and endorsers can't
          load ({status.message}).
        </p>
      )}
    </div>
  );
}

/** The same opt-in switch as Settings → Usage statistics, on every page. */
function UsageFooterToggle() {
  const [enabled, setEnabled] = useUsageEnabled();
  return (
    <div className="footer-usage">
      <Switch isSelected={enabled} onChange={setEnabled}>
        Share anonymous usage statistics
      </Switch>
      {" · "}
      <Link to="/settings">what's collected</Link>
    </div>
  );
}
