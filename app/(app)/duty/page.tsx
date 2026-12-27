import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { summarizeDutyLines, type DutyLineSummary, type TriageFinding } from "@/lib/duty";
import { formatUsd } from "@/lib/format";
import { DutyConsole, type DutyEntryRow, type DutyLineRow, type DutySelectedEntry } from "@/components/DutyConsole";

export const dynamic = "force-dynamic";

type EntryRaw = Omit<DutyEntryRow, "summary">;
type LineRaw = Omit<DutyLineRow, "findings" | "previouslyRefunded"> & { previouslyRefunded: number; findingsJson: string };

export default async function DutyPage({ searchParams }: { searchParams: Promise<{ entry?: string }> }) {
  const user = await requireUser();
  const db = getDb();
  const params = await searchParams;

  const entryRows = db
    .prepare(
      `SELECT id, entry_no AS entryNo, importer, broker, port, entry_date AS entryDate, status, prepared_by AS preparedBy, reviewer
       FROM dd_entries WHERE workspace_id = ? ORDER BY created_at ASC, entry_no ASC`
    )
    .all(user.workspaceId) as EntryRaw[];

  const lineRows = db
    .prepare(
      `SELECT l.id, l.entry_id AS entryId, l.line_no AS lineNo, l.sku, l.description, l.hts_code AS htsCode, l.country, l.quantity,
              l.unit_value_cents AS unitValueCents, l.line_value_cents AS lineValueCents, l.duty_program AS dutyProgram,
              l.duty_cents AS dutyCents, l.previously_refunded AS previouslyRefunded, l.status, l.confidence, l.findings_json AS findingsJson
       FROM dd_lines l JOIN dd_entries e ON e.id = l.entry_id
       WHERE e.workspace_id = ? ORDER BY l.entry_id, l.line_no`
    )
    .all(user.workspaceId) as Array<LineRaw & { entryId: string }>;

  const linesByEntry = new Map<string, DutyLineRow[]>();
  for (const row of lineRows) {
    const list = linesByEntry.get(row.entryId) ?? [];
    list.push({ ...row, previouslyRefunded: Boolean(row.previouslyRefunded), findings: JSON.parse(row.findingsJson) as TriageFinding[] });
    linesByEntry.set(row.entryId, list);
  }

  const entries: DutyEntryRow[] = entryRows.map((e) => {
    const lines = linesByEntry.get(e.id) ?? [];
    const summary: DutyLineSummary = summarizeDutyLines(
      lines.map((l) => ({
        status: l.status,
        refundCandidate: l.status !== "not_eligible" && l.status !== "new",
        refundCents: l.dutyCents
      }))
    );
    return { ...e, summary };
  });

  const selectedId = params.entry && entries.some((e) => e.id === params.entry) ? params.entry : entries[0]?.id;
  const selectedBase = entries.find((e) => e.id === selectedId);
  const selected: DutySelectedEntry | null = selectedBase ? { ...selectedBase, lines: linesByEntry.get(selectedBase.id) ?? [] } : null;

  const openEntries = entries.filter((e) => e.status === "new").length;
  const refundInReview = entries.reduce((sum, e) => sum + e.summary.totalRefundCents, 0);
  const approvedRefund = lineRows.filter((l) => l.status === "approved_for_packet").reduce((sum, l) => sum + l.dutyCents, 0);
  const escalatedLines = lineRows.filter((l) => l.status === "escalate" || l.status === "escalated").length;

  return (
    <main className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">04 · Service-as-a-software / AI-native BPO</p>
          <h1>DutyDesk</h1>
          <p className="lede">
            Refund recovery for licensed customs brokers. Triage every entry line, block defective data, keep a human reviewer
            accountable and export a broker-ready review packet. No unlicensed filing. No silent approvals.
          </p>
        </div>
        <aside className="page-head-side">
          <strong>Wedge</strong>
          Sell the reviewed packet per entry to a licensed broker. Customs rules price the filing risk; our job is speed with a
          visible audit trail.
        </aside>
      </header>

      <div className="stat-row">
        <div className="stat">
          <div className="label">Entries awaiting triage</div>
          <div className="value">{openEntries}</div>
          <div className="sub">Of {entries.length} sample entries</div>
        </div>
        <div className="stat">
          <div className="label">Refund in review</div>
          <div className="value">{formatUsd(refundInReview, { compact: true })}</div>
          <div className="sub">Candidates, excluding rejects</div>
        </div>
        <div className="stat">
          <div className="label">Approved for packet</div>
          <div className="value">{formatUsd(approvedRefund, { compact: true })}</div>
          <div className="sub">After four-eyes review</div>
        </div>
        <div className="stat">
          <div className="label">Escalated / error lines</div>
          <div className="value">{escalatedLines}</div>
          <div className="sub">Blocked from approval</div>
        </div>
      </div>

      <DutyConsole entries={entries} selected={selected} />
    </main>
  );
}
