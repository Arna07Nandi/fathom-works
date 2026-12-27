export type BenchWorkOrder = {
  units: number;
  unitPriceCents: number;
  payoutRateCents: number;
};

export type CalibrationTier = {
  code: "uncalibrated" | "hold" | "tier3" | "tier2" | "tier1";
  label: string;
  detail: string;
};

export function workOrderBilledCents(order: BenchWorkOrder): number {
  return order.units * order.unitPriceCents;
}

export function workOrderPayoutCents(order: BenchWorkOrder): number {
  return order.units * order.payoutRateCents;
}

export function workOrderMarginCents(order: BenchWorkOrder): number {
  return workOrderBilledCents(order) - workOrderPayoutCents(order);
}

export function workOrderMarginPct(order: BenchWorkOrder): number {
  if (order.unitPriceCents <= 0) return 0;
  return (order.unitPriceCents - order.payoutRateCents) / order.unitPriceCents;
}

export function calibrationTier(score: number, assessmentsCount: number): CalibrationTier {
  if (assessmentsCount <= 0) {
    return { code: "uncalibrated", label: "Uncalibrated", detail: "No graded calibration tasks yet." };
  }
  if (assessmentsCount >= 3 && score >= 90) {
    return { code: "tier1", label: "Tier 1 · Mentor", detail: "Can own high-risk tasks and review peers." };
  }
  if (assessmentsCount >= 3 && score >= 82) {
    return { code: "tier2", label: "Tier 2 · Supervised", detail: "Can deliver with sampled QA on every batch." };
  }
  if (score >= 70) {
    return { code: "tier3", label: "Tier 3 · Calibrating", detail: "Needs more graded tasks before client work." };
  }
  return { code: "hold", label: "Hold", detail: "Below the 70% quality floor. Retrain or pause." };
}

export function nextRollingAverage(previousAverage: number, previousCount: number, newScore: number): { average: number; count: number } {
  const safeCount = Math.max(0, Math.trunc(previousCount));
  const safePrev = safeCount === 0 ? 0 : previousAverage;
  const count = safeCount + 1;
  const average = Math.round(((safePrev * safeCount + newScore) / count + Number.EPSILON) * 100) / 100;
  return { average, count };
}

export function scoreAssessment(scoreInput: number): number {
  if (!Number.isFinite(scoreInput) || scoreInput < 0 || scoreInput > 100) {
    throw new Error("Assessment score must be between 0 and 100.");
  }
  return Math.round(scoreInput * 100) / 100;
}
