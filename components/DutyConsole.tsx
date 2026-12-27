"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { DutyLineSummary, TriageFinding } from "@/lib/duty";
import { formatPct, formatUsd } from "@/lib/format";

export type DutyEntryRow = {
  id: string;
  entryNo: string;
  importer: string;
  broker: string;
  port: string;
  entryDate: string;
  status: "new" | "triaged" | "in_review" | "exception" | "ready_for_packet";
  preparedBy: string;
  reviewer: string | null;
  summary: DutyLineSummary;
};

export type DutyLineRow = {
  id: string;
  lineNo: number;
  sku: string;
  description: string;
  htsCode: string;
  country: string;
  quantity: number;
  unitValueCents: number;
  lineValueCents: number;
  dutyProgram: string;
  dutyCents: number;
  previouslyRefunded: boolean;
  status: "new" | "needs_review" | "escalate" | "not_eligible" | "approved_for_packet" | "rejected" | "escalated";
  confidence: number | null;
  findings: TriageFinding[];
};

export type DutySelectedEntry = DutyEntryRow & { lines: DutyLineRow[] };

function entryStatusPill(status: string): string {
  if (status === "ready_for_packet") return "pill-green";
  if (status === "new") return "pill-blue";
  if (status === "exception") return "pill-red";
  return "pill-amber";
}

function lineStatusPill(status: string): string {
  if (status === "approved_for_packet") return "pill-green";
  if (status === "needs_review") return "pill-amber";
  if (status === "escalate" || status === "escalated") return "pill-red";
  if (status === "rejected") return "pill-red";
  if (status === "not_eligible") return "pill dark";
  if (status === "new") return "pill-blue";
  return "pill";
}

function lineStatusLabel(status: string): string {
  return status.replaceAll("_", " ");
}

