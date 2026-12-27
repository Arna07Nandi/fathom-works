export type VentureScore = {
  marketPull: number;
  defensibility: number;
  speedToRevenue: number;
  capitalEfficiency: number;
  technicalDepth: number;
};

export type VentureMeta = {
  slug: string;
  href: string;
  index: string;
  name: string;
  category: string;
  headline: string;
  oneLine: string;
  problem: string;
  wedge: string;
  buyer: string;
  revenue: string;
  built: string;
  evidence: string;
  risk: string;
  scores: VentureScore;
  verdict: string;
};

export const SCORE_LABELS: Array<{ key: keyof VentureScore; label: string }> = [
  { key: "marketPull", label: "Market pull" },
  { key: "defensibility", label: "Defensibility" },
  { key: "speedToRevenue", label: "Speed to revenue" },
  { key: "capitalEfficiency", label: "Capital efficiency" },
  { key: "technicalDepth", label: "Technical depth" }
];

/**
 * Scores are from the independent six-agent red-team panel (December 2026),
 * not from the build team. Panel scores were lower than our initial build view.
 */
export const VENTURES: VentureMeta[] = [
  {
    slug: "stateproof",
    href: "/stateproof",
    index: "01",
    name: "StateProof",
    category: "Vertical RL environments",
    headline: "A stateful accounts-payable sandbox with verifiers that check the ledger, not the prose.",
    oneLine: "Train and grade agents inside a resettable ERP workflow with real state transitions, partial credit and reward-hacking gates.",
    problem: "Frontier labs pay for multi-step environments, but many public tasks are brittle UI clones. They lack faithful back-office state and verifiers that catch unsafe shortcuts.",
    wedge: "Start with invoice-to-pay exception handling. The state is small enough to make sound verifiers, and central enough to matter to every large company. Sell verified tasks, not a slide deck.",
    buyer: "Post-training or eval leads at mid-size neolabs, plus environment PMs at data vendors that need finance-vertical subcontract capacity.",
    revenue: "Paid pilot of 10–20 tasks in the buyer's harness at $200–$1,500 per task, then a non-exclusive annual licence. Do not lead with per-trajectory fees.",
    built: "Four seeded scenarios, eleven tools, deterministic state transitions, a weighted rubric, critical-failure caps and JSON episode export through the API.",
    evidence: "Epoch AI (Jan 2026): lab contracts often six to seven figures per quarter, $200–$2,000 per task. But the AP niche is now contested: Mercor APEX-Accounting, Frist and Ramp Accounting Bench already ship multi-world accounting tasks.",
    risk: "Mercor, Scale, Surge and Halluminate can bundle environments with staff and QA. Labs are in-housing. Reward-hacking resistance and written data rights are the moat; a harness alone is not.",
    scores: { marketPull: 4, defensibility: 2, speedToRevenue: 2, capitalEfficiency: 4, technicalDepth: 3 },
    verdict: "Lead bet — fund only on a paid pilot"
  },
  {
    slug: "attest",
    href: "/evidence",
    index: "02",
    name: "Attest",
    category: "Enterprise evaluation & evidence",
    headline: "Audit-ready evidence packs for regulated AI agents, not another observability dashboard.",
    oneLine: "Turn private regression tests into deterministic, signed, tamper-evident evidence mapped to named supervisory obligations.",
    problem: "Banks can test AI in development, but model-risk and compliance teams cannot produce defensible proof on short notice. Regulators ask for retained, repeatable testing records.",
    wedge: "Sell the evidence artifact to the AI vendor that must prove its product to a bank, or run fixed-fee readiness audits. Do not start with a long bank-only enterprise sale.",
    buyer: "First: compliance and security leads at AI vendors selling into banks. Later: second-line model-risk teams at mid-size banks with one production agent.",
    revenue: "Fixed-fee readiness audit, then an annual workspace subscription per agent population. The audit is the wedge; the pack is the by-product.",
    built: "Control-mapped test cases, deterministic validators, JSON and JSONL output ingestion, run history, SHA-256 digests, HMAC signatures, tamper verification and downloadable packs.",
    evidence: "BCG (Nov 2026): only 8% of banks have a comprehensive monitoring framework for agents. ACA/NSCP: only 38% have a formal AI test program. But EU AI Act Art. 19 deadlines slipped to Dec 2027 and HKMA guidance creates no new obligations today.",
    risk: "Enforcement is not urgent enough yet. Bank onboarding takes 7–18 months and demands SOC 2 Type II. Vanta, Credo AI, ValidMind, IBM and open-source tools already sell audit trails. Hash signing is easy to copy.",
    scores: { marketPull: 3, defensibility: 2, speedToRevenue: 2, capitalEfficiency: 4, technicalDepth: 2 },
    verdict: "Watch — 2027 business, or pivot to vendor evidence"
  },
  {
    slug: "bench",
    href: "/bench",
    index: "03",
    name: "BenchLedger",
    category: "Niche expert network",
    headline: "A calibrated bench for scarce specialists, priced and audited task by task.",
    oneLine: "Recruit and verify RTL verification and Indian tax/GST specialists, grade them against gold answers, and release only calibrated tiers to client work.",
    problem: "Labs are frustrated by generalist quality. Credentialed niche experts are scarce, and demand arrives in short waves that make a full-time bench risky.",
    wedge: "Lead with RTL verification, not GST: supply is scarcer and hardware-agent demand is rising. Own an executable gold set with testbenches, not a résumé database.",
    buyer: "Funded vertical AI builders and hardware-agent teams that need an independent accuracy report, plus data vendors that need calibrated niche capacity.",
    revenue: "Per-task client pricing with a 35–50% gross spread. The spread is at market, not above it, so margin must come from gold-task IP and repeat orders.",
    built: "Specialist register, credential fields, calibration scoring, rolling averages, automatic tier and status rules, work-order margin ledger in integer cents, and audit events.",
    evidence: "Mercor lists Indian tax specialists at $55–80/hr and RTL verification experts at $100/hr. But Taxmann and IIT Kharagpur already publish an Indian tax gold benchmark, and 81% of surveyed data vendors sell evaluations.",
    risk: "Incumbents own the buyer relationship and can disintermediate a bench overnight. Gold sets are copyable and perishable. Hallucination-prone scores on sample tasks are not a moat.",
    scores: { marketPull: 4, defensibility: 2, speedToRevenue: 2, capitalEfficiency: 4, technicalDepth: 2 },
    verdict: "Watch — RTL first, exclusive executable gold set"
  },
  {
    slug: "duty",
    href: "/duty",
    index: "04",
    name: "DutyDesk",
    category: "Service-as-a-software / AI-native BPO",
    headline: "Refund recovery for customs brokers, with four-eyes review built into every line.",
    oneLine: "Triage post-entry duty lines, isolate refund candidates, block defective data and produce a broker-ready review packet. No unlicensed filing.",
    problem: "Tariff litigation created a large refund workload, with poor source data and strict licensing rules. But CBP's free CAPE process and the biggest brokers have already processed most of the wave.",
    wedge: "Reposition as fixed-fee Phase 3 batch readiness or recurring post-entry integrity for one licensed broker — not per-entry refund filing, and not a software product.",
    buyer: "A licensed customs broker filing 5,000–50,000 entries a year that filed the original IEEPA entries and has no analyst capacity for the remaining tail.",
    revenue: "Flat project or declaration fee for clean CSV and exception lists, under a broker-owned client relationship. Per-entry and transaction-tied fees create legal risk.",
    built: "Seeded entry import, deterministic triage rules, confidence scoring, four-eyes reviewer gate, reject and escalation paths, broker packet export, and an explicit not-a-filing disclaimer.",
    evidence: "CBP reported $130.9B of refunds processed across 44.64M entries by 24 Nov 2026. Remaining tail is real, but CAPE is free and brokers charge $0–2% or flat fees. 19 CFR 111.1 covers refund work and 111.36(b) restricts fees inuring to unlicensed persons.",
    risk: "The government shipped the core product. A broker's counsel may reject per-entry fees. Without a signed broker design partner and counsel-approved structure, this is a spreadsheet with no distribution.",
    scores: { marketPull: 3, defensibility: 1, speedToRevenue: 2, capitalEfficiency: 4, technicalDepth: 2 },
    verdict: "Pass as a product — broker service only, if counsel approves"
  }
];

export function scoreTotal(score: VentureScore): number {
  return SCORE_LABELS.reduce((sum, item) => sum + score[item.key], 0);
}
