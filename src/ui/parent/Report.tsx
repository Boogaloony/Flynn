import { useMemo } from "react";
import type { LearningEngine } from "../../engine/engine";
import type { Attempt, ChildProfile, EarnedAchievement, SkillState } from "../../engine/types";

function fmtMs(ms: number): string {
  const m = Math.round(ms / 60000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

export function Report(props: {
  profile: ChildProfile;
  engine: LearningEngine;
  attempts: Attempt[];
  achievements: EarnedAchievement[];
}) {
  const { engine, attempts } = props;
  const now = Date.now();
  const dayStart = new Date().setHours(0, 0, 0, 0);
  const weekAgo = now - 7 * 24 * 3600_000;

  const stats = useMemo(() => {
    const today = attempts.filter((a) => a.answeredAt >= dayStart);
    const week = attempts.filter((a) => a.answeredAt >= weekAgo);
    const acc = (list: Attempt[]) =>
      list.length ? Math.round((100 * list.filter((a) => a.correct).length) / list.length) : 0;
    return { today, week, accToday: acc(today), accAll: acc(attempts) };
  }, [attempts, dayStart, weekAgo]);

  const states = engine.introducedStates();
  const learned = states.filter((s) => s.status === "learned");
  const learning = states.filter((s) => s.status === "learning");
  const needsHelp = learning.filter((s) => s.weight >= 60 && s.attempts >= 4);
  const forgotten = learning.filter((s) => s.timesLearned > 0);
  const newlyLearned = learned.filter((s) => (s.learnedAt ?? 0) >= weekAgo);
  const pairs = engine.topConfusionPairs(8);

  const list = (items: SkillState[]) =>
    items.length === 0 ? <i>none</i> : items.map((s) => engine.defOf(s.skillId).label).join(", ");

  return (
    <div className="stack">
      <div className="print-only">
        <h1 style={{ fontSize: "1.6rem", marginBottom: 4 }}>
          Progress report — {props.profile.name}
        </h1>
        <div>{new Date().toLocaleDateString(undefined, { dateStyle: "long" })}</div>
      </div>
      <div className="card stack">
        <b>Learning time</b>
        <div>Total: {fmtMs(props.profile.totalLearningMs)} across {props.profile.sessionsCompleted} sessions</div>
        <div>
          Questions: {stats.today.length} today ({stats.accToday}% correct) · {stats.week.length} this
          week · {props.attempts.length} total ({stats.accAll}% correct)
        </div>
      </div>
      <div className="card stack">
        <b>Skills</b>
        <div>🆕 Newly learned this week: {list(newlyLearned)}</div>
        <div>📖 Currently learning: {list(learning)}</div>
        <div>✅ Secure: {list(learned)}</div>
        <div>🆘 Needing help: {list(needsHelp)}</div>
        <div>😴 Recently forgotten: {list(forgotten)}</div>
      </div>
      <div className="card stack">
        <b>Confusion patterns</b>
        {pairs.length === 0 && <i>No confusion patterns yet.</i>}
        {pairs.map((p) => (
          <div key={`${p.a}|${p.b}`}>
            {engine.defOf(p.a).label} ↔ {engine.defOf(p.b).label}: {p.count} mix-up
            {p.count > 1 ? "s" : ""} {p.twoWay ? "(both directions — contrast practice recommended)" : ""}
          </div>
        ))}
      </div>
      <div className="card stack">
        <b>Milestones & certificates</b>
        {props.achievements.length === 0 && <i>None earned yet.</i>}
        {props.achievements.map((a) => (
          <div key={a.id}>
            {a.kind === "knowledge" ? "🏆" : "⭐"} {a.title} —{" "}
            {new Date(a.earnedAt).toLocaleDateString()}
          </div>
        ))}
      </div>
      <button className="big-btn" style={{ alignSelf: "flex-start" }} onClick={() => window.print()}>
        🖨 Create Progress Report
      </button>
    </div>
  );
}
