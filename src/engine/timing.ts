import type { EngineConfig } from "../config/constants";
import type { RatioSample, SkillDef, SkillState, TimingSample, TimingState } from "./types";

/**
 * §6 personalised timing calibration.
 *
 * Expected response time starts from safe per-skill-type presets and blends
 * toward the child's own robust baseline as evidence accumulates:
 *   expected = preset * (1 - confidence) + baseline * confidence
 *
 * Levels of specificity (most specific usable level wins):
 *  - skill and skillType levels store RAW response times, so a difficulty
 *    band like "math.addition.twoDigit" keeps its own expectation.
 *  - subject and overall levels store response RATIOS (responseMs / preset of
 *    the task that produced them). Falling back to these levels scales the
 *    current task's preset by the child's personal speed factor instead of
 *    transplanting absolute times across incomparable tasks ("compare like
 *    with like").
 *
 * All baselines use a trimmed rolling median so a distracted child's extreme
 * outliers do not distort them.
 */

export function emptyTimingState(): TimingState {
  return { bySkill: {}, bySkillType: {}, bySubject: {}, overall: [] };
}

function trimmedMedian(values: number[], cfg: EngineConfig): number | null {
  if (values.length === 0) return null;
  const recent = values.slice(-cfg.timingWindow).sort((a, b) => a - b);
  const trim = Math.floor(recent.length * cfg.timingTrimFraction);
  const trimmed = recent.slice(trim, recent.length - trim);
  const arr = trimmed.length > 0 ? trimmed : recent;
  const mid = Math.floor(arr.length / 2);
  return arr.length % 2 === 1 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2;
}

export function robustEstimate(samples: TimingSample[], cfg: EngineConfig): number | null {
  return trimmedMedian(samples.map((s) => s.responseMs), cfg);
}

export function presetExpectedMs(skillType: string, cfg: EngineConfig): number {
  const sec = cfg.presetExpectedSeconds[skillType] ?? cfg.presetExpectedSecondsDefault;
  return sec * 1000;
}

/**
 * Expected response time (ms) for a skill (§6 gradual calibration).
 */
export function expectedTimeMs(skill: SkillDef, timing: TimingState, cfg: EngineConfig): number {
  const preset = presetExpectedMs(skill.skillType, cfg);
  const confidence = (n: number) => Math.min(1, n / cfg.timingConfidenceSamples);

  // raw-time levels: this skill, then this skill type / difficulty band
  const rawLevels: { samples: TimingSample[]; min: number }[] = [
    { samples: timing.bySkill[skill.id] ?? [], min: cfg.timingMinSamples.skill },
    { samples: timing.bySkillType[skill.skillType] ?? [], min: cfg.timingMinSamples.skillType },
  ];
  for (const level of rawLevels) {
    if (level.samples.length >= level.min) {
      const baseline = robustEstimate(level.samples, cfg);
      if (baseline !== null) {
        const c = confidence(level.samples.length);
        return preset * (1 - c) + baseline * c;
      }
    }
  }

  // ratio levels: subject, then overall — scale THIS task's preset by the
  // child's personal speed factor
  const ratioLevels: { samples: RatioSample[]; min: number }[] = [
    { samples: timing.bySubject[skill.subject] ?? [], min: cfg.timingMinSamples.subject },
    { samples: timing.overall, min: cfg.timingMinSamples.overall },
  ];
  for (const level of ratioLevels) {
    if (level.samples.length >= level.min) {
      const ratio = trimmedMedian(level.samples.map((s) => s.ratio), cfg);
      if (ratio !== null) {
        const c = confidence(level.samples.length);
        return preset * (1 - c) + preset * ratio * c;
      }
    }
  }
  return preset;
}

/**
 * Record a calibration sample. Only fluent evidence feeds calibration: the
 * answer must be correct and come from a secure skill (weight at or below the
 * calibration threshold with enough attempts, §6).
 */
export function recordTimingSample(
  timing: TimingState,
  skill: SkillDef,
  state: SkillState,
  responseMs: number,
  correct: boolean,
  now: number,
  cfg: EngineConfig
): void {
  if (!correct) return;
  if (state.weight > cfg.calibrationThreshold) return;
  if (state.attempts < cfg.minAttemptsForCalibrationSource) return;

  const cap = (arr: unknown[]) => {
    if (arr.length > cfg.timingWindow * 2) arr.splice(0, arr.length - cfg.timingWindow);
  };
  const raw: TimingSample = { responseMs, at: now };
  (timing.bySkill[skill.id] ??= []).push(raw);
  cap(timing.bySkill[skill.id]);
  (timing.bySkillType[skill.skillType] ??= []).push(raw);
  cap(timing.bySkillType[skill.skillType]);

  const ratioSample: RatioSample = {
    ratio: responseMs / presetExpectedMs(skill.skillType, cfg),
    at: now,
  };
  (timing.bySubject[skill.subject] ??= []).push(ratioSample);
  cap(timing.bySubject[skill.subject]);
  timing.overall.push(ratioSample);
  cap(timing.overall);
}

/**
 * Migrate a persisted timing state from the legacy format, where subject and
 * overall levels stored the ratio scaled x1000 inside `responseMs`.
 */
export function migrateTimingState(t: TimingState): TimingState {
  const fix = (arr: (RatioSample | { responseMs: number; at: number })[]): RatioSample[] =>
    arr.map((s) => ("ratio" in s ? s : { ratio: s.responseMs / 1000, at: s.at }));
  for (const key of Object.keys(t.bySubject)) t.bySubject[key] = fix(t.bySubject[key]);
  t.overall = fix(t.overall);
  return t;
}
