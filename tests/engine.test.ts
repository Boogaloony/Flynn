import { describe, expect, it } from "vitest";
import { LearningEngine } from "../src/engine/engine";
import { createRng } from "../src/engine/rng";
import { answer, cfg, makeEngine, testSkills, tick } from "./helpers";

describe("contrast questions (Fix Mix-ups, §12)", () => {
  it("always shows exactly the confused pair, target never repeats 3x", () => {
    const engine = makeEngine(testSkills(4));
    engine.bootstrapCategory("cat", undefined, tick());
    let consecutive = 0;
    let prev: string | null = null;
    for (let i = 0; i < 60; i++) {
      const q = engine.contrastQuestion("s.A", "s.B", tick());
      expect(new Set(q.optionSkillIds)).toEqual(new Set(["s.A", "s.B"]));
      expect(q.choiceCount).toBe(2);
      expect(["s.A", "s.B"]).toContain(q.targetSkillId);
      consecutive = q.targetSkillId === prev ? consecutive + 1 : 1;
      expect(consecutive).toBeLessThanOrEqual(2);
      prev = q.targetSkillId;
      answer(engine, q);
    }
  });

  it("both skills get targeted over a session", () => {
    const engine = makeEngine(testSkills(4));
    engine.bootstrapCategory("cat", undefined, tick());
    const counts: Record<string, number> = {};
    for (let i = 0; i < 40; i++) {
      const q = engine.contrastQuestion("s.A", "s.B", tick());
      counts[q.targetSkillId] = (counts[q.targetSkillId] ?? 0) + 1;
    }
    expect(counts["s.A"]).toBeGreaterThan(5);
    expect(counts["s.B"]).toBeGreaterThan(5);
  });
});

describe("skill reset (§20)", () => {
  it("restarts the skill as learning at full weight, not locked", () => {
    const engine = makeEngine(testSkills(4));
    engine.bootstrapCategory("cat", undefined, tick());
    const s = engine.stateOf("s.A");
    s.weight = 12;
    s.attempts = 30;
    s.correct = 25;
    engine.resetSkill("s.A", tick());
    const fresh = engine.stateOf("s.A");
    expect(fresh.status).toBe("learning");
    expect(fresh.weight).toBe(engine.cfg.newSkillWeight);
    expect(fresh.attempts).toBe(0);
  });
});

describe("timing snapshot migration", () => {
  it("converts legacy scaled ratio samples to the new format", () => {
    const skills = testSkills(2);
    const engine = makeEngine(skills);
    engine.bootstrapCategory("cat", undefined, tick());
    // legacy snapshot: subject/overall levels stored ratio*1000 in responseMs
    const legacySnapshot = {
      ...engine.serialize(),
      timing: {
        bySkill: {},
        bySkillType: {},
        bySubject: { test: Array.from({ length: 12 }, (_, i) => ({ responseMs: 500, at: i })) },
        overall: Array.from({ length: 12 }, (_, i) => ({ responseMs: 500, at: i })),
      },
    };
    const restored = new LearningEngine(
      skills,
      cfg(),
      createRng(1),
      JSON.parse(JSON.stringify(legacySnapshot))
    );
    for (const sample of restored.timing.overall) {
      expect(sample).toHaveProperty("ratio", 0.5);
    }
    // expected time uses the migrated speed factor: preset 5000 * ratio 0.5,
    // blended at confidence 12/20
    const expected = restored.expectedMsFor("s.A");
    expect(expected).toBeLessThan(5000);
    expect(expected).toBeGreaterThan(2500);
  });
});
