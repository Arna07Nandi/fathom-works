import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { audit, getDb } from "@/lib/db";
import { ApiError, assertSameOrigin, handleApiError, requireApiUser, signingSecret } from "@/lib/http";
import { createEvidenceManifest, type EvalSummary, type ManifestInput } from "@/lib/evidence";

type RunRow = {
  id: string;
  releaseId: string;
  summaryJson: string;
  startedAt: string;
  completedAt: string;
  releaseName: string;
  modelName: string;
  version: string;
};

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const user = await requireApiUser();
    const secret = signingSecret();
    const { id } = await ctx.params;
    const db = getDb();

    const run = db
      .prepare(
        `SELECT r.id, r.release_id AS releaseId, r.summary_json AS summaryJson, r.started_at AS startedAt, r.completed_at AS completedAt,
                rel.name AS releaseName, rel.model_name AS modelName, rel.version
         FROM ev_runs r JOIN ev_releases rel ON rel.id = r.release_id
         WHERE r.id = ? AND r.workspace_id = ?`
      )
      .get(id, user.workspaceId) as RunRow | undefined;
    if (!run) throw new ApiError(404, "Run not found.");

    const resultRows = db
      .prepare(
        `SELECT r.case_key AS caseKey, c.title, c.control_code AS controlCode, c.severity, r.passed, r.score,
                r.failures_json AS failuresJson, r.output_text AS output
         FROM ev_results r JOIN ev_cases c ON c.id = r.case_id
         WHERE r.run_id = ? ORDER BY r.case_key`
      )
      .all(id) as Array<{
      caseKey: string;
      title: string;
      controlCode: string;
      severity: string;
      passed: number;
      score: number;
      failuresJson: string;
      output: string;
    }>;
    const base = JSON.parse(run.summaryJson) as Omit<EvalSummary, "results">;
    const summary: EvalSummary = {
      ...base,
      results: resultRows.map((r) => ({
        caseKey: r.caseKey,
        title: r.title,
        controlCode: r.controlCode,
        severity: r.severity,
        passed: Boolean(r.passed),
        score: r.score,
        failures: JSON.parse(r.failuresJson) as string[],
        output: r.output
      }))
    };
    const controlRows = db
      .prepare("SELECT code, framework, title, requirement, source_url AS sourceUrl FROM ev_controls WHERE workspace_id = ? ORDER BY code")
      .all(user.workspaceId) as ManifestInput["controls"];

    const manifest = createEvidenceManifest(
      {
        workspaceName: user.workspaceName,
        release: { id: run.releaseId, name: run.releaseName, modelName: run.modelName, version: run.version },
        runId: run.id,
        startedAt: run.startedAt,
        completedAt: run.completedAt,
        summary,
        controls: controlRows,
        generatedBy: { name: user.name, email: user.email }
      },
      secret
    );
    const manifestId = randomUUID();
    db.prepare(
      "INSERT INTO ev_manifests (id, workspace_id, release_id, run_id, digest, signature, manifest_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(manifestId, user.workspaceId, run.releaseId, run.id, manifest.integrity.digest, manifest.integrity.signature, JSON.stringify(manifest), manifest.generatedAt);
    audit(db, user.workspaceId, user.id, "evidence.manifest.create", "ev_manifest", manifestId, {
      runId: run.id,
      digest: manifest.integrity.digest
    });
    return NextResponse.json({ manifestId, digest: manifest.integrity.digest, signature: manifest.integrity.signature }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
