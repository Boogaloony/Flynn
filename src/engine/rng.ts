/** Seeded RNG (mulberry32) so the adaptive engine is deterministic in tests. */
export interface Rng {
  /** Uniform float in [0, 1). */
  next(): number;
  /** Integer in [0, n). */
  int(n: number): number;
}

export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, int: (n) => Math.floor(next() * n) };
}

export function systemRng(): Rng {
  return createRng(Date.now() ^ (Math.random() * 0xffffffff));
}

/**
 * Random pick proportional to scores; returns index. Scores must be
 * non-negative. ("Score" here is a selection score — unrelated to the
 * engine's skill practice weights.)
 */
export function scoredPick(scores: number[], rng: Rng): number {
  let total = 0;
  for (const s of scores) total += s;
  if (total <= 0) return rng.int(scores.length);
  let r = rng.next() * total;
  for (let i = 0; i < scores.length; i++) {
    r -= scores[i];
    if (r < 0) return i;
  }
  return scores.length - 1;
}

/** Fisher-Yates shuffle (in place) using the seeded RNG. */
export function shuffle<T>(arr: T[], rng: Rng): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
