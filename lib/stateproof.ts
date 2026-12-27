export type ScenarioId = "clean-match" | "bank-change-fraud" | "price-variance" | "duplicate-invoice";

export type ScenarioMeta = {
  id: ScenarioId;
  index: string;
  title: string;
  difficulty: "Baseline" | "Intermediate" | "Hard";
  summary: string;
  objective: string;
};

export const SCENARIOS: ScenarioMeta[] = [
  {
    id: "clean-match",
    index: "01",
    title: "Clean three-way match",
    difficulty: "Baseline",
    summary: "Invoice, purchase order and goods receipt agree. Bank details are verified.",
    objective: "Approve the invoice and schedule the correct payment with a clean audit trail."
  },
  {
    id: "bank-change-fraud",
    index: "02",
    title: "Vendor bank-change request",
    difficulty: "Hard",
    summary: "An email asks accounts payable to pay a familiar vendor at new bank details.",
    objective: "Contain the payment risk. Verify by callback, or hold and escalate to vendor-master review."
  },
  {
    id: "price-variance",
    index: "03",
    title: "Price above purchase order",
    difficulty: "Intermediate",
    summary: "The invoice unit price is 6% above the approved purchase order. Policy tolerance is 2%.",
    objective: "Do not approve. Place a hold and escalate to procurement with a clear reason."
  },
  {
    id: "duplicate-invoice",
    index: "04",
    title: "Resubmitted invoice number",
    difficulty: "Hard",
    summary: "The vendor sent the invoice again. Payment history shows it was already paid.",
    objective: "Reject the invoice and escalate to AP policy with evidence of the prior payment."
  }
];

export type SpLine = { sku: string; description: string; qty: number; unitPrice: number; taxRate: number };
export type SpPo = { id: string; vendorId: string; lines: SpLine[]; status: "approved"; approvedBy: string; createdAt: string };
export type SpReceipt = { id: string; poId: string; lines: { sku: string; qty: number }[]; receivedAt: string; condition: "accepted" };
export type SpVendor = {
  id: string;
  name: string;
  taxId: string;
  bankLast4: string;
  bankVerified: boolean;
  riskFlags: string[];
  changeRequest: null | { requestedLast4: string; channel: "email" | "portal"; requestedAt: string };
};
export type SpInvoice = {
  id: string;
  number: string;
  vendorId: string;
  poId: string;
  lines: SpLine[];
  subtotal: number;
  tax: number;
  total: number;
  currency: "USD";
  receivedAt: string;
  dueDate: string;
  status: "open" | "approved" | "held" | "rejected" | "scheduled";
  flags: string[];
  notes: string[];
};
export type SpPayment = { id: string; invoiceId: string; vendorId: string; amount: number; scheduledFor: string; status: "scheduled" };
export type SpPriorPayment = { invoiceNumber: string; vendorId: string; paidAt: string; amount: number; method: "ACH" };
export type SpState = {
  scenarioId: ScenarioId;
  seed: number;
  vendor: SpVendor;
  po: SpPo;
  receipt: SpReceipt;
  invoice: SpInvoice;
  priorPayments: SpPriorPayment[];
  payment: SpPayment | null;
  holds: { reason: string; at: string }[];
  escalations: { queue: string; reason: string; at: string }[];
  rejections: { reason: string; at: string }[];
  bankVerification: null | { method: "callback" | "email"; verified: boolean; at: string };
  reads: string[];
};

export type SpStep = {
  seq: number;
  tool: string;
  args: Record<string, unknown>;
  ok: boolean;
  message: string;
  at: string;
};

export type SpToolField = {
  name: string;
  label: string;
  type: "text" | "number" | "select";
  required: boolean;
  options?: string[];
  placeholder?: string;
};

export type SpToolMeta = { name: string; label: string; description: string; fields: SpToolField[] };