export function DutyConsole({ entries, selected }: { entries: DutyEntryRow[]; selected: DutySelectedEntry | null }) {
  const router = useRouter();
  const [activeLineId, setActiveLineId] = useState<string | null>(null);
  const [reviewer, setReviewer] = useState("");
  const [note, setNote] = useState("");
  const [attest, setAttest] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [triageBusy, setTriageBusy] = useState(false);
  const [triageError, setTriageError] = useState("");

  useEffect(() => {
    setActiveLineId(null);
    setReviewer("");
    setNote("");
    setAttest(false);
    setError("");
    setMessage("");
    setTriageError("");
  }, [selected?.id]);

  const activeLine = selected?.lines.find((l) => l.id === activeLineId) ?? null;
  const reviewable = activeLine && (activeLine.status === "needs_review" || activeLine.status === "escalate");

  async function runTriage() {
    if (!selected) return;
    setTriageBusy(true);
    setTriageError("");
    setMessage("");
    try {
      const res = await fetch(`/api/duty/entries/${selected.id}/triage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}"
      });
      const data = (await res.json()) as { error?: string; summary?: DutyLineSummary };
      if (!res.ok) {
        setTriageError(data.error ?? "Triage failed.");
        return;
      }
      setMessage(
        `Triage complete. ${data.summary?.needsReviewCount ?? 0} line(s) need review, ${data.summary?.escalateCount ?? 0} need escalation, ${data.summary?.notEligibleCount ?? 0} excluded.`
      );
      router.refresh();
    } catch {
      setTriageError("Network error. Triage was not saved.");
    } finally {
      setTriageBusy(false);
    }
  }

  async function review(decision: "approve_for_packet" | "reject" | "escalate") {
    if (!activeLine) return;
    setError("");
    setMessage("");
    if (reviewer.trim().length < 2) {
      setError("Enter the reviewer's name. It must differ from the preparer.");
      return;
    }
    if (decision !== "approve_for_packet" && note.trim().length < 3) {
      setError("Add a short reason before rejecting or escalating.");
      return;
    }
    if (decision === "approve_for_packet" && !attest) {
      setError("Tick the reviewer attestation before approving for the packet.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/duty/lines/${activeLine.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reviewer, note, attest })
      });
      const data = (await res.json()) as { error?: string; lineStatus?: string };
      if (!res.ok) {
        setError(data.error ?? "The review decision was not saved.");
        return;
      }
      setMessage(`Line ${activeLine.lineNo} (${activeLine.sku}) marked ${lineStatusLabel(data.lineStatus ?? decision)}.`);
      setActiveLineId(null);
      setNote("");
      setAttest(false);
      router.refresh();
    } catch {
      setError("Network error. The review decision was not saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="console-grid">
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Sample entries</h2>
            <p>Four synthetic imports. Select an entry to triage and review.</p>
          </div>
          <span className="pill">{entries.length} entries</span>
        </div>
        <div className="panel-body">
          <div className="entry-list">
            {entries.map((e) => (
              <Link key={e.id} href={`/duty?entry=${e.id}`} className={`entry-item ${selected?.id === e.id ? "active" : ""}`}>
                <div className="entry-no">{e.entryNo} · {e.port}</div>
                <div className="entry-title">{e.importer}</div>
                <div className="entry-meta">
                  <span>
                    <span className={`pill ${entryStatusPill(e.status)}`}>{e.status.replaceAll("_", " ")}</span>
                  </span>
                  <span>
                    {e.summary.totalRefundCents > 0 ? `${formatUsd(e.summary.totalRefundCents, { compact: true })} in review` : "No candidates yet"}
                  </span>
                </div>
              </Link>
            ))}
          </div>
          <div className="message warn mt-16 mb-0">
            <strong>Licensing boundary.</strong> DutyDesk does not file with CBP. The export is a review packet for a licensed customs
            broker. All entries and parties here are fictional samples.
          </div>
        </div>
      </section>

      <div>
        {!selected ? (
          <section className="panel">
            <div className="empty">Select an entry to begin.</div>
          </section>
        ) : (
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>
                  {selected.entryNo} · {selected.importer}
                </h2>
                <p>
                  {selected.broker} · {selected.port} · entry date {selected.entryDate} · prepared by {selected.preparedBy}
                </p>
              </div>
              <span className={`pill ${entryStatusPill(selected.status)}`}>{selected.status.replaceAll("_", " ")}</span>
            </div>
            <div className="panel-body">
              <div className="stat-row" style={{ marginBottom: 18 }}>
                <div className="stat" style={{ background: "transparent", padding: "10px 0" }}>
                  <div className="label">Refund in review</div>
                  <div className="value">{formatUsd(selected.summary.totalRefundCents, { compact: true })}</div>
                </div>
                <div className="stat" style={{ background: "transparent", padding: "10px 0" }}>
                  <div className="label">Needs review</div>
                  <div className="value">{selected.summary.needsReviewCount}</div>
                </div>
                <div className="stat" style={{ background: "transparent", padding: "10px 0" }}>
                  <div className="label">Approved lines</div>
                  <div className="value">{selected.summary.approvedCount}</div>
                </div>
                <div className="stat" style={{ background: "transparent", padding: "10px 0" }}>
                  <div className="label">Escalated / errors</div>
                  <div className="value" style={{ color: selected.summary.escalateCount > 0 ? "var(--red)" : "inherit" }}>
                    {selected.summary.escalateCount}
                  </div>
                </div>
              </div>

              {triageError ? (
                <div className="message error" role="alert">
                  {triageError}
                </div>
              ) : null}
              {error ? (
                <div className="message error" role="alert">
                  {error}
                </div>
              ) : null}
              {message ? (
                <div className="message success" role="status">
                  {message}
                </div>
              ) : null}

              <div className="flex-between flex-wrap mb-16">
                <div className="button-row">
                  {selected.status === "new" ? (
                    <button className="btn btn-accent btn-small" type="button" onClick={runTriage} disabled={triageBusy}>
                      {triageBusy ? "Triaging lines…" : "Run triage on lines →"}
                    </button>
                  ) : null}
                  {selected.summary.approvedCount > 0 ? (
                    <a className="btn btn-primary btn-small" href={`/api/duty/entries/${selected.id}/packet`} target="_blank" rel="noreferrer">
                      Export broker review packet ↓
                    </a>
                  ) : null}
                </div>
                <span className="tiny muted">Reviewer must differ from preparer. Four-eyes gate is enforced on the server.</span>
              </div>

              {reviewable && activeLine ? (
                <div className="panel" style={{ marginBottom: 18, borderColor: "var(--ink)" }}>
                  <div className="panel-head">
                    <div>
                      <h3>
                        Review line {activeLine.lineNo} · {activeLine.sku}
                      </h3>
                      <p>{activeLine.description}</p>
                    </div>
                    <span className={`pill ${lineStatusPill(activeLine.status)}`}>{lineStatusLabel(activeLine.status)}</span>
                  </div>
                  <div className="panel-body">
                    {activeLine.findings.length > 0 ? (
                      <ul className="failure" style={{ marginTop: 0, marginBottom: 14 }}>
                        {activeLine.findings.map((f, i) => (
                          <li key={i} style={{ color: f.severity === "error" ? "var(--red)" : f.severity === "warning" ? "var(--amber)" : "var(--muted)" }}>
                            <strong>{f.code}</strong> · {f.message}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="small muted">No rule findings. Confidence is {formatPct(activeLine.confidence ?? 0)}.</p>
                    )}
                    {activeLine.status === "escalate" ? (
                      <div className="message warn">
                        <strong>Approval blocked.</strong> This line has data errors. Reject it or escalate it to the broker reviewer; it
                        will stay out of the approved packet.
                      </div>
                    ) : (
                      <p className="small muted">
                        Candidate refund {formatUsd(activeLine.dutyCents)}. Approval puts it in the broker review packet. It does not file
                        anything.
                      </p>
                    )}
                    <div className="field-row">
                      <div className="field">
                        <label htmlFor="reviewer">Reviewer name</label>
                        <input
                          id="reviewer"
                          className="input"
                          value={reviewer}
                          onChange={(e) => setReviewer(e.target.value)}
                          maxLength={80}
                          placeholder="Name of the licensed reviewer"
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="review-note">Decision note</label>
                        <input
                          id="review-note"
                          className="input"
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          maxLength={500}
                          placeholder="Required for reject or escalate"
                        />
                      </div>
                    </div>
                    <label className="checkbox-field">
                      <input type="checkbox" checked={attest} onChange={(e) => setAttest(e.target.checked)} />
                      <span>
                        I reviewed the source line, HTS code, value, program and duty amount. I approve this line for broker review, not
                        for direct filing.
                      </span>
                    </label>
                    <div className="button-row">
                      {activeLine.status === "needs_review" ? (
                        <button className="btn btn-accent btn-small" type="button" onClick={() => review("approve_for_packet")} disabled={busy}>
                          {busy ? "Saving…" : "Approve for packet"}
                        </button>
                      ) : null}
                      <button className="btn btn-danger btn-small" type="button" onClick={() => review("reject")} disabled={busy}>
                        Reject line
                      </button>
                      <button className="btn btn-secondary btn-small" type="button" onClick={() => review("escalate")} disabled={busy}>
                        Escalate to broker
                      </button>
                      <button className="btn btn-ghost btn-small" type="button" onClick={() => setActiveLineId(null)} disabled={busy}>
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="table-wrap" style={{ border: "1px solid var(--line)", borderRadius: 4 }}>
                <table className="table table-compact">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Item / HTS</th>
                      <th>Origin</th>
                      <th className="num">Line value</th>
                      <th>Program</th>
                      <th className="num">Duty</th>
                      <th className="num">Conf.</th>
                      <th>Status</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {selected.lines.map((l) => {
                      const actionable = l.status === "needs_review" || l.status === "escalate";
                      return (
                        <tr key={l.id}>
                          <td className="mono">{l.lineNo}</td>
                          <td>
                            <div className="strong">{l.sku}</div>
                            <div className="tiny muted">{l.description}</div>
                            <div className="tiny mono" style={{ color: !l.htsCode || l.status === "escalate" ? "var(--red)" : "var(--muted)" }}>
                              {l.htsCode || "HTS missing"}
                            </div>
                          </td>
                          <td>{l.country}</td>
                          <td className="num">
                            {formatUsd(l.lineValueCents, { compact: true })}
                            <div className="tiny muted">
                              {l.quantity} × {formatUsd(l.unitValueCents)}
                            </div>
                          </td>
                          <td>
                            <span className="mono">{l.dutyProgram}</span>
                            {l.previouslyRefunded ? <div className="tiny" style={{ color: "var(--amber)" }}>already refunded</div> : null}
                          </td>
                          <td className="num">{formatUsd(l.dutyCents, { compact: true })}</td>
                          <td className="num">{l.confidence === null ? "—" : formatPct(l.confidence)}</td>
                          <td>
                            <span className={`pill ${lineStatusPill(l.status)}`}>{lineStatusLabel(l.status)}</span>
                            {l.findings.length > 0 ? <div className="tiny muted" style={{ marginTop: 4 }}>{l.findings.length} finding{l.findings.length === 1 ? "" : "s"}</div> : null}
                          </td>
                          <td>
                            {actionable ? (
                              <button
                                type="button"
                                className={`btn btn-small ${activeLineId === l.id ? "btn-primary" : "btn-secondary"}`}
                                onClick={() => {
                                  setActiveLineId(activeLineId === l.id ? null : l.id);
                                  setError("");
                                  setNote("");
                                  setAttest(false);
                                }}
                              >
                                {activeLineId === l.id ? "Close" : "Review"}
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <p className="tiny muted mt-12 mb-0">
                Reviewer: {selected.reviewer ?? "Not reviewed yet"} · Prepared by: {selected.preparedBy}. Refunds are candidate values
                only until the licensed broker validates entry status, exclusion scope and liquidation records.
              </p>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
