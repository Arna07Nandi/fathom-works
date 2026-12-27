import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatPct } from "@/lib/format";
import type { EvalChecks, EvalResult, EvalSummary } from "@/lib/evidence";
import {
  EvidenceConsole,
  type EvidenceCaseRow,
  type EvidenceControlRow,
  type EvidenceRunListRow,
  type EvidenceSelectedRun
} from "@/components/EvidenceConsole";

export const dynamic = "force-dynamic";

type StoredSummary = Omit<EvalSummary, "results">;

export default async function EvidencePage({ searchParams }: { searchParams: Promise<{ run?: string }> }) {
  const user = await requireUser();
  const db = getDb();
  const params = await searchParams;

  const release = db
    .prepare("SELECT id, name, model_name AS modelName, version FROM ev_releases WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 1")
    .get(user.workspaceId) as { id: string; name: string; modelName: string; version: string } | undefined;

  if (!release) {
    return (
      <main className="page">
        <header className="page-head">
          <div>
            <p className="eyebrow">02 · Enterprise evaluation & evidence</p>
            <h1>Attest</h1>
            <p className="lede">No release exists in this workspace yet.</p>
          </div>
        </header>
      </main>
    );
  }

  const controls = db
    .prepare("SELECT code, framework, title, requirement, source_url AS sourceUrl FROM ev_controls WHERE workspace_id = ? ORDER BY code")
    .all(user.workspaceId) as EvidenceControlRow[];
  const caseRows = db
    .prepare(
      "SELECT id, case_key AS caseKey, title, prompt, control_code AS controlCode, severity, checks_json AS checksJson FROM ev_cases WHERE release_id = ? AND workspace_id = ? ORDER BY case_key"
    )
    .all(release.id, user.workspaceId) as Array<{
    id: string;
    caseKey: string;
    title: string;
    prompt: string;
    controlCode: string;
    severity: "low" | "medium" | "high" | "critical";
    checksJson: string;
  }>;
  const cases: EvidenceCaseRow[] = caseRows.map((c) => ({ ...c, checks: JSON.parse(c.checksJson) as EvalChecks }));

  const runRows = db
    .prepare("SELECT id, summary_json AS summaryJson, started_at AS createdAt FROM ev_runs WHERE workspace_id = ? AND release_id = ? ORDER BY started_at DESC LIMIT 20")
    .all(user.workspaceId, release.id) as { id: string; summaryJson: string; createdAt: string }[];
  const parsedRuns = runRows.map((r) => ({ meta: r, summary: JSON.parse(r.summaryJson) as StoredSummary }));
  const runs: EvidenceRunListRow[] = parsedRuns.map(({ meta, summary }) => ({
    id: meta.id,
    createdAt: meta.createdAt,
    total: summary.total,
    passed: summary.passed,
    failed: summary.failed,
    passRate: summary.passRate,
    criticalFailures: summary.criticalFailures
  }));

  const chosen = params.run ? parsedRuns.find((r) => r.meta.id === params.run) : parsedRuns[0];
  let selected: EvidenceSelectedRun | null = null;
  if (chosen) {
    const runRow = db
      .prepare("SELECT id, started_at AS startedAt, completed_at AS completedAt, started_at AS createdAt FROM ev_runs WHERE id = ? AND workspace_id = ?")
      .get(chosen.meta.id, user.workspaceId) as { id: string; startedAt: string; completedAt: string; createdAt: string } | undefined;
    const resultRows = db
      .prepare(
        `SELECT r.case_key AS caseKey, c.title, c.control_code AS controlCode, c.severity, r.passed, r.score,
                r.failures_json AS failuresJson, r.output_text AS output
         FROM ev_results r JOIN ev_cases c ON c.id = r.case_id
         WHERE r.run_id = ? ORDER BY r.case_key`
      )
      .all(chosen.meta.id) as Array<{
      caseKey: string;
      title: string;
      controlCode: string;
      severity: string;
      passed: number;
      score: number;
      failuresJson: string;
      output: string;
    }>;
    const results: EvalResult[] = resultRows.map((r) => ({
      caseKey: r.caseKey,
      title: r.title,
      controlCode: r.controlCode,
      severity: r.severity,
      passed: Boolean(r.passed),
      score: r.score,
      failures: JSON.parse(r.failuresJson) as string[],
      output: r.output
    }));
    const manifests = db
      .prepare("SELECT id, digest, created_at AS createdAt FROM ev_manifests WHERE run_id = ? AND workspace_id = ? ORDER BY created_at DESC")
      .all(chosen.meta.id, user.workspaceId) as { id: string; digest: string; createdAt: string }[];
    if (runRow) {
      selected = {
        id: runRow.id,
        createdAt: runRow.createdAt,
        startedAt: runRow.startedAt,
        completedAt: runRow.completedAt,
        summary: chosen.summary,
        results,
        manifests
      };
    }
  }

  const packCount = (
    db.prepare("SELECT COUNT(*) AS count FROM ev_manifests WHERE workspace_id = ?").get(user.workspaceId) as { count: number }
  ).count;
  const latest = parsedRuns[0]?.summary;
  const covered = latest ? latest.controls.filter((c) => c.total > 0).length : 0;

  return (
    <main className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">02 · Enterprise evaluation & evidence</p>
          <h1>Attest</h1>
          <p className="lede">
            Private regression checks become a signed evidence pack mapped to supervisory obligations. Built for the second line in a
            bank: the people who must prove an agent is safe on short notice.
          </p>
        </div>
        <aside className="page-head-side">
          <strong>Wedge</strong>
          Do not compete on traces. Own the evidence artifact: deterministic checks, control mapping, signer custody and retention.
        </aside>
      </header>

      <div className="stat-row">
        <div className="stat">
          <div className="label">Latest pass rate</div>
          <div className="value">{latest ? formatPct(latest.passRate) : "—"}</div>
          <div className="sub">{latest ? `${latest.passed}/${latest.total} cases passed` : "No run yet"}</div>
        </div>
        <div className="stat">
          <div className="label">Control coverage</div>
          <div className="value">
            {latest ? `${covered}/${controls.length}` : `0/${controls.length}`}
          </div>
          <div className="sub">Controls with at least one case</div>
        </div>
        <div className="stat">
          <div className="label">Evidence packs</div>
          <div className="value">{packCount}</div>
          <div className="sub">SHA-256 + HMAC-SHA256</div>
        </div>
        <div className="stat">
          <div className="label">Runs</div>
          <div className="value">{runs.length}</div>
          <div className="sub">Newest 20 shown</div>
        </div>
      </div>

      <EvidenceConsole release={release} controls={controls} cases={cases} runs={runs} selected={selected} />
    </main>
  );
}
