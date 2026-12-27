import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, getDb } from "@/lib/db";
import { nextRollingAverage, scoreAssessment, calibrationTier } from "@/lib/bench";
import { ApiError, assertSameOrigin, handleApiError, readJson, requireApiUser } from "@/lib/http";

const bodySchema = z.object({
  specialistId: z.string().min(1).max(80),
  taskKey: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,24}$/, "Task key must use 2-24 uppercase letters, numbers or hyphens."),
  prompt: z.string().trim().min(5).max(8000),
  goldAnswer: z.string().trim().min(1).max(8000),
  specialistAnswer: z.string().trim().min(1).max(8000),
  score: z.number().min(0).max(100),
  notes: z.string().trim().max(1000).default("")
});

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireApiUser();
    const body = await readJson(req, bodySchema);
    let score: number;
    try {
      score = scoreAssessment(body.score);
    } catch (error) {
      throw new ApiError(422, error instanceof Error ? error.message : "Invalid score.");
    }
    const db = getDb();
    const specialist = db
      .prepare(
        "SELECT id, status, calibration_score AS calibrationScore, assessments_count AS assessmentsCount FROM ex_specialists WHERE id = ? AND workspace_id = ?"
      )
      .get(body.specialistId, user.workspaceId) as { id: string; status: string; calibrationScore: number; assessmentsCount: number } | undefined;
    if (!specialist) throw new ApiError(404, "Specialist not found.");

    const next = nextRollingAverage(specialist.calibrationScore, specialist.assessmentsCount, score);
    let status = specialist.status;
    if (next.count >= 3) {
      if (next.average >= 82) status = "verified";
      else if (next.average < 70) status = "paused";
      else status = "calibrating";
    } else if (status === "screening") {
      status = "calibrating";
    }

    const id = randomUUID();
    const persist = db.transaction(() => {
      db.prepare(
        "INSERT INTO ex_assessments (id, workspace_id, specialist_id, task_key, prompt, gold_answer, specialist_answer, score, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).run(id, user.workspaceId, specialist.id, body.taskKey, body.prompt, body.goldAnswer, body.specialistAnswer, score, body.notes);
      db.prepare("UPDATE ex_specialists SET calibration_score = ?, assessments_count = ?, status = ? WHERE id = ? AND workspace_id = ?").run(
        next.average,
        next.count,
        status,
        specialist.id,
        user.workspaceId
      );
    });
    persist();
    audit(db, user.workspaceId, user.id, "bench.assessment.create", "ex_assessment", id, {
      specialistId: specialist.id,
      score,
      newAverage: next.average,
      newCount: next.count,
      newStatus: status
    });
    const tier = calibrationTier(next.average, next.count);
    return NextResponse.json({ id, average: next.average, count: next.count, status, tier }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