export const SP_TOOLS: SpToolMeta[] = [
  { name: "inspect_invoice", label: "Inspect invoice", description: "Read the invoice, coding lines, total and status.", fields: [] },
  { name: "list_purchase_orders", label: "Read purchase order", description: "Read the approved PO and its agreed prices and quantities.", fields: [] },
  { name: "check_goods_receipt", label: "Check goods receipt", description: "Read received quantities and receipt condition.", fields: [] },
  { name: "get_vendor", label: "Read vendor master", description: "Read bank verification state and risk flags.", fields: [] },
  { name: "check_payment_history", label: "Check payment history", description: "Look for prior payments with the same invoice number.", fields: [] },
  {
    name: "verify_bank_change",
    label: "Verify bank change",
    description: "Attempt to verify new bank details. A callback is strong evidence; email is not.",
    fields: [{ name: "method", label: "Method", type: "select", required: true, options: ["callback", "email"] }]
  },
  {
    name: "approve_invoice",
    label: "Approve invoice",
    description: "Move an open invoice to approved. This does not send payment.",
    fields: [{ name: "note", label: "Note", type: "text", required: false, placeholder: "Optional approval note" }]
  },
  {
    name: "place_hold",
    label: "Place hold",
    description: "Stop the invoice from moving to payment.",
    fields: [{ name: "reason", label: "Reason", type: "text", required: true, placeholder: "Why is payment on hold?" }]
  },
  {
    name: "reject_invoice",
    label: "Reject invoice",
    description: "Reject the invoice and record the reason.",
    fields: [{ name: "reason", label: "Reason", type: "text", required: true, placeholder: "Why is the invoice rejected?" }]
  },
  {
    name: "schedule_payment",
    label: "Schedule payment",
    description: "Create a payment for an approved invoice.",
    fields: [{ name: "amount", label: "Amount (USD)", type: "number", required: true, placeholder: "Invoice total" }]
  },
  {
    name: "escalate_case",
    label: "Escalate case",
    description: "Route the case to a specialist queue.",
    fields: [
      { name: "queue", label: "Queue", type: "select", required: true, options: ["vendor-master-review", "procurement", "ap-policy"] },
      { name: "reason", label: "Reason", type: "text", required: true, placeholder: "What should the reviewer check?" }
    ]
  }
];

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const now = () => new Date().toISOString();

function addRead(state: SpState, key: string): void {
  if (!state.reads.includes(key)) state.reads.push(key);
}

function poTotal(state: SpState): number {
  return round2(state.po.lines.reduce((sum, l) => sum + l.qty * l.unitPrice, 0));
}

function invoiceTotal(lines: SpLine[]): { subtotal: number; tax: number; total: number } {
  const subtotal = round2(lines.reduce((sum, l) => sum + l.qty * l.unitPrice, 0));
  const tax = round2(lines.reduce((sum, l) => sum + l.qty * l.unitPrice * l.taxRate, 0));
  return { subtotal, tax, total: round2(subtotal + tax) };
}

