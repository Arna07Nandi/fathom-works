import { NextResponse } from "next/server";
import { audit, getDb } from "@/lib/db";
import { ApiError, assertSameOrigin, handleApiError, requireApiUser } from "@/lib/http";
import { verifyEpisode, type SpState, type SpStep, type SpVerification } from "@/lib/stateproof";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const user = await requireApiUser();
    const { id } = await ctx.params;
    const db = getDb();
    const row = db
      .prepare(
        "SELECT id, status, state_json AS stateJson, steps_json AS stepsJson, score_json AS scoreJson FROM sp_episodes WHERE id = ? AND workspace_id = ?"
      )
      .get(id, user.workspaceId) as
      | { id: string; status: string; stateJson: string; stepsJson: string; scoreJson: string | null }
      | undefined;
    if (!row) throw new ApiError(404, "Episode not found.");
    if (row.status === "submitted" && row.scoreJson) {
      return NextResponse.json({ verification: JSON.parse(row.scoreJson) as SpVerification, alreadySubmitted: true });
    }
    if (row.status !== "active") throw new ApiError(409, "Episode cannot be submitted.");

    const state = JSON.parse(row.stateJson) as SpState;
    const steps = JSON.parse(row.stepsJson) as SpStep[];
    const verification = verifyEpisode(state, steps);
    db.prepare(
      "UPDATE sp_episodes SET status = 'submitted', score_json = ?, score = ?, completed_at = ? WHERE id = ? AND workspace_id = ?"
    ).run(JSON.stringify(verification), verification.score, new Date().toISOString(), id, user.workspaceId);
    audit(db, user.workspaceId, user.id, "stateproof.episode.submit", "sp_episode", id, {
      score: verification.score,
      grade: verification.grade,
      critical: verification.critical
    });
    return NextResponse.json({ verification });
  } catch (error) {
    return handleApiError(error);
  }
}
