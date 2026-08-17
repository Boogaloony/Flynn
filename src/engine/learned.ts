import type { EngineConfig } from "../config/constants";
import type { SkillState } from "./types";

/**
 * §7 learned status: weight <= threshold makes a skill ELIGIBLE, not learned.
 * Consistency evidence must also hold, and hysteresis prevents bouncing.
 */

/** Evidence value of the recent window; slow corrects count as weak evidence. */
function windowEvidence(state: SkillState, cfg: EngineConfig): number {
  const window = state.recent.slice(-cfg.consistencyWindow);
  let value = 0;
  for (const a of window) {
    if (!a.correct) continue;
    value += a.responseRatio > cfg.slowEvidenceRatio ? cfg.slowEvidenceValue : 1;
  }
  return value;
}

export function meetsConsistency(state: SkillState, cfg: EngineConfig): boolean {
  if (state.attempts < cfg.minAttemptsForLearned) return false;
  if (state.recent.length < cfg.consistencyWindow) return false;
  if (windowEvidence(state, cfg) < cfg.consistencyRequired) return false;
  if (state.evidenceTypesSeen.length < cfg.minEvidenceTypesForLearned) return false;
  return true;
}

/** Should this learning skill be promoted to learned right now? */
export function shouldPromote(state: SkillState, cfg: EngineConfig): boolean {
  return (
    state.status === "learning" &&
    state.weight <= cfg.learnedThreshold &&
    meetsConsistency(state, cfg)
  );
}

/**
 * Should learned status be revoked? Hysteresis: only after the weight rises
 * clearly past the revoke threshold, or repeated retention failures (§10).
 */
export function shouldRevoke(state: SkillState, cfg: EngineConfig): boolean {
  if (state.status !== "learned") return false;
  return (
    state.weight >= cfg.learnedRevokeThreshold ||
    state.retentionFailures >= cfg.retentionFailuresToRevoke
  );
}

export function promote(state: SkillState, now: number, cfg: EngineConfig): void {
  state.status = "learned";
  state.learnedAt = now;
  state.timesLearned += 1;
  state.retentionFailures = 0;
  state.reviewIntervalIndex = 0;
  state.nextReviewAt = now + cfg.retentionIntervalsMs[0];
}

export function revoke(state: SkillState): void {
  state.status = "learning";
  state.learnedAt = null;
  state.nextReviewAt = null;
  state.reviewIntervalIndex = 0;
  state.retentionFailures = 0;
}
