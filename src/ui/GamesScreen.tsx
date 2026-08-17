import { useState } from "react";
import type { LearningEngine } from "../engine/engine";
import type { ChildProfile } from "../engine/types";
import { CATEGORIES, SUBJECT_META } from "../content/skills";

/**
 * Two-level game picker. Each game runs the same central engine (§14: games
 * are presentation mechanisms) restricted to one subject — or one curriculum
 * category within it. Category games only appear once that category has
 * introduced skills, so "Small letters" and "Matching" show up as they unlock.
 */
export interface GameFilter {
  subject: string;
  category?: string;
}

export function GamesScreen(props: {
  profile: ChildProfile;
  engine: LearningEngine;
  onPick: (filter: GameFilter) => void;
  onBack: () => void;
}) {
  const [subject, setSubject] = useState<string | null>(null);
  const enabled = props.profile.settings.enabledSubjects;

  const unlockedCategories = (subj: string) =>
    CATEGORIES.filter(
      (c) =>
        c.subject === subj &&
        props.engine
          .introducedStates()
          .some((s) => props.engine.defOf(s.skillId).category === c.id)
    );

  const pickSubject = (subj: string) => {
    // only one part unlocked so far -> no sub-menu needed, start straight away
    if (unlockedCategories(subj).length <= 1) props.onPick({ subject: subj });
    else setSubject(subj);
  };

  if (subject) {
    const cats = unlockedCategories(subject);
    const subjLabel = SUBJECT_META.find((g) => g.subject === subject)?.label ?? subject;
    return (
      <div className="screen" style={{ justifyContent: "center" }}>
        <div className="title">{subjLabel}</div>
        <div className="row" style={{ justifyContent: "center" }}>
          <button className="profile-tile" onClick={() => props.onPick({ subject })}>
            <span className="avatar">🌈</span>
            <span>ALL</span>
          </button>
          {cats.map((c) => (
            <button
              key={c.id}
              className="profile-tile"
              onClick={() => props.onPick({ subject, category: c.id })}
            >
              <span className="avatar">{c.emoji}</span>
              <span>{c.shortLabel}</span>
            </button>
          ))}
        </div>
        <button className="big-btn quiet" onClick={() => setSubject(null)}>
          ⬅ Back
        </button>
      </div>
    );
  }

  return (
    <div className="screen" style={{ justifyContent: "center" }}>
      <div className="title">Pick a game!</div>
      <div className="row" style={{ justifyContent: "center" }}>
        {SUBJECT_META.filter((g) => enabled.includes(g.subject)).map((g) => (
          <button key={g.subject} className="profile-tile" onClick={() => pickSubject(g.subject)}>
            <span className="avatar">{g.emoji}</span>
            <span>{g.label}</span>
          </button>
        ))}
      </div>
      <button className="big-btn quiet" onClick={props.onBack}>
        ⬅ Back
      </button>
    </div>
  );
}
