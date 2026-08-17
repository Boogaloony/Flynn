import type { EngineConfig } from "../config/constants";
import type { SkillDef, SkillState } from "./types";

/**
 * §9/§28.3/§28.4 controlled introduction of new material.
 *
 * - Only one genuinely NEW skill per category at a time.
 * - The next skill in a category's ordered curriculum may only be introduced
 *   when every previously introduced skill in that category is below the
 *   readiness threshold (default 30), unless the parent overrides.
 * - Curriculum order is parent-editable; the adaptive engine still owns
 *   practice frequency after introduction — order only gates availability.
 * - Prerequisite skills from the learning graph must be learned first.
 */

export function orderedSkills(
  defs: SkillDef[],
  category: string,
  parentOrder: string[] | undefined
): SkillDef[] {
  const inCategory = defs.filter((d) => d.category === category);
  const byId = new Map(inCategory.map((d) => [d.id, d]));
  const result: SkillDef[] = [];
  for (const id of parentOrder ?? []) {
    const d = byId.get(id);
    if (d) {
      result.push(d);
      byId.delete(id);
    }
  }
  const rest = [...byId.values()].sort((a, b) => a.defaultOrder - b.defaultOrder);
  return [...result, ...rest];
}

export function categoryReady(
  states: Map<string, SkillState>,
  defs: SkillDef[],
  category: string,
  cfg: EngineConfig
): boolean {
  for (const d of defs) {
    if (d.category !== category) continue;
    const s = states.get(d.id);
    if (s && s.status !== "locked" && s.weight >= cfg.readinessThreshold) return false;
  }
  return true;
}

function prerequisitesMet(def: SkillDef, states: Map<string, SkillState>): boolean {
  return def.prerequisites.every((p) => states.get(p)?.status === "learned");
}

/**
 * The next skill that WOULD be introduced in a category, or null.
 * `override` skips the readiness check (parent "Learn New Thing" override).
 */
export function nextIntroducible(
  defs: SkillDef[],
  states: Map<string, SkillState>,
  category: string,
  parentOrder: string[] | undefined,
  cfg: EngineConfig,
  override = false
): SkillDef | null {
  if (!override && !categoryReady(states, defs, category, cfg)) return null;
  for (const def of orderedSkills(defs, category, parentOrder)) {
    const s = states.get(def.id);
    if (s && s.status !== "locked") continue; // already introduced
    if (!prerequisitesMet(def, states)) continue;
    return def;
  }
  return null;
}

export function introduce(state: SkillState, now: number, cfg: EngineConfig): void {
  state.status = "learning";
  state.weight = cfg.newSkillWeight;
  state.introducedAt = now;
}

/**
 * §20: parent marks a skill as already known. It joins practice at a low
 * weight (below the readiness threshold, so it doesn't block new material)
 * and must still earn learned status through normal evidence (§9).
 */
export function markKnown(state: SkillState, now: number, cfg: EngineConfig): void {
  state.status = "learning";
  state.weight = cfg.markKnownWeight;
  state.introducedAt = state.introducedAt ?? now;
}

/**
 * Parent marks a skill as currently being learned (e.g. at kindergarten).
 * It enters partway down but ABOVE the readiness threshold, so it gets real
 * practice and blocks new introductions in its category until it improves.
 */
export function markLearning(state: SkillState, now: number, cfg: EngineConfig): void {
  state.status = "learning";
  state.weight = cfg.markLearningWeight;
  state.introducedAt = state.introducedAt ?? now;
}
