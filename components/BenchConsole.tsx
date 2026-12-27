"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { CalibrationTier } from "@/lib/bench";
import { formatPct, formatUsd } from "@/lib/format";

export type BenchSpecialistRow = {
  id: string;
  name: string;
  email: string;
  niche: string;
  credentials: string;
  yearsExperience: number;
  status: "screening" | "calibrating" | "verified" | "paused";
  calibrationScore: number;
  assessmentsCount: number;
  hourlyRateCents: number;
  tier: CalibrationTier;
};

export type BenchWorkOrderRow = {
  id: string;
  client: string;
  title: string;
  niche: string;
  units: number;
  unitPriceCents: number;
  payoutRateCents: number;
  specialistId: string | null;
  specialistName: string | null;
  status: "calibrating" | "in_review" | "delivered" | "paused";
  billedCents: number;
  payoutCents: number;
  marginCents: number;
  marginPct: number;
};

function statusPill(status: string): string {
  if (status === "verified" || status === "delivered") return "pill-green";
  if (status === "calibrating" || status === "in_review") return "pill-amber";
  if (status === "paused") return "pill-red";
  return "pill-blue";
}

export function BenchConsole({
  specialists,
  workOrders,
  niches
}: {
  specialists: BenchSpecialistRow[];
  workOrders: BenchWorkOrderRow[];
  niches: string[];
}) {
  const router = useRouter();

  const [assessmentSpecialist, setAssessmentSpecialist] = useState(specialists[0]?.id ?? "");
  const [taskKey, setTaskKey] = useState("");
  const [taskPrompt, setTaskPrompt] = useState("");
  const [goldAnswer, setGoldAnswer] = useState("");
  const [specialistAnswer, setSpecialistAnswer] = useState("");
  const [score, setScore] = useState("90");
  const [notes, setNotes] = useState("");
  const [assessmentError, setAssessmentError] = useState("");
  const [assessmentMessage, setAssessmentMessage] = useState("");
  const [assessmentBusy, setAssessmentBusy] = useState(false);

  const [spName, setSpName] = useState("");
  const [spEmail, setSpEmail] = useState("");
  const [spNiche, setSpNiche] = useState(niches[0] ?? "Indian domestic tax / GST");
  const [spCredentials, setSpCredentials] = useState("");
  const [spYears, setSpYears] = useState("5");
  const [spRate, setSpRate] = useState("75");
  const [spError, setSpError] = useState("");
  const [spMessage, setSpMessage] = useState("");
  const [spBusy, setSpBusy] = useState(false);

  const [woClient, setWoClient] = useState("");
  const [woTitle, setWoTitle] = useState("");
  const [woNiche, setWoNiche] = useState(niches[0] ?? "Indian domestic tax / GST");
  const [woUnits, setWoUnits] = useState("20");
  const [woPrice, setWoPrice] = useState("180");
  const [woPayout, setWoPayout] = useState("95");
  const [woSpecialist, setWoSpecialist] = useState("");
  const [woError, setWoError] = useState("");
  const [woMessage, setWoMessage] = useState("");
  const [woBusy, setWoBusy] = useState(false);

  async function submitAssessment(e: React.FormEvent) {
    e.preventDefault();
    setAssessmentError("");
    setAssessmentMessage("");
    const numericScore = Number(score);
    if (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > 100) {
      setAssessmentError("Score must be a number from 0 to 100.");
      return;
    }
    setAssessmentBusy(true);
    try {
      const res = await fetch("/api/bench/assessments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          specialistId: assessmentSpecialist,
          taskKey,
          prompt: taskPrompt,
          goldAnswer,
          specialistAnswer,
          score: numericScore,
          notes
        })
      });
      const data = (await res.json()) as { error?: string; average?: number; count?: number; status?: string; tier?: CalibrationTier };
      if (!res.ok) {
        setAssessmentError(data.error ?? "Could not save the assessment.");
        return;
      }
      setAssessmentMessage(
        `Saved. Rolling average ${data.average?.toFixed(1)}% over ${data.count} task(s). Status: ${data.status}. ${data.tier?.label ?? ""}.`
      );
      setTaskKey("");
      setTaskPrompt("");
      setGoldAnswer("");
      setSpecialistAnswer("");
      setNotes("");
      router.refresh();
    } catch {
      setAssessmentError("Network error. The assessment was not saved.");
    } finally {
      setAssessmentBusy(false);
    }
  }

  async function addSpecialist(e: React.FormEvent) {
    e.preventDefault();
    setSpError("");
    setSpMessage("");
    setSpBusy(true);
    try {
      const res = await fetch("/api/bench/specialists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: spName,
          email: spEmail,
          niche: spNiche,
          credentials: spCredentials,
          yearsExperience: Number(spYears),
          hourlyRate: Number(spRate)
        })
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setSpError(data.error ?? "Could not add the specialist.");
        return;
      }
      setSpMessage(`${spName} added at screening. Grade three calibration tasks before release.`);
      setSpName("");
      setSpEmail("");
      setSpCredentials("");
      setSpYears("5");
      setSpRate("75");
      router.refresh();
    } catch {
      setSpError("Network error. The specialist was not added.");
    } finally {
      setSpBusy(false);
    }
  }

  async function addWorkOrder(e: React.FormEvent) {
    e.preventDefault();
    setWoError("");
    setWoMessage("");
    const price = Number(woPrice);
    const payout = Number(woPayout);
    if (payout >= price) {
      setWoError("Payout per unit must be below the client price per unit.");
      return;
    }
    setWoBusy(true);
    try {
      const res = await fetch("/api/bench/work-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client: woClient,
          title: woTitle,
          niche: woNiche,
          units: Number(woUnits),
          unitPrice: price,
          payoutRate: payout,
          specialistId: woSpecialist || null
        })
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setWoError(data.error ?? "Could not create the work order.");
        return;
      }
      setWoMessage("Work order created in calibrating state. Margin is calculated in integer cents.");
      setWoClient("");
      setWoTitle("");
      setWoUnits("20");
      setWoPrice("180");
      setWoPayout("95");
      setWoSpecialist("");
      router.refresh();
    } catch {
      setWoError("Network error. The work order was not created.");
    } finally {
      setWoBusy(false);
    }
  }

  return (
    <>
      <div className="console-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Bench</h2>
              <p>Credential fields, rolling calibration and release tier. All records are samples.</p>
            </div>
            <span className="pill">{specialists.length} specialists</span>
          </div>
          <div className="table-wrap">
            {specialists.length === 0 ? (
              <div className="empty">No specialists yet. Add one below.</div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Specialist</th>
                    <th>Niche</th>
                    <th>Status</th>
                    <th>Calibration</th>
                    <th className="num">Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {specialists.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <div className="strong">{s.name}</div>
                        <div className="tiny muted">
                          {s.credentials} · {s.yearsExperience} yrs
                        </div>
                      </td>
                      <td>{s.niche}</td>
                      <td>
                        <span className={`pill ${statusPill(s.status)}`}>{s.status}</span>
                      </td>
                      <td>
                        {s.assessmentsCount === 0 ? (
                          <span className="muted small">No tasks yet</span>
                        ) : (
                          <>
                            <div className="strong">
                              {s.calibrationScore.toFixed(1)}% <span className="muted">· {s.assessmentsCount} task{s.assessmentsCount === 1 ? "" : "s"}</span>
                            </div>
                            <div className="tiny muted">{s.tier.label}</div>
                          </>
                        )}
                      </td>
                      <td className="num">{formatUsd(s.hourlyRateCents, { compact: true })}/hr</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <div className="panel-body" style={{ borderTop: "1px solid var(--line)" }}>
            <details className="disclosure">
              <summary>Add a specialist</summary>
              <div className="disclosure-body">
                {spError ? (
                  <div className="message error" role="alert">
                    {spError}
                  </div>
                ) : null}
                {spMessage ? (
                  <div className="message success" role="status">
                    {spMessage}
                  </div>
                ) : null}
                <form onSubmit={addSpecialist}>
                  <div className="field-row">
                    <div className="field">
                      <label htmlFor="sp-name">Name</label>
                      <input id="sp-name" className="input" value={spName} onChange={(e) => setSpName(e.target.value)} maxLength={100} required placeholder="Full name" />
                    </div>
                    <div className="field">
                      <label htmlFor="sp-email">Email</label>
                      <input id="sp-email" className="input" type="email" value={spEmail} onChange={(e) => setSpEmail(e.target.value)} maxLength={254} required placeholder="name@example.invalid" />
                    </div>
                  </div>
                  <div className="field-row">
                    <div className="field">
                      <label htmlFor="sp-niche">Niche</label>
                      <select id="sp-niche" className="select" value={spNiche} onChange={(e) => setSpNiche(e.target.value)}>
                        {niches.map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="sp-credentials">Credentials</label>
                      <input id="sp-credentials" className="input" value={spCredentials} onChange={(e) => setSpCredentials(e.target.value)} maxLength={160} required placeholder="CA (ICAI), 6 yrs" />
                    </div>
                  </div>
                  <div className="field-row">
                    <div className="field">
                      <label htmlFor="sp-years">Years of experience</label>
                      <input id="sp-years" className="input" inputMode="numeric" value={spYears} onChange={(e) => setSpYears(e.target.value.replace(/[^0-9]/g, ""))} maxLength={2} required />
                    </div>
                    <div className="field">
                      <label htmlFor="sp-rate">Hourly rate (USD)</label>
                      <input id="sp-rate" className="input" type="number" min="0.01" step="0.01" value={spRate} onChange={(e) => setSpRate(e.target.value)} required />
                    </div>
                  </div>
                  <button className="btn btn-primary btn-small" type="submit" disabled={spBusy}>
                    {spBusy ? "Adding…" : "Add specialist"}
                  </button>
                </form>
              </div>
            </details>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Work orders</h2>
              <p>Client price minus specialist payout, in integer cents. Sample clients only.</p>
            </div>
            <span className="pill">{workOrders.length} orders</span>
          </div>
          <div className="table-wrap">
            {workOrders.length === 0 ? (
              <div className="empty">No work orders yet. Add one below.</div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Work order</th>
                    <th className="num">Units</th>
                    <th className="num">Price</th>
                    <th className="num">Payout</th>
                    <th className="num">Gross margin</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {workOrders.map((w) => (
                    <tr key={w.id}>
                      <td>
                        <div className="strong">{w.title}</div>
                        <div className="tiny muted">
                          {w.client} · {w.niche}
                        </div>
                        <div className="tiny muted">{w.specialistName ? `Assigned: ${w.specialistName}` : "Unassigned"}</div>
                      </td>
                      <td className="num">{w.units}</td>
                      <td className="num">{formatUsd(w.unitPriceCents, { compact: true })}</td>
                      <td className="num">{formatUsd(w.payoutRateCents, { compact: true })}</td>
                      <td className="num">
                        <div className="strong">{formatUsd(w.marginCents, { compact: true })}</div>
                        <div className="tiny muted">{formatPct(w.marginPct)} spread</div>
                      </td>
                      <td>
                        <span className={`pill ${statusPill(w.status)}`}>{w.status.replace("_", " ")}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <div className="panel-body" style={{ borderTop: "1px solid var(--line)" }}>
            <details className="disclosure">
              <summary>Create a work order</summary>
              <div className="disclosure-body">
                {woError ? (
                  <div className="message error" role="alert">
                    {woError}
                  </div>
                ) : null}
                {woMessage ? (
                  <div className="message success" role="status">
                    {woMessage}
                  </div>
                ) : null}
                <form onSubmit={addWorkOrder}>
                  <div className="field-row">
                    <div className="field">
                      <label htmlFor="wo-client">Client (sample name)</label>
                      <input id="wo-client" className="input" value={woClient} onChange={(e) => setWoClient(e.target.value)} maxLength={120} required placeholder="Sample neolab · tax team" />
                    </div>
                    <div className="field">
                      <label htmlFor="wo-niche">Niche</label>
                      <select id="wo-niche" className="select" value={woNiche} onChange={(e) => setWoNiche(e.target.value)}>
                        {niches.map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="wo-title">Title</label>
                    <input id="wo-title" className="input" value={woTitle} onChange={(e) => setWoTitle(e.target.value)} maxLength={160} required placeholder="GST notice benchmark — 20 hard cases" />
                  </div>
                  <div className="field-row-3">
                    <div className="field">
                      <label htmlFor="wo-units">Units</label>
                      <input id="wo-units" className="input" inputMode="numeric" value={woUnits} onChange={(e) => setWoUnits(e.target.value.replace(/[^0-9]/g, ""))} maxLength={6} required />
                    </div>
                    <div className="field">
                      <label htmlFor="wo-price">Price / unit (USD)</label>
                      <input id="wo-price" className="input" type="number" min="0.01" step="0.01" value={woPrice} onChange={(e) => setWoPrice(e.target.value)} required />
                    </div>
                    <div className="field">
                      <label htmlFor="wo-payout">Payout / unit (USD)</label>
                      <input id="wo-payout" className="input" type="number" min="0.01" step="0.01" value={woPayout} onChange={(e) => setWoPayout(e.target.value)} required />
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="wo-specialist">Assign specialist (optional)</label>
                    <select id="wo-specialist" className="select" value={woSpecialist} onChange={(e) => setWoSpecialist(e.target.value)}>
                      <option value="">Unassigned</option>
                      {specialists.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} · {s.niche} · {s.status}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button className="btn btn-primary btn-small" type="submit" disabled={woBusy}>
                    {woBusy ? "Creating…" : "Create work order"}
                  </button>
                </form>
              </div>
            </details>
          </div>
        </section>
      </div>

      <div className="console-grid" style={{ marginTop: 20 }}>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Score a calibration task</h2>
              <p>One graded answer updates the rolling average and release status.</p>
            </div>
          </div>
          <div className="panel-body">
            {assessmentError ? (
              <div className="message error" role="alert">
                {assessmentError}
              </div>
            ) : null}
            {assessmentMessage ? (
              <div className="message success" role="status">
                {assessmentMessage}
              </div>
            ) : null}
            <form onSubmit={submitAssessment}>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="as-specialist">Specialist</label>
                  <select id="as-specialist" className="select" value={assessmentSpecialist} onChange={(e) => setAssessmentSpecialist(e.target.value)} required>
                    <option value="">Choose…</option>
                    {specialists.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} · {s.tier.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="as-task">Task key</label>
                  <input id="as-task" className="input" value={taskKey} onChange={(e) => setTaskKey(e.target.value.toUpperCase())} maxLength={24} required placeholder="GST-ITC-03" />
                </div>
              </div>
              <div className="field">
                <label htmlFor="as-prompt">Task prompt</label>
                <textarea id="as-prompt" className="textarea textarea-plain" value={taskPrompt} onChange={(e) => setTaskPrompt(e.target.value)} maxLength={8000} required placeholder="What was the specialist asked to do?" />
              </div>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="as-gold">Gold answer</label>
                  <textarea id="as-gold" className="textarea textarea-plain" value={goldAnswer} onChange={(e) => setGoldAnswer(e.target.value)} maxLength={8000} required placeholder="Reviewed reference answer" />
                </div>
                <div className="field">
                  <label htmlFor="as-answer">Specialist answer</label>
                  <textarea id="as-answer" className="textarea textarea-plain" value={specialistAnswer} onChange={(e) => setSpecialistAnswer(e.target.value)} maxLength={8000} required placeholder="What the specialist submitted" />
                </div>
              </div>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="as-score">Score (0–100)</label>
                  <input id="as-score" className="input" type="number" min="0" max="100" step="0.1" value={score} onChange={(e) => setScore(e.target.value)} required />
                </div>
                <div className="field">
                  <label htmlFor="as-notes">Reviewer note</label>
                  <input id="as-notes" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} placeholder="What was missed or strong?" />
                </div>
              </div>
              <button className="btn btn-accent" type="submit" disabled={assessmentBusy || specialists.length === 0}>
                {assessmentBusy ? "Grading…" : "Save assessment →"}
              </button>
            </form>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Release rules</h2>
              <p>Status changes only after scored evidence, not after an interview.</p>
            </div>
          </div>
          <div className="panel-body">
            <ul className="line-list">
              <li>
                <span className="pill pill-blue">Screening</span>
                <div className="mt-8">Added to the bench. No client work.</div>
              </li>
              <li>
                <span className="pill pill-amber">Calibrating</span>
                <div className="mt-8">Fewer than three graded tasks. Visible to the operator, not released to clients.</div>
              </li>
              <li>
                <span className="pill pill-amber">Tier 2 · Supervised</span>
                <div className="mt-8">Three or more tasks and an average of at least 82%. Delivery needs sampled QA.</div>
              </li>
              <li>
                <span className="pill pill-green">Tier 1 · Mentor</span>
                <div className="mt-8">Three or more tasks and an average of at least 90%. Can own high-risk work and review peers.</div>
              </li>
              <li>
                <span className="pill pill-red">Paused</span>
                <div className="mt-8">Three or more tasks and an average below 70%. Retrain before more work.</div>
              </li>
            </ul>
            <div className="message warn mt-16 mb-0">
              <strong>Operating limit.</strong> A calibration score is evidence of quality on scored tasks only. It is not a
              background check. Verify identity, credentials and work authorization before any client assignment.
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
