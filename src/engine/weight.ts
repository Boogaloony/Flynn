import type { EngineConfig } from "../config/constants";

export function clampWeight(w: number, cfg: EngineConfig): number {
  return Math.min(cfg.weightMax, Math.max(cfg.weightMin, w));
}

/**
 * §6/§28.1 — map responseRatio (responseTime / expectedTime) to the
 * correct-answer multiplier. The multiplier IS the retained weight fraction:
 * very fast -> correctMultiplierFast (~0.70), slow -> correctMultiplierSlow
 * (~0.90), linear interpolation between fastRatio and slowRatio. Monotonic.
 */
export function correctMultiplier(responseRatio: number, cfg: EngineConfig): number {
  const { correctMultiplierFast: fast, correctMultiplierSlow: slow, fastRatio, slowRatio } = cfg;
  if (!isFinite(responseRatio) || responseRatio < 0) return slow;
  if (responseRatio <= fastRatio) return fast;
  if (responseRatio >= slowRatio) return slow;
  const t = (responseRatio - fastRatio) / (slowRatio - fastRatio);
  return fast + t * (slow - fast);
}

/** §5 correct answer: multiplicative reduction, clamped. */
export function applyCorrect(
  weight: number,
  responseRatio: number,
  cfg: EngineConfig
): { weight: number; multiplier: number } {
  const multiplier = correctMultiplier(responseRatio, cfg);
  return { weight: clampWeight(weight * multiplier, cfg), multiplier };
}

/**
 * §5/§28.1 wrong answer: gradual additive penalty with mild consecutive-error
 * escalation (+5, +6, +7, +8 by default), clamped.
 * `consecutiveWrongBefore` is the number of consecutive errors before this one.
 */
export function wrongPenalty(consecutiveWrongBefore: number, cfg: EngineConfig): number {
  const p = cfg.wrongPenaltyBase + consecutiveWrongBefore * cfg.wrongPenaltyStep;
  return Math.min(cfg.wrongPenaltyMax, p);
}

export function applyWrong(
  weight: number,
  consecutiveWrongBefore: number,
  cfg: EngineConfig
): { weight: number; penalty: number } {
  const penalty = wrongPenalty(consecutiveWrongBefore, cfg);
  return { weight: clampWeight(weight + penalty, cfg), penalty };
}
