import type { ChildProfile } from "../../engine/types";
import { SUBJECT_META } from "../../content/skills";
import { audio } from "../../app/audio";

export function SettingsPanel(props: { profile: ChildProfile; onChange: () => void }) {
  const { profile } = props;
  const s = profile.settings;
  const set = <K extends keyof typeof s>(key: K, value: (typeof s)[K]) => {
    s[key] = value;
    if (key === "audioEnabled") audio.setEnabled(value as boolean);
    props.onChange();
  };

  const toggleSubject = (subject: string, on: boolean) => {
    const next = on
      ? [...s.enabledSubjects, subject]
      : s.enabledSubjects.filter((x) => x !== subject);
    if (next.length === 0) return; // at least one subject stays on
    set("enabledSubjects", next);
  };

  return (
    <div className="card stack" style={{ maxWidth: 520 }}>
      <b>Subjects</b>
      {SUBJECT_META.map((m) => (
        <label key={m.subject} className="setting">
          {m.emoji} {m.label}
          <input
            type="checkbox"
            checked={s.enabledSubjects.includes(m.subject)}
            onChange={(e) => toggleSubject(m.subject, e.target.checked)}
          />
        </label>
      ))}
      <b>Session</b>
      <label className="setting">
        Reward name
        <input type="text" value={s.rewardLabel} onChange={(e) => set("rewardLabel", e.target.value)} />
      </label>
      <label className="setting">
        Reward streak length
        <input
          type="number" min={3} max={20} value={s.rewardStreakLength}
          onChange={(e) => set("rewardStreakLength", Math.max(3, Number(e.target.value) || 10))}
        />
      </label>
      <label className="setting">
        Questions per session
        <select value={s.sessionQuestionCount} onChange={(e) => set("sessionQuestionCount", Number(e.target.value))}>
          <option value={5}>5</option><option value={10}>10</option><option value={20}>20</option>
        </select>
      </label>
      <label className="setting">
        New skills
        <select value={s.newSkillMode} onChange={(e) => set("newSkillMode", e.target.value as "manual" | "auto")}>
          <option value="auto">Automatic when ready</option>
          <option value="manual">I choose (Learn New Thing)</option>
        </select>
      </label>
      <label className="setting">
        Spoken instructions
        <input type="checkbox" checked={s.audioEnabled} onChange={(e) => set("audioEnabled", e.target.checked)} />
      </label>
    </div>
  );
}
