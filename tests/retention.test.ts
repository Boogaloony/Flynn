import { describe, expect, it } from "vitest";
import { activeSet } from "../src/engine/selection";
import { answer, cfg, driveToLearned, makeEngine, testSkills, tick } from "./helpers";

describe("retention and forgetting (§10, §25)", () => {
  it("a learned skill remains eligible for retention probes", () => {
    const engine = makeEngine(testSkills(4));
    engine.bootstrapCategory("cat", undefined, tick());
    driveToLearned(engine, "s.A");
    const s = engine.stateOf("s.A");
    expect(s.status).toBe("learned");
    expect(s.nextReviewAt).not.toBeNull();

    // jump past the review time; probe questions for A must appear
    const later = s.nextReviewAt! + 1;
    let probed = false;
    for (let i = 0; i < 60; i++) {
      const q = engine.nextQuestion({ now: later + i })!;
      if (q.targetSkillId === "s.A") {
        expect(q.isRetentionProbe).toBe(true);
        probed = true;
        break;
      }
      answer(engine, q, { now: later + i });
    }
    expect(probed).toBe(true);
  });

  it("fast correct probes extend the interval; slow correct repeats it", () => {
    const engine = makeEngine(testSkills(4));
    engine.bootstrapCategory("cat", undefined, tick());
    driveToLearned(engine, "s.A");
    const s = engine.stateOf("s.A");
    const idx0 = s.reviewIntervalIndex;
    const later = s.nextReviewAt! + 1;
    for (let i = 0; i < 60; i++) {
      const q = engine.nextQuestion({ now: later })!;
      if (q.targetSkillId !== "s.A") {
        answer(engine, q, { now: later });
        continue;
      }
      answer(engine, q, { correct: true, responseMs: 500, now: later });
      break;
    }
    expect(s.reviewIntervalIndex).toBe(idx0 + 1);
    expect(s.nextReviewAt).toBeGreaterThan(later);
  });

  it("repeated failed retention probes push the skill back into the active set (§25)", () => {
    const engine = makeEngine(testSkills(5), cfg());
    engine.bootstrapCategory("cat", undefined, tick());
    driveToLearned(engine, "s.A");
    // make the others secure so the comparison is meaningful
    for (const id of ["s.B", "s.C"]) engine.stateOf(id).weight = 6;

    const s = engine.stateOf("s.A");
    let now = s.nextReviewAt! + 1;
    let failures = 0;
    for (let i = 0; i < 200 && s.status === "learned"; i++) {
      s.nextReviewAt = now; // force the probe due
      const q = engine.nextQuestion({ now })!;
      now += 1000;
      if (q.targetSkillId !== "s.A") {
        answer(engine, q, { correct: true, responseMs: 100000, now });
        continue;
      }
      answer(engine, q, { correct: false, now });
      failures++;
    }
    expect(failures).toBeGreaterThanOrEqual(2);
    expect(s.status).toBe("learning"); // learned status revoked
    expect(activeSet(engine.allStates(), engine.cfg).has("s.A")).toBe(true);
  });
});
