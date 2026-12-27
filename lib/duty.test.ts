import { describe, expect, it } from "vitest";
import {
  buildBrokerPacket,
  entryStatusAfterReview,
  entryStatusAfterTriage,
  isValidHts,
  summarizeDutyLines,
  triageLine,
  type DutyLineInput
} from "@/lib/duty";

const valid: DutyLineInput = {
  htsCode: "6306.22.9030",
  description: "Four-person camping tent, synthetic nylon",
  country: "VN",
  quantity: 120,
  unitValueCents: 4200,
  lineValueCents: 504000,
  dutyProgram: "IEEPA",
  dutyCents: 75600,
  previouslyRefunded: false
};

describe("DutyDesk refund triage", () => {
  it("flags a clean IEEPA line for mandatory human review", () => {
    const r = triageLine(valid);
    expect(r.status).toBe("needs_review");
    expect(r.refundCandidate).toBe(true);
    expect(r.refundCents).toBe(75600);
    expect(r.confidence).toBe(0.97);
    expect(r.findings).toEqual([]);
  });

  it("escalates invalid HTS and value defects", () => {
    const r = triageLine({ ...valid, htsCode: "6306.22", lineValueCents: 500000 });
    expect(r.status).toBe("escalate");
    expect(r.refundCandidate).toBe(true);
    expect(r.findings.some((f) => f.code === "HTS-001")).toBe(true);
    expect(r.findings.some((f) => f.code === "VAL-001")).toBe(true);
    expect(r.confidence).toBeLessThan(0.6);
  });

  it("excludes already-refunded, non-IEEPA and zero-duty lines", () => {
    expect(triageLine({ ...valid, previouslyRefunded: true })).toMatchObject({ status: "not_eligible", refundCandidate: false, refundCents: 0 });
    expect(triageLine({ ...valid, dutyProgram: "MFN" })).toMatchObject({ status: "not_eligible", refundCandidate: false, refundCents: 0 });
    expect(triageLine({ ...valid, dutyCents: 0 })).toMatchObject({ status: "not_eligible", refundCandidate: false, refundCents: 0 });
  });

  it("rejects malformed HTS, country, quantity and unit value", () => {
    expect(isValidHts("6306.22.9030")).toBe(true);
    expect(isValidHts("6306.22.90300")).toBe(false);
    const r = triageLine({ ...valid, country: "VNM", quantity: 0, unitValueCents: 0 });
    expect(r.status).toBe("escalate");
    expect(r.findings.map((f) => f.code)).toEqual(expect.arrayContaining(["CTRY-001", "QTY-001", "VAL-002"]));
  });

  it("derives entry status from line outcomes", () => {
    expect(entryStatusAfterTriage([{ status: "needs_review" }, { status: "not_eligible" }])).toBe("triaged");
    expect(entryStatusAfterTriage([{ status: "needs_review" }, { status: "escalate" }])).toBe("exception");
    expect(entryStatusAfterReview([{ status: "needs_review" }, { status: "approved_for_packet" }])).toBe("exception");
    expect(entryStatusAfterReview([{ status: "approved_for_packet" }, { status: "rejected" }])).toBe("ready_for_packet");
    expect(entryStatusAfterReview([{ status: "rejected" }])).toBe("in_review");
  });

  it("builds a broker packet from approved lines only and keeps excluded lines visible", () => {
    const packet = buildBrokerPacket({
      entry: { entryNo: "SAMPLE-0001", importer: "Sample", broker: "Sample broker", port: "2704", entryDate: "2026-11-18", reviewer: "M. Rao" },
      lines: [
        { lineNo: 1, sku: "A", description: "Tent", htsCode: "6306.22.9030", country: "VN", quantity: 120, lineValueCents: 504000, dutyProgram: "IEEPA", dutyCents: 75600, status: "approved_for_packet", confidence: 0.97 },
        { lineNo: 2, sku: "B", description: "Stove", htsCode: "7321.11.1060", country: "CN", quantity: 80, lineValueCents: 204000, dutyProgram: "IEEPA", dutyCents: 30600, status: "escalate", confidence: 0.45 }
      ],
      generatedAt: "2026-12-27T00:00:00.000Z"
    });
    expect(packet.summary).toEqual({ approvedLineCount: 1, excludedLineCount: 1, approvedRefundCents: 75600 });
    expect(packet.approvedLines).toHaveLength(1);
    expect(packet.excludedLines[0]?.lineNo).toBe(2);
    expect(packet.disclaimer).toContain("licensed customs broker");
  });

  it("totals refunds while excluding rejections and non-candidates", () => {
    const summary = summarizeDutyLines([
      { status: "approved_for_packet", refundCandidate: true, refundCents: 1000 },
      { status: "needs_review", refundCandidate: true, refundCents: 2500 },
      { status: "rejected", refundCandidate: true, refundCents: 9999 },
      { status: "not_eligible", refundCandidate: false, refundCents: 0 }
    ]);
    expect(summary.totalRefundCents).toBe(3500);
    expect(summary.approvedCount).toBe(1);
    expect(summary.rejectedCount).toBe(1);
    expect(summary.needsReviewCount).toBe(1);
  });
});