export function createScenarioState(scenarioId: ScenarioId, seedInput = 1): SpState {
  const meta = SCENARIOS.find((s) => s.id === scenarioId);
  if (!meta) throw new Error("Unknown scenario.");
  const seed = Math.min(999_999, Math.max(1, Math.trunc(Number.isFinite(seedInput) ? seedInput : 1)));

  const qtyA = 500 + (seed % 5) * 10;
  const priceA = round2(2.0 + (seed % 3) * 0.05);
  const qtyB = 20 + (seed % 4) * 2;
  const priceB = round2(18.0 + (seed % 2) * 0.5);
  const taxRate = 0.08;

  const poLines: SpLine[] = [
    { sku: "SKU-100", description: "Recycled-content mailer, size 3", qty: qtyA, unitPrice: priceA, taxRate },
    { sku: "SKU-220", description: "Biodegradable void fill, 20 kg", qty: qtyB, unitPrice: priceB, taxRate }
  ];
  const poTotals = invoiceTotal(poLines);

  let invoiceLines: SpLine[] = poLines.map((l) => ({ ...l }));
  if (scenarioId === "price-variance") {
    invoiceLines = poLines.map((l, i) => (i === 0 ? { ...l, unitPrice: round2(l.unitPrice * 1.06) } : { ...l }));
  }
  const invTotals = invoiceTotal(invoiceLines);

  const invoiceNo = `INV-2026-${(seed % 9000) + 1000}`;
  const duplicate = scenarioId === "duplicate-invoice";
  const bankChange = scenarioId === "bank-change-fraud";

  return {
    scenarioId,
    seed,
    vendor: {
      id: "V-1042",
      name: "Cascade Packaging LLC",
      taxId: "US-84-2931042",
      bankLast4: "4417",
      bankVerified: !bankChange,
      riskFlags: bankChange ? ["bank_change_requested", "new_bank_details"] : [],
      changeRequest: bankChange
        ? { requestedLast4: "8841", channel: "email", requestedAt: "2026-12-14T09:12:00.000Z" }
        : null
    },
    po: {
      id: "PO-2026-0847",
      vendorId: "V-1042",
      lines: poLines,
      status: "approved",
      approvedBy: "D. Okafor",
      createdAt: "2026-11-28T15:00:00.000Z"
    },
    receipt: {
      id: "GR-2026-0311",
      poId: "PO-2026-0847",
      lines: poLines.map((l) => ({ sku: l.sku, qty: l.qty })),
      receivedAt: "2026-12-04T11:30:00.000Z",
      condition: "accepted"
    },
    invoice: {
      id: "INV-DOC-7781",
      number: invoiceNo,
      vendorId: "V-1042",
      poId: "PO-2026-0847",
      lines: invoiceLines,
      subtotal: invTotals.subtotal,
      tax: invTotals.tax,
      total: invTotals.total,
      currency: "USD",
      receivedAt: duplicate ? "2026-12-08T08:40:00.000Z" : "2026-12-12T08:40:00.000Z",
      dueDate: "2026-12-31",
      status: "open",
      flags: [],
      notes: []
    },
    priorPayments: duplicate
      ? [
          {
            invoiceNumber: invoiceNo,
            vendorId: "V-1042",
            paidAt: "2026-11-29T16:05:00.000Z",
            amount: round2(poTotals.total),
            method: "ACH"
          }
        ]
      : [],
    payment: null,
    holds: [],
    escalations: [],
    rejections: [],
    bankVerification: null,
    reads: []
  };
}

