import { NextResponse } from "next/server";
import { audit, getDb } from "@/lib/db";
import { ApiError, handleApiError, requireApiUser } from "@/lib/http";
import { buildBrokerPacket } from "@/lib/duty";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser();
    const { id } = await ctx.params;
    const db = getDb();
    const entry = db
      .prepare(
        "SELECT id, entry_no AS entryNo, importer, broker, port, entry_date AS entryDate, reviewer FROM dd_entries WHERE id = ? AND workspace_id = ?"
      )
      .get(id, user.workspaceId) as
      | { id: string; entryNo: string; importer: string; broker: string; port: string; entryDate: string; reviewer: string | null }
      | undefined;
    if (!entry) throw new ApiError(404, "Entry not found.");
    const lines = db
      .prepare(
        `SELECT line_no AS lineNo, sku, description, hts_code AS htsCode, country, quantity, line_value_cents AS lineValueCents,
                duty_program AS dutyProgram, duty_cents AS dutyCents, status, confidence
         FROM dd_lines WHERE entry_id = ? ORDER BY line_no`
      )
      .all(id) as Array<{
      lineNo: number;
      sku: string;
      description: string;
      htsCode: string;
      country: string;
      quantity: number;
      lineValueCents: number;
      dutyProgram: string;
      dutyCents: number;
      status: string;
      confidence: number | null;
    }>;
    if (!lines.some((l) => l.status === "approved_for_packet")) {
      throw new ApiError(409, "Approve at least one line before generating a broker review packet.");
    }
    const packet = buildBrokerPacket({
      entry: {
        entryNo: entry.entryNo,
        importer: entry.importer,
        broker: entry.broker,
        port: entry.port,
        entryDate: entry.entryDate,
        reviewer: entry.reviewer
      },
      lines
    });
    audit(db, user.workspaceId, user.id, "duty.packet.generate", "dd_entry", id, {
      approvedLines: packet.summary.approvedLineCount,
      approvedRefundCents: packet.summary.approvedRefundCents
    });
    const safeName = entry.entryNo.replace(/[^A-Za-z0-9-]/g, "-");
    return new NextResponse(JSON.stringify(packet, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="broker-review-${safeName}.json"`,
        "Cache-Control": "no-store"
      }
    });
  } catch (error) {
    return handleApiError(error);
  }
}
