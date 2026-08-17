import type { ChildProfile } from "../engine/types";
import type { Repo } from "./repo";

/**
 * §3/§23 backup and restore. One implementation built on the Repo primitives
 * so both storage backends share identical format and semantics: restore is
 * delete-then-write, replacing any existing copy of that child completely
 * (which also makes re-importing over an existing child safe).
 */

const FORMAT = "flynn-backup-v1";

export async function exportChild(repo: Repo, childId: string): Promise<string> {
  const profile = (await repo.listProfiles()).find((p) => p.id === childId);
  if (!profile) throw new Error("Unknown child");
  return JSON.stringify(
    {
      format: FORMAT,
      exportedAt: Date.now(),
      profile,
      snapshot: await repo.loadSnapshot(childId),
      attempts: await repo.listAttempts(childId),
      sessions: await repo.listSessions(childId),
      achievements: await repo.listAchievements(childId),
    },
    null,
    2
  );
}

export async function importChild(repo: Repo, json: string): Promise<ChildProfile> {
  const data = JSON.parse(json);
  if (data.format !== FORMAT || !data.profile?.id) {
    throw new Error("Not a valid backup file");
  }
  const profile = data.profile as ChildProfile;
  await repo.deleteProfile(profile.id); // replace any existing copy cleanly
  await repo.saveProfile(profile);
  if (data.snapshot) await repo.saveSnapshot(profile.id, data.snapshot);
  await repo.replaceAttempts(profile.id, Array.isArray(data.attempts) ? data.attempts : []);
  for (const s of data.sessions ?? []) await repo.saveSession(s);
  for (const a of data.achievements ?? []) await repo.saveAchievement(a);
  return profile;
}
