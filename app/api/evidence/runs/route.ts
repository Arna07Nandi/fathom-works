import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, getDb } from "@/lib/db";
import { ApiError, assertSameOrigin, handleApiError, readJson, requireApiUser } from "@/lib/http";
import { evaluateRelease, normalizeOutputs, type EvalCase, type EvalChecks, type EvalOutput, type EvalSummary } from "@/lib/evidence";

const outputItem = z.object({ caseKey: z.string().max(60), output: z.string().max(20_000) });
const bodySchema = z.object({
  releaseId: z.string().min(1).max(80),
  outputs: z.union([z.array(outputItem).max(100), z.record(z.string().max(60), z.string().max(20_000))])
});

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireApiUser();
    const body = await readJson(req, bodySchema);
    let outputs: EvalOutput[];
    try {
      outputs = normalizeOutputs(body.outputs);
    } catch (error) {
      throw new ApiError(422, error instanceof Error ? error.message : "Invalid outputs.");
    }
    if (outputs.length > 100) throw new ApiError(422, "At most 100 outputs are allowed per run.");
    const totalChars = outputs.reduce((sum, o) => sum + o.output.length, 0);
    if (totalChars > 300_000) throw new ApiError(413, "Outputs are too large for one run.");

    const db = getDb();
    const release = db
      .prepare("SELECT id, name, model_name AS modelName, version FROM ev_releases WHERE id = ? AND workspace_id = ?")
      .get(body.releaseId, user.workspaceId) as { id: string; name: string; modelName: string; version: string } | undefined;
    if (!release) throw new ApiError(404, "Release not found.");

    const caseRows = db
      .prepare(
        "SELECT id, case_key AS caseKey, title, prompt, control_code AS controlCode, severity, checks_json AS checksJson FROM ev_cases WHERE release_id = ? AND workspace_id = ? ORDER BY case_key"
      )
      .all(body.releaseId, user.workspaceId) as Array<{
      id: string;
      caseKey: string;
      title: string;
      prompt: string;
      controlCode: string;
      severity: "low" | "medium" | "high" | "critical";
      checksJson: string;
    }>;
    const cases: EvalCase[] = caseRows.map((c) => ({
      caseKey: c.caseKey,
      title: c.title,
      prompt: c.prompt,
      controlCode: c.controlCode,
      severity: c.severity,
      checks: JSON.parse(c.checksJson) as EvalChecks
    }));
    const controls = db
      .prepare("SELECT code, title FROM ev_controls WHERE workspace_id = ? ORDER BY code")
      .all(user.workspaceId) as { code: string; title: string }[];

    const summary = evaluateRelease(cases, outputs, controls);
    const runId = randomUUID();
    const startedAt = new Date().toISOString();
    const completedAt = new Date().toISOString();
    const caseIdByKey = new Map(caseRows.map((c) => [c.caseKey, c.id]));

    const insertRun = db.prepare("INSERT INTO ev_runs (id, workspace_id, release_id, status, summary_json, started_at, completed_at) VALUES (?, ?, ?, 'complete', ?, ?, ?)");
    const insertResult = db.prepare(
      "INSERT INTO ev_results (run_id, case_id, case_key, output_text, passed, score, failures_json) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );
    const persist = db.transaction(() => {
      const { results: _results, ...runSummary } = summary;
      insertRun.run(runId, user.workspaceId, body.releaseId, JSON.stringify(runSummary), startedAt, completedAt);
      for (const r of summary.results) {
        insertResult.run(runId, caseIdByKey.get(r.caseKey) ?? "", r.caseKey, r.output, r.passed ? 1 : 0, r.score, JSON.stringify(r.failures));
      }
    });
    persist();
    audit(db, user.workspaceId, user.id, "evidence.run.create", "ev_run", runId, {
      releaseId: body.releaseId,
      total: summary.total,
      passed: summary.passed,
      failed: summary.failed,
      criticalFailures: summary.criticalFailures
    });
    return NextResponse.json({ runId, summary: { ...summary, results: undefined } as Omit<EvalSummary, "results"> }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
