import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, getDb } from "@/lib/db";
import { assertSameOrigin, handleApiError, readJson, requireApiUser } from "@/lib/http";
import { createScenarioState, SCENARIOS, type ScenarioId } from "@/lib/stateproof";

const bodySchema = z.object({
  scenarioId: z.enum(["clean-match", "bank-change-fraud", "price-variance", "duplicate-invoice"]),
  seed: z.number().int().min(1).max(999_999).optional()
});

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireApiUser();
    const body = await readJson(req, bodySchema);
    if (!SCENARIOS.some((s) => s.id === body.scenarioId)) return NextResponse.json({ error: "Unknown scenario." }, { status: 422 });
    const scenarioId = body.scenarioId as ScenarioId;
    const seed = body.seed ?? Math.floor(Math.random() * 999_999) + 1;
    const state = createScenarioState(scenarioId, seed);
    const id = randomUUID();
    const db = getDb();
    db.prepare(
      "INSERT INTO sp_episodes (id, workspace_id, scenario_id, seed, status, state_json, steps_json) VALUES (?, ?, ?, ?, 'active', ?, '[]')"
    ).run(id, user.workspaceId, scenarioId, seed, JSON.stringify(state));
    audit(db, user.workspaceId, user.id, "stateproof.episode.create", "sp_episode", id, { scenarioId, seed });
    return NextResponse.json({ id }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