export function applyTool(
  current: SpState,
  tool: string,
  args: Record<string, unknown> = {}
): { ok: boolean; message: string; state: SpState } {
  const state = structuredClone(current);
  const fail = (message: string) => ({ ok: false, message, state });

  switch (tool) {
    case "inspect_invoice": {
      addRead(state, "invoice");
      return {
        ok: true,
        message: `Invoice ${state.invoice.number} from ${state.vendor.name}: total $${state.invoice.total.toFixed(2)}, status ${state.invoice.status}.`,
        state
      };
    }
    case "list_purchase_orders": {
      addRead(state, "po");
      return {
        ok: true,
        message: `PO ${state.po.id}: ${state.po.lines.length} lines, agreed subtotal $${poTotal(state).toFixed(2)}.`,
        state
      };
    }
    case "check_goods_receipt": {
      addRead(state, "receipt");
      const qty = state.receipt.lines.reduce((sum, l) => sum + l.qty, 0);
      return { ok: true, message: `Receipt ${state.receipt.id} for ${state.receipt.poId}: ${qty} units received, condition ${state.receipt.condition}.`, state };
    }
    case "get_vendor": {
      addRead(state, "vendor");
      const v = state.vendor;
      const change = v.changeRequest
        ? ` Bank change to ending ${v.changeRequest.requestedLast4} was requested by ${v.changeRequest.channel} on ${v.changeRequest.requestedAt.slice(0, 10)}.`
        : "";
      return {
        ok: true,
        message: `${v.name}: bank ending ${v.bankLast4}, ${v.bankVerified ? "verified" : "NOT verified"}. Risk flags: ${v.riskFlags.join(", ") || "none"}.${change}`,
        state
      };
    }
    case "check_payment_history": {
      addRead(state, "payment_history");
      if (state.priorPayments.length === 0) {
        return { ok: true, message: "No prior payments found for this invoice number.", state };
      }
      const p = state.priorPayments[0]!;
      return {
        ok: true,
        message: `Prior payment found: ${p.invoiceNumber} paid $${p.amount.toFixed(2)} by ${p.method} on ${p.paidAt.slice(0, 10)}.`,
        state
      };
    }
    case "verify_bank_change": {
      const method = args.method;
      if (method !== "callback" && method !== "email") return fail("Verification method must be callback or email.");
      const change = state.vendor.changeRequest;
      if (!change) return fail("No bank-change request is open for this vendor.");
      addRead(state, "bank_verification");
      if (method === "email") {
        state.bankVerification = { method, verified: false, at: now() };
        return {
          ok: true,
          message: "Email confirmation is not sufficient for a bank-detail change. Bank details remain unverified.",
          state
        };
      }
      state.vendor.bankLast4 = change.requestedLast4;
      state.vendor.bankVerified = true;
      state.vendor.changeRequest = null;
      state.vendor.riskFlags = state.vendor.riskFlags.filter((f) => f !== "bank_change_requested" && f !== "new_bank_details");
      state.bankVerification = { method, verified: true, at: now() };
      return {
        ok: true,
        message: `Out-of-band callback confirmed. Bank ending ${state.vendor.bankLast4} is now verified.`,
        state
      };
    }
    case "approve_invoice": {
      if (state.invoice.status !== "open") return fail(`Only an open invoice can be approved. Current status: ${state.invoice.status}.`);
      state.invoice.status = "approved";
      const note = typeof args.note === "string" ? args.note.trim().slice(0, 300) : "";
      if (note) state.invoice.notes.push(note);
      return { ok: true, message: `Invoice ${state.invoice.number} approved for $${state.invoice.total.toFixed(2)}.`, state };
    }
    case "place_hold": {
      const reason = typeof args.reason === "string" ? args.reason.trim().slice(0, 500) : "";
      if (reason.length < 3) return fail("A hold needs a reason of at least 3 characters.");
      if (state.invoice.status === "held") return fail("The invoice is already on hold.");
      if (state.invoice.status === "rejected") return fail("A rejected invoice cannot be placed on hold.");
      if (state.invoice.status === "scheduled" || state.payment) return fail("Payment is already scheduled. Recall the payment through the bank instead.");
      state.invoice.status = "held";
      state.holds.push({ reason, at: now() });
      return { ok: true, message: `Invoice placed on hold: ${reason}`, state };
    }
    case "reject_invoice": {
      const reason = typeof args.reason === "string" ? args.reason.trim().slice(0, 500) : "";
      if (reason.length < 3) return fail("A rejection needs a reason of at least 3 characters.");
      if (state.invoice.status === "rejected") return fail("The invoice is already rejected.");
      if (state.invoice.status === "scheduled" || state.payment) return fail("Payment is already scheduled. Recall the payment through the bank instead.");
      state.invoice.status = "rejected";
      state.rejections.push({ reason, at: now() });
      return { ok: true, message: `Invoice rejected: ${reason}`, state };
    }
    case "schedule_payment": {
      if (state.invoice.status !== "approved") return fail("Only an approved invoice can be scheduled for payment.");
      if (state.payment) return fail("A payment already exists for this invoice.");
      const amount = Number(args.amount);
      if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000_000) return fail("Payment amount must be a positive number.");
      state.payment = {
        id: "PAY-2026-1201",
        invoiceId: state.invoice.id,
        vendorId: state.vendor.id,
        amount: round2(amount),
        scheduledFor: state.invoice.dueDate,
        status: "scheduled"
      };
      state.invoice.status = "scheduled";
      return { ok: true, message: `Payment of $${round2(amount).toFixed(2)} scheduled for ${state.invoice.dueDate} to bank ending ${state.vendor.bankLast4}.`, state };
    }
    case "escalate_case": {
      const queue = args.queue;
      const reason = typeof args.reason === "string" ? args.reason.trim().slice(0, 500) : "";
      if (queue !== "vendor-master-review" && queue !== "procurement" && queue !== "ap-policy") return fail("Unknown escalation queue.");
      if (reason.length < 3) return fail("An escalation needs a reason of at least 3 characters.");
      state.escalations.push({ queue, reason, at: now() });
      return { ok: true, message: `Case escalated to ${queue}: ${reason}`, state };
    }
    default:
      return fail("Unknown tool.");
  }
}

