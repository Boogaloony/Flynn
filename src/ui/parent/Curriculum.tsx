import { useState } from "react";
import type { LearningEngine } from "../../engine/engine";
import type { ChildProfile } from "../../engine/types";
import { CATEGORIES, SUBJECT_META } from "../../content/skills";

export function Curriculum(props: {
  profile: ChildProfile;
  engine: LearningEngine;
  onEngineChange: () => void;
  onProfileChange: () => void;
}) {
  const { profile, engine } = props;
  const [dragId, setDragId] = useState<string | null>(null);
  const [subjTab, setSubjTab] = useState(SUBJECT_META[0].subject);

  const orderedIds = (category: string) =>
    engine
      .orderedSkillsFor(category, profile.settings.curriculumOrder[category])
      .map((d) => d.id);

  const commitOrder = (category: string, ids: string[]) => {
    profile.settings.curriculumOrder[category] = ids;
    props.onProfileChange();
  };

  const reorder = (category: string, fromId: string, toId: string) => {
    const current = orderedIds(category);
    const from = current.indexOf(fromId);
    const to = current.indexOf(toId);
    if (from < 0 || to < 0) return;
    current.splice(to, 0, current.splice(from, 1)[0]);
    commitOrder(category, current);
  };

  const nudge = (category: string, id: string, dir: -1 | 1) => {
    const current = orderedIds(category);
    const i = current.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= current.length) return;
    [current[i], current[j]] = [current[j], current[i]];
    commitOrder(category, current);
  };

  return (
    <div className="stack">
      <div className="tabs">
        {SUBJECT_META.map((t) => (
          <button
            key={t.subject}
            className={t.subject === subjTab ? "active" : ""}
            onClick={() => setSubjTab(t.subject)}
          >
            {t.emoji} {t.label}
          </button>
        ))}
      </div>
      {CATEGORIES.filter((c) => c.subject === subjTab).map((cat) => {
        const skills = engine.orderedSkillsFor(cat.id, profile.settings.curriculumOrder[cat.id]);
        const next = engine.peekNext(cat.id, profile.settings.curriculumOrder[cat.id], true);
        const ready = engine.peekNext(cat.id, profile.settings.curriculumOrder[cat.id], false) !== null;
        return (
          <div className="card stack" key={cat.id}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <b>{cat.label}</b>
              <button
                className="big-btn tertiary"
                style={{ minWidth: 0, fontSize: "1rem", padding: "10px 18px" }}
                disabled={!next}
                title={ready ? "Ready to learn" : "Earlier skills still need practice (parent override)"}
                onClick={() => {
                  engine.introduceNext(cat.id, profile.settings.curriculumOrder[cat.id], Date.now(), true);
                  props.onEngineChange();
                }}
              >
                ✨ Learn New Thing{next ? `: ${next.display.value}` : ""} {ready ? "" : "(override)"}
              </button>
            </div>
            <div>
              {skills.map((d) => {
                const s = engine.stateOf(d.id);
                return (
                  <div
                    key={d.id}
                    className={`curriculum-item ${dragId === d.id ? "dragging" : ""}`}
                    draggable={s.status === "locked"}
                    onDragStart={() => setDragId(d.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => { if (dragId && dragId !== d.id) reorder(cat.id, dragId, d.id); setDragId(null); }}
                    onDragEnd={() => setDragId(null)}
                  >
                    <span style={{ fontSize: "1.3rem", minWidth: 36, fontWeight: 700 }}>{d.display.value}</span>
                    <span className={`pill ${s.status}`}>{s.status}</span>
                    {s.status !== "locked" && <span style={{ color: "var(--muted)" }}>weight {s.weight.toFixed(0)}</span>}
                    <span style={{ flex: 1 }} />
                    {s.status === "locked" && (
                      <>
                        <button
                          className="big-btn quiet"
                          style={{ padding: "4px 10px" }}
                          title="Move earlier in the learning order"
                          onClick={() => nudge(cat.id, d.id, -1)}
                        >
                          ▲
                        </button>
                        <button
                          className="big-btn quiet"
                          style={{ padding: "4px 10px" }}
                          title="Move later in the learning order"
                          onClick={() => nudge(cat.id, d.id, 1)}
                        >
                          ▼
                        </button>
                        <button
                          className="big-btn quiet"
                          style={{ padding: "4px 10px" }}
                          title="Starts practice at weight 20 — won't block new skills"
                          onClick={() => { engine.markKnown(d.id, Date.now()); props.onEngineChange(); }}
                        >
                          Knows it
                        </button>
                        <button
                          className="big-btn quiet"
                          style={{ padding: "4px 10px" }}
                          title="Starts practice at weight 50 — pauses new skills until secure"
                          onClick={() => { engine.markLearning(d.id, Date.now()); props.onEngineChange(); }}
                        >
                          Learning it
                        </button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
