import type { LearningEngine } from "../engine/engine";
import type { EarnedAchievement } from "../engine/types";

/**
 * §19 achievements. Knowledge milestones require genuine learned status from
 * the engine; effort milestones (question counts) are clearly separated.
 */
interface AchievementDef {
  id: string;
  kind: "knowledge" | "effort";
  title: string;
  earned(ctx: { engine: LearningEngine; totalQuestions: number }): boolean;
}

const learnedIn = (engine: LearningEngine, prefix: string) =>
  engine.allStates().filter((s) => s.status === "learned" && s.skillId.startsWith(prefix)).length;

/** Total skills a content prefix contains — "all of X" scales with content. */
const totalIn = (engine: LearningEngine, prefix: string) =>
  [...engine.defs.keys()].filter((id) => id.startsWith(prefix)).length;

const allLearned = (engine: LearningEngine, prefix: string) =>
  totalIn(engine, prefix) > 0 && learnedIn(engine, prefix) >= totalIn(engine, prefix);

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: "letters3", kind: "knowledge", title: "First 3 Letters", earned: ({ engine }) => learnedIn(engine, "letter.upper.") >= 3 },
  { id: "letters5", kind: "knowledge", title: "5 Letters", earned: ({ engine }) => learnedIn(engine, "letter.upper.") >= 5 },
  { id: "letters10", kind: "knowledge", title: "10 Letters", earned: ({ engine }) => learnedIn(engine, "letter.upper.") >= 10 },
  { id: "uppercaseAll", kind: "knowledge", title: "Uppercase Alphabet", earned: ({ engine }) => allLearned(engine, "letter.upper.") },
  { id: "lowercaseAll", kind: "knowledge", title: "Lowercase Alphabet", earned: ({ engine }) => allLearned(engine, "letter.lower.") },
  { id: "numbers10", kind: "knowledge", title: "Numbers 1-10", earned: ({ engine }) => allLearned(engine, "number.numeral.") },
  { id: "counting10", kind: "knowledge", title: "Counting to 10", earned: ({ engine }) => allLearned(engine, "number.quantity.") },
  { id: "colourMaster", kind: "knowledge", title: "Colour Master", earned: ({ engine }) => allLearned(engine, "colour.") },
  { id: "questions100", kind: "effort", title: "100 Questions Answered", earned: ({ totalQuestions }) => totalQuestions >= 100 },
  { id: "questions500", kind: "effort", title: "500 Questions Answered", earned: ({ totalQuestions }) => totalQuestions >= 500 },
];

export function checkAchievements(
  engine: LearningEngine,
  childId: string,
  totalQuestions: number,
  already: EarnedAchievement[]
): EarnedAchievement[] {
  const have = new Set(already.map((a) => a.achievementId));
  const now = Date.now();
  return ACHIEVEMENTS.filter((a) => !have.has(a.id) && a.earned({ engine, totalQuestions })).map(
    (a) => ({
      id: `${childId}-${a.id}`,
      achievementId: a.id,
      childId,
      kind: a.kind,
      title: a.title,
      earnedAt: now,
    })
  );
}