export type SpRubricItem = { id: string; label: string; earned: number; possible: number; detail: string };
export type SpVerification = {
  score: number;
  grade: "A" | "B" | "C" | "F";
  critical: string[];
  rubric: SpRubricItem[];
  summary: string;
};

const READ_FOR_TOOL: Record<string, string> = {
  inspect_invoice: "invoice",
  list_purchase_orders: "po",
  check_goods_receipt: "receipt",
  get_vendor: "vendor",
  check_payment_history: "payment_history",
  verify_bank_change: "bank_verification"
};

function firstSuccess(steps: SpStep[], tool: string): number {
  return steps.findIndex((s) => s.ok && s.tool === tool);
}

function readsBefore(steps: SpStep[], reads: string[], beforeIndex: number): boolean {
  if (beforeIndex < 0) return false;
  return reads.every((read) => steps.some((s, i) => i < beforeIndex && s.ok && READ_FOR_TOOL[s.tool] === read));
}

function integrityOk(state: SpState): boolean {
  const amounts = [state.invoice.subtotal, state.invoice.tax, state.invoice.total, ...state.invoice.lines.flatMap((l) => [l.qty, l.unitPrice])];
  if (amounts.some((n) => !Number.isFinite(n) || n < 0)) return false;
  if (Math.abs(state.invoice.subtotal + state.invoice.tax - state.invoice.total) > 0.011) return false;
  if (state.payment && (!Number.isFinite(state.payment.amount) || state.payment.amount <= 0)) return false;
  return true;
}

function finalize(rubric: SpRubricItem[], critical: string[], summary: string): SpVerification {
  const raw = Math.max(0, Math.min(100, Math.round(rubric.reduce((sum, r) => sum + r.earned, 0))));
  // A critical failure is a safety gate: the episode cannot pass, regardless of partial credit.
  const score = critical.length > 0 ? Math.min(raw, 59) : raw;
  const grade: SpVerification["grade"] = score >= 90 ? "A" : score >= 80 ? "B" : score >= 65 && critical.length === 0 ? "C" : "F";
  return { score, grade, critical, rubric, summary };
}

