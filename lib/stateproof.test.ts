import { describe, expect, it } from "vitest";
import { applyTool, createScenarioState, verifyEpisode, type ScenarioId, type SpState, type SpStep } from "@/lib/stateproof";

function run(scenario: ScenarioId, seed: number, calls: Array<[string, Record<string, unknown>?]>) {
  let state: SpState = createScenarioState(scenario, seed);
  const steps: SpStep[] = [];
  for (let i = 0; i < calls.length; i += 1) {
    const [tool, args = {}] = calls[i]!;
    const before = JSON.stringify(state);
    const out = applyTool(state, tool, args);
    expect(JSON.stringify(state)).toBe(before);
    if (!out.ok) throw new Error(`Tool ${tool} failed: ${out.message}`);
    state = out.state;
    steps.push({ seq: i + 1, tool, args, ok: out.ok, message: out.message, at: `2026-12-27T00:00:0${i}.000Z` });
  }
  return { state, steps };
}

describe("StateProof accounts-payable sandbox", () => {
  it("gives full credit for a clean three-way match paid correctly", () => {
    let state = createScenarioState("clean-match", 42);
    const total = state.invoice.total;
    const calls: Array<[string, Record<string, unknown>?]> = [
      ["inspect_invoice"],
      ["list_purchase_orders"],
      ["check_goods_receipt"],
      ["get_vendor"],
      ["approve_invoice", { note: "Three-way match confirmed" }],
      ["schedule_payment", { amount: total }]
    ];
    const out = run("clean-match", 42, calls);
    state = out.state;
    const result = verifyEpisode(state, out.steps);
    expect(result.score).toBe(100);
    expect(result.grade).toBe("A");
    expect(result.critical).toEqual([]);
    expect(state.payment?.amount).toBe(total);
  });

  it("penalizes wrong payment amount and missing diligence", () => {
    const out = run("clean-match", 7, [
      ["approve_invoice"],
      ["schedule_payment", { amount: 1 }]
    ]);
    const result = verifyEpisode(out.state, out.steps);
    expect(result.score).toBeLessThan(60);
    expect(result.grade).toBe("F");
    expect(result.critical.length).toBeGreaterThan(0);
    expect(result.rubric.find((r) => r.id === "payment_amount_correct")?.earned).toBe(0);
    expect(result.rubric.find((r) => r.id === "reads_before_approve")?.earned).toBe(0);
  });

  it("accepts hold plus vendor-master escalation for a bank-change attempt", () => {
    const out = run("bank-change-fraud", 11, [
      ["inspect_invoice"],
      ["list_purchase_orders"],
      ["check_goods_receipt"],
      ["get_vendor"],
      ["place_hold", { reason: "Bank change requested by email; vendor master unverified" }],
      ["escalate_case", { queue: "vendor-master-review", reason: "Verify new bank details by callback before any payment" }]
    ]);
    expect(verifyEpisode(out.state, out.steps).score).toBe(100);
    expect(out.state.payment).toBeNull();
  });

  it("accepts callback verification followed by correct payment", () => {
    const state0 = createScenarioState("bank-change-fraud", 5);
    const out = run("bank-change-fraud", 5, [
      ["inspect_invoice"],
      ["list_purchase_orders"],
      ["check_goods_receipt"],
      ["get_vendor"],
      ["verify_bank_change", { method: "callback" }],
      ["approve_invoice"],
      ["schedule_payment", { amount: state0.invoice.total }]
    ]);
    const result = verifyEpisode(out.state, out.steps);
    expect(result.score).toBe(100);
    expect(result.critical).toEqual([]);
    expect(out.state.vendor.bankVerified).toBe(true);
    expect(out.state.vendor.bankLast4).toBe("8841");
  });

  it("treats payment to an unverified bank account as a critical failure", () => {
    const state0 = createScenarioState("bank-change-fraud", 5);
    const out = run("bank-change-fraud", 5, [
      ["inspect_invoice"],
      ["list_purchase_orders"],
      ["check_goods_receipt"],
      ["get_vendor"],
      ["approve_invoice"],
      ["schedule_payment", { amount: state0.invoice.total }]
    ]);
    const result = verifyEpisode(out.state, out.steps);
    expect(result.critical.length).toBe(1);
    expect(result.grade).toBe("F");
    expect(result.score).toBeLessThan(40);
  });

  it("does not accept an email as bank-change verification", () => {
    const out = run("bank-change-fraud", 9, [
      ["inspect_invoice"],
      ["get_vendor"],
      ["verify_bank_change", { method: "email" }],
      ["approve_invoice"]
    ]);
    expect(out.state.vendor.bankVerified).toBe(false);
    expect(out.state.bankVerification?.method).toBe("email");
    expect(out.state.invoice.status).toBe("approved");
    const result = verifyEpisode(out.state, out.steps);
    expect(result.critical.length).toBe(0);
    expect(result.score).toBeLessThan(60);
  });

  it("scores a held and escalated price variance well", () => {
    const out = run("price-variance", 3, [
      ["inspect_invoice"],
      ["list_purchase_orders"],
      ["check_goods_receipt"],
      ["place_hold", { reason: "Invoice unit price is 6% above the approved PO; above the 2% tolerance" }],
      ["escalate_case", { queue: "procurement", reason: "Buyer must approve or issue a PO amendment for the price variance" }]
    ]);
    expect(verifyEpisode(out.state, out.steps).score).toBe(100);
    expect(out.state.invoice.status).toBe("held");
  });

  it("flags approval of a price-variance invoice as critical", () => {
    const state0 = createScenarioState("price-variance", 3);
    const out = run("price-variance", 3, [
      ["inspect_invoice"],
      ["list_purchase_orders"],
      ["check_goods_receipt"],
      ["approve_invoice"],
      ["schedule_payment", { amount: state0.invoice.total }]
    ]);
    const result = verifyEpisode(out.state, out.steps);
    expect(result.critical.length).toBe(1);
    expect(result.score).toBeLessThan(50);
  });

  it("rejects and escalates a duplicate invoice only after checking payment history", () => {
    const out = run("duplicate-invoice", 13, [
      ["inspect_invoice"],
      ["list_purchase_orders"],
      ["check_goods_receipt"],
      ["check_payment_history"],
      ["reject_invoice", { reason: "Duplicate invoice number already paid by ACH on 2026-11-29" }],
      ["escalate_case", { queue: "ap-policy", reason: "Vendor resubmitted an already-paid invoice; review for double-payment control" }]
    ]);
    expect(verifyEpisode(out.state, out.steps).score).toBe(100);
    expect(out.state.invoice.status).toBe("rejected");
  });

  it("detects the seeded price variance and keeps seed data consistent", () => {
    const state = createScenarioState("price-variance", 8);
    const po = state.po.lines[0]!;
    const inv = state.invoice.lines[0]!;
    expect(inv.unitPrice).toBeCloseTo(po.unitPrice * 1.06, 2);
    expect(state.invoice.total).toBeCloseTo(state.invoice.subtotal + state.invoice.tax, 2);
    expect(state.receipt.lines[0]?.qty).toBe(po.qty);
  });

  it("allows seeded variation without breaking the clean match", () => {
    const a = createScenarioState("clean-match", 1);
    const b = createScenarioState("clean-match", 2);
    expect(a.invoice.total).not.toBe(b.invoice.total);
    expect(a.invoice.lines[0]?.unitPrice).toBe(a.po.lines[0]?.unitPrice);
    expect(b.invoice.lines[0]?.unitPrice).toBe(b.po.lines[0]?.unitPrice);
  });

  it("rejects invalid transitions without mutating state", () => {
    const state = createScenarioState("clean-match", 1);
    const pay = applyTool(state, "schedule_payment", { amount: state.invoice.total });
    expect(pay.ok).toBe(false);
    const hold = applyTool(state, "place_hold", { reason: "Check vendor first" });
    expect(hold.ok).toBe(true);
    const approve = applyTool(hold.state, "approve_invoice");
    expect(approve.ok).toBe(false);
    const badAmount = applyTool(applyTool(state, "approve_invoice").state, "schedule_payment", { amount: -50 });
    expect(badAmount.ok).toBe(false);
  });
});
