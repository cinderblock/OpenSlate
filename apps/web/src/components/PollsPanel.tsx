import type { Subject } from "@openslate/core";
import { pollsSource, useRacePolls } from "../lib/polls";

interface PollsPanelProps {
  subject: Subject;
}

const POPULATION_LABEL: Record<string, string> = {
  lv: "Likely voters",
  rv: "Registered voters",
  a: "Adults",
  v: "Voters",
};

export function PollsPanel({ subject }: PollsPanelProps) {
  const { lookup, polls, loading, firstError } = useRacePolls(subject);

  return (
    <div className="card">
      <div className="card-title">
        <strong>Recent polls</strong>
      </div>

      {loading && <p className="hint">Loading polls…</p>}

      {firstError && <p className="hint warning">Couldn't load polls right now.</p>}

      {!loading && !firstError && polls.length === 0 && (
        <EmptyPolls tracked={lookup.subjectKeys.length > 0} />
      )}

      {polls.length > 0 && (
        <ul className="position-list">
          {polls.slice(0, 10).map((poll) => {
            const pop = poll.population
              ? (POPULATION_LABEL[poll.population.toLowerCase()] ?? poll.population.toUpperCase())
              : undefined;
            return (
              <li key={poll.id}>
                <span className="position-subject">
                  <strong>{poll.pollster}</strong>
                  {poll.end_date && <span className="hint"> · {poll.end_date}</span>}
                  {(poll.sample_size || pop) && (
                    <span className="hint">
                      {" · "}
                      {[poll.sample_size?.toLocaleString(), pop?.toLowerCase()]
                        .filter(Boolean)
                        .join(" ")}
                    </span>
                  )}
                  {poll.partisan && (
                    <span className="warning" title="Partisan-sponsored poll">
                      {" "}
                      · partisan ({poll.partisan})
                    </span>
                  )}
                  <div className="hint">
                    {poll.answers.map((a, i) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: a static list that never reorders
                      <span key={`${poll.id}-${a.choice}-${i}`}>
                        {i > 0 && " · "}
                        <strong>{a.choice}</strong> {a.pct.toFixed(1)}%
                      </span>
                    ))}
                    {poll.url && (
                      <>
                        {" · "}
                        <a href={poll.url} target="_blank" rel="noreferrer">
                          source
                        </a>
                      </>
                    )}
                  </div>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <p className="hint">
        Polls via{" "}
        <a href={pollsSource.url} target="_blank" rel="noreferrer">
          {pollsSource.name}
        </a>
        {pollsSource.license && (
          <>
            {" "}
            (
            <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
              {pollsSource.license}
            </a>
            )
          </>
        )}
        .
      </p>
    </div>
  );
}

function EmptyPolls({ tracked }: { tracked: boolean }) {
  if (!tracked) {
    return (
      <p className="hint">Public polling isn't typically tracked for local races of this type.</p>
    );
  }
  return (
    <p className="hint">
      No recent public polls found for this race. You can check{" "}
      <a href="https://votehub.com" target="_blank" rel="noreferrer">
        VoteHub
      </a>{" "}
      for updates.
    </p>
  );
}
