/**
 * Every tunable constant of the adaptive engine lives here (spec §26.3).
 * Nothing in the engine hard-codes these values; tests construct variants.
 */

export interface ChoiceTier {
  /** Inclusive minimum target-skill weight for this tier. */
  minWeight: number;
  choices: number;
}

export interface EngineConfig {
  // §5 weight bounds
  weightMin: number;
  weightMax: number;
  /** Weight assigned to a freshly introduced skill. */
  newSkillWeight: number;

  // §5/§7 status thresholds
  /** Weight at or below which a skill is ELIGIBLE to be declared learned. */
  learnedThreshold: number;
  /** Hysteresis: learned status is only revoked once weight rises past this. */
  learnedRevokeThreshold: number;
  /** Weight at or below which a skill contributes to timing calibration (§6). */
  calibrationThreshold: number;
  /** §28.3: every introduced skill in a category must be below this before the
   *  next curriculum item may be introduced. */
  readinessThreshold: number;

  // §28.1 correct-answer multiplier range (multiplier IS the retained weight)
  correctMultiplierFast: number; // very fast fluent answer
  correctMultiplierSlow: number; // slow but correct answer
  /** responseRatio (= responseTime / expectedTime) at or below which the fast
   *  multiplier applies. */
  fastRatio: number;
  /** responseRatio at or above which the slow multiplier applies. */
  slowRatio: number;

  // §5/§28.1 wrong-answer rule
  wrongPenaltyBase: number;
  /** Added per additional consecutive error (mild escalation: +5,+6,+7,+8). */
  wrongPenaltyStep: number;
  wrongPenaltyMax: number;
  /** §28.1: optionally also penalise the skill the child wrongly selected. */
  penalizeSelectedDistractor: boolean;
  selectedDistractorPenalty: number;

  // §7 consistency requirements for learned status
  consistencyWindow: number; // look at the last N attempts
  consistencyRequired: number; // of which at least M must be correct
  minAttemptsForLearned: number;
  /** Distinct evidence types required before learned can be granted. */
  minEvidenceTypesForLearned: number;
  /** Correct answers slower than this responseRatio count as weak evidence. */
  slowEvidenceRatio: number;
  /** Weak (very slow) correct answers count as this fraction of a correct. */
  slowEvidenceValue: number;
  /** Retention failures that force revocation of learned status (§10). */
  retentionFailuresToRevoke: number;

  // §8 active learning set
  activeSetSize: number;
  activeSetMultiplier: number;
  /** Selection-only boost for skills whose LAST attempt was wrong, so they
   *  come back around sooner. Real weights are never changed by this. */
  wrongLastTimeMultiplier: number;
  /** Anti-repetition: max consecutive identical targets in focused mode. */
  maxConsecutiveSameTarget: number;

  // §6 timing calibration
  /** Cold-start expected response time (seconds) per skill type; falls back
   *  to presetExpectedSecondsDefault when a type is not listed. */
  presetExpectedSeconds: Record<string, number>;
  presetExpectedSecondsDefault: number;
  /** Samples needed before a baseline level is used at all. */
  timingMinSamples: { skill: number; skillType: number; subject: number; overall: number };
  /** Samples at which calibration confidence reaches 1.0 (linear ramp). */
  timingConfidenceSamples: number;
  /** Rolling window: only the most recent N samples feed the median. */
  timingWindow: number;
  /** Fraction trimmed from each end before taking the median (outliers, §6). */
  timingTrimFraction: number;
  minAttemptsForCalibrationSource: number;

  // §10 retention
  retentionIntervalsMs: number[];
  /** Selection score given to a learned skill whose retention probe is due. */
  retentionProbeScore: number;
  /** Base selection score of a learned skill that is not yet due (review pool). */
  reviewPoolScore: number;
  /** A retention answer at or under this responseRatio counts as "fast". */
  retentionFastRatio: number;

  // §28.5 adaptive answer choices (ordered highest minWeight first)
  choiceTiers: ChoiceTier[];
  /** Step difficulty back one tier after this many consecutive wrong answers
   *  at the current option count. */
  stepBackAfterConsecutiveWrong: number;

