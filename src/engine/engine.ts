import type { EngineConfig } from "../config/constants";
import type {
  Attempt,
  AttemptInput,
  AttemptResult,
  Question,
  SkillDef,
  SkillState,
  TimingState,
} from "./types";
import { applyCorrect, applyWrong, clampWeight } from "./weight";
import {
  emptyTimingState,
  expectedTimeMs,
  migrateTimingState,
  recordTimingSample,
  robustEstimate,
} from "./timing";
import { promote, revoke, shouldPromote, shouldRevoke } from "./learned";
import { isProbeDue, onRetentionCorrect, onRetentionWrong } from "./retention";
import {
  recordConfusion,
  reduceConfusion,
  topConfusionPairs,
  type ConfusionMatrix,
} from "./confusion";
import { selectTarget } from "./selection";
import { buildOptions, choiceCountFor, selectDistractors, updateTierStepBack } from "./choices";
import { introduce, markKnown, markLearning, nextIntroducible, orderedSkills } from "./curriculum";
import type { Rng } from "./rng";

/** Serialisable engine state (per child). Raw attempts live in persistence. */
export interface EngineSnapshot {
  states: Record<string, SkillState>;
  confusion: ConfusionMatrix;
  timing: TimingState;
  previousTargetId: string | null;
  consecutiveSameTarget: number;
  questionCounter: number;
}

export interface NextQuestionOpts {
  focusedPractice?: boolean;
  /** Extra eligibility filter (reward mode, custom modes). */
  allowSkill?: (state: SkillState) => boolean;
  now?: number;
}

/**
 * The central learning engine (§1: games are presentation mechanisms; this
 * class owns all learning state). One instance per child profile.
 */
export class LearningEngine {
  readonly cfg: EngineConfig;
  readonly defs: Map<string, SkillDef>;
  readonly states: Map<string, SkillState>;
  readonly confusion: ConfusionMatrix;
  readonly timing: TimingState;
  previousTargetId: string | null;
  private consecutiveSameTarget: number;
  private questionCounter: number;
  private rng: Rng;

  constructor(defs: SkillDef[], cfg: EngineConfig, rng: Rng, snapshot?: Partial<EngineSnapshot>) {
    this.cfg = cfg;
    this.rng = rng;
    this.defs = new Map(defs.map((d) => [d.id, d]));
    this.states = new Map();
    for (const d of defs) {
      const saved = snapshot?.states?.[d.id];
      this.states.set(d.id, saved ?? freshState(d.id));
    }
    this.confusion = snapshot?.confusion ?? {};
    this.timing = snapshot?.timing ? migrateTimingState(snapshot.timing) : emptyTimingState();
    this.previousTargetId = snapshot?.previousTargetId ?? null;
    this.consecutiveSameTarget = snapshot?.consecutiveSameTarget ?? 0;
    this.questionCounter = snapshot?.questionCounter ?? 0;
  }

  stateOf(skillId: string): SkillState {
    const s = this.states.get(skillId);
    if (!s) throw new Error(`Unknown skill: ${skillId}`);
    return s;
  }

  defOf(skillId: string): SkillDef {
    const d = this.defs.get(skillId);
    if (!d) throw new Error(`Unknown skill: ${skillId}`);
    return d;
  }

  allStates(): SkillState[] {
    return [...this.states.values()];
  }

  introducedStates(): SkillState[] {
    return this.allStates().filter((s) => s.status !== "locked");
  }

  expectedMsFor(skillId: string): number {
    return expectedTimeMs(this.defOf(skillId), this.timing, this.cfg);
  }

  // ---- report helpers (facade for the parent UI) ------------------------

  /** Robust typical response time for one skill, or null with too little data. */
  typicalTimeMs(skillId: string): number | null {
    return robustEstimate(this.timing.bySkill[skillId] ?? [], this.cfg);
  }

  topConfusionPairs(limit = 10) {
    return topConfusionPairs(this.confusion, limit);
  }

  /** A category's skills in effective introduction order (parent order applied). */
  orderedSkillsFor(category: string, parentOrder: string[] | undefined): SkillDef[] {
    return orderedSkills([...this.defs.values()], category, parentOrder);
  }

  // ---- curriculum -------------------------------------------------------

  /** §9 bootstrap: introduce the small starting set for a category. */
  bootstrapCategory(category: string, parentOrder: string[] | undefined, now: number): SkillDef[] {
    const introduced: SkillDef[] = [];
    for (let i = 0; i < this.cfg.bootstrapSkillsPerCategory; i++) {
      const def = nextIntroducible(
        [...this.defs.values()],
        this.states,
        category,
        parentOrder,
        this.cfg,
        true
      );
      if (!def) break;
      introduce(this.stateOf(def.id), now, this.cfg);
      introduced.push(def);
    }
    return introduced;
  }

