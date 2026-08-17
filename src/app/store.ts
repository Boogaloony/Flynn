import { DEFAULT_CONFIG } from "../config/constants";
import { buildSkills, CATEGORIES, SUBJECTS } from "../content/skills";
import { LearningEngine } from "../engine/engine";
import { systemRng } from "../engine/rng";
import type { AttemptResult, ChildProfile, Question, SessionRecord } from "../engine/types";
import { getRepo } from "../db";
import { checkAchievements } from "./achievements";

/**
 * Application service tying profiles, the per-child engine instance and
 * persistence together. UI components talk to this, never to storage or the
 * engine internals directly.
 */
export class ChildSession {
  readonly engine: LearningEngine;
  session: SessionRecord;
  private ended = false;

  constructor(readonly profile: ChildProfile, engine: LearningEngine, mode: string) {
    this.engine = engine;
    this.session = {
      id: `sess-${Date.now()}`,
      childId: profile.id,
      startedAt: Date.now(),
      endedAt: null,
      mode,
      questionCount: 0,
      correctCount: 0,
    };
  }

  nextQuestion(opts: Parameters<LearningEngine["nextQuestion"]>[0] = {}): Question | null {
    return this.engine.nextQuestion(opts);
  }

  async submit(
    question: Question,
    selectedSkillId: string,
    responseMs: number,
    activity: string,
    opts: { isRewardMode?: boolean; presentedAt?: number } = {}
  ): Promise<AttemptResult> {
    const result = this.engine.submitAttempt({
      question,
      selectedSkillId,
      responseMs,
      activity,
      sessionId: this.session.id,
      childId: this.profile.id,
      presentedAt: opts.presentedAt,
      isRewardMode: opts.isRewardMode ?? false,
    });
    this.session.questionCount += 1;
    if (result.correct) this.session.correctCount += 1;
    this.profile.questionsAnswered = (this.profile.questionsAnswered ?? 0) + 1;

    const repo = await getRepo();
    await repo.appendAttempt(result.attempt);
    await repo.saveSnapshot(this.profile.id, this.engine.serialize());
    await repo.saveSession(this.session);
    await repo.saveProfile(this.profile);

    // §9 auto-introduce mode: try to unlock the next skill when a slot frees
    if (this.profile.settings.newSkillMode === "auto" && result.becameLearned) {
      for (const cat of CATEGORIES) {
        const next = this.engine.introduceNext(
          cat.id,
          this.profile.settings.curriculumOrder[cat.id],
          Date.now()
        );
        if (next) break; // one at a time (§28.3)
      }
      await repo.saveSnapshot(this.profile.id, this.engine.serialize());
    }

    // achievements (§19) — the running counter avoids scanning raw attempts
    const already = await repo.listAchievements(this.profile.id);
    const earned = checkAchievements(
      this.engine,
      this.profile.id,
      this.profile.questionsAnswered,
      already
    );
    for (const a of earned) await repo.saveAchievement(a);
    return result;
  }

  /** Idempotent: session stats are only ever booked once. */
  async end(): Promise<void> {
    if (this.ended) return;
    this.ended = true;
    this.session.endedAt = Date.now();
    const repo = await getRepo();
    await repo.saveSession(this.session);
    this.profile.sessionsCompleted += 1;
    this.profile.totalLearningMs += this.session.endedAt - this.session.startedAt;
    await repo.saveProfile(this.profile);
  }
}

export function defaultSettings(): ChildProfile["settings"] {
  return {
    rewardLabel: "a sticker",
    rewardStreakLength: DEFAULT_CONFIG.rewardStreakLength,
    sessionQuestionCount: 10,
    newSkillMode: "auto",
    enabledSubjects: [...SUBJECTS],
    audioEnabled: true,
    curriculumOrder: {},
  };
}

export async function createProfile(name: string, avatar: string): Promise<ChildProfile> {
  const profile: ChildProfile = {
    id: `child-${Date.now()}`,
    name,
    avatar,
    dateOfBirth: null,
    createdAt: Date.now(),
    totalLearningMs: 0,
    sessionsCompleted: 0,
    questionsAnswered: 0,
    settings: defaultSettings(),
  };
  const repo = await getRepo();
  await repo.saveProfile(profile);

  // §9: bootstrap each starting category (flagged in content) with a small set
  const engine = await loadEngine(profile);
  const now = Date.now();
  for (const cat of CATEGORIES.filter((c) => c.bootstrap)) {
    engine.bootstrapCategory(cat.id, undefined, now);
  }
  await repo.saveSnapshot(profile.id, engine.serialize());
  return profile;
}

/** One-time upgrades for profiles created by older app versions. */
export async function migrateProfile(profile: ChildProfile): Promise<void> {
  if (profile.questionsAnswered == null) {
    const repo = await getRepo();
    profile.questionsAnswered = (await repo.listAttempts(profile.id)).length;
    await repo.saveProfile(profile);
  }
}

export async function loadEngine(profile: ChildProfile): Promise<LearningEngine> {
  const repo = await getRepo();
  const snapshot = await repo.loadSnapshot(profile.id);
  return new LearningEngine(buildSkills(), DEFAULT_CONFIG, systemRng(), snapshot ?? undefined);
}