  // §28.8 reward mode
  rewardStreakLength: number;

  /** §9: size of the very small starting set introduced per category. */
  bootstrapSkillsPerCategory: number;

  // §12/§28.7 distractor selection
  /** Multiplier applied to a candidate's score per directed confusion event
   *  against the current target. */
  confusionDistractorBoost: number;
  /** Directed confusion count at which a pair is considered "strong". */
  strongConfusionCount: number;
  /** Amount a directed confusion score heals per correct discrimination
   *  (target answered correctly while the confused skill was an option). */
  confusionRecovery: number;
  /** Pair strength required before Fix Mix-ups mode is offered. */
  minConfusionForContrast: number;
  /** Questions per Fix Mix-ups (contrast) session. */
  contrastSessionLength: number;

  // §20 manual curriculum placement
  /** "Already knows": skill enters practice at this weight — low enough not
   *  to block new introductions, still verified through normal practice. */
  markKnownWeight: number;
  /** "Currently learning": enters partway down but above the readiness
   *  threshold, so it blocks new introductions until it improves. */
  markLearningWeight: number;
}

export const DEFAULT_CONFIG: EngineConfig = {
  weightMin: 1,
  weightMax: 100,
  newSkillWeight: 100,

  learnedThreshold: 10,
  learnedRevokeThreshold: 25,
  calibrationThreshold: 20,
  readinessThreshold: 30,

  correctMultiplierFast: 0.7,
  correctMultiplierSlow: 0.9,
  fastRatio: 0.5,
  slowRatio: 2.0,

  wrongPenaltyBase: 5,
  wrongPenaltyStep: 1,
  wrongPenaltyMax: 8,
  penalizeSelectedDistractor: true,
  selectedDistractorPenalty: 5,

  consistencyWindow: 6,
  consistencyRequired: 5,
  minAttemptsForLearned: 8,
  minEvidenceTypesForLearned: 1,
  slowEvidenceRatio: 1.75,
  slowEvidenceValue: 0.5,
  retentionFailuresToRevoke: 2,

  activeSetSize: 3,
  activeSetMultiplier: 3,
  wrongLastTimeMultiplier: 2,
  maxConsecutiveSameTarget: 2,

  presetExpectedSeconds: {
    "letter.recognition": 4,
    "letter.caseMatch": 5,
    "letter.soundToSymbol": 5,
    "number.recognition": 4,
    "quantity.counting": 7,
    "quantity.numeralMatch": 6,
    "colour.identification": 3.5,
    "math.addition.singleDigit": 8,
    "math.addition.twoDigit": 15,
  },
  presetExpectedSecondsDefault: 5,
  timingMinSamples: { skill: 5, skillType: 8, subject: 10, overall: 10 },
  timingConfidenceSamples: 20,
  timingWindow: 30,
  timingTrimFraction: 0.1,
  minAttemptsForCalibrationSource: 4,

  retentionIntervalsMs: [
    1 * 24 * 3600_000,
    3 * 24 * 3600_000,
    7 * 24 * 3600_000,
    14 * 24 * 3600_000,
    30 * 24 * 3600_000,
    60 * 24 * 3600_000,
  ],
  retentionProbeScore: 40,
  reviewPoolScore: 2,
  retentionFastRatio: 1.0,

  choiceTiers: [
    { minWeight: 66, choices: 2 },
    { minWeight: 51, choices: 3 },
    { minWeight: 36, choices: 4 },
    { minWeight: 0, choices: 6 },
  ],
  stepBackAfterConsecutiveWrong: 2,

  rewardStreakLength: 10,

  bootstrapSkillsPerCategory: 3,

  confusionDistractorBoost: 1.5,
  strongConfusionCount: 2,
  confusionRecovery: 0.5,
  minConfusionForContrast: 2,
  contrastSessionLength: 10,

  markKnownWeight: 20,
  markLearningWeight: 50,
};
