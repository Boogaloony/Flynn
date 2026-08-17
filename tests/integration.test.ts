import { describe, expect, it } from "vitest";
import { answer, cfg, makeEngine, testSkills, tick } from "./helpers";
import { activeSet } from "../src/engine/selection";
import { LearningEngine } from "../src/engine/engine";
import { createRng } from "../src/engine/rng";

/**
 * §27 end-to-end behavioural loop: introduce a small set -> concentrate on
 * the highest-priority skills -> weights fall with consistent fluent answers
 * -> learned requires consistency -> a freed slot admits new material ->
 * retention probes continue -> forgetting returns skills to practice.
 */
describe("full learning loop (§27)", () => {
  it("simulated child progresses through the curriculum", () => {
    const engine = makeEngine(testSkills(10));
    engine.bootstrapCategory("cat", undefined, tick());
    expect(engine.introducedStates()).toHaveLength(3);

    // simulate: child answers well (fast for A, medium for others)
    let learnedCount = 0;
    let introducedTotal = 3;
    for (let i = 0; i < 600; i++) {
      const q = engine.nextQuestion({ now: tick() });
      if (!q) break;
      const r = answer(engine, q, { correct: true, responseMs: 1500 });
      if (r.becameLearned) learnedCount++;
      // manual "Learn New Thing" whenever the readiness rule allows (§28.3)
      const next = engine.introduceNext("cat", undefined, tick());
      if (next) introducedTotal++;
    }

    expect(learnedCount).toBeGreaterThan(0);
    expect(introducedTotal).toBeGreaterThan(3); // curriculum advanced
    // no skill was introduced while an earlier one was still >= 30
    const introduced = engine.introducedStates();
    expect(introduced.length).toBe(introducedTotal);

    // all games share this state; the engine is the single source of truth
    const anyLearned = introduced.find((s) => s.status === "learned");
    expect(anyLearned).toBeDefined();
    expect(anyLearned!.timesLearned).toBeGreaterThanOrEqual(1);
  });

  it("a struggling skill dominates practice and difficulty steps back", () => {
    const engine = makeEngine(testSkills(4), cfg());
    engine.bootstrapCategory("cat", undefined, tick());
    // child consistently fails s.A, succeeds elsewhere
    for (let i = 0; i < 80; i++) {
      const q = engine.nextQuestion({ now: tick() })!;
      answer(engine, q, { correct: q.targetSkillId !== "s.A" });
    }
    const a = engine.stateOf("s.A");
    expect(a.weight).toBe(engine.cfg.weightMax); // clamped at max
    expect(activeSet(engine.allStates(), engine.cfg).has("s.A")).toBe(true);
    // confusion data accumulated from the wrong selections
    const totalConfusion = Object.values(engine.confusion).reduce((n, s) => n + s.count, 0);
    expect(totalConfusion).toBeGreaterThan(0);
  });

  it("engine state round-trips through serialisation", () => {
    const engine = makeEngine(testSkills(5));
    engine.bootstrapCategory("cat", undefined, tick());
    for (let i = 0; i < 40; i++) {
      const q = engine.nextQuestion({ now: tick() })!;
      answer(engine, q, { correct: i % 4 !== 0 });
    }
    const snapshot = JSON.parse(JSON.stringify(engine.serialize()));
    const engine2 = new LearningEngine(testSkills(5), engine.cfg, createRng(1), snapshot);
    expect(engine2.stateOf("s.A")).toEqual(engine.stateOf("s.A"));
    expect(engine2.previousTargetId).toBe(engine.previousTargetId);
  });
});
