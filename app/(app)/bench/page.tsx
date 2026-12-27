import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  calibrationTier,
  workOrderBilledCents,
  workOrderMarginCents,
  workOrderMarginPct,
  workOrderPayoutCents
} from "@/lib/bench";
import { formatPct, formatUsd } from "@/lib/format";
import { BenchConsole, type BenchSpecialistRow, type BenchWorkOrderRow } from "@/components/BenchConsole";

export const dynamic = "force-dynamic";

export default async function BenchPage() {
  const user = await requireUser();
  const db = getDb();

  const specialistRows = db
    .prepare(
      `SELECT id, name, email, niche, credentials, years_experience AS yearsExperience, status,
              calibration_score AS calibrationScore, assessments_count AS assessmentsCount, hourly_rate_cents AS hourlyRateCents
       FROM ex_specialists WHERE workspace_id = ? ORDER BY calibration_score DESC, name`
    )
    .all(user.workspaceId) as Array<Omit<BenchSpecialistRow, "tier">>;

  const specialists: BenchSpecialistRow[] = specialistRows.map((s) => ({
    ...s,
    tier: calibrationTier(s.calibrationScore, s.assessmentsCount)
  }));

  const orderRows = db
    .prepare(
      `SELECT w.id, w.client, w.title, w.niche, w.units, w.unit_price_cents AS unitPriceCents, w.payout_rate_cents AS payoutRateCents,
              w.specialist_id AS specialistId, s.name AS specialistName, w.status
       FROM ex_work_orders w LEFT JOIN ex_specialists s ON s.id = w.specialist_id
       WHERE w.workspace_id = ? ORDER BY w.created_at DESC`
    )
    .all(user.workspaceId) as Array<Omit<BenchWorkOrderRow, "billedCents" | "payoutCents" | "marginCents" | "marginPct">>;

  const workOrders: BenchWorkOrderRow[] = orderRows.map((w) => ({
    ...w,
    billedCents: workOrderBilledCents(w),
    payoutCents: workOrderPayoutCents(w),
    marginCents: workOrderMarginCents(w),
    marginPct: workOrderMarginPct(w)
  }));

  const verified = specialists.filter((s) => s.status === "verified").length;
  const totalBilled = workOrders.reduce((sum, w) => sum + w.billedCents, 0);
  const totalMargin = workOrders.reduce((sum, w) => sum + w.marginCents, 0);
  const blended = totalBilled > 0 ? totalMargin / totalBilled : 0;
  const niches = Array.from(
    new Set([
      "Indian domestic tax / GST",
      "RTL design & verification",
      "Clinical oncology",
      "Vernacular legal (Hindi)",
      ...specialists.map((s) => s.niche),
      ...workOrders.map((w) => w.niche)
    ])
  );

  return (
    <main className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">03 · Niche domain-expert network</p>
          <h1>BenchLedger</h1>
          <p className="lede">
            A calibrated bench for scarce specialists. Recruit against a narrow niche, grade them on gold tasks, release only proven
            tiers, and see the real spread on every work order. Built as the anti-generalist expert network.
          </p>
        </div>
        <aside className="page-head-side">
          <strong>Wedge</strong>
          Calibration is the product. Two niches only: Indian domestic tax / GST and RTL verification. Sample data below is fictional.
        </aside>
      </header>

      <div className="stat-row">
        <div className="stat">
          <div className="label">Verified specialists</div>
          <div className="value">
            {verified}
            <span className="muted" style={{ fontSize: 18 }}>
              /{specialists.length}
            </span>
          </div>
          <div className="sub">Tier 1 or Tier 2 after three graded tasks</div>
        </div>
        <div className="stat">
          <div className="label">Pipeline billings</div>
          <div className="value">{formatUsd(totalBilled, { compact: true })}</div>
          <div className="sub">All sample work orders</div>
        </div>
        <div className="stat">
          <div className="label">Pipeline gross margin</div>
          <div className="value">{formatUsd(totalMargin, { compact: true })}</div>
          <div className="sub">Client billing minus specialist payout</div>
        </div>
        <div className="stat">
          <div className="label">Blended spread</div>
          <div className="value">{formatPct(blended)}</div>
          <div className="sub">Target range: 35–50%</div>
        </div>
      </div>

      <div className="message warn">
        <strong>Evidentiary note.</strong> Every person, client and work order on this page is a fictional sample record. No real
        specialist is listed, vetted, employed or offered work. Replace sample data before any commercial use.
      </div>

      <BenchConsole specialists={specialists} workOrders={workOrders} niches={niches} />
    </main>
  );
}
