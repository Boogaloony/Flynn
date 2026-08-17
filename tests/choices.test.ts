import { describe, expect, it } from "vitest";
import { choiceCountFor, selectDistractors, updateTierStepBack } from "../src/engine/choices";
import { recordConfusion, type ConfusionMatrix } from "../src/engine/confusion";
import { freshState } from "../src/engine/engine";
import { createRng } from "../src/engine/rng";
import { cfg, makeEngine, testSkills, tick } from "./helpers";

const c = cfg();

function stateAt(weight: number) {
  return { ...freshState("s.A"), status: "learning" as const, weight };
}

describe("adaptive answer-choice count (§28.5, §28.10)", () => {
  it("maps weight 100->2, 65->3, 50->4, 35->6 choices", () => {
    expect(choiceCountFor(stateAt(100), c)).toBe(2);
    expect(choiceCountFor(stateAt(66), c)).toBe(2);
    expect(choiceCountFor(stateAt(65), c)).toBe(3);
    expect(choiceCountFor(stateAt(51), c)).toBe(3);
    expect(choiceCountFor(stateAt(50), c)).toBe(4);
    expect(choiceCountFor(stateAt(36), c)).toBe(4);
    expect(choiceCountFor(stateAt(35), c)).toBe(6);
    expect(choiceCountFor(stateAt(5), c)).toBe(6);
  });

  it("steps difficulty back after consecutive wrong answers, then recovers", () => {
    const s = stateAt(20); // tier: 6 choices
    expect(choiceCountFor(s, c)).toBe(6);
    updateTierStepBack(s, false, c);
    expect(choiceCountFor(s, c)).toBe(6); // one wrong is not a collapse
    updateTierStepBack(s, false, c);
    expect(choiceCountFor(s, c)).toBe(4); // stepped back one tier
    updateTierStepBack(s, false, c);
    updateTierStepBack(s, false, c);
    expect(choiceCountFor(s, c)).toBe(3); // and further
    updateTierStepBack(s, true, c);
    expect(choiceCountFor(s, c)).toBe(4); // recovers gradually on success
  });

  it("cannot step back below the easiest tier", () => {
    const s = stateAt(100); // already 2 choices
    for (let i = 0; i < 10; i++) updateTierStepBack(s, false, c);
    expect(choiceCountFor(s, c)).toBe(2);
  });
});

describe("distractor selection (§28.7)", () => {
  it("known confusion partners gain distractor priority", () => {
    const skills = testSkills(8);
    const target = skills[0]; // s.A
    const confusion: ConfusionMatrix = {};
    for (let i = 0; i < 6; i++) recordConfusion(confusion, "s.A", "s.F", i);
    const candidates = skills.map((def) => ({
      def,
      state: { ...freshState(def.id), status: "learning" as const, weight: 50 },
    }));
    let fCount = 0;
    for (let seed = 0; seed < 200; seed++) {
      const picked = selectDistractors(target, candidates, confusion, 2, c, createRng(seed));
      if (picked.some((d) => d.id === "s.F")) fCount++;
    }
    // F should appear far more often than the 2-of-7 chance baseline (~57/200)
    expect(fCount).toBeGreaterThan(120);
  });

  it("never uses the target itself or locked skills as distractors", () => {
    const skills = testSkills(5);
    const candidates = skills.map((def, i) => ({
      def,
      state: {
        ...freshState(def.id),
        status: (i < 3 ? "learning" : "locked") as "learning" | "locked",
        weight: 50,
      },
    }));
    for (let seed = 0; seed < 50; seed++) {
      const picked = selectDistractors(skills[0], candidates, {}, 4, c, createRng(seed));
      expect(picked.every((d) => d.id !== "s.A")).toBe(true);
      expect(picked.every((d) => d.id !== "s.D" && d.id !== "s.E")).toBe(true);
    }
  });

  it("questions include the target and the right number of options", () => {
    const engine = makeEngine(testSkills(8));
    engine.bootstrapCategory("cat", undefined, tick());
    const q = engine.nextQuestion({ now: tick() })!;
    expect(q.optionSkillIds).toContain(q.targetSkillId);
    expect(q.choiceCount).toBe(2); // new skill at weight 100 -> 2 choices
    expect(new Set(q.optionSkillIds).size).toBe(q.optionSkillIds.length);
  });
});
