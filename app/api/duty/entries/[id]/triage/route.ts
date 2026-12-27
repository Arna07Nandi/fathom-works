import { NextResponse } from "next/server";
import { audit, getDb } from "@/lib/db";
import { ApiError, assertSameOrigin, handleApiError, requireApiUser } from "@/lib/http";
import { entryStatusAfterTriage, summarizeDutyLines, triageLine, type DutyLineInput } from "@/lib/duty";

type LineRow = {
  id: string;
  lineNo: number;
  htsCode: string;
  description: string;
  country: string;
  quantity: number;
  unitValueCents: number;
  lineValueCents: number;
  dutyProgram: string;
  dutyCents: number;
  previouslyRefunded: number;
};

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const user = await requireApiUser();
    const { id } = await ctx.params;
    const db = getDb();
    const entry = db.prepare("SELECT id, status, entry_no AS entryNo FROM dd_entries WHERE id = ? AND workspace_id = ?").get(id, user.workspaceId) as
      | { id: string; status: string; entryNo: string }
      | undefined;
    if (!entry) throw new ApiError(404, "Entry not found.");
    if (entry.status !== "new") throw new ApiError(409, "This entry has already been triaged. Start from a new import to rerun rules.");

    const lines = db
      .prepare(
        `SELECT id, line_no AS lineNo, hts_code AS htsCode, description, country, quantity, unit_value_cents AS unitValueCents,
                line_value_cents AS lineValueCents, duty_program AS dutyProgram, duty_cents AS dutyCents, previously_refunded AS previouslyRefunded
         FROM dd_lines WHERE entry_id = ? ORDER BY line_no`
      )
      .all(id) as LineRow[];
    if (lines.length === 0) throw new ApiError(422, "Entry has no lines to triage.");

    const outcomes = lines.map((line) => {
      const input: DutyLineInput = {
        htsCode: line.htsCode,
        description: line.description,
        country: line.country,
        quantity: line.quantity,
        unitValueCents: line.unitValueCents,
        lineValueCents: line.lineValueCents,
        dutyProgram: line.dutyProgram,
        dutyCents: line.dutyCents,
        previouslyRefunded: Boolean(line.previouslyRefunded)
      };
      return { line, result: triageLine(input) };
    });
    const newEntryStatus = entryStatusAfterTriage(outcomes.map((o) => ({ status: o.result.status })));
    const updateLine = db.prepare("UPDATE dd_lines SET status = ?, confidence = ?, findings_json = ? WHERE id = ?");
    const persist = db.transaction(() => {
      for (const { line, result } of outcomes) {
        updateLine.run(result.status, result.confidence, JSON.stringify(result.findings), line.id);
      }
      db.prepare("UPDATE dd_entries SET status = ? WHERE id = ? AND workspace_id = ?").run(newEntryStatus, id, user.workspaceId);
    });
    persist();
    const summary = summarizeDutyLines(
      outcomes.map((o) => ({ status: o.result.status, refundCandidate: o.result.refundCandidate, refundCents: o.result.refundCents }))
    );
    audit(db, user.workspaceId, user.id, "duty.entry.triage", "dd_entry", id, { entryNo: entry.entryNo, ...summary, entryStatus: newEntryStatus });
    return NextResponse.json({ ok: true, entryStatus: newEntryStatus, summary });
  } catch (error) {
    return handleApiError(error);
  }
}
