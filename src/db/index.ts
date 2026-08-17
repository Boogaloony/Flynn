import { LocalStorageRepo, type Repo } from "./repo";
import { isTauri, openTauriRepo } from "./tauriSqlite";

let repo: Repo | null = null;

/**
 * SQLite inside the Tauri shell; browser storage otherwise (dev fallback).
 * Inside Tauri a SQLite failure is fatal rather than a silent fallback —
 * quietly writing a child's data to webview storage would strand it outside
 * every backup and reinstall path.
 */
export async function getRepo(): Promise<Repo> {
  if (repo) return repo;
  if (isTauri()) {
    repo = await openTauriRepo();
    return repo;
  }
  repo = new LocalStorageRepo();
  return repo;
}
