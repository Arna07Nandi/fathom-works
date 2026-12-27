import { describe, expect, it } from "vitest";
import {
  calibrationTier,
  nextRollingAverage,
  scoreAssessment,
  workOrderBilledCents,
  workOrderMarginCents,
  workOrderMarginPct,
  workOrderPayoutCents
} from "@/lib/bench";

describe("Bench margin and calibration logic", () => {
  const order = { units: 40, unitPriceCents: 18000, payoutRateCents: 9500 };

  it("computes billing, payout and spread in integer cents", () => {
    expect(workOrderBilledCents(order)).toBe(720000);
    expect(workOrderPayoutCents(order)).toBe(380000);
    expect(workOrderMarginCents(order)).toBe(340000);
    expect(workOrderMarginPct(order)).toBeCloseTo(0.47222, 4);
  });

  it("returns zero margin percentage for a non-positive price", () => {
    expect(workOrderMarginPct({ ...order, unitPriceCents: 0 })).toBe(0);
  });

  it("derives a tier from both score and evidence count", () => {
    expect(calibrationTier(95, 0).code).toBe("uncalibrated");
    expect(calibrationTier(95, 2).code).toBe("tier3");
    expect(calibrationTier(82, 3).code).toBe("tier2");
    expect(calibrationTier(90, 3).code).toBe("tier1");
    expect(calibrationTier(69.9, 8).code).toBe("hold");
  });

  it("updates a rolling average with correct first and later values", () => {
    expect(nextRollingAverage(0, 0, 80)).toEqual({ average: 80, count: 1 });
    expect(nextRollingAverage(90, 3, 70)).toEqual({ average: 85, count: 4 });
  });

  it("rejects out-of-range assessment scores", () => {
    expect(scoreAssessment(88.126)).toBe(88.13);
    expect(() => scoreAssessment(101)).toThrow();
    expect(() => scoreAssessment(Number.NaN)).toThrow();
  });
});
