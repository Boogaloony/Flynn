import { describe, expect, it } from "vitest";
import { applyCorrect, applyWrong, correctMultiplier, wrongPenalty } from "../src/engine/weight";
import { cfg } from "./helpers";

const c = cfg();

describe("correct-answer multiplier (§6, §28.1, §28.10)", () => {
  it("fast correct answers apply a multiplier near x0.70", () => {
    expect(correctMultiplier(0.2, c)).toBeCloseTo(0.7);
    expect(correctMultiplier(0.5, c)).toBeCloseTo(0.7);
  });

  it("slow correct answers apply a multiplier near x0.90", () => {
    expect(correctMultiplier(2.0, c)).toBeCloseTo(0.9);
    expect(correctMultiplier(5.0, c)).toBeCloseTo(0.9);
  });

  it("interpolates monotonically between fast and slow", () => {
    let prev = 0;
    for (let r = 0.1; r <= 3; r += 0.1) {
      const m = correctMultiplier(r, c);
      expect(m).toBeGreaterThanOrEqual(prev);
      expect(m).toBeGreaterThanOrEqual(c.correctMultiplierFast);
      expect(m).toBeLessThanOrEqual(c.correctMultiplierSlow);
      prev = m;
    }
    expect(correctMultiplier(1.25, c)).toBeCloseTo(0.8); // midpoint
  });

  it("fast correct answers reduce weight more than slow ones (§25)", () => {
    const fast = applyCorrect(100, 0.3, c).weight;
    const slow = applyCorrect(100, 2.5, c).weight;
    expect(fast).toBeLessThan(slow);
    expect(fast).toBeCloseTo(70);
    expect(slow).toBeCloseTo(90);
  });

  it("multiplicative rule: absolute effect shrinks as skill strengthens (§5)", () => {
    const highDrop = 100 - applyCorrect(100, 1, c).weight;
    const lowDrop = 12 - applyCorrect(12, 1, c).weight;
    expect(highDrop).toBeGreaterThan(lowDrop);
  });

  it("degenerate response ratios fall back to the slow multiplier", () => {
    expect(correctMultiplier(NaN, c)).toBeCloseTo(c.correctMultiplierSlow);
    expect(correctMultiplier(-1, c)).toBeCloseTo(c.correctMultiplierSlow);
  });
});

describe("wrong-answer rule (§5, §28.1)", () => {
  it("raises weight gradually: +5 then mild escalation +6, +7, capped at +8", () => {
    expect(wrongPenalty(0, c)).toBe(5);
    expect(wrongPenalty(1, c)).toBe(6);
    expect(wrongPenalty(2, c)).toBe(7);
    expect(wrongPenalty(3, c)).toBe(8);
    expect(wrongPenalty(10, c)).toBe(8); // no huge jumps
  });

  it("clamps to configured bounds", () => {
    expect(applyWrong(99, 0, c).weight).toBe(100);
    expect(applyCorrect(1, 0.1, c).weight).toBe(1);
  });
});
