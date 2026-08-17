import type { LearningEngine } from "../../engine/engine";

export function SkillsTable(props: { engine: LearningEngine; onChange: () => void }) {
  const { engine } = props;
  const rows = engine
    .introducedStates()
    .sort((a, b) => b.weight - a.weight);
  return (
    <div className="card" style={{ overflowX: "auto" }}>
      <table>
        <thead>
          <tr>
            <th>Skill</th><th>Status</th><th>Weight</th><th>Attempts</th><th>Accuracy</th>
            <th>Typical time</th><th>Next review</th><th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const def = engine.defOf(s.skillId);
            const median = engine.typicalTimeMs(s.skillId);
            return (
              <tr key={s.skillId}>
                <td>{def.label}</td>
                <td><span className={`pill ${s.status}`}>{s.status}</span></td>
                <td>{s.weight.toFixed(1)}</td>
                <td>{s.attempts}</td>
                <td>{s.attempts ? Math.round((100 * s.correct) / s.attempts) + "%" : "—"}</td>
                <td>{median ? (median / 1000).toFixed(1) + "s" : "—"}</td>
                <td>{s.nextReviewAt ? new Date(s.nextReviewAt).toLocaleDateString() : "—"}</td>
                <td>
                  <button
                    className="big-btn quiet"
                    style={{ padding: "4px 10px" }}
                    title="Start this skill over from the beginning"
                    onClick={() => { engine.resetSkill(s.skillId); props.onChange(); }}
                  >
                    Reset
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
