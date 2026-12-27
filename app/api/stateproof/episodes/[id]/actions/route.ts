import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { ApiError, assertSameOrigin, handleApiError, readJson, requireApiUser } from "@/lib/http";
import { applyTool, type SpState, type SpStep } from "@/lib/stateproof";

const bodySchema = z.object({
  tool: z.enum([
    "inspect_invoice",
    "list_purchase_orders",
    "check_goods_receipt",
    "get_vendor",
    "check_payment_history",
    "verify_bank_change",
    "approve_invoice",
    "place_hold",
    "reject_invoice",
    "schedule_payment",
    "escalate_case"
  ]),
  args: z.record(z.string().max(40), z.union([z.string().max(600), z.number().finite()])).default({})
});

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const user = await requireApiUser();
    const { id } = await ctx.params;
    const body = await readJson(req, bodySchema);
    const db = getDb();
    const row = db
      .prepare("SELECT id, status, state_json AS stateJson, steps_json AS stepsJson FROM sp_episodes WHERE id = ? AND workspace_id = ?")
      .get(id, user.workspaceId) as { id: string; status: string; stateJson: string; stepsJson: string } | undefined;
    if (!row) throw new ApiError(404, "Episode not found.");
    if (row.status !== "active") throw new ApiError(409, "Episode is already submitted. Start a new episode to try again.");

    const state = JSON.parse(row.stateJson) as SpState;
    const steps = JSON.parse(row.stepsJson) as SpStep[];
    const outcome = applyTool(state, body.tool, body.args);
    const step: SpStep = {
      seq: steps.length + 1,
      tool: body.tool,
      args: body.args,
      ok: outcome.ok,
      message: outcome.message,
      at: new Date().toISOString()
    };
    steps.push(step);
    db.prepare("UPDATE sp_episodes SET state_json = ?, steps_json = ? WHERE id = ? AND workspace_id = ?").run(
      JSON.stringify(outcome.state),
      JSON.stringify(steps),
      id,
      user.workspaceId
    );
    return NextResponse.json({ ok: outcome.ok, message: outcome.message, step });
  } catch (error) {
    return handleApiError(error);
  }
}
