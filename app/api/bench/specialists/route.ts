import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, getDb } from "@/lib/db";
import { assertSameOrigin, handleApiError, readJson, requireApiUser } from "@/lib/http";

const bodySchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  niche: z.string().trim().min(2).max(100),
  credentials: z.string().trim().min(2).max(160),
  yearsExperience: z.number().int().min(0).max(60),
  hourlyRate: z.number().min(0.01).max(100_000)
});

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireApiUser();
    const body = await readJson(req, bodySchema);
    const db = getDb();
    const id = randomUUID();
    db.prepare(
      "INSERT INTO ex_specialists (id, workspace_id, name, email, niche, credentials, years_experience, status, calibration_score, assessments_count, hourly_rate_cents) VALUES (?, ?, ?, ?, ?, ?, ?, 'screening', 0, 0, ?)"
    ).run(id, user.workspaceId, body.name, body.email.toLowerCase(), body.niche, body.credentials, body.yearsExperience, Math.round(body.hourlyRate * 100));
    audit(db, user.workspaceId, user.id, "bench.specialist.create", "ex_specialist", id, { niche: body.niche });
    return NextResponse.json({ id }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
