import type { EngineSnapshot } from "../engine/engine";
import type { Attempt, ChildProfile, EarnedAchievement, SessionRecord } from "../engine/types";
import { MIGRATIONS } from "./schema";
import type { Repo } from "./repo";

/**
 * SQLite adapter for the Tauri desktop shell via @tauri-apps/plugin-sql.
 * The plugin package is loaded dynamically so web/dev builds that don't ship
 * it still compile and run (they use LocalStorageRepo instead).
 */
interface SqlDb {
  execute(sql: string, params?: unknown[]): Promise<unknown>;
  select<T>(sql: string, params?: unknown[]): Promise<T[]>;
}

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function openTauriRepo(): Promise<Repo> {
  // dynamic import so the chunk only loads inside the Tauri shell
  const mod = await import("@tauri-apps/plugin-sql");
  const db: SqlDb = await mod.default.load("sqlite:flynn-learning.db");

  // versioned migrations: run only what this database hasn't seen yet
  await db.execute("CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY)");
  const rows = await db.select<{ version: number | null }>(
    "SELECT MAX(version) AS version FROM schema_version"
  );
  const current = rows[0]?.version ?? 0;
  for (const m of MIGRATIONS) {
    if (m.version <= current) continue;
    for (const stmt of m.sql.split(";")) {
      if (stmt.trim()) await db.execute(stmt);
    }
    await db.execute("INSERT INTO schema_version (version) VALUES ($1)", [m.version]);
  }
  return new TauriSqliteRepo(db);
}

class TauriSqliteRepo implements Repo {
  constructor(private db: SqlDb) {}

  async listProfiles(): Promise<ChildProfile[]> {
    const rows = await this.db.select<Record<string, unknown>>(
      "SELECT * FROM child ORDER BY created_at"
    );
    return rows.map((r) => ({
      id: r.id as string,
      name: r.name as string,
      avatar: r.avatar as string,
      dateOfBirth: (r.date_of_birth as string) ?? null,
      createdAt: r.created_at as number,
      totalLearningMs: r.total_learning_ms as number,
      sessionsCompleted: r.sessions_completed as number,
      hidden: r.hidden === 1,
      questionsAnswered: (r.questions_answered as number) ?? 0,
      settings: JSON.parse((r.settings_json as string) || "{}"),
    }));
  }

  async saveProfile(p: ChildProfile): Promise<void> {
    await this.db.execute(
      `INSERT INTO child (id, name, avatar, date_of_birth, created_at, total_learning_ms,
         sessions_completed, hidden, questions_answered, settings_json)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT(id) DO UPDATE SET name=$2, avatar=$3, date_of_birth=$4,
         total_learning_ms=$6, sessions_completed=$7, hidden=$8, questions_answered=$9,
         settings_json=$10`,
      [p.id, p.name, p.avatar, p.dateOfBirth, p.createdAt, p.totalLearningMs,
        p.sessionsCompleted, p.hidden ? 1 : 0, p.questionsAnswered ?? 0,
        JSON.stringify(p.settings)]
    );
  }

  async deleteProfile(childId: string): Promise<void> {
    // explicit per-table deletes: ON DELETE CASCADE only works when the
    // connection has foreign keys enabled, which we don't rely on
    for (const table of ["attempt", "session", "earned_achievement", "engine_snapshot"]) {
      await this.db.execute(`DELETE FROM ${table} WHERE child_id=$1`, [childId]);
    }
    await this.db.execute("DELETE FROM child WHERE id=$1", [childId]);
  }

  async loadSnapshot(childId: string): Promise<EngineSnapshot | null> {
    const rows = await this.db.select<{ snapshot_json: string }>(
      "SELECT snapshot_json FROM engine_snapshot WHERE child_id=$1",
      [childId]
    );
    return rows.length ? (JSON.parse(rows[0].snapshot_json) as EngineSnapshot) : null;
  }

  async saveSnapshot(childId: string, snapshot: EngineSnapshot): Promise<void> {
    await this.db.execute(
      `INSERT INTO engine_snapshot (child_id, snapshot_json, updated_at) VALUES ($1,$2,$3)
       ON CONFLICT(child_id) DO UPDATE SET snapshot_json=$2, updated_at=$3`,
      [childId, JSON.stringify(snapshot), Date.now()]
    );
  }