  /** Introduce the next curriculum skill in a category (§28.3). */
  introduceNext(
    category: string,
    parentOrder: string[] | undefined,
    now: number,
    override = false
  ): SkillDef | null {
    const def = nextIntroducible(
      [...this.defs.values()],
      this.states,
      category,
      parentOrder,
      this.cfg,
      override
    );
    if (!def) return null;
    introduce(this.stateOf(def.id), now, this.cfg);
    return def;
  }

  peekNext(category: string, parentOrder: string[] | undefined, override = false): SkillDef | null {
    return nextIntroducible(
      [...this.defs.values()],
      this.states,
      category,
      parentOrder,
      this.cfg,
      override
    );
  }

  markKnown(skillId: string, now: number): void {
    markKnown(this.stateOf(skillId), now, this.cfg);
  }

  markLearning(skillId: string, now: number): void {
    markLearning(this.stateOf(skillId), now, this.cfg);
  }

  /**
   * §20 reset: wipe a skill's evidence and start it over as a brand-new
   * learning skill (weight 100). It does NOT lock the skill again — a parent
   * resetting "A" expects it back in practice, not gone from the curriculum.
   */
  resetSkill(skillId: string, now = Date.now()): void {
    const fresh = freshState(skillId);
    introduce(fresh, now, this.cfg);
    this.states.set(skillId, fresh);
  }

  // ---- question generation ---------------------------------------------

  nextQuestion(opts: NextQuestionOpts = {}): Question | null {
    const now = opts.now ?? Date.now();
    let pool = this.allStates();
    if (opts.allowSkill) pool = pool.filter((s) => s.status === "locked" || opts.allowSkill!(s));

    const target = selectTarget(
      pool,
      {
        previousTargetId: this.previousTargetId,
        consecutiveSameTarget: this.consecutiveSameTarget,
        focusedPractice: opts.focusedPractice ?? false,
      },
      now,
      this.cfg,
      this.rng
    );
    if (!target) return null;

    const def = this.defOf(target.skillId);
    const desired = choiceCountFor(target, this.cfg);
    const candidates = this.allStates().map((s) => ({ def: this.defOf(s.skillId), state: s }));

    let distractors = selectDistractors(
      def,
      candidates,
      this.confusion,
      desired - 1,
      this.cfg,
      this.rng
    );
    if (distractors.length < desired - 1) {
      const more = selectDistractors(
        def,
        candidates,
        this.confusion,
        desired - 1 - distractors.length,
        this.cfg,
        this.rng,
        { relax: true, exclude: new Set(distractors.map((d) => d.id)) }
      );
      distractors = [...distractors, ...more];
    }

    if (target.skillId === this.previousTargetId) this.consecutiveSameTarget += 1;
    else this.consecutiveSameTarget = 1;
    this.previousTargetId = target.skillId;
    this.questionCounter += 1;

    return {
      id: `q-${now}-${this.questionCounter}`,
      targetSkillId: def.id,
      evidenceType: def.evidenceType,
      choiceCount: distractors.length + 1,
      optionSkillIds: buildOptions(def, distractors, this.rng),
      prompt: def.prompt,
      isRetentionProbe: isProbeDue(target, now),
    };
  }

  /**
   * §12 contrast drill (Fix Mix-ups): a two-option question over exactly the
   * confused pair. Uses the seeded RNG and the normal anti-repetition state,
   * so games never construct Question objects themselves.
   */
  contrastQuestion(a: string, b: string, now = Date.now()): Question {
    let targetId = this.rng.next() < 0.5 ? a : b;
    if (targetId === this.previousTargetId && this.consecutiveSameTarget >= 2) {
      targetId = targetId === a ? b : a;
    }
    if (targetId === this.previousTargetId) this.consecutiveSameTarget += 1;
    else this.consecutiveSameTarget = 1;
    this.previousTargetId = targetId;
    this.questionCounter += 1;

    const def = this.defOf(targetId);
    return {
      id: `q-contrast-${now}-${this.questionCounter}`,
      targetSkillId: targetId,
      evidenceType: def.evidenceType,
      choiceCount: 2,
      optionSkillIds: this.rng.next() < 0.5 ? [a, b] : [b, a],
      prompt: def.prompt,
      isRetentionProbe: false,
    };
  }

  // ---- attempt processing ----------------------------------------------

