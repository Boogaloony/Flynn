import type { LearningEngine } from "../engine/engine";
import type { ChildProfile } from "../engine/types";

export function ChildHome(props: {
  profile: ChildProfile;
  engine: LearningEngine;
  onPlay: () => void;
  onGames: () => void;
  onReward: () => void;
  onContrast: (a: string, b: string) => void;
  onParent: () => void;
  onExit: () => void;
}) {
  const { profile, engine } = props;
  const inEnabledSubject = (skillId: string) =>
    profile.settings.enabledSubjects.includes(engine.defOf(skillId).subject);
  const counted = engine.introducedStates().filter((s) => inEnabledSubject(s.skillId));
  const learning = counted.filter((s) => s.status === "learning").length;
  const learned = counted.filter((s) => s.status === "learned").length;

  // strongest still-active confusion pair drives the Fix Mix-ups mode (§12)
  const pair = engine.topConfusionPairs(1).find(
    (p) =>
      p.count >= engine.cfg.minConfusionForContrast &&
      engine.stateOf(p.a).status !== "locked" &&
      engine.stateOf(p.b).status !== "locked"
  );

  return (
    <div className="screen" style={{ justifyContent: "center" }}>
      <div style={{ fontSize: "4rem" }}>{profile.avatar}</div>
      <div className="title">Hello {profile.name}!</div>
      <div className="subtitle">
        {learned > 0 ? `You have learned ${learned} things! ` : ""}
        {learning} things to practise
      </div>
      <button className="big-btn" onClick={props.onPlay}>
        ▶ Play
      </button>
      <button className="big-btn tertiary" onClick={props.onGames}>
        🎮 Games
      </button>
      <button className="big-btn secondary" onClick={props.onReward}>
        🎁 Get Reward
      </button>
      {pair && (
        <button
          className="big-btn"
          style={{ background: "#8e24aa" }}
          onClick={() => props.onContrast(pair.a, pair.b)}
        >
          🧩 Fix mix-ups: {engine.defOf(pair.a).display.value} & {engine.defOf(pair.b).display.value}
        </button>
      )}
      <div className="row" style={{ marginTop: 24 }}>
        <button className="big-btn quiet" onClick={props.onExit}>
          ⬅ Switch child
        </button>
        <button className="big-btn quiet" onClick={props.onParent}>
          🔒 Parent corner
        </button>
      </div>
    </div>
  );
}
