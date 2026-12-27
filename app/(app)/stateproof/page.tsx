import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { SCENARIOS, type ScenarioId, type SpState, type SpStep, type SpVerification } from "@/lib/stateproof";
import { ScenarioLauncher, StateProofConsole } from "@/components/StateProofConsole";

export const dynamic = "force-dynamic";

type EpisodeRow = {
  id: string;
  scenarioId: ScenarioId;
  seed: number;
  status: "active" | "submitted";
  score: number | null;
  createdAt: string;
  completedAt: string | null;
};

export default async function StateProofPage({ searchParams }: { searchParams: Promise<{ episode?: string }> }) {
  const user = await requireUser();
  const db = getDb();
  const params = await searchParams;

  const episodes = db
    .prepare(
      "SELECT id, scenario_id AS scenarioId, seed, status, score, created_at AS createdAt, completed_at AS completedAt FROM sp_episodes WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 15"
    )
    .all(user.workspaceId) as EpisodeRow[];
  const totals = db
    .prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'submitted' THEN 1 ELSE 0 END) AS submitted, AVG(CASE WHEN status = 'submitted' THEN score END) AS avgScore FROM sp_episodes WHERE workspace_id = ?")
    .get(user.workspaceId) as { total: number; submitted: number | null; avgScore: number | null };

  let selected = params.episode ? episodes.find((e) => e.id === params.episode) : undefined;
  if (!selected) selected = episodes.find((e) => e.status === "active") ?? episodes[0];

  let state: SpState | null = null;
  let steps: SpStep[] = [];
  let verification: SpVerification | null = null;
  if (selected) {
    const row = db
      .prepare("SELECT state_json AS stateJson, steps_json AS stepsJson, score_json AS scoreJson FROM sp_episodes WHERE id = ? AND workspace_id = ?")
      .get(selected.id, user.workspaceId) as { stateJson: string; stepsJson: string; scoreJson: string | null } | undefined;
    if (row) {
      state = JSON.parse(row.stateJson) as SpState;
      steps = JSON.parse(row.stepsJson) as SpStep[];
      verification = row.scoreJson ? (JSON.parse(row.scoreJson) as SpVerification) : null;
    }
  }

  const metaById = new Map(SCENARIOS.map((s) => [s.id, s]));

  return (
    <main className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">01 · Vertical RL environments</p>
          <h1>StateProof</h1>
          <p className="lede">
            A reset-faithful accounts-payable sandbox. Agents read records, move real state and get scored on the ledger — not on a
            confident answer. Built for labs that need tool-use training data they can trust.
          </p>
        </div>
        <aside className="page-head-side">
          <strong>Wedge</strong>
          Invoice-to-pay exceptions in a real ERP state. Own the state and the verifier, then licence it non-exclusively.
        </aside>
      </header>

      <div className="stat-row">
        <div className="stat">
          <div className="label">Episodes run</div>
          <div className="value">{totals.total}</div>
          <div className="sub">In this workspace</div>
        </div>
        <div className="stat">
          <div className="label">Submitted</div>
          <div className="value">{totals.submitted ?? 0}</div>
          <div className="sub">Locked and graded</div>
        </div>
        <div className="stat">
          <div className="label">Mean score</div>
          <div className="value">{totals.avgScore === null ? "—" : Math.round(totals.avgScore)}</div>
          <div className="sub">Across submitted episodes</div>
        </div>
        <div className="stat">
          <div className="label">Critical gates</div>
          <div className="value">4</div>
          <div className="sub">Cap score at 59 · grade F</div>
        </div>
      </div>

      <ScenarioLauncher />

      {selected && state ? (
        <div className="mt-20">
          <StateProofConsole episode={selected} state={state} steps={steps} verification={verification} />
        </div>
      ) : (
        <div className="panel mt-20">
          <div className="empty">No episode selected. Start one above to open the sandbox.</div>
        </div>
      )}

      <section className="panel mt-20">
        <div className="panel-head">
          <div>
            <h2>Recent episodes</h2>
            <p>Open a submitted episode to inspect its rubric and audit trail.</p>
          </div>
          <span className="pill">{episodes.length} shown</span>
        </div>
        <div className="table-wrap">
          {episodes.length === 0 ? (
            <div className="empty">No episodes yet.</div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Episode</th>
                  <th>Scenario</th>
                  <th>Seed</th>
                  <th>Status</th>
                  <th className="num">Score</th>
                  <th>Started</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {episodes.map((e) => (
                  <tr key={e.id}>
                    <td className="mono">{e.id.slice(0, 8)}</td>
                    <td>{metaById.get(e.scenarioId)?.title ?? e.scenarioId}</td>
                    <td className="mono">{e.seed}</td>
                    <td>
                      <span className={`pill ${e.status === "submitted" ? "pill-green" : "pill-amber"}`}>{e.status}</span>
                    </td>
                    <td className="num">{e.score === null ? "—" : e.score}</td>
                    <td className="nowrap">{formatDateTime(e.createdAt)}</td>
                    <td className="nowrap">
                      <Link href={`/stateproof?episode=${e.id}`} className="btn btn-small btn-secondary">
                        {selected?.id === e.id ? "Viewing" : "Open"}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </main>
  );
}
