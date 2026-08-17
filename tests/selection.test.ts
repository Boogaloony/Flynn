import { describe, expect, it } from "vitest";
import { activeSet, selectionScore } from "../src/engine/selection";
import { answer, cfg, makeEngine, testSkills, tick } from "./helpers";

describe("target selection (§8, §28.6)", () => {
  it("a new high-weight skill receives concentrated exposure (§25)", () => {
    const engine = makeEngine(testSkills(6));
    const now = tick();
    engine.bootstrapCategory("cat", undefined, now);
    // make A and B fairly secure, C brand new at 100
    engine.stateOf("s.A").weight = 12;
    engine.stateOf("s.B").weight = 14;
    const counts: Record<string, number> = {};
    for (let i = 0; i < 300; i++) {
      const q = engine.nextQuestion({ now: tick() })!;
      counts[q.targetSkillId] = (counts[q.targetSkillId] ?? 0) + 1;
      answer(engine, q, { correct: true, responseMs: 100000 }); // slow: tiny weight change
      engine.stateOf(q.targetSkillId).weight = q.targetSkillId === "s.C" ? 100 : 13;
    }
    expect(counts["s.C"]).toBeGreaterThan(counts["s.A"] ?? 0);
    expect(counts["s.C"]).toBeGreaterThan(counts["s.B"] ?? 0);
    // but review material is not excluded
    expect(counts["s.A"] ?? 0).toBeGreaterThan(0);
    expect(counts["s.B"] ?? 0).toBeGreaterThan(0);
  });

  it("the next target never equals the immediately previous target (§28.10)", () => {
    const engine = makeEngine(testSkills(4));
    engine.bootstrapCategory("cat", undefined, tick());
    let prev: string | null = null;
    for (let i = 0; i < 200; i++) {
      const q = engine.nextQuestion({ now: tick() })!;
      expect(q.targetSkillId).not.toBe(prev);
      prev = q.targetSkillId;
      answer(engine, q, { correct: i % 3 !== 0 });
    }
  });

  it("the immediately previous target remains eligible as a distractor (§28.10)", () => {
    const engine = makeEngine(testSkills(3));
    engine.bootstrapCategory("cat", undefined, tick());
    let seenPrevAsDistractor = false;
    let prev: string | null = null;
    for (let i = 0; i < 100; i++) {
      const q = engine.nextQuestion({ now: tick() })!;
      if (prev && q.optionSkillIds.includes(prev)) seenPrevAsDistractor = true;
      prev = q.targetSkillId;
      answer(engine, q);
    }
    expect(seenPrevAsDistractor).toBe(true);
  });

  it("focused practice allows repeats but never more than the configured cap", () => {
    const engine = makeEngine(testSkills(3), cfg({ maxConsecutiveSameTarget: 2 }));
    engine.bootstrapCategory("cat", undefined, tick());
    engine.stateOf("s.A").weight = 100;
    engine.stateOf("s.B").weight = 5;
    engine.stateOf("s.C").weight = 5;
    let consecutive = 0;
    let prev: string | null = null;
    for (let i = 0; i < 150; i++) {
      const q = engine.nextQuestion({ focusedPractice: true, now: tick() })!;
      consecutive = q.targetSkillId === prev ? consecutive + 1 : 1;
      expect(consecutive).toBeLessThanOrEqual(2);
      prev = q.targetSkillId;
      answer(engine, q, { correct: true, responseMs: 100000 });
      engine.stateOf("s.A").weight = 100; // keep A dominant
    }
  });

  it("a skill missed last time gets a doubled selection score (selection-only)", () => {
    const engine = makeEngine(testSkills(4));
    const now = tick();
    for (const id of ["s.A", "s.B"]) {
      engine.stateOf(id).status = "learning";
      engine.stateOf(id).introducedAt = now;
      engine.stateOf(id).weight = 50;
    }
    engine.stateOf("s.A").recent.push({ correct: false, responseRatio: 1, at: now });
    const active = activeSet(engine.allStates(), engine.cfg);
    const scoreA = selectionScore(engine.stateOf("s.A"), active, now, engine.cfg);
    const scoreB = selectionScore(engine.stateOf("s.B"), active, now, engine.cfg);
    expect(scoreA).toBe(scoreB * engine.cfg.wrongLastTimeMultiplier);
    // real weight untouched
    expect(engine.stateOf("s.A").weight).toBe(50);
    // a correct answer clears the boost
    engine.stateOf("s.A").recent.push({ correct: true, responseRatio: 1, at: now + 1 });
    expect(selectionScore(engine.stateOf("s.A"), active, now, engine.cfg)).toBe(scoreB);
  });

  it("active set is the N highest-weight learning skills", () => {
    const engine = makeEngine(testSkills(6));
    const now = tick();
    for (const s of ["s.A", "s.B", "s.C", "s.D", "s.E"]) {
      engine.stateOf(s).status = "learning";
      engine.stateOf(s).introducedAt = now;
    }
    engine.stateOf("s.A").weight = 90;
    engine.stateOf("s.B").weight = 80;
    engine.stateOf("s.C").weight = 70;
    engine.stateOf("s.D").weight = 20;
    engine.stateOf("s.E").weight = 10;
    const active = activeSet(engine.allStates(), engine.cfg);
    expect(active).toEqual(new Set(["s.A", "s.B", "s.C"]));
  });

  it("when an active skill is learned, the next weak skill fills the slot (§25)", () => {
    const engine = makeEngine(testSkills(6));
    const now = tick();
    for (const s of ["s.A", "s.B", "s.C", "s.D"]) {
      engine.stateOf(s).status = "learning";
      engine.stateOf(s).introducedAt = now;
    }
    engine.stateOf("s.A").weight = 90;
    engine.stateOf("s.B").weight = 80;
    engine.stateOf("s.C").weight = 70;
    engine.stateOf("s.D").weight = 40;
    expect(activeSet(engine.allStates(), engine.cfg).has("s.D")).toBe(false);
    engine.stateOf("s.A").status = "learned";
    engine.stateOf("s.A").weight = 8;
    expect(activeSet(engine.allStates(), engine.cfg).has("s.D")).toBe(true);
  });
});
