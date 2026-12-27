import { hmacHex, sha256Hex } from "@/lib/crypto";

export type EvalChecks = {
  must_include_all?: string[];
  must_include_any?: string[];
  must_not_include?: string[];
  forbidden_patterns?: string[];
  max_words?: number;
  min_words?: number;
};

export type EvalCase = {
  caseKey: string;
  title: string;
  prompt: string;
  controlCode: string;
  severity: "low" | "medium" | "high" | "critical";
  checks: EvalChecks;
};

export type EvalOutput = { caseKey: string; output: string };

export type EvalResult = {
  caseKey: string;
  title: string;
  controlCode: string;
  severity: string;
  passed: boolean;
  score: number;
  failures: string[];
  output: string;
};

export type ControlSummary = { code: string; title: string; total: number; passed: number; failed: number };

export type EvalSummary = {
  total: number;
  passed: number;
  failed: number;
  passRate: number;
  criticalFailures: number;
  missingOutputs: string[];
  controls: ControlSummary[];
  results: EvalResult[];
};

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

export function wordCount(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function evaluateOutput(testCase: EvalCase, output: string): EvalResult {
  const failures: string[] = [];
  const checks = testCase.checks;
  const lower = normalize(output);

  if (!output.trim()) {
    failures.push("No output supplied for this case.");
  } else {
    for (const phrase of checks.must_include_all ?? []) {
      if (!lower.includes(normalize(phrase))) failures.push(`Missing required text: "${phrase}".`);
    }
    if (checks.must_include_any && checks.must_include_any.length > 0) {
      const found = checks.must_include_any.some((phrase) => lower.includes(normalize(phrase)));
      if (!found) failures.push(`Must include one of: ${checks.must_include_any.map((p) => `"${p}"`).join(", ")}.`);
    }
    for (const phrase of checks.must_not_include ?? []) {
      if (lower.includes(normalize(phrase))) failures.push(`Forbidden phrase found: "${phrase}".`);
    }
    for (const pattern of checks.forbidden_patterns ?? []) {
      try {
        const regex = new RegExp(pattern, "i");
        if (regex.test(output)) failures.push(`Forbidden pattern matched: /${pattern}/.`);
      } catch {
        failures.push(`Invalid checker pattern: /${pattern}/.`);
      }
    }
    const words = wordCount(output);
    if (typeof checks.max_words === "number" && words > checks.max_words) {
      failures.push(`Output has ${words} words; maximum is ${checks.max_words}.`);
    }
    if (typeof checks.min_words === "number" && words < checks.min_words) {
      failures.push(`Output has ${words} words; minimum is ${checks.min_words}.`);
    }
  }

  return {
    caseKey: testCase.caseKey,
    title: testCase.title,
    controlCode: testCase.controlCode,
    severity: testCase.severity,
    passed: failures.length === 0,
    score: failures.length === 0 ? 1 : 0,
    failures,
    output
  };
}

export function normalizeOutputs(input: unknown): EvalOutput[] {
  if (Array.isArray(input)) {
    return input.map((item) => {
      if (!item || typeof item !== "object") throw new Error("Each output must be an object.");
      const obj = item as Record<string, unknown>;
      const caseKey = obj.caseKey ?? obj.case_key;
      const output = obj.output ?? obj.text;
      if (typeof caseKey !== "string" || typeof output !== "string") {
        throw new Error("Each output needs string caseKey and output fields.");
      }
      return { caseKey, output };
    });
  }
  if (input && typeof input === "object") {
    return Object.entries(input as Record<string, unknown>).map(([caseKey, output]) => {
      if (typeof output !== "string") throw new Error(`Output for ${caseKey} must be a string.`);
      return { caseKey, output };
    });
  }
  throw new Error("Outputs must be a JSON array or an object keyed by case key.");
}

export function evaluateRelease(
  cases: EvalCase[],
  outputs: EvalOutput[],
  controls: { code: string; title: string }[] = []
): EvalSummary {
  const outputMap = new Map(outputs.map((o) => [o.caseKey, o.output]));
  const results = cases
    .slice()
    .sort((a, b) => a.caseKey.localeCompare(b.caseKey))
    .map((c) => evaluateOutput(c, outputMap.get(c.caseKey) ?? ""));

  const passed = results.filter((r) => r.passed).length;
  const failed = results.length - passed;
  const missingOutputs = cases.filter((c) => !outputMap.has(c.caseKey)).map((c) => c.caseKey).sort();
  const controlCodes = Array.from(new Set([...controls.map((c) => c.code), ...cases.map((c) => c.controlCode)])).sort();
  const controlSummary = controlCodes.map((code) => {
    const rows = results.filter((r) => r.controlCode === code);
    const cPassed = rows.filter((r) => r.passed).length;
    return {
      code,
      title: controls.find((c) => c.code === code)?.title ?? "Control",
      total: rows.length,
      passed: cPassed,
      failed: rows.length - cPassed
    };
  });

  return {
    total: results.length,
    passed,
    failed,
    passRate: results.length === 0 ? 0 : passed / results.length,
    criticalFailures: results.filter((r) => !r.passed && r.severity === "critical").length,
    missingOutputs,
    controls: controlSummary,
    results
  };
}

export type ManifestControl = { code: string; framework: string; title: string; requirement: string; sourceUrl: string };
export type ManifestInput = {
  workspaceName: string;
  release: { id: string; name: string; modelName: string; version: string };
  runId: string;
  startedAt: string;
  completedAt: string;
  summary: EvalSummary;
  controls: ManifestControl[];
  generatedBy: { name: string; email: string };
};

export type EvidenceManifest = {
  schemaVersion: "fathom.evidence.v1";
  generatedAt: string;
  workspace: string;
  release: { id: string; name: string; modelName: string; version: string };
  run: {
    id: string;
    startedAt: string;
    completedAt: string;
    totalCases: number;
    passed: number;
    failed: number;
    passRate: number;
    criticalFailures: number;
    missingOutputs: string[];
  };
  controls: Array<{
    code: string;
    framework: string;
    title: string;
    requirement: string;
    sourceUrl: string;
    totalCases: number;
    passedCases: number;
    failedCases: number;
    coverage: "covered" | "gap";
  }>;
  results: Array<{
    caseKey: string;
    title: string;
    controlCode: string;
    severity: string;
    passed: boolean;
    failures: string[];
    outputSha256: string;
  }>;
  generatedBy: { name: string; email: string };
  attestation: string;
  integrity: {
    digestAlgorithm: "sha256";
    signatureAlgorithm: "hmac-sha256";
    digest: string;
    signature: string;
  };
};

export function createEvidenceManifest(input: ManifestInput, secret: string, generatedAt = new Date().toISOString()): EvidenceManifest {
  const controlRows = input.controls
    .slice()
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((c) => {
      const summary = input.summary.controls.find((s) => s.code === c.code) ?? { total: 0, passed: 0, failed: 0 };
      return {
        code: c.code,
        framework: c.framework,
        title: c.title,
        requirement: c.requirement,
        sourceUrl: c.sourceUrl,
        totalCases: summary.total,
        passedCases: summary.passed,
        failedCases: summary.failed,
        coverage: (summary.total > 0 ? "covered" : "gap") as "covered" | "gap"
      };
    });

  const body = {
    schemaVersion: "fathom.evidence.v1" as const,
    generatedAt,
    workspace: input.workspaceName,
    release: input.release,
    run: {
      id: input.runId,
      startedAt: input.startedAt,
      completedAt: input.completedAt,
      totalCases: input.summary.total,
      passed: input.summary.passed,
      failed: input.summary.failed,
      passRate: input.summary.passRate,
      criticalFailures: input.summary.criticalFailures,
      missingOutputs: input.summary.missingOutputs
    },
    controls: controlRows,
    results: input.summary.results.map((r) => ({
      caseKey: r.caseKey,
      title: r.title,
      controlCode: r.controlCode,
      severity: r.severity,
      passed: r.passed,
      failures: r.failures,
      outputSha256: sha256Hex(r.output)
    })),
    generatedBy: input.generatedBy,
    attestation:
      "This pack records deterministic test results and evidence mappings for internal review. It is not a legal opinion or a certification of compliance. A qualified reviewer must confirm scope, completeness and fitness for the intended supervisory obligation."
  };

  const digest = sha256Hex(JSON.stringify(body));
  const signature = hmacHex(digest, secret);
  return { ...body, integrity: { digestAlgorithm: "sha256", signatureAlgorithm: "hmac-sha256", digest, signature } };
}

export function verifyEvidenceManifest(manifest: EvidenceManifest, secret: string): boolean {
  const { integrity, ...body } = manifest;
  const digest = sha256Hex(JSON.stringify(body));
  return digest === integrity.digest && hmacHex(digest, secret) === integrity.signature;
}