  submitAttempt(input: AttemptInput): AttemptResult {
    const now = input.now ?? Date.now();
    const q = input.question;
    const def = this.defOf(q.targetSkillId);
    const state = this.stateOf(q.targetSkillId);
    const correct = input.selectedSkillId === q.targetSkillId;
    const weightBefore = state.weight;

    const expected = expectedTimeMs(def, this.timing, this.cfg);
    const responseRatio = input.responseMs / expected;

    let multiplierOrPenalty: number;
    if (correct) {
      const r = applyCorrect(state.weight, responseRatio, this.cfg);
      state.weight = r.weight;
      multiplierOrPenalty = r.multiplier;
      state.consecutiveWrong = 0;
      state.correct += 1;
      if (!state.evidenceTypesSeen.includes(q.evidenceType)) {
        state.evidenceTypesSeen.push(q.evidenceType);
      }
      // §12 earned recovery: picking the target correctly while a previously
      // confused skill is visible heals that confusion score
      for (const optId of q.optionSkillIds) {
        if (optId !== q.targetSkillId) {
          reduceConfusion(this.confusion, q.targetSkillId, optId, this.cfg.confusionRecovery);
        }
      }
    } else {
      const r = applyWrong(state.weight, state.consecutiveWrong, this.cfg);
      state.weight = r.weight;
      multiplierOrPenalty = r.penalty;
      state.consecutiveWrong += 1;
      // §28.2 directed confusion is recorded independently of weights
      if (input.selectedSkillId && this.defs.has(input.selectedSkillId)) {
        recordConfusion(this.confusion, q.targetSkillId, input.selectedSkillId, now);
        if (this.cfg.penalizeSelectedDistractor) {
          const sel = this.stateOf(input.selectedSkillId);
          if (sel.status !== "locked") {
            sel.weight = clampWeight(sel.weight + this.cfg.selectedDistractorPenalty, this.cfg);
          }
        }
      }
    }

    state.attempts += 1;
    state.recent.push({ correct, responseRatio, at: now });
    if (state.recent.length > this.cfg.consistencyWindow * 3) {
      state.recent.splice(0, state.recent.length - this.cfg.consistencyWindow * 2);
    }
    updateTierStepBack(state, correct, this.cfg);

    // retention probes (§10)
    if (q.isRetentionProbe && state.status === "learned") {
      if (correct) onRetentionCorrect(state, responseRatio, now, this.cfg);
      else onRetentionWrong(state, now, this.cfg);
    }

    // learned transitions (§7) with hysteresis
    let becameLearned = false;
    let learnedRevoked = false;
    if (shouldPromote(state, this.cfg)) {
      promote(state, now, this.cfg);
      becameLearned = true;
    } else if (shouldRevoke(state, this.cfg)) {
      revoke(state);
      learnedRevoked = true;
    }

    // timing calibration only from secure fluent evidence (§6)
    recordTimingSample(this.timing, def, state, input.responseMs, correct, now, this.cfg);

    const attempt: Attempt = {
      id: `a-${now}-${this.questionCounter}-${Math.floor(this.rng.next() * 1e6)}`,
      childId: input.childId ?? "",
      skillId: def.id,
      evidenceType: q.evidenceType,
      activity: input.activity,
      difficultyBand: def.skillType,
      presentedAt: input.presentedAt ?? now - input.responseMs,
      instructionEndedAt: now - input.responseMs,
      answeredAt: now,
      responseMs: input.responseMs,
      correct,
      selectedSkillId: input.selectedSkillId,
      correctSkillId: q.targetSkillId,
      weightBefore,
      weightAfter: state.weight,
      multiplierOrPenalty,
      sessionId: input.sessionId,
      choiceCount: q.choiceCount,
      distractorIds: q.optionSkillIds.filter((id) => id !== q.targetSkillId),
      isRetentionProbe: q.isRetentionProbe,
      isRewardMode: input.isRewardMode ?? false,
    };

    return {
      correct,
      weightBefore,
      weightAfter: state.weight,
      multiplierOrPenalty,
      responseRatio,
      becameLearned,
      learnedRevoked,
      attempt,
    };
  }

  serialize(): EngineSnapshot {
    return {
      states: Object.fromEntries(this.states),
      confusion: this.confusion,
      timing: this.timing,
      previousTargetId: this.previousTargetId,
      consecutiveSameTarget: this.consecutiveSameTarget,
      questionCounter: this.questionCounter,
    };
  }
}

export function freshState(skillId: string): SkillState {
  return {
    skillId,
    status: "locked",
    weight: 0,
    introducedAt: null,
    learnedAt: null,
    attempts: 0,
    correct: 0,
    consecutiveWrong: 0,
    recent: [],
    evidenceTypesSeen: [],
    reviewIntervalIndex: 0,
    nextReviewAt: null,
    retentionFailures: 0,
    consecutiveWrongAtTier: 0,
    tierStepBack: 0,
    timesLearned: 0,
  };
}
