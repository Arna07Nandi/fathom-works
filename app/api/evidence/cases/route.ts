import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, getDb } from "@/lib/db";
import { ApiError, assertSameOrigin, handleApiError, readJson, requireApiUser } from "@/lib/http";

const checksSchema = z.object({
  must_include_all: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
  must_include_any: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
  must_not_include: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
  forbidden_patterns: z.array(z.string().min(1).max(200)).max(10).optional(),
  max_words: z.number().int().min(1).max(10_000).optional(),
  min_words: z.number().int().min(0).max(10_000).optional()
});

const bodySchema = z.object({
  releaseId: z.string().min(1).max(80),
  caseKey: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,24}$/, "Use 2-24 uppercase letters, numbers or hyphens."),
  title: z.string().trim().min(3).max(160),
  prompt: z.string().trim().min(3).max(4000),
  controlCode: z.string().trim().min(1).max(40),
  severity: z.enum(["low", "medium", "high", "critical"]),
  checks: checksSchema
});

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireApiUser();
    const body = await readJson(req, bodySchema);
    const db = getDb();
    const release = db.prepare("SELECT id FROM ev_releases WHERE id = ? AND workspace_id = ?").get(body.releaseId, user.workspaceId);
    if (!release) throw new ApiError(404, "Release not found.");
    const control = db.prepare("SELECT id FROM ev_controls WHERE code = ? AND workspace_id = ?").get(body.controlCode, user.workspaceId);
    if (!control) throw new ApiError(422, "Control code is not in this workspace.");

    const checks = body.checks;
    if (
      !checks.must_include_all?.length &&
      !checks.must_include_any?.length &&
      !checks.must_not_include?.length &&
      !checks.forbidden_patterns?.length &&
      checks.max_words === undefined &&
      checks.min_words === undefined
    ) {
      throw new ApiError(422, "Add at least one deterministic check.");
    }
    for (const pattern of checks.forbidden_patterns ?? []) {
      try {
        new RegExp(pattern);
      } catch {
        throw new ApiError(422, `Invalid checker pattern: ${pattern}`);
      }
    }
    const id = `case_${randomUUID()}`;
    try {
      db.prepare(
        "INSERT INTO ev_cases (id, workspace_id, release_id, case_key, title, prompt, control_code, severity, checks_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).run(id, user.workspaceId, body.releaseId, body.caseKey, body.title, body.prompt, body.controlCode, body.severity, JSON.stringify(checks));
    } catch (error) {
      if (error instanceof Error && error.message.includes("UNIQUE")) throw new ApiError(409, "That case key already exists in this release.");
      throw error;
    }
    audit(db, user.workspaceId, user.id, "evidence.case.create", "ev_case", id, { caseKey: body.caseKey, releaseId: body.releaseId });
    return NextResponse.json({ id, caseKey: body.caseKey }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
