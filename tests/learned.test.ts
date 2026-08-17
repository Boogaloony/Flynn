import { describe, expect, it } from "vitest";
import { freshState } from "../src/engine/engine";
import { meetsConsistency, shouldPromote, shouldRevoke } from "../src/engine/learned";
import { cfg } from "./helpers";
import type { SkillState } from "../src/engine/types";

const c = cfg();

function learningState(over: Partial<SkillState>): SkillState {
  return { ...freshState("s.A"), status: "learning", weight: 50, ...over };
}

const fluent = (n: number) =>
  Array.from({ length: n }, () => ({
    correct: true,
    responseRatio: 0.8,
    at: 1,
  }));

describe("learned status requires consistency, not just weight <= 10 (§7, §25)", () => {
  it("weight below cutoff with too few attempts is NOT learned", () => {
    const s = learningState({ weight: 8, attempts: 4, correct: 4, recent: fluent(4) });
    expect(shouldPromote(s, c)).toBe(false);
  });

  it("weight below cutoff with an inconsistent recent window is NOT learned", () => {
    const recent = fluent(6);
    recent[3] = { ...recent[3], correct: false };
    recent[5] = { ...recent[5], correct: false };
    const s = learningState({
      weight: 8,
      attempts: 12,
      correct: 8,
      recent,
      evidenceTypesSeen: ["recognition"],
    });
    expect(shouldPromote(s, c)).toBe(false);
  });

  it("promotes with low weight, enough attempts and 5-of-6 consistency", () => {
    const s = learningState({
      weight: 8,
      attempts: 10,
      correct: 9,
      recent: fluent(6),
      evidenceTypesSeen: ["recognition"],
    });
    expect(shouldPromote(s, c)).toBe(true);
  });

  it("repeated very slow correct answers are weak evidence (§7)", () => {
    const slow = fluent(6).map((a) => ({ ...a, responseRatio: 2.5 }));
    const s = learningState({
      weight: 8,
      attempts: 10,
      correct: 10,
      recent: slow,
      evidenceTypesSeen: ["recognition"],
    });
    // 6 slow corrects x 0.5 = 3 evidence < 5 required
    expect(meetsConsistency(s, c)).toBe(false);
  });

  it("can require multiple evidence types when configured", () => {
    const c2 = cfg({ minEvidenceTypesForLearned: 2 });
    const s = learningState({
      weight: 8,
      attempts: 10,
      correct: 10,
      recent: fluent(6),
      evidenceTypesSeen: ["recognition"],
    });
    expect(shouldPromote(s, c2)).toBe(false);
    s.evidenceTypesSeen.push("crossRepresentation");
    expect(shouldPromote(s, c2)).toBe(true);
  });
});

describe("hysteresis (§7)", () => {
  it("does not revoke just above the learned cutoff", () => {
    const s = learningState({ status: "learned", weight: 15 });
    expect(shouldRevoke(s, c)).toBe(false);
  });

  it("revokes once weight rises past the revoke threshold", () => {
    const s = learningState({ status: "learned", weight: 26 });
    expect(shouldRevoke(s, c)).toBe(true);
  });

  it("revokes after repeated retention failures (§10)", () => {
    const s = learningState({ status: "learned", weight: 18, retentionFailures: 2 });
    expect(shouldRevoke(s, c)).toBe(true);
  });
});
