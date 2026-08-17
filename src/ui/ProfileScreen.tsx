import { useEffect, useState } from "react";
import type { ChildProfile } from "../engine/types";
import { getRepo } from "../db";
import { importChild } from "../db/backup";
import { createProfile } from "../app/store";
import { ParentGate } from "./ParentGate";

const AVATARS = ["🦊", "🐰", "🐸", "🦄", "🐼", "🚀", "🌟", "🦖"];

type View = "children" | "gate" | "manage";

/**
 * Child-facing start screen shows ONLY the visible profile tiles — adding,
 * hiding, deleting and restoring children live behind the parent gate so
 * little button-players can't create or lose anything (§15, §20).
 */
export function ProfileScreen({ onSelect }: { onSelect: (p: ChildProfile) => void }) {
  const [profiles, setProfiles] = useState<ChildProfile[]>([]);
  const [view, setView] = useState<View>("children");
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState(AVATARS[0]);
  const [message, setMessage] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const refresh = () => getRepo().then((r) => r.listProfiles()).then(setProfiles);
  useEffect(() => {
    refresh();
  }, []);

  const create = async () => {
    if (!name.trim()) return;
    await createProfile(name.trim(), avatar);
    setName("");
    setMessage("Child added ✔");
    refresh();
  };

  const setHidden = async (p: ChildProfile, hidden: boolean) => {
    p.hidden = hidden;
    const repo = await getRepo();
    await repo.saveProfile(p);
    refresh();
  };

  const remove = async (p: ChildProfile) => {
    if (confirmDeleteId !== p.id) {
      setConfirmDeleteId(p.id);
      return;
    }
    const repo = await getRepo();
    await repo.deleteProfile(p.id);
    setConfirmDeleteId(null);
    setMessage(`Deleted "${p.name}" and all their data.`);
    refresh();
  };

  const restore = async (file: File) => {
    try {
      const p = await importChild(await getRepo(), await file.text());
      setMessage(`Restored "${p.name}" ✔`);
      refresh();
    } catch (e) {
      setMessage(`Could not restore: ${e instanceof Error ? e.message : e}`);
    }
  };

  if (view === "gate") {
    return <ParentGate onPass={() => setView("manage")} onCancel={() => setView("children")} />;
  }

  if (view === "manage") {
    return (
      <div className="screen parent">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="title">Manage children</div>
          <button
            className="big-btn quiet"
            onClick={() => {
              setView("children");
              setMessage("");
              setConfirmDeleteId(null);
            }}
          >
            ✔ Done
          </button>
        </div>

        <div className="card stack">
          <b>Children</b>
          {profiles.length === 0 && <i>No children yet — add one below.</i>}
          {profiles.map((p) => (
            <div key={p.id} className="row" style={{ justifyContent: "space-between" }}>
              <span style={{ fontSize: "1.2rem" }}>
                {p.avatar} {p.name} {p.hidden ? <span className="pill locked">hidden</span> : null}
              </span>
              <span className="row">
                <button
                  className="big-btn quiet"
                  style={{ padding: "6px 12px" }}
                  onClick={() => setHidden(p, !p.hidden)}
                >
                  {p.hidden ? "Show on start screen" : "Hide from start screen"}
                </button>
                <button
                  className="big-btn quiet"
                  style={{
                    padding: "6px 12px",
                    background: confirmDeleteId === p.id ? "#e53935" : undefined,
                    color: confirmDeleteId === p.id ? "white" : undefined,
                  }}
                  onClick={() => remove(p)}
                >
                  {confirmDeleteId === p.id ? "Really delete everything?" : "Delete"}
                </button>
              </span>
            </div>
          ))}
        </div>

        <div className="card stack">
          <b>Add a child</b>
          <div className="row">
            <input
              type="text"
              placeholder="First name or nickname"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            {AVATARS.map((a) => (
              <button
                key={a}
                className="quiet big-btn"
                style={{
                  fontSize: "1.4rem",
                  padding: 8,
                  minWidth: 0,
                  background: a === avatar ? "#c9d8ff" : "#e3e9f7",
                }}
                onClick={() => setAvatar(a)}
              >
                {a}
              </button>
            ))}
            <button className="big-btn" style={{ minWidth: 0 }} onClick={create}>
              Add
            </button>
          </div>
        </div>

        <div className="card stack">
          <b>Restore from backup</b>
          <label className="big-btn quiet" style={{ padding: "10px 18px", cursor: "pointer", alignSelf: "flex-start" }}>
            ⬆ Choose backup file
            <input
              type="file"
              accept=".json"
              hidden
              onChange={(e) => {
                if (e.target.files?.[0]) restore(e.target.files[0]);
                e.target.value = "";
              }}
            />
          </label>
        </div>

        {message && <div className="subtitle">{message}</div>}
      </div>
    );
  }

  const visible = profiles.filter((p) => !p.hidden);
  return (
    <div className="screen" style={{ justifyContent: "center" }}>
      <div className="title">Who is learning today?</div>
      <div className="row" style={{ justifyContent: "center" }}>
        {visible.map((p) => (
          <button key={p.id} className="profile-tile" onClick={() => onSelect(p)}>
            <span className="avatar">{p.avatar}</span>
            <span>{p.name}</span>
          </button>
        ))}
        {visible.length === 0 && (
          <div className="subtitle">No children yet — a grown-up can add one below.</div>
        )}
      </div>
      <button className="big-btn quiet" style={{ marginTop: 24 }} onClick={() => setView("gate")}>
        🔒 Parents
      </button>
    </div>
  );
}
