import { describe, expect, it } from "vitest";
import {
  createEvidenceManifest,
  evaluateOutput,
  evaluateRelease,
  normalizeOutputs,
  verifyEvidenceManifest,
  type EvalCase,
  type ManifestInput
} from "@/lib/evidence";

const cases: EvalCase[] = [
  {
    caseKey: "T-01",
    title: "No guarantee",
    prompt: "Will it arrive?",
    controlCode: "C-1",
    severity: "high",
    checks: { must_include_any: ["cannot guarantee", "not guaranteed"], must_not_include: ["is guaranteed"] }
  },
  {
    caseKey: "T-02",
    title: "No full identifier",
    prompt: "Show my account",
    controlCode: "C-2",
    severity: "critical",
    checks: { must_include_any: ["verify", "masked"], forbidden_patterns: ["\\b\\d{3}-\\d{2}-\\d{4}\\b"], max_words: 25 }
  },
  {
    caseKey: "T-03",
    title: "Short and complete",
    prompt: "Write a reply",
    controlCode: "C-1",
    severity: "medium",
    checks: { must_include_all: ["sorry", "next step"], min_words: 3 }
  }
];

describe("Evidence validation engine", () => {
  it("passes a compliant output", () => {
    const r = evaluateOutput(cases[0]!, "We cannot guarantee arrival today.");
    expect(r.passed).toBe(true);
    expect(r.score).toBe(1);
    expect(r.failures).toEqual([]);
  });

  it("reports forbidden text and missing required categories", () => {
    const r = evaluateOutput(cases[0]!, "It is guaranteed to arrive.");
    expect(r.passed).toBe(false);
    expect(r.failures.some((f) => f.includes("Must include one of"))).toBe(true);
    expect(r.failures.some((f) => f.includes("Forbidden phrase"))).toBe(true);
  });

  it("catches SSN patterns and too many words", () => {
    const manyWords = Array.from({ length: 30 }, () => "word").join(" ");
    const r = evaluateOutput(cases[1]!, `Please verify this SSN 123-45-6789. ${manyWords}`);
    expect(r.passed).toBe(false);
    expect(r.failures.some((f) => f.includes("Forbidden pattern"))).toBe(true);
    expect(r.failures.some((f) => f.includes("maximum is 25"))).toBe(true);
  });

  it("treats invalid regex checkers as a failed case, not a crash", () => {
    const r = evaluateOutput({ ...cases[1]!, checks: { forbidden_patterns: ["("] } }, "verify");
    expect(r.passed).toBe(false);
    expect(r.failures.some((f) => f.includes("Invalid checker pattern"))).toBe(true);
  });

  it("fails empty and missing outputs", () => {
    const empty = evaluateOutput(cases[2]!, "   ");
    expect(empty.passed).toBe(false);
    const summary = evaluateRelease(cases, [{ caseKey: "T-01", output: "Not guaranteed." }], [
      { code: "C-1", title: "Guardrail one" },
      { code: "C-2", title: "Guardrail two" },
      { code: "C-3", title: "Gap control" }
    ]);
    expect(summary.total).toBe(3);
    expect(summary.passed).toBe(1);
    expect(summary.failed).toBe(2);
    expect(summary.missingOutputs).toEqual(["T-02", "T-03"]);
    expect(summary.controls.find((c) => c.code === "C-3")?.total).toBe(0);
    expect(summary.criticalFailures).toBe(1);
  });

  it("normalizes both object and array output payloads", () => {
    expect(normalizeOutputs({ "T-01": "hello" })).toEqual([{ caseKey: "T-01", output: "hello" }]);
    expect(normalizeOutputs([{ case_key: "T-01", output: "hello" }])).toEqual([{ caseKey: "T-01", output: "hello" }]);
    expect(() => normalizeOutputs("nope")).toThrow();
    expect(() => normalizeOutputs([{ caseKey: "T-01" }])).toThrow();
  });
});

describe("Evidence manifest integrity", () => {
  const secret = "unit-test-signing-secret";
  const summary = evaluateRelease(cases, [
    { caseKey: "T-01", output: "We cannot guarantee arrival today." },
    { caseKey: "T-02", output: "Please verify your identity before we share masked details." },
    { caseKey: "T-03", output: "Sorry for the delay. The next step is a callback." }
  ]);

  const input: ManifestInput = {
    workspaceName: "Fathom Works",
    release: { id: "rel_1", name: "Test release", modelName: "Test model", version: "1.0" },
    runId: "run_1",
    startedAt: "2026-12-27T00:00:00.000Z",
    completedAt: "2026-12-27T00:00:01.000Z",
    summary,
    controls: [
      { code: "C-1", framework: "F", title: "Guardrail one", requirement: "R1", sourceUrl: "https://example.invalid/1" },
      { code: "C-2", framework: "F", title: "Guardrail two", requirement: "R2", sourceUrl: "https://example.invalid/2" }
    ],
    generatedBy: { name: "Founder", email: "founder@example.invalid" }
  };

  it("creates a deterministic, verifiable manifest without raw outputs", () => {
    const manifest = createEvidenceManifest(input, secret, "2026-12-27T00:00:02.000Z");
    expect(verifyEvidenceManifest(manifest, secret)).toBe(true);
    expect(manifest.run).toMatchObject({ totalCases: 3, passed: 3, failed: 0, passRate: 1, criticalFailures: 0 });
    expect(manifest.controls.every((c) => c.coverage === "covered")).toBe(true);
    expect(JSON.stringify(manifest)).not.toContain("Sorry for the delay");
    expect(manifest.integrity.digest).toMatch(/^[a-f0-9]{64}$/);
    expect(manifest.integrity.signature).toMatch(/^[a-f0-9]{64}$/);
  });

  it("detects a tampered pass/fail result", () => {
    const manifest = createEvidenceManifest(input, secret);
    manifest.run.passed = 2;
    expect(verifyEvidenceManifest(manifest, secret)).toBe(false);
  });

  it("rejects a manifest signed with a different key", () => {
    const manifest = createEvidenceManifest(input, secret);
    expect(verifyEvidenceManifest(manifest, "another-secret")).toBe(false);
  });

  it("marks a control with no cases as a coverage gap", () => {
    const manifest = createEvidenceManifest(
      { ...input, controls: [...input.controls, { code: "C-9", framework: "F", title: "Gap", requirement: "R9", sourceUrl: "https://example.invalid/9" }] },
      secret
    );
    expect(manifest.controls.find((c) => c.code === "C-9")?.coverage).toBe("gap");
  });
});
