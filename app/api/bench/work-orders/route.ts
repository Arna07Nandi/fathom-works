import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, getDb } from "@/lib/db";
import { ApiError, assertSameOrigin, handleApiError, readJson, requireApiUser } from "@/lib/http";

const bodySchema = z.object({
  client: z.string().trim().min(2).max(120),
  title: z.string().trim().min(3).max(160),
  niche: z.string().trim().min(2).max(100),
  units: z.number().int().min(1).max(100_000),
  unitPrice: z.number().min(0.01).max(100_000),
  payoutRate: z.number().min(0.01).max(100_000),
  specialistId: z.string().max(80).nullable().optional()
});

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireApiUser();
    const body = await readJson(req, bodySchema);
    if (body.payoutRate >= body.unitPrice) throw new ApiError(422, "Payout per unit must be below the client price per unit.");
    const db = getDb();
    if (body.specialistId) {
      const exists = db.prepare("SELECT id FROM ex_specialists WHERE id = ? AND workspace_id = ?").get(body.specialistId, user.workspaceId);
      if (!exists) throw new ApiError(422, "Selected specialist is not in this workspace.");
    }
    const id = randomUUID();
    db.prepare(
      "INSERT INTO ex_work_orders (id, workspace_id, client, title, niche, units, unit_price_cents, payout_rate_cents, specialist_id, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'calibrating')"
    ).run(
      id,
      user.workspaceId,
      body.client,
      body.title,
      body.niche,
      body.units,
      Math.round(body.unitPrice * 100),
      Math.round(body.payoutRate * 100),
      body.specialistId ?? null
    );
    audit(db, user.workspaceId, user.id, "bench.work_order.create", "ex_work_order", id, { units: body.units });
    return NextResponse.json({ id }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
