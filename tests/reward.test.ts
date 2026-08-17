import { describe, expect, it } from "vitest";
import { RewardSession } from "../src/engine/reward";
import { answer, makeEngine, testSkills, tick } from "./helpers";

function setupEngine() {
  const engine = makeEngine(testSkills(6));
  engine.bootstrapCategory("cat", undefined, tick());
  // A, B established; C secure-ish; D is the current new skill
  engine.stateOf("s.A").weight = 8;
  engine.stateOf("s.B").weight = 12;
  engine.stateOf("s.C").weight = 20;
  engine.introduceNext("cat", undefined, tick(), true); // s.D at weight 100
  return engine;
}

describe("Reward Mode (§28.8, §28.10)", () => {
  it("uses no more than one current new skill, at most once per sequence", () => {
    const engine = setupEngine();
    const session = new RewardSession(engine, 10);
    let newSkillTargets = 0;
    for (let i = 0; i < 30; i++) {
      const q = session.nextQuestion(tick());
      expect(q).not.toBeNull();
      if (q!.targetSkillId === "s.D") newSkillTargets++;
      const r = answer(engine, q!, { correct: true, responseMs: 100000 });
      session.recordAnswer(r.correct);
      engine.stateOf("s.D").weight = 100; // keep D "new" throughout
    }
    expect(newSkillTargets).toBeLessThanOrEqual(1);
  });

  it("succeeds only after 10 consecutive correct answers", () => {
    const engine = setupEngine();
    const session = new RewardSession(engine, 10);
    for (let i = 0; i < 9; i++) {
      const q = session.nextQuestion(tick())!;
      session.recordAnswer(answer(engine, q).correct);
    }
    expect(session.won).toBe(false);
    expect(session.streak).toBe(9);
    const q = session.nextQuestion(tick())!;
    session.recordAnswer(answer(engine, q).correct);
    expect(session.won).toBe(true);
  });

  it("a wrong answer resets only the streak; the Attempt and adaptive updates remain (§28.10)", () => {
    const engine = setupEngine();
    const session = new RewardSession(engine, 10);
    for (let i = 0; i < 5; i++) {
      const q = session.nextQuestion(tick())!;
      session.recordAnswer(answer(engine, q).correct);
    }
    expect(session.streak).toBe(5);

    const q = session.nextQuestion(tick())!;
    const target = engine.stateOf(q.targetSkillId);
    const weightBefore = target.weight;
    const attemptsBefore = target.attempts;
    const r = answer(engine, q, { correct: false });
    session.recordAnswer(r.correct);

    expect(session.streak).toBe(0); // streak reset
    expect(target.attempts).toBe(attemptsBefore + 1); // attempt retained
    expect(target.weight).toBeGreaterThan(weightBefore); // adaptive update applied
    expect(r.attempt).toBeDefined();
  });

  it("after a reset the new skill may appear once again in the fresh sequence", () => {
    const engine = setupEngine();
    const session = new RewardSession(engine, 10);
    let phase = 0;
    let dInPhase = [0, 0];
    for (let i = 0; i < 80; i++) {
      const q = session.nextQuestion(tick())!;
      if (q.targetSkillId === "s.D") dInPhase[phase]++;
      const forceWrong = phase === 0 && i === 40;
      const r = answer(engine, q, { correct: !forceWrong, responseMs: 100000 });
      session.recordAnswer(r.correct);
      if (forceWrong) phase = 1;
      engine.stateOf("s.D").weight = 100;
    }
    expect(dInPhase[0]).toBeLessThanOrEqual(1);
    expect(dInPhase[1]).toBeLessThanOrEqual(1);
  });
});
