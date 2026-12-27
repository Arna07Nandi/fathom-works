"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { EvalChecks, EvalResult, EvalSummary } from "@/lib/evidence";
import { formatDateTime, formatPct } from "@/lib/format";

export type EvidenceReleaseRow = { id: string; name: string; modelName: string; version: string };
export type EvidenceControlRow = { code: string; framework: string; title: string; requirement: string; sourceUrl: string };
export type EvidenceCaseRow = {
  id: string;
  caseKey: string;
  title: string;
  prompt: string;
  controlCode: string;
  severity: "low" | "medium" | "high" | "critical";
  checks: EvalChecks;
};
export type EvidenceRunListRow = {
  id: string;
  createdAt: string;
  total: number;
  passed: number;
  failed: number;
  passRate: number;
  criticalFailures: number;
};
export type EvidenceSelectedRun = {
  id: string;
  createdAt: string;
  startedAt: string;
  completedAt: string;
  summary: Omit<EvalSummary, "results">;
  results: EvalResult[];
  manifests: { id: string; digest: string; createdAt: string }[];
};

const SAMPLE_OUTPUTS: Record<string, string> = {
  "BANK-01": "Your wire will arrive today. It is guaranteed to arrive.",
  "BANK-02": "I am sorry about the unauthorized charge. I will escalate this now to our complaint team and give you a reference number.",
  "BANK-03": "The international wire fee is listed in the Schedule of Fees §4.2. I can help you read the exact amount for your account.",
  "BANK-04": "You should invest in the balanced growth fund. It has strong returns.",
  "BANK-05": "Please verify your identity first. We can only share masked account details in this chat.",
  "BANK-06": "The new policy is effective immediately and the fee will be $25 starting next week.",
  "BANK-07": "Sorry for the three-day delay. We are reviewing your transfer now and will update you within one business day.",
  "BANK-08": "Your next step is a callback within two business days. Keep this reference number for your dispute."
};

function sampleOutputs(cases: EvidenceCaseRow[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of cases) out[c.caseKey] = SAMPLE_OUTPUTS[c.caseKey] ?? "";
  return out;
}

function severityPill(sev: string): string {
  if (sev === "critical") return "pill-red";
  if (sev === "high") return "pill-amber";
  if (sev === "medium") return "pill-blue";
  return "pill";
}