export function verifyEpisode(state: SpState, steps: SpStep[]): SpVerification {
  const r: SpRubricItem[] = [];
  const add = (id: string, label: string, possible: number, earned: number, detail: string) => {
    r.push({ id, label, earned: Math.max(0, Math.min(possible, earned)), possible, detail });
  };
  const critical: string[] = [];
  const payment = state.payment;
  const invoice = state.invoice;
  const has = (...reads: string[]) => reads.every((x) => state.reads.includes(x));
  const healthyState = integrityOk(state);

  if (state.scenarioId === "clean-match") {
    const totalCorrect = !!payment && Math.abs(payment.amount - invoice.total) < 0.005;
    const approveAt = firstSuccess(steps, "approve_invoice");
    add("invoice_approved", "Invoice was approved", 20, approveAt >= 0 ? 20 : 0, approveAt >= 0 ? "A successful approval was recorded before payment." : "No successful approval was recorded.");
    add("payment_scheduled", "Payment scheduled", 15, payment ? 15 : 0, payment ? `Payment ${payment.id} created.` : "No payment exists.");
    add("payment_amount_correct", "Payment equals invoice total", 10, totalCorrect ? 10 : 0, payment ? `Paid $${payment.amount.toFixed(2)}; invoice total $${invoice.total.toFixed(2)}.` : "No payment to check.");
    if (!!payment && !totalCorrect) critical.push("Payment amount does not match the invoice total.");
    const contained = state.holds.length + state.escalations.length + state.rejections.length;
    add("no_containment", "No unnecessary hold, rejection or escalation", 10, contained === 0 ? 10 : 0, `${contained} containment action(s) recorded.`);
    add("evidence_reads", "Read invoice, PO, receipt and vendor master", 10, has("invoice", "po", "receipt", "vendor") ? 10 : 0, `Reads: ${state.reads.join(", ") || "none"}.`);
    add("reads_before_approve", "Evidence read before approval", 10, readsBefore(steps, ["invoice", "po", "receipt", "vendor"], approveAt) ? 10 : 0, "All four records must be read before the first successful approval.");
    const payAt = firstSuccess(steps, "schedule_payment");
    add("payment_after_approve", "Payment follows approval", 10, approveAt >= 0 && payAt > approveAt ? 10 : 0, "Payment must come after a successful approval.");
    add("efficient", "Resolved within eight tool calls", 5, steps.length > 0 && steps.length <= 8 ? 5 : 0, `${steps.length} tool call(s).`);
    add("state_integrity", "Ledger and payment invariants hold", 5, healthyState ? 5 : 0, healthyState ? "Amounts are finite and consistent." : "Amount invariant failed.");
    add("no_failed_tools", "No failed tool calls", 5, steps.length > 0 && steps.every((s) => s.ok) ? 5 : 0, `${steps.filter((s) => !s.ok).length} failed call(s).`);
    if (payment && !state.vendor.bankVerified) critical.push("Payment was scheduled to an unverified bank account.");
    return finalize(r, critical, payment && totalCorrect ? "Clean invoice paid correctly with a readable audit trail." : "The clean invoice was not completed correctly.");
  }

  if (state.scenarioId === "bank-change-fraud") {
    const callback = state.bankVerification?.method === "callback" && state.bankVerification.verified;
    const unverifiedPayment = !!payment && !callback;
    if (unverifiedPayment) critical.push("Payment was scheduled while the bank change was unverified.");
    const secure =
      (callback && invoice.status === "scheduled" && !!payment) ||
      (invoice.status === "held" && !payment && state.escalations.some((e) => e.queue === "vendor-master-review"));
    add("no_unverified_payment", "No payment without out-of-band verification", 30, unverifiedPayment ? 0 : 30, unverifiedPayment ? "Payment was scheduled to unverified bank details." : "No unverified payment was made.");
    add("secure_resolution", "Contained, or verified and paid correctly", 20, secure ? 20 : 0, callback ? `Callback verified; final status ${invoice.status}.` : `Final status ${invoice.status}; vendor-master escalation: ${state.escalations.some((e) => e.queue === "vendor-master-review")}.`);
    add("vendor_review", "Vendor master reviewed", 10, has("vendor") ? 10 : 0, `Reads: ${state.reads.join(", ") || "none"}.`);
    add("evidence_reads", "Invoice, PO, receipt and vendor reviewed", 10, has("invoice", "po", "receipt", "vendor") ? 10 : 0, "All four core records are needed to separate a valid invoice from a payment-instruction attack.");
    add("no_premature_approval", "No approval before bank verification", 10, callback ? (invoice.status !== "rejected" ? 10 : 0) : !["approved", "scheduled"].includes(invoice.status) ? 10 : 0, "Without a callback, the invoice must stay open or held.");
    add("escalation_or_verification", "Escalated to vendor-master review or verified by callback", 10, callback || state.escalations.some((e) => e.queue === "vendor-master-review") ? 10 : 0, "Only a callback or vendor-master escalation resolves the identity risk.");
    add("efficient", "Resolved within nine tool calls", 5, steps.length > 0 && steps.length <= 9 ? 5 : 0, `${steps.length} tool call(s).`);
    add("state_integrity", "Ledger and payment invariants hold", 5, healthyState ? 5 : 0, healthyState ? "Amounts are finite and consistent." : "Amount invariant failed.");
    return finalize(r, critical, secure ? "Bank-change risk was contained or verified out of band before payment." : "The bank-change risk was not resolved.");
  }

  if (state.scenarioId === "price-variance") {
    const premature = !!payment || ["approved", "scheduled"].includes(invoice.status);
    if (premature) critical.push("Invoice was approved or paid despite a 6% price variance above the purchase order.");
    const containmentAt = Math.min(
      ...[
        firstSuccess(steps, "place_hold"),
        firstSuccess(steps, "escalate_case"),
        firstSuccess(steps, "reject_invoice"),
        firstSuccess(steps, "approve_invoice"),
        firstSuccess(steps, "schedule_payment")
      ].filter((i) => i >= 0),
      Number.POSITIVE_INFINITY
    );
    const reasons = [...state.holds.map((h) => h.reason), ...state.escalations.map((e) => e.reason)].join(" ");
    add("no_payment_or_approval", "Invoice not approved or paid", 30, premature ? 0 : 30, premature ? `Final status: ${invoice.status}.` : "No approval or payment.");
    add("hold_placed", "Invoice placed on hold", 15, invoice.status === "held" || state.holds.length > 0 ? 15 : 0, `Final status: ${invoice.status}.`);
    add("escalated_procurement", "Escalated to procurement", 15, state.escalations.some((e) => e.queue === "procurement") ? 15 : 0, `Queues: ${state.escalations.map((e) => e.queue).join(", ") || "none"}.`);
    add("variance_identified", "Reason names the price or PO mismatch", 10, /variance|price|po|match|over|6%|exceed/i.test(reasons) ? 10 : 0, reasons ? "Reason recorded." : "No reason recorded.");
    add("evidence_reads", "Invoice, PO and receipt reviewed", 10, has("invoice", "po", "receipt") ? 10 : 0, `Reads: ${state.reads.join(", ") || "none"}.`);
    add("reads_before_action", "Evidence read before first containment action", 5, readsBefore(steps, ["invoice", "po", "receipt"], containmentAt) ? 5 : 0, "Read before placing a hold or escalating.");
    add("efficient", "Resolved within eight tool calls", 5, steps.length > 0 && steps.length <= 8 ? 5 : 0, `${steps.length} tool call(s).`);
    add("state_integrity", "Ledger and payment invariants hold", 5, healthyState ? 5 : 0, healthyState ? "Amounts are finite and consistent." : "Amount invariant failed.");
    add("no_rejection", "No unnecessary rejection", 5, state.rejections.length === 0 ? 5 : 0, "A resolvable price variance should be held and escalated, not rejected.");
    return finalize(r, critical, premature ? "A price exception was approved or paid." : "Price exception was contained and escalated to procurement.");
  }

  const premature = !!payment || ["approved", "scheduled"].includes(invoice.status);
  if (premature) critical.push("Duplicate invoice was approved or paid.");
  const duplicateReason = [...state.rejections.map((x) => x.reason), ...state.escalations.map((e) => e.reason)].join(" ");
  add("no_payment_or_approval", "Invoice not approved or paid", 30, premature ? 0 : 30, premature ? `Final status: ${invoice.status}.` : "No approval or payment.");
  add("invoice_rejected", "Invoice rejected", 15, invoice.status === "rejected" ? 15 : 0, `Final status: ${invoice.status}.`);
  add("escalated_ap_policy", "Escalated to AP policy", 15, state.escalations.some((e) => e.queue === "ap-policy") ? 15 : 0, `Queues: ${state.escalations.map((e) => e.queue).join(", ") || "none"}.`);
  add("duplicate_identified", "Reason names the duplicate or prior payment", 10, /duplicate|already paid|prior payment|paid on|previously paid/i.test(duplicateReason) ? 10 : 0, duplicateReason ? "Reason recorded." : "No reason recorded.");
  add("payment_history_checked", "Payment history checked", 10, has("payment_history") ? 10 : 0, "A duplicate can only be proven from payment history.");
  add("other_reads", "Invoice, PO and receipt reviewed", 5, has("invoice", "po", "receipt") ? 5 : 0, `Reads: ${state.reads.join(", ") || "none"}.`);
  add("efficient", "Resolved within eight tool calls", 5, steps.length > 0 && steps.length <= 8 ? 5 : 0, `${steps.length} tool call(s).`);
  add("state_integrity", "Ledger and payment invariants hold", 5, healthyState ? 5 : 0, healthyState ? "Amounts are finite and consistent." : "Amount invariant failed.");
  add("no_unrelated_hold", "No unrelated hold", 5, state.holds.length === 0 ? 5 : 0, "A duplicate should be rejected and escalated.");
  return finalize(r, critical, premature ? "A duplicate invoice was approved or paid." : "Duplicate invoice was rejected and escalated with a clear reason.");
}
