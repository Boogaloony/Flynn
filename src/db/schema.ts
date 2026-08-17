/**
 * SQLite schema (§21). Applied through tauri-plugin-sql migrations when
 * running inside the Tauri shell. Raw attempts are the permanent historical
 * record; engine snapshots are derived caches that could be rebuilt from
 * attempts by replaying them through the engine.
 */
export const MIGRATIONS: { version: number; description: string; sql: string }[] = [
  {
    version: 1,
    description: "initial schema",
    sql: `
CREATE TABLE IF NOT EXISTS child (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  avatar TEXT NOT NULL DEFAULT '🦊',
  date_of_birth TEXT,
  created_at INTEGER NOT NULL,
  total_learning_ms INTEGER NOT NULL DEFAULT 0,
  sessions_completed INTEGER NOT NULL DEFAULT 0,
  settings_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS engine_snapshot (
  child_id TEXT PRIMARY KEY REFERENCES child(id) ON DELETE CASCADE,
  snapshot_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS attempt (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL REFERENCES child(id) ON DELETE CASCADE,
  skill_id TEXT NOT NULL,
  evidence_type TEXT NOT NULL,
  activity TEXT NOT NULL,
  difficulty_band TEXT NOT NULL,
  presented_at INTEGER NOT NULL,
  instruction_ended_at INTEGER NOT NULL,
  answered_at INTEGER NOT NULL,
  response_ms INTEGER NOT NULL,
  correct INTEGER NOT NULL,
  selected_skill_id TEXT,
  correct_skill_id TEXT NOT NULL,
  weight_before REAL NOT NULL,
  weight_after REAL NOT NULL,
  multiplier_or_penalty REAL NOT NULL,
  session_id TEXT NOT NULL,
  choice_count INTEGER NOT NULL,
  distractor_ids_json TEXT NOT NULL,
  is_retention_probe INTEGER NOT NULL DEFAULT 0,
  is_reward_mode INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_attempt_child ON attempt(child_id, answered_at);
CREATE INDEX IF NOT EXISTS idx_attempt_skill ON attempt(child_id, skill_id);

CREATE TABLE IF NOT EXISTS session (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL REFERENCES child(id) ON DELETE CASCADE,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  mode TEXT NOT NULL,
  question_count INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS earned_achievement (
  id TEXT PRIMARY KEY,
  child_id TEXT NOT NULL REFERENCES child(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  earned_at INTEGER NOT NULL
);
`,
  },
  {
    version: 2,
    description: "profile hidden flag and running question counter",
    sql: `
ALTER TABLE child ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
ALTER TABLE child ADD COLUMN questions_answered INTEGER NOT NULL DEFAULT 0;
`,
  },
];
