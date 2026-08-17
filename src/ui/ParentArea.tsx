import { useEffect, useState } from "react";
import type { LearningEngine } from "../engine/engine";
import type { Attempt, ChildProfile, EarnedAchievement } from "../engine/types";
import { getRepo } from "../db";
import { ParentGate } from "./ParentGate";
import { Report } from "./parent/Report";
import { SkillsTable } from "./parent/SkillsTable";
import { Curriculum } from "./parent/Curriculum";
import { SettingsPanel } from "./parent/SettingsPanel";
import { BackupPanel } from "./parent/BackupPanel";

const TABS = ["report", "skills", "curriculum", "settings", "backup"] as const;
type Tab = (typeof TABS)[number];

export function ParentArea(props: {
  profile: ChildProfile;
  engine: LearningEngine;
  onExit: () => void;
}) {
  const { profile, engine } = props;
  const [unlocked, setUnlocked] = useState(false);
  const [tab, setTab] = useState<Tab>("report");
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [achievements, setAchievements] = useState<EarnedAchievement[]>([]);
  const [, forceRender] = useState(0);
  const rerender = () => forceRender((n) => n + 1);

  useEffect(() => {
    getRepo().then(async (r) => {
      setAttempts(await r.listAttempts(profile.id));
      setAchievements(await r.listAchievements(profile.id));
    });
  }, [profile.id]);

  const saveEngine = async () => {
    const repo = await getRepo();
    await repo.saveSnapshot(profile.id, engine.serialize());
    rerender();
  };

  const saveProfile = async () => {
    const repo = await getRepo();
    await repo.saveProfile(profile);
    rerender();
  };

  if (!unlocked) {
    return <ParentGate onPass={() => setUnlocked(true)} onCancel={props.onExit} />;
  }

  return (
    <div className="screen parent">
      <div className="row no-print" style={{ justifyContent: "space-between" }}>
        <div className="title">
          {profile.avatar} {profile.name} — Parent area
        </div>
        <button className="big-btn quiet" onClick={props.onExit}>✖ Close</button>
      </div>
      <div className="tabs">
        {TABS.map((t) => (
          <button key={t} className={t === tab ? "active" : ""} onClick={() => setTab(t)}>
            {t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>
      {tab === "report" && (
        <Report profile={profile} engine={engine} attempts={attempts} achievements={achievements} />
      )}
      {tab === "skills" && <SkillsTable engine={engine} onChange={saveEngine} />}
      {tab === "curriculum" && (
        <Curriculum
          profile={profile}
          engine={engine}
          onEngineChange={saveEngine}
          onProfileChange={saveProfile}
        />
      )}
      {tab === "settings" && <SettingsPanel profile={profile} onChange={saveProfile} />}
      {tab === "backup" && <BackupPanel profile={profile} />}
    </div>
  );
}
