import { describe, expect, it } from "vitest";
import { confusionCount, isStrongPair, recordConfusion, topConfusionPairs } from "../src/engine/confusion";
import { answer, makeEngine, testSkills, tick } from "./helpers";
import type { ConfusionMatrix } from "../src/engine/confusion";

describe("directed confusion matrix (§12, §28.2)", () => {
  it("records F -> A independently from skill weights (§28.10)", () => {
    const engine = makeEngine(testSkills(6));
    engine.bootstrapCategory("cat", undefined, tick());
    engine.stateOf("s.A").weight = 50; // below the max so the penalty is visible
    const before = engine.stateOf("s.A").weight;

    // find a question targeting A and answer with B
    for (let i = 0; i < 50; i++) {
      const q = engine.nextQuestion({ now: tick() })!;
      if (q.targetSkillId !== "s.A") {
        answer(engine, q);
        continue;
      }
      answer(engine, q, { correct: false, selected: "s.B" });
      break;
    }
    expect(confusionCount(engine.confusion, "s.A", "s.B")).toBe(1);
    expect(confusionCount(engine.confusion, "s.B", "s.A")).toBe(0); // directed
    // target weight rose by the wrong-answer rule
    expect(engine.stateOf("s.A").weight).toBeGreaterThan(before);
  });

  it("optionally penalises the wrongly selected skill (§28.1, configurable)", () => {
    const engine = makeEngine(testSkills(4));
    engine.bootstrapCategory("cat", undefined, tick());
    engine.stateOf("s.B").weight = 40;
    for (let i = 0; i < 50; i++) {
      const q = engine.nextQuestion({ now: tick() })!;
      if (q.targetSkillId !== "s.A") {
        answer(engine, q);
        continue;
      }
      const bBefore = engine.stateOf("s.B").weight;
      answer(engine, q, { correct: false, selected: "s.B" });
      expect(engine.stateOf("s.B").weight).toBe(bBefore + engine.cfg.selectedDistractorPenalty);
      return;
    }
    throw new Error("never targeted s.A");
  });

  it("confusion heals through correct discrimination and patterns fade", () => {
    const engine = makeEngine(testSkills(4));
    engine.bootstrapCategory("cat", undefined, tick());
    recordConfusion(engine.confusion, "s.A", "s.B", tick());
    recordConfusion(engine.confusion, "s.A", "s.B", tick());
    expect(confusionCount(engine.confusion, "s.A", "s.B")).toBe(2);
    expect(topConfusionPairs(engine.confusion).length).toBe(1);

    // answering A correctly WITH B visible as an option heals the score
    const drill = () =>
      engine.submitAttempt({
        question: {
          id: "q",
          targetSkillId: "s.A",
          evidenceType: "recognition",
          choiceCount: 2,
          optionSkillIds: ["s.A", "s.B"],
          prompt: "Find A",
          isRetentionProbe: false,
        },
        selectedSkillId: "s.A",
        responseMs: 2000,
        activity: "contrast",
        sessionId: "sess",
        now: tick(),
      });
    drill();
    drill();
    expect(confusionCount(engine.confusion, "s.A", "s.B")).toBe(1); // 2 - 2x0.5
    drill();
    drill();
    expect(confusionCount(engine.confusion, "s.A", "s.B")).toBe(0);
    expect(topConfusionPairs(engine.confusion).length).toBe(0); // pattern gone
  });

  it("correct answers without the confused skill visible do NOT heal it", () => {
    const engine = makeEngine(testSkills(4));
    engine.bootstrapCategory("cat", undefined, tick());
    recordConfusion(engine.confusion, "s.A", "s.B", tick());
    engine.submitAttempt({
      question: {
        id: "q",
        targetSkillId: "s.A",
        evidenceType: "recognition",
        choiceCount: 2,
        optionSkillIds: ["s.A", "s.C"], // B not shown
        prompt: "Find A",
        isRetentionProbe: false,
      },
      selectedSkillId: "s.A",
      responseMs: 2000,
      activity: "test",
      sessionId: "sess",
      now: tick(),
    });
    expect(confusionCount(engine.confusion, "s.A", "s.B")).toBe(1); // untouched
  });

  it("detects strong two-way pairs (b/d style)", () => {
    const m: ConfusionMatrix = {};
    recordConfusion(m, "b", "d", 1);
    recordConfusion(m, "b", "d", 2);
    expect(isStrongPair(m, "b", "d", 2)).toBe(false); // one-way only
    recordConfusion(m, "d", "b", 3);
    recordConfusion(m, "d", "b", 4);
    expect(isStrongPair(m, "b", "d", 2)).toBe(true);
    const pairs = topConfusionPairs(m);
    expect(pairs[0]).toMatchObject({ a: "b", b: "d", count: 4, twoWay: true });
  });
});
