import { DEFAULT_CONFIG, type EngineConfig } from "../src/config/constants";
import { LearningEngine } from "../src/engine/engine";
import { createRng } from "../src/engine/rng";
import type { Question, SkillDef } from "../src/engine/types";

export function cfg(overrides: Partial<EngineConfig> = {}): EngineConfig {
  return { ...DEFAULT_CONFIG, ...overrides };
}

/** Simple test skills: one subject, one type, categories "cat". */
export function testSkills(n: number, category = "cat", skillType = "test.type"): SkillDef[] {
  const skills: SkillDef[] = [];
  for (let i = 0; i < n; i++) {
    const ch = String.fromCharCode(65 + i);
    skills.push({
      id: `s.${ch}`,
      subject: "test",
      category,
      skillType,
      label: `Skill ${ch}`,
      prompt: `Find ${ch}`,
      display: { kind: "text", value: ch },
      prerequisites: [],
      defaultOrder: i,
      evidenceType: "recognition",
    });
  }
  return skills;
}

export function makeEngine(
  skills: SkillDef[],
  config = cfg(),
  seed = 42
): LearningEngine {
  return new LearningEngine(skills, config, createRng(seed));
}

let clock = 1_000_000_000_000;
export function tick(ms = 30_000): number {
  clock += ms;
  return clock;
}

/** Answer a question; responseMs relative to a 5s preset unless given. */
export function answer(
  engine: LearningEngine,
  q: Question,
  opts: { correct?: boolean; responseMs?: number; selected?: string; now?: number } = {}
) {
  const correct = opts.correct ?? true;
  const selected =
    opts.selected ??
    (correct
      ? q.targetSkillId
      : q.optionSkillIds.find((id) => id !== q.targetSkillId) ??
        [...engine.defs.keys()].find((id) => id !== q.targetSkillId)!);
  return engine.submitAttempt({
    question: q,
    selectedSkillId: selected,
    responseMs: opts.responseMs ?? 2000,
    activity: "test",
    sessionId: "sess",
    now: opts.now ?? tick(),
  });
}

/** Drive a skill until it becomes learned (fast correct answers, focused). */
export function driveToLearned(engine: LearningEngine, skillId: string, maxIters = 60): void {
  for (let i = 0; i < maxIters; i++) {
    const state = engine.stateOf(skillId);
    if (state.status === "learned") return;
    const q = engine.nextQuestion({ focusedPractice: true, now: tick() });
    if (!q) throw new Error("no question");
    if (q.targetSkillId !== skillId) {
      // answer others correctly but do not force-focus them
      answer(engine, q, { correct: true, responseMs: 2000 });
      continue;
    }
    answer(engine, q, { correct: true, responseMs: 1000 });
  }
  if (engine.stateOf(skillId).status !== "learned") {
    throw new Error(`${skillId} did not reach learned in ${maxIters} iterations`);
  }
}
