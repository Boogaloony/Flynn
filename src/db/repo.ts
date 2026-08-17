import type { EngineSnapshot } from "../engine/engine";
import type { Attempt, ChildProfile, EarnedAchievement, SessionRecord } from "../engine/types";

/**
 * Persistence boundary (§2: separate persistence from engine and UI).
 * Two implementations: SQLite via tauri-plugin-sql inside the desktop shell,
 * and a browser-storage fallback for development. The engine never talks to
 * storage directly.
 */
export interface Repo {
  listProfiles(): Promise<ChildProfile[]>;
  saveProfile(profile: ChildProfile): Promise<void>;
  deleteProfile(childId: string): Promise<void>;

  loadSnapshot(childId: string): Promise<EngineSnapshot | null>;
  saveSnapshot(childId: string, snapshot: EngineSnapshot): Promise<void>;

  appendAttempt(attempt: Attempt): Promise<void>;
  listAttempts(childId: string, sinceMs?: number): Promise<Attempt[]>;
  /** Replace a child's entire attempt history (backup restore). */
  replaceAttempts(childId: string, attempts: Attempt[]): Promise<void>;

  saveSession(session: SessionRecord): Promise<void>;
  listSessions(childId: string): Promise<SessionRecord[]>;

  saveAchievement(a: EarnedAchievement): Promise<void>;
  listAchievements(childId: string): Promise<EarnedAchievement[]>;
}

// ---------------------------------------------------------------------------
// Browser-storage implementation (development / non-Tauri fallback)
// ---------------------------------------------------------------------------

const P = "flynn.";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(P + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  localStorage.setItem(P + key, JSON.stringify(value));
}

export class LocalStorageRepo implements Repo {
  async listProfiles(): Promise<ChildProfile[]> {
    return read<ChildProfile[]>("profiles", []);
  }

  async saveProfile(profile: ChildProfile): Promise<void> {
    const all = await this.listProfiles();
    const i = all.findIndex((p) => p.id === profile.id);
    if (i >= 0) all[i] = profile;
    else all.push(profile);
    write("profiles", all);
  }

  async deleteProfile(childId: string): Promise<void> {
    write("profiles", (await this.listProfiles()).filter((p) => p.id !== childId));
    for (const k of ["snapshot", "attempts", "sessions", "achievements"]) {
      localStorage.removeItem(`${P}${k}.${childId}`);
    }
  }

  async loadSnapshot(childId: string): Promise<EngineSnapshot | null> {
    return read<EngineSnapshot | null>(`snapshot.${childId}`, null);
  }

  async saveSnapshot(childId: string, snapshot: EngineSnapshot): Promise<void> {
    write(`snapshot.${childId}`, snapshot);
  }

  async appendAttempt(attempt: Attempt): Promise<void> {
    const all = read<Attempt[]>(`attempts.${attempt.childId}`, []);
    all.push(attempt);
    write(`attempts.${attempt.childId}`, all);
  }

  async listAttempts(childId: string, sinceMs?: number): Promise<Attempt[]> {
    const all = read<Attempt[]>(`attempts.${childId}`, []);
    return sinceMs ? all.filter((a) => a.answeredAt >= sinceMs) : all;
  }

  async replaceAttempts(childId: string, attempts: Attempt[]): Promise<void> {
    write(`attempts.${childId}`, attempts);
  }

  async saveSession(session: SessionRecord): Promise<void> {
    const all = read<SessionRecord[]>(`sessions.${session.childId}`, []);
    const i = all.findIndex((s) => s.id === session.id);
    if (i >= 0) all[i] = session;
    else all.push(session);
    write(`sessions.${session.childId}`, all);
  }

  async listSessions(childId: string): Promise<SessionRecord[]> {
    return read<SessionRecord[]>(`sessions.${childId}`, []);
  }

  async saveAchievement(a: EarnedAchievement): Promise<void> {
    const all = read<EarnedAchievement[]>(`achievements.${a.childId}`, []);
    if (!all.some((x) => x.achievementId === a.achievementId)) {
      all.push(a);
      write(`achievements.${a.childId}`, all);
    }
  }

  async listAchievements(childId: string): Promise<EarnedAchievement[]> {
    return read<EarnedAchievement[]>(`achievements.${childId}`, []);
  }
}
