import type { EngineConfig } from "../config/constants";
import type { SkillDef, SkillState } from "./types";
import type { ConfusionMatrix } from "./confusion";
import { confusionCount } from "./confusion";
import { scoredPick, shuffle, type Rng } from "./rng";

/**
 * §28.5 adaptive answer-choice count. The TARGET skill's own weight decides
 * how many options appear. Difficulty steps back temporarily when performance
 * collapses at a higher option count (tracked per skill in SkillState).
 */
export function tierIndexForWeight(weight: number, cfg: EngineConfig): number {
  for (let i = 0; i < cfg.choiceTiers.length; i++) {
    if (weight >= cfg.choiceTiers[i].minWeight) return i;
  }
  return cfg.choiceTiers.length - 1;
}

export function choiceCountFor(state: SkillState, cfg: EngineConfig): number {
  const idx = tierIndexForWeight(state.weight, cfg);
  const effective = Math.max(0, idx - state.tierStepBack);
  return cfg.choiceTiers[effective].choices;
}

/** Update step-back tracking after an attempt on this skill. */
export function updateTierStepBack(state: SkillState, correct: boolean, cfg: EngineConfig): void {
  if (correct) {
    state.consecutiveWrongAtTier = 0;
    if (state.tierStepBack > 0) state.tierStepBack -= 1; // recover gradually
  } else {
    state.consecutiveWrongAtTier += 1;
    if (state.consecutiveWrongAtTier >= cfg.stepBackAfterConsecutiveWrong) {
      const idx = tierIndexForWeight(state.weight, cfg);
      if (idx - state.tierStepBack > 0) state.tierStepBack += 1;
      state.consecutiveWrongAtTier = 0;
    }
  }
}

/**
 * §28.7 distractor selection: not purely random. Prefer known confusion
 * partners (directed, against the target), then a mixture of secure and
 * medium-weight familiar skills. The immediately previous target is allowed.
 * Candidates must share the target's answer domain (same subject + display
 * kind) so options are renderable together and unambiguous.
 */
export function selectDistractors(
  target: SkillDef,
  candidates: { def: SkillDef; state: SkillState }[],
  confusion: ConfusionMatrix,
  count: number,
  cfg: EngineConfig,
  rng: Rng,
  opts: { relax?: boolean; exclude?: Set<string> } = {}
): SkillDef[] {
  const pool = candidates.filter(
    (c) =>
      c.def.id !== target.id &&
      c.def.subject === target.subject &&
      c.def.display.kind === target.display.kind &&
      // relax: same visual domain is enough when the strict pool is too small
      (opts.relax === true || c.def.skillType === target.skillType) &&
      c.state.status !== "locked" &&
      c.def.display.value !== target.display.value &&
      !(opts.exclude?.has(c.def.id) ?? false)
  );
  const picked: SkillDef[] = [];
  const remaining = [...pool];
  while (picked.length < count && remaining.length > 0) {
    const scores = remaining.map((c) => {
      const conf = confusionCount(confusion, target.id, c.def.id);
      let score = 1 + conf * cfg.confusionDistractorBoost;
      // familiar secure skills and medium-weight skills are good distractors
      if (c.state.status === "learned") score += 1;
      else if (c.state.weight <= 60) score += 0.5;
      return score;
    });
    const idx = scoredPick(scores, rng);
    picked.push(remaining[idx].def);
    remaining.splice(idx, 1);
  }
  return picked;
}

export function buildOptions(target: SkillDef, distractors: SkillDef[], rng: Rng): string[] {
  return shuffle([target.id, ...distractors.map((d) => d.id)], rng);
}
