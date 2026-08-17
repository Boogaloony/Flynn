import type { EngineConfig } from "../config/constants";
import type { SkillState } from "./types";

/**
 * §10 retention and forgetting. Learned skills stay in a low-probability
 * review pool and receive deliberate probes at increasing intervals.
 */

export function isProbeDue(state: SkillState, now: number): boolean {
  return state.status === "learned" && state.nextReviewAt !== null && now >= state.nextReviewAt;
}

/** Fast correct probe extends the interval; slow correct repeats it. */
export function onRetentionCorrect(
  state: SkillState,
  responseRatio: number,
  now: number,
  cfg: EngineConfig
): void {
  state.retentionFailures = 0;
  if (responseRatio <= cfg.retentionFastRatio) {
    state.reviewIntervalIndex = Math.min(
      state.reviewIntervalIndex + 1,
      cfg.retentionIntervalsMs.length - 1
    );
  }
  state.nextReviewAt = now + cfg.retentionIntervalsMs[state.reviewIntervalIndex];
}

/**
 * Wrong probe: weight was already raised by the normal wrong-answer rule.
 * Shorten the interval and count the failure; repeated failures revoke
 * learned status (handled by learned.shouldRevoke) which returns the skill
 * to the active learning pool automatically via its now-high weight.
 */
export function onRetentionWrong(state: SkillState, now: number, cfg: EngineConfig): void {
  state.retentionFailures += 1;
  state.reviewIntervalIndex = Math.max(0, state.reviewIntervalIndex - 2);
  state.nextReviewAt = now + cfg.retentionIntervalsMs[state.reviewIntervalIndex];
}
