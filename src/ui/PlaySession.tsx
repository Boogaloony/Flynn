import { useEffect, useRef, useState } from "react";
import type { LearningEngine } from "../engine/engine";
import type { ChildProfile, Question, SkillDef, SkillState } from "../engine/types";
import { RewardSession } from "../engine/reward";
import { ChildSession } from "../app/store";
import { audio } from "../app/audio";
import { SkillVisual } from "./SkillTile";

type Phase = "loading" | "answering" | "feedback" | "done" | "empty";

/** Child-friendly name of a skill for teaching sentences (§15). */
function skillName(def: SkillDef): string {
  const d = def.display;
  if (d.kind === "colour") return `the colour ${d.value}`;
  if (d.kind === "quantity") return `${d.count} ${d.count === 1 ? "thing" : "things"}`;
  if (def.subject === "numbers") return `the number ${d.value}`;
  const isLower = d.value !== d.value.toUpperCase();
  return isLower ? `the small letter ${d.value}` : `the letter ${d.value}`;
}

export function PlaySession(props: {
  profile: ChildProfile;
  engine: LearningEngine;
  rewardMode: boolean;
  /** Restrict the session to one subject's skills (subject games). */
  subject?: string;
  /** Restrict further to one curriculum category (e.g. lowercase letters). */
  category?: string;
  /** Fix Mix-ups mode: drill exactly these two confused skills (§12). */
  contrastPair?: { a: string; b: string };
  onExit: () => void;
}) {
  const { profile, engine, rewardMode, subject, category, contrastPair } = props;

  // one name for what this session is, reused for mode and activity labels
  const modeName = contrastPair
    ? "contrast"
    : rewardMode
      ? "reward"
      : category
        ? `game.${category}`
        : subject
          ? `game.${subject}`
          : "questions";
  const activityName = contrastPair
    ? "contrast"
    : rewardMode
      ? "reward"
      : `findIt.${category ?? subject ?? "mixed"}`;

  // §20: parent-enabled subjects bound every mode except an explicit filter
  const enabledSubjects = profile.settings.enabledSubjects;
  const inEnabledSubject = (s: SkillState) =>
    enabledSubjects.includes(engine.defOf(s.skillId).subject);

  const sessionRef = useRef<ChildSession | null>(null);
  const rewardRef = useRef<RewardSession | null>(null);
  if (!sessionRef.current) {
    sessionRef.current = new ChildSession(profile, engine, modeName);
    if (rewardMode) {
      rewardRef.current = new RewardSession(
        engine,
        profile.settings.rewardStreakLength,
        inEnabledSubject
      );
    }
  }
  const session = sessionRef.current;
  const reward = rewardRef.current;

  const questionLimit = contrastPair
    ? engine.cfg.contrastSessionLength
    : profile.settings.sessionQuestionCount;

  const [question, setQuestion] = useState<Question | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [selected, setSelected] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "good" | "teach"; text: string } | null>(null);
  const [questionNo, setQuestionNo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const answerStart = useRef(0);
  const presentedAt = useRef(0);
  const alive = useRef(true);
  useEffect(() => {
    return () => {
      alive.current = false;
      audio.stop();
    };
  }, []);

  const generateQuestion = (): Question | null => {
    if (contrastPair) return engine.contrastQuestion(contrastPair.a, contrastPair.b);
    if (reward) return reward.nextQuestion();
    const allowSkill = category
      ? (s: SkillState) => engine.defOf(s.skillId).category === category
      : subject
        ? (s: SkillState) => engine.defOf(s.skillId).subject === subject
        : inEnabledSubject;
    return session.nextQuestion({ allowSkill });
  };

  const loadNext = async () => {
    if (!rewardMode && questionNo >= questionLimit) return finish();
    if (rewardMode && reward?.won) return finish();

    const q = generateQuestion();
    if (!q) {
      setPhase("empty");
      return;
    }
    presentedAt.current = Date.now();
    setQuestion(q);
    setSelected(null);
    setFeedback(null);
    setPhase("loading");
    setQuestionNo((n) => n + 1);
    await audio.speak(q.prompt);
    if (!alive.current) return;
    // §6/§15: timing starts only after the spoken instruction has finished
    answerStart.current = performance.now();
    setPhase("answering");
  };

  const finish = async () => {
    setPhase("done");
    await session.end();
  };

  useEffect(() => {
    loadNext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const answer = async (skillId: string) => {
    if (phase !== "answering" || !question) return;
    const responseMs = Math.max(1, Math.round(performance.now() - answerStart.current));
    setSelected(skillId);
    setPhase("feedback");
    const result = await session.submit(question, skillId, responseMs, activityName, {
      isRewardMode: rewardMode,
      presentedAt: presentedAt.current,
    });
    reward?.recordAnswer(result.correct);
    if (reward) setStreak(reward.streak);

    const targetDef = engine.defOf(question.targetSkillId);
    if (result.correct) {
      setCorrectCount((n) => n + 1);
      const praise = pickPraise(questionNo);
      setFeedback({ kind: "good", text: praise });
      await audio.speak(praise);
    } else {
      // §15: name what was chosen, then teach the one we wanted — both are
      // highlighted (chosen in red, correct in green)
      const chosen = engine.defOf(skillId);
      const line = `That's ${skillName(chosen)}. We are looking for ${skillName(targetDef)}!`;
      setFeedback({ kind: "teach", text: line });
      await audio.speak(line);
    }
    if (!alive.current) return;
    setTimeout(() => alive.current && loadNext(), result.correct ? 500 : 1400);
  };

  const replay = () => {
    if (question) audio.speak(question.prompt);
  };

  const stop = () => {
    void session.end();
    props.onExit();
  };

  if (phase === "done") {
    const wonReward = rewardMode && reward?.won;
    return (
      <div className="screen" style={{ justifyContent: "center" }}>
        <div style={{ fontSize: "5rem" }}>{wonReward ? "🎁" : "🌟"}</div>
        <div className="title">
          {wonReward ? `You earned ${profile.settings.rewardLabel}!` : `Great work, ${profile.name}!`}
        </div>
        <div className="subtitle">
          {correctCount} out of {questionNo} correct
        </div>
        <button className="big-btn" onClick={props.onExit}>
          Home
        </button>
      </div>
    );
  }

  if (phase === "empty") {
    return (
      <div className="screen" style={{ justifyContent: "center" }}>
        <div className="title">Nothing to practise yet</div>
        <div className="subtitle">Ask a grown-up to unlock learning in the Parent corner.</div>
        <button className="big-btn" onClick={props.onExit}>Home</button>
      </div>
    );
  }

  const targetDef = question ? engine.defOf(question.targetSkillId) : null;

  return (
    <div className="screen">
      <div className="hud">
        <button className="big-btn quiet" onClick={stop}>
          ✖ Stop
        </button>
        {rewardMode ? (
          <div className="streak">
            🎁 {streak}/{profile.settings.rewardStreakLength}
          </div>
        ) : (
          <div className="streak">
            {questionNo}/{questionLimit}
          </div>
        )}
        <button className="big-btn quiet" onClick={replay}>
          🔊 Say again
        </button>
      </div>

      {question && targetDef?.promptDisplay && (
        <div className="prompt-visual">
          <SkillVisual display={targetDef.promptDisplay} />
        </div>
      )}
      <div className="subtitle" style={{ fontSize: "1.4rem" }}>{question?.prompt}</div>

      <div className="options-grid">
        {question?.optionSkillIds.map((id) => {
          const def = engine.defOf(id);
          const cls =
            phase === "feedback"
              ? id === question.targetSkillId
                ? "option-btn correct"
                : id === selected
                  ? "option-btn wrong"
                  : "option-btn"
              : "option-btn";
          return (
            <button key={id} className={cls} disabled={phase !== "answering"} onClick={() => answer(id)}>
              <SkillVisual display={def.display} />
            </button>
          );
        })}
      </div>

      <div className={`feedback ${feedback?.kind ?? ""}`}>{feedback?.text ?? " "}</div>
    </div>
  );
}

const PRAISE = ["Well done!", "Great job!", "You got it!", "Fantastic!", "Super!"];
function pickPraise(n: number): string {
  return PRAISE[n % PRAISE.length];
}