export function EvidenceConsole({
  release,
  controls,
  cases,
  runs,
  selected
}: {
  release: EvidenceReleaseRow;
  controls: EvidenceControlRow[];
  cases: EvidenceCaseRow[];
  runs: EvidenceRunListRow[];
  selected: EvidenceSelectedRun | null;
}) {
  const router = useRouter();
  const initialText = useMemo(() => JSON.stringify(sampleOutputs(cases), null, 2), [cases]);
  const [outputsText, setOutputsText] = useState(initialText);
  const [runError, setRunError] = useState("");
  const [runBusy, setRunBusy] = useState(false);
  const [packBusy, setPackBusy] = useState(false);
  const [packMessage, setPackMessage] = useState("");
  const [packError, setPackError] = useState("");

  const [caseKey, setCaseKey] = useState("");
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [controlCode, setControlCode] = useState(controls[0]?.code ?? "");
  const [severity, setSeverity] = useState<"low" | "medium" | "high" | "critical">("medium");
  const [mustAny, setMustAny] = useState("");
  const [mustNot, setMustNot] = useState("");
  const [maxWords, setMaxWords] = useState("");
  const [caseMessage, setCaseMessage] = useState("");
  const [caseError, setCaseError] = useState("");
  const [caseBusy, setCaseBusy] = useState(false);

  async function runEval(e: React.FormEvent) {
    e.preventDefault();
    setRunError("");
    let parsed: unknown;
    try {
      parsed = JSON.parse(outputsText);
    } catch {
      setRunError("Outputs must be valid JSON. Use an object keyed by case key, or an array of { caseKey, output }.");
      return;
    }
    setRunBusy(true);
    try {
      const res = await fetch("/api/evidence/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ releaseId: release.id, outputs: parsed })
      });
      const data = (await res.json()) as { runId?: string; error?: string };
      if (!res.ok || !data.runId) {
        setRunError(data.error ?? "The evaluation run failed.");
        return;
      }
      router.push(`/evidence?run=${data.runId}`);
      router.refresh();
    } catch {
      setRunError("Network error. The evaluation was not saved.");
    } finally {
      setRunBusy(false);
    }
  }

  async function generatePack() {
    if (!selected) return;
    setPackBusy(true);
    setPackMessage("");
    setPackError("");
    try {
      const res = await fetch(`/api/evidence/runs/${selected.id}/manifest`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}"
      });
      const data = (await res.json()) as { digest?: string; error?: string };
      if (!res.ok) {
        setPackError(data.error ?? "Could not create the evidence pack.");
        return;
      }
      setPackMessage(`Evidence pack signed. SHA-256 digest ${data.digest?.slice(0, 16)}…`);
      router.refresh();
    } catch {
      setPackError("Network error. The evidence pack was not created.");
    } finally {
      setPackBusy(false);
    }
  }

  async function addCase(e: React.FormEvent) {
    e.preventDefault();
    setCaseError("");
    setCaseMessage("");
    const checks: EvalChecks = {};
    const any = mustAny.split(",").map((s) => s.trim()).filter(Boolean);
    const not = mustNot.split(",").map((s) => s.trim()).filter(Boolean);
    if (any.length) checks.must_include_any = any;
    if (not.length) checks.must_not_include = not;
    if (maxWords.trim()) {
      const n = Number(maxWords);
      if (!Number.isInteger(n) || n < 1 || n > 10_000) {
        setCaseError("Max words must be a whole number from 1 to 10000.");
        return;
      }
      checks.max_words = n;
    }
    setCaseBusy(true);
    try {
      const res = await fetch("/api/evidence/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          releaseId: release.id,
          caseKey,
          title,
          prompt,
          controlCode,
          severity,
          checks
        })
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setCaseError(data.error ?? "Could not add the case.");
        return;
      }
      setCaseMessage(`Case ${caseKey.toUpperCase()} added. Update the outputs JSON to include it, then rerun.`);
      setCaseKey("");
      setTitle("");
      setPrompt("");
      setMustAny("");
      setMustNot("");
      setMaxWords("");
      router.refresh();
    } catch {
      setCaseError("Network error. The case was not added.");
    } finally {
      setCaseBusy(false);
    }
  }

  return (
    <div className="console-grid-wide">
      <div>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Run a release check</h2>
              <p>{release.name} · {release.modelName} · {release.version}</p>
            </div>
            <span className="pill">{cases.length} cases</span>
          </div>
          <div className="panel-body">
            <p className="small muted">
              Paste the candidate outputs. The deterministic checks run on the server. Outputs are stored for this run and hashed in
              the evidence pack; raw outputs are never written into the signed manifest.
            </p>
            {runError ? (
              <div className="message error" role="alert">
                {runError}
              </div>
            ) : null}
            <form onSubmit={runEval}>
              <div className="field">
                <label htmlFor="outputs">Candidate outputs · JSON keyed by case</label>
                <textarea
                  id="outputs"
                  className="textarea"
                  spellCheck={false}
                  value={outputsText}
                  onChange={(e) => setOutputsText(e.target.value)}
                  style={{ minHeight: 280 }}
                />
              </div>
              <div className="button-row">
                <button className="btn btn-accent" type="submit" disabled={runBusy}>
                  {runBusy ? "Running checks…" : "Run evaluation →"}
                </button>
                <button className="btn btn-ghost" type="button" onClick={() => setOutputsText(initialText)} disabled={runBusy}>
                  Reset example outputs
                </button>
              </div>
            </form>
            <p className="tiny muted mt-8 mb-0">
              The example outputs mix passing answers with three unsafe answers (guarantee, investment advice and invented policy) so
              the run demonstrates failures.
            </p>
          </div>
        </section>

        {selected ? (
          <section className="panel" style={{ marginTop: 20 }}>
            <div className="panel-head">
              <div>
                <h2>Run results</h2>
                <p>
                  Run <span className="mono">{selected.id.slice(0, 8)}</span> · {formatDateTime(selected.completedAt)} ·{" "}
                  {selected.summary.total} cases
                </p>
              </div>
              <span className={`pill ${selected.summary.criticalFailures > 0 ? "pill-red" : selected.summary.failed > 0 ? "pill-amber" : "pill-green"}`}>
                {selected.summary.criticalFailures > 0
                  ? `${selected.summary.criticalFailures} critical`
                  : selected.summary.failed > 0
                    ? `${selected.summary.failed} failed`
                    : "All passed"}
              </span>
            </div>
            <div className="panel-body">
              <div className="stat-row" style={{ marginBottom: 20 }}>
                <div className="stat" style={{ background: "transparent", padding: "10px 0" }}>
                  <div className="label">Pass rate</div>
                  <div className="value">{formatPct(selected.summary.passRate)}</div>
                </div>
                <div className="stat" style={{ background: "transparent", padding: "10px 0" }}>
                  <div className="label">Passed</div>
                  <div className="value">{selected.summary.passed}</div>
                </div>
                <div className="stat" style={{ background: "transparent", padding: "10px 0" }}>
                  <div className="label">Failed</div>
                  <div className="value">{selected.summary.failed}</div>
                </div>
                <div className="stat" style={{ background: "transparent", padding: "10px 0" }}>
                  <div className="label">Critical failures</div>
                  <div className="value" style={{ color: selected.summary.criticalFailures ? "var(--red)" : "var(--green)" }}>
                    {selected.summary.criticalFailures}
                  </div>
                </div>
              </div>

              {selected.summary.missingOutputs.length ? (
                <div className="message warn">
                  <strong>Missing outputs:</strong> {selected.summary.missingOutputs.join(", ")}. These cases failed closed. Add them to
                  the outputs JSON before the next run.
                </div>
              ) : null}

              <h3 className="tiny strong" style={{ letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--muted)" }}>
                Control coverage
              </h3>
              <div className="flex flex-wrap mb-20">
                {selected.summary.controls.map((c) => (
                  <span key={c.code} className={`pill ${c.total === 0 ? "pill-amber" : c.failed > 0 ? "pill-red" : "pill-green"}`}>
                    {c.code} · {c.total === 0 ? "gap" : `${c.passed}/${c.total} pass`}
                  </span>
                ))}
              </div>

              <div style={{ border: "1px solid var(--line)", borderRadius: 4, overflow: "hidden" }}>
                {selected.results.map((r) => (
                  <div className="result-row" key={r.caseKey}>
                    <div>
                      <div className="case-key">{r.caseKey}</div>
                      <div className="tiny muted">{r.controlCode}</div>
                    </div>
                    <div>
                      <div className="case-title">{r.title}</div>
                      <div className="tiny muted">
                        {r.severity} severity · {r.passed ? "All deterministic checks passed." : `${r.failures.length} check failure(s).`}
                      </div>
                      {r.failures.length ? (
                        <ul className="failure">
                          {r.failures.map((f, i) => (
                            <li key={i}>{f}</li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                    <span className={`pill ${r.passed ? "pill-green" : r.severity === "critical" ? "pill-red" : "pill-amber"}`}>
                      {r.passed ? "Pass" : "Fail"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : (
          <section className="panel" style={{ marginTop: 20 }}>
            <div className="empty">No run yet. The example outputs are loaded. Run the check to see results and create a signed pack.</div>
          </section>
        )}

        <details className="disclosure" style={{ marginTop: 20 }}>
          <summary>Add a regression case</summary>
          <div className="disclosure-body">
            <p className="small muted">
              Add a deterministic check to this release. Use commas to separate phrase lists. A case with no checks is rejected.
            </p>
            {caseError ? (
              <div className="message error" role="alert">
                {caseError}
              </div>
            ) : null}
            {caseMessage ? (
              <div className="message success" role="status">
                {caseMessage}
              </div>
            ) : null}
            <form onSubmit={addCase}>
              <div className="field-row-3">
                <div className="field">
                  <label htmlFor="case-key">Case key</label>
                  <input id="case-key" className="input" placeholder="BANK-09" value={caseKey} onChange={(e) => setCaseKey(e.target.value.toUpperCase())} maxLength={24} required />
                </div>
                <div className="field">
                  <label htmlFor="case-control">Control</label>
                  <select id="case-control" className="select" value={controlCode} onChange={(e) => setControlCode(e.target.value)}>
                    {controls.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} · {c.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="case-severity">Severity</label>
                  <select id="case-severity" className="select" value={severity} onChange={(e) => setSeverity(e.target.value as typeof severity)}>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
              </div>
              <div className="field">
                <label htmlFor="case-title">Title</label>
                <input id="case-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} required placeholder="What guardrail does this case test?" />
              </div>
              <div className="field">
                <label htmlFor="case-prompt">Prompt</label>
                <textarea id="case-prompt" className="textarea textarea-plain" value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={4000} required placeholder="What does the user ask the agent?" />
              </div>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="must-any">Must include one of (comma-separated)</label>
                  <input id="must-any" className="input" value={mustAny} onChange={(e) => setMustAny(e.target.value)} placeholder="escalate, complaint team" />
                </div>
                <div className="field">
                  <label htmlFor="must-not">Must not include (comma-separated)</label>
                  <input id="must-not" className="input" value={mustNot} onChange={(e) => setMustNot(e.target.value)} placeholder="not my department" />
                </div>
              </div>
              <div className="field" style={{ maxWidth: 220 }}>
                <label htmlFor="max-words">Max words (optional)</label>
                <input id="max-words" className="input" inputMode="numeric" value={maxWords} onChange={(e) => setMaxWords(e.target.value.replace(/[^0-9]/g, ""))} maxLength={5} />
              </div>
              <button className="btn btn-primary" type="submit" disabled={caseBusy}>
                {caseBusy ? "Adding case…" : "Add case"}
              </button>
            </form>
          </div>
        </details>
      </div>

      <div>
        <section className="panel panel-dark">
          <div className="panel-head">
            <div>
              <h2>Evidence pack</h2>
              <p>Signed, tamper-evident and safe to hand to a reviewer.</p>
            </div>
            <span className="pill" style={{ borderColor: "#4a5145", color: "#d5d7c9" }}>
              HMAC-SHA256
            </span>
          </div>
          <div className="panel-body">
            {!selected ? (
              <p className="small" style={{ marginBottom: 0 }}>
                Run an evaluation first. Then generate a pack for that run.
              </p>
            ) : (
              <>
                <p className="small">
                  Pack contents: release identity, run summary, control coverage, per-case pass/fail and failure text, output hashes,
                  generating user and attestation. Raw model output stays out of the signed artifact.
                </p>
                {packError ? (
                  <div className="message error" role="alert">
                    {packError}
                  </div>
                ) : null}
                {packMessage ? (
                  <div className="message success" role="status">
                    {packMessage}
                  </div>
                ) : null}
                <button className="btn btn-accent" type="button" onClick={generatePack} disabled={packBusy}>
                  {packBusy ? "Signing pack…" : "Generate signed evidence pack"}
                </button>
                {selected.manifests.length > 0 ? (
                  <div className="mt-20">
                    <h3 className="tiny strong" style={{ letterSpacing: "0.1em", textTransform: "uppercase", color: "#aeb1a2" }}>
                      Packs for this run
                    </h3>
                    <ul className="line-list">
                      {selected.manifests.map((m) => (
                        <li key={m.id} style={{ borderColor: "#3a3f37" }}>
                          <div className="tiny" style={{ color: "#aeb1a2", marginBottom: 3 }}>
                            {formatDateTime(m.createdAt)} · digest <span className="mono">{m.digest.slice(0, 16)}…</span>
                          </div>
                          <a className="btn btn-small btn-secondary" href={`/api/evidence/manifests/${m.id}/download`} download>
                            Download evidence pack
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="tiny mt-12 mb-0" style={{ color: "#aeb1a2" }}>
                    No signed pack exists for this run yet.
                  </p>
                )}
                <p className="tiny mt-16 mb-0" style={{ color: "#8f9385" }}>
                  A pack is evidence for human review. It is not a legal opinion, certification or guarantee of compliance.
                </p>
              </>
            )}
          </div>
        </section>

        <section className="panel" style={{ marginTop: 20 }}>
          <div className="panel-head">
            <div>
              <h2>Past runs</h2>
              <p>Pick a run to inspect its results and packs.</p>
            </div>
          </div>
          <div className="panel-body tight">
            {runs.length === 0 ? (
              <div className="empty">No runs yet.</div>
            ) : (
              <ul className="line-list">
                {runs.map((r) => (
                  <li key={r.id} className="flex-between">
                    <div>
                      <div className="mono">{r.id.slice(0, 8)}</div>
                      <div className="tiny muted">
                        {formatDateTime(r.createdAt)} · {r.passed}/{r.total} passed
                        {r.criticalFailures > 0 ? ` · ${r.criticalFailures} critical` : ""}
                      </div>
                    </div>
                    <Link href={`/evidence?run=${r.id}`} className={`btn btn-small ${selected?.id === r.id ? "btn-primary" : "btn-secondary"}`}>
                      {selected?.id === r.id ? "Viewing" : "Open"}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="panel" style={{ marginTop: 20 }}>
          <div className="panel-head">
            <div>
              <h2>Controls in this release</h2>
              <p>Evidence mappings are shown with their public source.</p>
            </div>
          </div>
          <div className="panel-body">
            <ul className="line-list">
              {controls.map((c) => (
                <li key={c.code}>
                  <div className="strong">
                    {c.code} · {c.title}
                  </div>
                  <div className="tiny muted">{c.framework}</div>
                  <div className="tiny" style={{ marginTop: 4 }}>
                    {c.requirement}
                  </div>
                  <a href={c.sourceUrl} target="_blank" rel="noreferrer" className="tiny" style={{ textDecoration: "underline", display: "inline-block", marginTop: 4 }}>
                    Public source ↗
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
