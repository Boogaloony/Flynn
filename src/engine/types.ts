/** Core domain types shared by the engine, content, persistence and UI. */

/** §11: evidence quality — not every correct answer is equal evidence. */
export type EvidenceType =
  | "recognition" // select the target from choices
  | "crossRepresentation" // match A to a, numeral to quantity
  | "soundToSymbol" // hear it, select it
  | "recall" // name it independently (future speech / parent-assisted)
  | "application"; // use it in a word, count, comparison, sum

export type SkillStatus = "locked" | "learning" | "learned";

/**
 * Static definition of an atomic skill (§4). Content packs provide these;
 * the engine never invents skills.
 */
export interface SkillDef {
  id: string;
  subject: string; // "letters" | "numbers" | "colours" | ...
  /**
   * Ordered-curriculum group (§28.4). The one-new-skill-at-a-time and
   * readiness rules apply per category.
   */
  category: string;
  /** Timing-comparability class incl. difficulty band (§6), e.g. "math.addition.singleDigit". */
  skillType: string;
  label: string; // parent-facing name, e.g. "Recognise uppercase A"
  /** What is spoken to the child when this skill is the target. */
  prompt: string;
  /** How an answer option for this skill is displayed. */
  display: SkillDisplay;
  /** Optional visual shown alongside the spoken prompt (e.g. the uppercase
   *  letter in a case-matching question, the quantity in numeral matching). */
  promptDisplay?: SkillDisplay;
  /** Skill ids that should be learned before this one unlocks (§4 graph). */
  prerequisites: string[];
  /** Default position within the category's introduction order (§28.4). */
  defaultOrder: number;
  evidenceType: EvidenceType;
  /** Optional parent note/association, e.g. "I = icy pole" (§28.4). */
  note?: string;
}

export interface SkillDisplay {
  kind: "text" | "colour" | "quantity";
  /** Glyph for text, colour name/hex for colour, object emoji for quantity. */
  value: string;
  /** For quantity: how many objects to draw. */
  count?: number;
  /** CSS colour used to render (colour skills). */
  colour?: string;
}

/** Dynamic per-child, per-skill learning state (§5, §7, §10). */
export interface SkillState {
  skillId: string;
  status: SkillStatus;
  weight: number;
  introducedAt: number | null;
  learnedAt: number | null;
  attempts: number;
  correct: number;
  consecutiveWrong: number;
  /** Rolling window of recent attempt summaries for consistency checks. */
  recent: RecentAttempt[];
  /** Evidence types seen among correct answers. */
  evidenceTypesSeen: string[];
  // Retention (§10)
  reviewIntervalIndex: number;
  nextReviewAt: number | null;
  retentionFailures: number;
  /** §28.5 temporary difficulty step-back state. */
  consecutiveWrongAtTier: number;
  tierStepBack: number;
  /** Times this skill was declared learned (re-learning after forgetting). */
  timesLearned: number;
}

export interface RecentAttempt {
  correct: boolean;
  /** responseTime / expectedTime at the moment of the attempt. */
  responseRatio: number;
  at: number;
}

/** §21 raw attempt record — retained forever; aggregates are derived caches. */
export interface Attempt {
  id: string;
  childId: string;
  skillId: string;
  evidenceType: EvidenceType;
  activity: string; // game/activity id
  difficultyBand: string; // skillType at time of attempt
  presentedAt: number;
  instructionEndedAt: number;
  answeredAt: number;
  responseMs: number;
  correct: boolean;
  selectedSkillId: string | null;
  correctSkillId: string;
  weightBefore: number;
  weightAfter: number;
  multiplierOrPenalty: number;
  sessionId: string;
  choiceCount: number;
  distractorIds: string[];
  isRetentionProbe: boolean;
  isRewardMode: boolean;
}

/** §28.2 directed confusion event aggregate: target -> selected. */
export interface ConfusionStat {
  targetSkillId: string;
  selectedSkillId: string;
  count: number;
  lastAt: number;
}

/** One raw timing sample used for calibration (§6). */
export interface TimingSample {
  responseMs: number;
  at: number;
}

/** A speed-factor sample: responseMs / preset of the task that produced it. */
export interface RatioSample {
  ratio: number;
  at: number;
}

export interface TimingState {
  /** raw response times, keyed by skill id */
  bySkill: Record<string, TimingSample[]>;
  /** raw response times, keyed by skillType (difficulty band) */
  bySkillType: Record<string, TimingSample[]>;
  /** personal speed factors, keyed by subject */
  bySubject: Record<string, RatioSample[]>;
  /** personal speed factors across everything */
  overall: RatioSample[];
}

/** A generated question handed to any game shell (§14: games are presentation). */
export interface Question {
  id: string;
  targetSkillId: string;
  evidenceType: EvidenceType;
  choiceCount: number;
  /** Skill ids shown as options, already shuffled; includes the target. */
  optionSkillIds: string[];
  prompt: string;
  isRetentionProbe: boolean;
}

export interface AttemptInput {
  question: Question;
  selectedSkillId: string;
  /** Milliseconds from instruction end to answer. */
  responseMs: number;
  activity: string;
  sessionId: string;
  childId?: string;
  /** Epoch ms when the question appeared on screen (before speech, §21). */
  presentedAt?: number;
  isRewardMode?: boolean;
  now?: number;
}

export interface AttemptResult {
  correct: boolean;
  weightBefore: number;
  weightAfter: number;
  /** Multiplier applied (correct) or penalty added (wrong). */
  multiplierOrPenalty: number;
  responseRatio: number;
  becameLearned: boolean;
  learnedRevoked: boolean;
  /** Skill newly introduced as a consequence (auto-introduce mode only). */
  attempt: Attempt;
}

export interface ChildProfile {
  id: string;
  name: string;
  avatar: string;
  dateOfBirth: string | null;
  createdAt: number;
  totalLearningMs: number;
  sessionsCompleted: number;
  /** Hidden profiles keep all data but don't appear on the child screen. */
  hidden?: boolean;
  /** Running total of questions answered (avoids scanning raw attempts). */
  questionsAnswered?: number;
  settings: ChildSettings;
}

export interface ChildSettings {
  rewardLabel: string;
  rewardStreakLength: number;
  sessionQuestionCount: number;
  /** "manual" = parent presses Learn New Thing; "auto" = engine introduces. */
  newSkillMode: "manual" | "auto";
  enabledSubjects: string[];
  audioEnabled: boolean;
  /** Per-category ordered skill ids (parent drag-and-drop, §28.4). */
  curriculumOrder: Record<string, string[]>;
}

export interface SessionRecord {
  id: string;
  childId: string;
  startedAt: number;
  endedAt: number | null;
  mode: string;
  questionCount: number;
  correctCount: number;
}

export interface EarnedAchievement {
  id: string;
  achievementId: string;
  childId: string;
  earnedAt: number;
  kind: "knowledge" | "effort";
  title: string;
}
