import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, getDb } from "@/lib/db";
import { ApiError, assertSameOrigin, handleApiError, readJson, requireApiUser } from "@/lib/http";
import { entryStatusAfterReview } from "@/lib/duty";

const bodySchema = z.object({
  decision: z.enum(["approve_for_packet", "reject", "escalate"]),
  reviewer: z.string().trim().min(2).max(80),
  note: z.string().trim().max(500).default(""),
  attest: z.boolean().default(false)
});

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const user = await requireApiUser();
    const { id } = await ctx.params;
    const body = await readJson(req, bodySchema);
    const db = getDb();
    const line = db
      .prepare(
        `SELECT l.id, l.status, l.sku, l.entry_id AS entryId, e.prepared_by AS preparedBy, e.status AS entryStatus
         FROM dd_lines l JOIN dd_entries e ON e.id = l.entry_id
         WHERE l.id = ? AND e.workspace_id = ?`
      )
      .get(id, user.workspaceId) as { id: string; status: string; sku: string; entryId: string; preparedBy: string; entryStatus: string } | undefined;
    if (!line) throw new ApiError(404, "Line not found.");
    if (line.status !== "needs_review" && line.status !== "escalate") throw new ApiError(409, "This line is not waiting for review.");

    const reviewer = body.reviewer.trim();
    if (reviewer.toLowerCase() === line.preparedBy.trim().toLowerCase()) {
      throw new ApiError(422, "The reviewer must be a different person from the preparer.");
    }

    let newStatus: string;
    if (body.decision === "approve_for_packet") {
      if (line.status !== "needs_review") throw new ApiError(409, "A line with data errors must be rejected or escalated, not approved.");
      if (!body.attest) throw new ApiError(422, "Confirm the reviewer attestation before approving a line for the packet.");
      newStatus = "approved_for_packet";
    } else if (body.decision === "reject") {
      if (body.note.length < 3) throw new ApiError(422, "Add a short reason before rejecting the line.");
      newStatus = "rejected";
    } else {
      if (body.note.length < 3) throw new ApiError(422, "Add a short reason before escalating the line.");
      newStatus = "escalated";
    }

    const persist = db.transaction(() => {
      db.prepare("INSERT INTO dd_decisions (workspace_id, line_id, reviewer, decision, note) VALUES (?, ?, ?, ?, ?)").run(
        user.workspaceId,
        id,
        reviewer,
        body.decision,
        body.note
      );
      db.prepare("UPDATE dd_lines SET status = ? WHERE id = ?").run(newStatus, id);
      const remaining = db.prepare("SELECT status FROM dd_lines WHERE entry_id = ?").all(line.entryId) as { status: string }[];
      const nextEntryStatus = entryStatusAfterReview(remaining);
      db.prepare("UPDATE dd_entries SET status = ?, reviewer = ?, reviewed_at = ? WHERE id = ? AND workspace_id = ?").run(
        nextEntryStatus,
        reviewer,
        new Date().toISOString(),
        line.entryId,
        user.workspaceId
      );
    });
    persist();
    audit(db, user.workspaceId, user.id, "duty.line.review", "dd_line", id, {
      entryId: line.entryId,
      decision: body.decision,
      reviewer,
      newStatus
    });
    return NextResponse.json({ ok: true, lineStatus: newStatus });
  } catch (error) {
    return handleApiError(error);
  }
}
