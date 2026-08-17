import type { LearningEngine } from "./engine";
import type { Question, SkillState } from "./types";

/**
 * §28.8 Reward Mode: a streak challenge built on mostly developed skills,
 * with AT MOST one current "new" skill, appearing no more than once per
 * sequence. A wrong answer resets only the streak counter — every answer
 * still records a normal Attempt and updates weights/confusion (the caller
 * submits through the engine as usual).
 */
export class RewardSession {
  streak = 0;
  won = false;
  private newSkillUsedThisSequence = false;
  private readonly allowedNewSkillId: string | null;

  constructor(
    private engine: LearningEngine,
    readonly streakLength: number,
    /** Optional extra eligibility filter (e.g. enabled subjects), ANDed in. */
    private allowExtra?: (s: SkillState) => boolean
  ) {
    // The single permitted "new" skill: the most recently introduced skill
    // still above the readiness threshold (§28.3's current new skill).
    const cfg = engine.cfg;
    const newSkills = engine
      .introducedStates()
      .filter((s) => s.status === "learning" && s.weight >= cfg.readinessThreshold)
      .sort((a, b) => (b.introducedAt ?? 0) - (a.introducedAt ?? 0));
    this.allowedNewSkillId = newSkills[0]?.skillId ?? null;
  }

  private allowSkill = (s: SkillState): boolean => {
    if (this.allowExtra && !this.allowExtra(s)) return false;
    if (s.status === "learned") return true;
    if (s.weight < this.engine.cfg.readinessThreshold) return true;
    return s.skillId === this.allowedNewSkillId && !this.newSkillUsedThisSequence;
  };

  nextQuestion(now = Date.now()): Question | null {
    const q = this.engine.nextQuestion({ allowSkill: this.allowSkill, now });
    if (q && q.targetSkillId === this.allowedNewSkillId) this.newSkillUsedThisSequence = true;
    return q;
  }

  /** Update the streak after the answer has been submitted to the engine. */
  recordAnswer(correct: boolean): void {
    if (this.won) return;
    if (correct) {
      this.streak += 1;
      if (this.streak >= this.streakLength) this.won = true;
    } else {
      // only the reward streak resets; learning records are untouched (§28.8)
      this.streak = 0;
      this.newSkillUsedThisSequence = false;
    }
  }
}
