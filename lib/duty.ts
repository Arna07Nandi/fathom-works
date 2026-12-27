export type DutyLineInput = {
  htsCode: string;
  description: string;
  country: string;
  quantity: number;
  unitValueCents: number;
  lineValueCents: number;
  dutyProgram: string;
  dutyCents: number;
  previouslyRefunded: boolean;
};

export type TriageFinding = {
  code: string;
  severity: "error" | "warning" | "info";
  message: string;
};

export type TriageResult = {
  status: "not_eligible" | "needs_review" | "escalate";
  confidence: number;
  refundCandidate: boolean;
  refundCents: number;
  findings: TriageFinding[];
  nextAction: string;
};

const HTS_PATTERN = /^\d{4}\.\d{2}\.\d{4}$/;
const COUNTRY_PATTERN = /^[A-Z]{2}$/;
const PROGRAMS = new Set(["IEEPA", "SECTION_301", "MFN"]);

export function isValidHts(code: string): boolean {
  return HTS_PATTERN.test(code.trim());
}

export function triageLine(line: DutyLineInput): TriageResult {
  const findings: TriageFinding[] = [];
  let confidence = 0.97;

  const hts = line.htsCode.trim();
  const country = line.country.trim().toUpperCase();
  const description = line.description.trim();
  const program = line.dutyProgram.trim().toUpperCase();

  if (!isValidHts(hts)) {
    findings.push({ code: "HTS-001", severity: "error", message: "HTS code must use the 4.2.4 digit format for a classification review." });
    confidence -= 0.35;
  }
  if (description.length < 12) {
    findings.push({ code: "DESC-001", severity: "warning", message: "Description is too short to support a classification check." });
    confidence -= 0.12;
  }
  if (!COUNTRY_PATTERN.test(country)) {
    findings.push({ code: "CTRY-001", severity: "error", message: "Country of origin must be a two-letter ISO code." });
    confidence -= 0.25;
  }
  if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
    findings.push({ code: "QTY-001", severity: "error", message: "Quantity must be a positive whole number." });
    confidence -= 0.4;
  }
  if (!Number.isInteger(line.unitValueCents) || line.unitValueCents <= 0) {
    findings.push({ code: "VAL-002", severity: "error", message: "Unit value must be a positive whole number of cents." });
    confidence -= 0.3;
  }
  const expectedValue = line.quantity * line.unitValueCents;
  if (line.quantity > 0 && line.unitValueCents > 0 && expectedValue !== line.lineValueCents) {
    findings.push({ code: "VAL-001", severity: "error", message: "Line value does not equal quantity times unit value." });
    confidence -= 0.2;
  }
  if (!PROGRAMS.has(program)) {
    findings.push({ code: "PROG-001", severity: "error", message: `Unknown duty program "${line.dutyProgram}".` });
    confidence -= 0.2;
  }
  if (line.dutyCents <= 0) {
    findings.push({ code: "DUTY-001", severity: "error", message: "Duty amount must be positive to review a refund." });
    confidence -= 0.25;
  }
  if (line.lineValueCents > 0 && line.dutyCents > line.lineValueCents) {
    findings.push({ code: "DUTY-002", severity: "warning", message: "Duty exceeds entered line value and needs a manual check." });
    confidence -= 0.1;
  }
  if (line.previouslyRefunded) {
    findings.push({ code: "REF-001", severity: "info", message: "This line is already marked as refunded and is excluded from the recovery total." });
  }

  if (line.previouslyRefunded || program !== "IEEPA" || line.dutyCents <= 0) {
    return {
      status: "not_eligible",
      confidence: Math.max(0, Math.min(0.99, Math.round(confidence * 100) / 100)),
      refundCandidate: false,
      refundCents: 0,
      findings,
      nextAction: "Exclude from the refund packet. Keep the finding in the audit record."
    };
  }

  const hasError = findings.some((f) => f.severity === "error");
  const rounded = Math.max(0, Math.min(0.99, Math.round(confidence * 100) / 100));
  if (hasError) {
    return {
      status: "escalate",
      confidence: rounded,
      refundCandidate: true,
      refundCents: line.dutyCents,
      findings,
      nextAction: "Fix the data defect or route the line to a licensed broker reviewer before approval."
    };
  }
  return {
    status: "needs_review",
    confidence: rounded,
    refundCandidate: true,
    refundCents: line.dutyCents,
    findings,
    nextAction: "A reviewer must approve, reject or escalate this candidate. Four-eyes review is always required."
  };
}

export type DutyLineSummary = {
  totalRefundCents: number;
  candidateCount: number;
  needsReviewCount: number;
  escalateCount: number;
  approvedCount: number;
  rejectedCount: number;
  notEligibleCount: number;
};

export function summarizeDutyLines(lines: Array<{ status: string; refundCandidate: boolean; refundCents: number }>): DutyLineSummary {
  return {
    totalRefundCents: lines.reduce((sum, l) => sum + (l.refundCandidate && l.status !== "rejected" ? l.refundCents : 0), 0),
    candidateCount: lines.filter((l) => l.refundCandidate).length,
    needsReviewCount: lines.filter((l) => l.status === "needs_review").length,
    escalateCount: lines.filter((l) => l.status === "escalate" || l.status === "escalated").length,
    approvedCount: lines.filter((l) => l.status === "approved_for_packet").length,
    rejectedCount: lines.filter((l) => l.status === "rejected").length,
    notEligibleCount: lines.filter((l) => l.status === "not_eligible").length
  };
}

export function entryStatusAfterTriage(lines: Array<{ status: string }>): "triaged" | "exception" {
  return lines.some((l) => l.status === "escalate") ? "exception" : "triaged";
}

export function entryStatusAfterReview(lines: Array<{ status: string }>): "in_review" | "exception" | "ready_for_packet" {
  if (lines.some((l) => l.status === "needs_review" || l.status === "escalate" || l.status === "escalated")) return "exception";
  if (lines.some((l) => l.status === "approved_for_packet")) return "ready_for_packet";
  return "in_review";
}

export function buildBrokerPacket(input: {
  entry: { entryNo: string; importer: string; broker: string; port: string; entryDate: string; reviewer: string | null };
  lines: Array<{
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
  generatedAt?: string;
}) {
  const approved = input.lines.filter((l) => l.status === "approved_for_packet");
  const excluded = input.lines.filter((l) => l.status !== "approved_for_packet");
  return {
    packetType: "duty-refund-broker-review-packet",
    generatedAt: input.generatedAt ?? new Date().toISOString(),
    disclaimer:
      "Decision support only. This packet is not a filing and is not legal advice. A licensed customs broker must verify the entry, exclusion scope, liquidation status and all declarations before submission to CBP.",
    entry: input.entry,
    summary: {
      approvedLineCount: approved.length,
      excludedLineCount: excluded.length,
      approvedRefundCents: approved.reduce((sum, l) => sum + l.dutyCents, 0)
    },
    approvedLines: approved,
    excludedLines: excluded.map((l) => ({ lineNo: l.lineNo, sku: l.sku, status: l.status, reason: l.status === "rejected" ? "Rejected by reviewer" : "Not approved for this packet" }))
  };
}
