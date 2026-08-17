import type { EngineConfig } from "../config/constants";
import type { SkillState } from "./types";
import { isProbeDue } from "./retention";
import { scoredPick, type Rng } from "./rng";

/**
 * §8/§28.6 target selection.
 *
 * - The active set = the N highest-weight introduced learning skills; their
 *   selection scores are multiplied so they dominate without excluding review.
 * - Learned skills sit in a low-probability review pool, boosted when a
 *   retention probe is due (§10).
 * - The immediately previous target is excluded from target selection in
 *   normal mode (§28.6) but stays eligible as a distractor.
 * - Focused-practice mode disables the exclusion but still forbids more than
 *   maxConsecutiveSameTarget in a row (§8 anti-repetition).
 */

export interface SelectionContext {
  previousTargetId: string | null;
  /** How many times the previous target has been the target consecutively. */
  consecutiveSameTarget: number;
  focusedPractice: boolean;
}

export function activeSet(states: SkillState[], cfg: EngineConfig): Set<string> {
  const learning = states
    .filter((s) => s.status === "learning")
    .sort((a, b) => b.weight - a.weight)
    .slice(0, cfg.activeSetSize);
  return new Set(learning.map((s) => s.skillId));
}

export function selectionScore(
  state: SkillState,
  active: Set<string>,
  now: number,
  cfg: EngineConfig
): number {
  if (state.status === "locked") return 0;
  // a skill missed on its most recent attempt comes back around sooner;
  // selection-only, the real weight is untouched
  const last = state.recent[state.recent.length - 1];
  const missedBoost = last && !last.correct ? cfg.wrongLastTimeMultiplier : 1;
  if (state.status === "learned") {
    const base = isProbeDue(state, now) ? cfg.retentionProbeScore : cfg.reviewPoolScore;
    return base * missedBoost;
  }
  const base = state.weight;
  return (active.has(state.skillId) ? base * cfg.activeSetMultiplier : base) * missedBoost;
}

export function selectTarget(
  states: SkillState[],
  ctx: SelectionContext,
  now: number,
  cfg: EngineConfig,
  rng: Rng
): SkillState | null {
  const introduced = states.filter((s) => s.status !== "locked");
  if (introduced.length === 0) return null;

  let eligible = introduced;
  if (!ctx.focusedPractice && ctx.previousTargetId !== null && introduced.length > 1) {
    eligible = introduced.filter((s) => s.skillId !== ctx.previousTargetId);
  } else if (
    ctx.focusedPractice &&
    ctx.previousTargetId !== null &&
    ctx.consecutiveSameTarget >= cfg.maxConsecutiveSameTarget &&
    introduced.length > 1
  ) {
    eligible = introduced.filter((s) => s.skillId !== ctx.previousTargetId);
  }

  const active = activeSet(states, cfg);
  const scores = eligible.map((s) => selectionScore(s, active, now, cfg));
  const idx = scoredPick(scores, rng);
  return eligible[idx];
}