  async appendAttempt(a: Attempt): Promise<void> {
    await this.db.execute(
      `INSERT INTO attempt (id, child_id, skill_id, evidence_type, activity, difficulty_band,
        presented_at, instruction_ended_at, answered_at, response_ms, correct,
        selected_skill_id, correct_skill_id, weight_before, weight_after,
        multiplier_or_penalty, session_id, choice_count, distractor_ids_json,
        is_retention_probe, is_reward_mode)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)`,
      [a.id, a.childId, a.skillId, a.evidenceType, a.activity, a.difficultyBand,
        a.presentedAt, a.instructionEndedAt, a.answeredAt, a.responseMs, a.correct ? 1 : 0,
        a.selectedSkillId, a.correctSkillId, a.weightBefore, a.weightAfter,
        a.multiplierOrPenalty, a.sessionId, a.choiceCount, JSON.stringify(a.distractorIds),
        a.isRetentionProbe ? 1 : 0, a.isRewardMode ? 1 : 0]
    );
  }

  async listAttempts(childId: string, sinceMs?: number): Promise<Attempt[]> {
    const rows = await this.db.select<Record<string, unknown>>(
      "SELECT * FROM attempt WHERE child_id=$1 AND answered_at>=$2 ORDER BY answered_at",
      [childId, sinceMs ?? 0]
    );
    return rows.map((r) => ({
      id: r.id as string,
      childId: r.child_id as string,
      skillId: r.skill_id as string,
      evidenceType: r.evidence_type as Attempt["evidenceType"],
      activity: r.activity as string,
      difficultyBand: r.difficulty_band as string,
      presentedAt: r.presented_at as number,
      instructionEndedAt: r.instruction_ended_at as number,
      answeredAt: r.answered_at as number,
      responseMs: r.response_ms as number,
      correct: r.correct === 1,
      selectedSkillId: (r.selected_skill_id as string) ?? null,
      correctSkillId: r.correct_skill_id as string,
      weightBefore: r.weight_before as number,
      weightAfter: r.weight_after as number,
      multiplierOrPenalty: r.multiplier_or_penalty as number,
      sessionId: r.session_id as string,
      choiceCount: r.choice_count as number,
      distractorIds: JSON.parse((r.distractor_ids_json as string) || "[]"),
      isRetentionProbe: r.is_retention_probe === 1,
      isRewardMode: r.is_reward_mode === 1,
    }));
  }

  async replaceAttempts(childId: string, attempts: Attempt[]): Promise<void> {
    await this.db.execute("DELETE FROM attempt WHERE child_id=$1", [childId]);
    for (const a of attempts) await this.appendAttempt({ ...a, childId });
  }

  async saveSession(s: SessionRecord): Promise<void> {
    await this.db.execute(
      `INSERT INTO session (id, child_id, started_at, ended_at, mode, question_count, correct_count)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT(id) DO UPDATE SET ended_at=$4, question_count=$6, correct_count=$7`,
      [s.id, s.childId, s.startedAt, s.endedAt, s.mode, s.questionCount, s.correctCount]
    );
  }

  async listSessions(childId: string): Promise<SessionRecord[]> {
    const rows = await this.db.select<Record<string, unknown>>(
      "SELECT * FROM session WHERE child_id=$1 ORDER BY started_at",
      [childId]
    );
    return rows.map((r) => ({
      id: r.id as string,
      childId: r.child_id as string,
      startedAt: r.started_at as number,
      endedAt: (r.ended_at as number) ?? null,
      mode: r.mode as string,
      questionCount: r.question_count as number,
      correctCount: r.correct_count as number,
    }));
  }

  async saveAchievement(a: EarnedAchievement): Promise<void> {
    await this.db.execute(
      `INSERT OR IGNORE INTO earned_achievement (id, child_id, achievement_id, kind, title, earned_at)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [a.id, a.childId, a.achievementId, a.kind, a.title, a.earnedAt]
    );
  }

  async listAchievements(childId: string): Promise<EarnedAchievement[]> {
    const rows = await this.db.select<Record<string, unknown>>(
      "SELECT * FROM earned_achievement WHERE child_id=$1 ORDER BY earned_at",
      [childId]
    );
    return rows.map((r) => ({
      id: r.id as string,
      childId: r.child_id as string,
      achievementId: r.achievement_id as string,
      kind: r.kind as EarnedAchievement["kind"],
      title: r.title as string,
      earnedAt: r.earned_at as number,
    }));
  }
}
