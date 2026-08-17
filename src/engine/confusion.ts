import type { ConfusionStat } from "./types";

/**
 * §12/§28.2 directed confusion matrix. Confusion is a separate signal from
 * skill weight: weight = how much practice a skill needs, confusion = what
 * it is being confused with.
 */
export type ConfusionMatrix = Record<string, ConfusionStat>;

const key = (target: string, selected: string) => `${target}->${selected}`;

export function recordConfusion(
  matrix: ConfusionMatrix,
  targetSkillId: string,
  selectedSkillId: string,
  now: number
): void {
  if (targetSkillId === selectedSkillId) return;
  const k = key(targetSkillId, selectedSkillId);
  const stat = matrix[k] ?? { targetSkillId, selectedSkillId, count: 0, lastAt: 0 };
  stat.count += 1;
  stat.lastAt = now;
  matrix[k] = stat;
}

/** Directed count target -> selected. */
export function confusionCount(matrix: ConfusionMatrix, target: string, selected: string): number {
  return matrix[key(target, selected)]?.count ?? 0;
}

/**
 * Earned recovery: the child answered `target` correctly while `shown` was
 * visible as an option — the true test of a resolved confusion. The score
 * heals gradually so patterns fade instead of piling up forever.
 */
export function reduceConfusion(
  matrix: ConfusionMatrix,
  target: string,
  shown: string,
  amount: number
): void {
  const stat = matrix[key(target, shown)];
  if (!stat) return;
  stat.count = Math.max(0, stat.count - amount);
}

/** §28.2: a pair is a strong two-way confusion when both directions occur. */
export function isStrongPair(
  matrix: ConfusionMatrix,
  a: string,
  b: string,
  strongCount: number
): boolean {
  return (
    confusionCount(matrix, a, b) >= strongCount && confusionCount(matrix, b, a) >= strongCount
  );
}

/** All pairs sorted by combined strength, for parent reports and contrast drills. */
export function topConfusionPairs(
  matrix: ConfusionMatrix,
  limit = 10
): { a: string; b: string; count: number; twoWay: boolean }[] {
  const seen = new Map<string, { a: string; b: string; count: number; twoWay: boolean }>();
  for (const stat of Object.values(matrix)) {
    const [a, b] = [stat.targetSkillId, stat.selectedSkillId].sort();
    const k = `${a}|${b}`;
    const entry = seen.get(k) ?? { a, b, count: 0, twoWay: false };
    entry.count += stat.count;
    const reverse = Object.values(matrix).find(
      (s) => s.targetSkillId === stat.selectedSkillId && s.selectedSkillId === stat.targetSkillId
    );
    if (reverse && reverse.count > 0 && stat.count > 0) entry.twoWay = true;
    seen.set(k, entry);
  }
  // healed pairs (score below 1) no longer count as active patterns
  return [...seen.values()]
    .filter((e) => e.count >= 1)
    .sort((x, y) => y.count - x.count)
    .slice(0, limit);
}
