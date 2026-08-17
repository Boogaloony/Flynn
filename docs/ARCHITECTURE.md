# Flynn Learning — Architecture & Adaptive Algorithm

This document explains how the code is organised, how the adaptive engine
works, and why each tunable constant exists (PROJECT_SPEC.md §26.7).

## 1. Layers

```
src/
  config/constants.ts   All tunable constants (EngineConfig). Nothing is hard-coded.
  engine/               Pure, deterministic TypeScript. No DOM, no storage, no timers.
    types.ts            Domain types (SkillDef, SkillState, Attempt, Question, ...)
    rng.ts              Seeded RNG (mulberry32) — engine behaviour is reproducible in tests
    weight.ts           §5/§28.1 weight update rules
    timing.ts           §6 expected-time calibration
    learned.ts          §7 learned status, consistency, hysteresis
    retention.ts        §10 retention probe scheduling
    confusion.ts        §12/§28.2 directed confusion matrix
    selection.ts        §8/§28.6 target selection (active set, exclusions)
    choices.ts          §28.5/§28.7 option counts and distractor selection
    curriculum.ts       §9/§28.3/§28.4 controlled introduction, parent ordering
    reward.ts           §28.8 reward streak sessions
    engine.ts           LearningEngine facade — the ONLY entry point games use
  content/skills.ts     Phase 2 content pack (letters, numbers, colours) + learning
                        graph + ALL subject/category presentation metadata
                        (labels, emoji, bootstrap flags) — single source of truth
  db/                   Persistence boundary. repo.ts defines the interface;
                        tauriSqlite.ts (versioned migrations) or LocalStorageRepo;
                        backup.ts implements export/restore ONCE on top of the
                        Repo primitives (restore = delete-then-write, so
                        re-importing an existing child is safe).
  app/                  Application services: session lifecycle, audio, achievements
  ui/                   React components. Games/activities are presentation only:
                        they call engine.nextQuestion() / submitAttempt() and render.
                        Parent screens live in ui/parent/ (Report, SkillsTable,
                        Curriculum, SettingsPanel, BackupPanel) and use the
                        engine's report facade (typicalTimeMs, topConfusionPairs,
                        orderedSkillsFor) rather than engine internals.
src-tauri/              Windows desktop shell (Tauri 2 + tauri-plugin-sql).
tests/                  Vitest suite for every engine rule (54 tests).
```

Key invariants:

- **Games never own learning state.** Every activity requests a `Question`
  from `LearningEngine` and submits an `AttemptInput`. There is no
  per-game mastery anywhere.
- **Raw attempts are permanent.** `Attempt` rows (SQLite `attempt` table)
  record weights before/after, multiplier applied, response timing, the
  distractors shown, and what was selected. Engine snapshots are derived
  caches; future algorithms can replay history.
- **The engine is deterministic** given a seeded RNG, which is what the test
  suite relies on.

## 2. The weight model (§5, §28.1)

Every introduced skill has a practice weight in `[weightMin=1, weightMax=100]`.
High weight = needs practice. Weight is *not* mastery, probability, or
confidence — those are separate (status, selection score, consistency).

- New skills start at `newSkillWeight` (100).
- **Correct answer:** `weight *= multiplier`, where multiplier is the
  *retained fraction* between `correctMultiplierFast` (0.70, very fast fluent
  answer) and `correctMultiplierSlow` (0.90, slow but correct), linearly
  interpolated over the response ratio (below). Multiplicative updates mean a
  weak skill moves a lot and a nearly-learned skill moves a little, so the
  final approach to learned status inherently demands consistency.
- **Wrong answer:** `weight += wrongPenaltyBase (5)`, escalating by
  `wrongPenaltyStep` per consecutive error, capped at `wrongPenaltyMax` (8).
  No huge jumps from a single mistake; genuine forgetting emerges from
  repeated failures.
- `penalizeSelectedDistractor` (+5 to the wrongly chosen skill) is
  configurable and deliberately separate from the confusion matrix, because a
  wrong selection doesn't prove the selected skill was forgotten.

## 3. Response-time calibration (§6)

`responseRatio = responseMs / expectedTimeMs(skill)`.
Ratio ≤ `fastRatio` (0.5) → fast multiplier; ratio ≥ `slowRatio` (2.0) → slow
multiplier; smooth in between (`weight.ts:correctMultiplier`).

`expectedTimeMs` starts from per-skill-type presets
(`presetExpectedSeconds`, e.g. letters 4s, single-digit addition 8s,
two-digit addition 15s — separate difficulty bands) and blends toward the
child's own data:

```
expected = preset * (1 - confidence) + personalBaseline * confidence
confidence = min(1, samples / timingConfidenceSamples)
```

Baselines exist at four levels, most specific usable level wins:

1. **skill** and **skillType** levels store *raw times* (trimmed rolling
   median over `timingWindow` samples, trimming `timingTrimFraction` from
   each end so a distracted child's outliers don't distort the estimate).
2. **subject** and **overall** levels store *response ratios relative to each
   task's preset* (`RatioSample`). Falling back to them scales the current
   task's preset by the child's personal speed factor instead of
   transplanting a 4-second letters baseline onto two-digit addition — this
   is how "compare like with like" survives cold-started difficulty bands.
   Legacy snapshots that stored scaled ratios inside `responseMs` are
   migrated on load (`migrateTimingState`).

Only *secure fluent* evidence calibrates: correct answers on skills with
weight ≤ `calibrationThreshold` (20) and at least
`minAttemptsForCalibrationSource` attempts.

Timing starts only after the spoken instruction ends (`PlaySession` sets the
timer when `audio.speak()` resolves).

## 4. Learned status (§7)

`weight ≤ learnedThreshold (10)` makes a skill *eligible*. Promotion also
requires:

- `attempts ≥ minAttemptsForLearned` (8);
- `consistencyRequired (5)` units of evidence in the last
  `consistencyWindow (6)` attempts, where a correct answer slower than
  `slowEvidenceRatio (1.75×)` counts only `slowEvidenceValue (0.5)`;
- `≥ minEvidenceTypesForLearned` distinct evidence types (raise to 2+ as
  cross-representation content grows).

Hysteresis: learned is revoked only when weight rises past
`learnedRevokeThreshold (25)` or after `retentionFailuresToRevoke (2)` failed
retention probes — never by dropping to 10.5 once. Learned is a current
evidence-based state, never permanent.

## 5. Selection (§8, §28.6) and retention (§10)

- **Active set:** the `activeSetSize (3)` highest-weight learning skills get
  their selection score multiplied by `activeSetMultiplier (3)`. This boost
  exists only inside the selection function — real weights are never
  modified by it. They dominate without excluding review.
- **Review pool:** learned skills score `reviewPoolScore (2)` normally and
  `retentionProbeScore (40)` when their probe is due, so probes actually
  happen.
- **Probes:** scheduled at `retentionIntervalsMs` (1/3/7/14/30/60 days).
  A fast correct probe (ratio ≤ `retentionFastRatio`) advances the interval;
  slow-correct repeats it; wrong shortens it two steps and counts a failure.
  After enough failures the skill is revoked and its raised weight puts it
  back in the active set automatically.
- **Anti-repetition:** the immediately previous target is excluded from
  target selection (still allowed as a distractor). Focused-practice mode
  instead caps repeats at `maxConsecutiveSameTarget (2)`.

## 6. Introduction of material (§9, §28.3, §28.4)

Profiles bootstrap with `bootstrapSkillsPerCategory (3)` skills per starting
category. After that, only one genuinely new skill per category at a time,
and only when **every** introduced skill in the category has weight below
`readinessThreshold (30)` — a readiness gate, distinct from the learned
threshold. Parents can reorder each category's curriculum (drag & drop),
trigger "Learn New Thing" early (override), or place skills manually:
"Knows it" enters practice at `markKnownWeight (20)` — below the readiness
gate, so it doesn't block new material but must still earn learned status —
while "Learning it" enters at `markLearningWeight (50)`, above the gate, so
it pauses new introductions until secure. New-skill mode defaults to
automatic (introduce on each learned promotion when the gate allows);
parents can switch to manual. Prerequisites in the skill graph (e.g.
case-matching needs both letter forms learned) gate introduction regardless
of order.

## 7. Question difficulty (§28.5) and distractors (§28.7)

Confusion scores also *heal*: a correct answer on the target while a
confused skill is visible as an option reduces that directed score by
`confusionRecovery (0.5)`, and pairs below strength 1 drop off the parent
report. The child-facing **Fix Mix-ups** mode drills the strongest active
pair (`minConfusionForContrast (2)`) with `contrastSessionLength (10)`
two-option contrast questions submitted through the normal engine, so the
drill itself performs the healing.

Option count follows the target's weight through `choiceTiers`
(100–66 → 2, 65–51 → 3, 50–36 → 4, ≤35 → 6). After
`stepBackAfterConsecutiveWrong (2)` misses at a tier, difficulty steps back
one tier and recovers gradually with success. Distractors are scored, not
random: directed confusion partners get `confusionDistractorBoost` per
recorded confusion, learned/medium-weight familiar skills get smaller
bonuses; candidates must share subject and display kind so options are
unambiguous and renderable together.

## 8. Reward Mode (§28.8)

`RewardSession` filters selection to developed skills plus at most one
current new skill (once per sequence). The streak (default
`rewardStreakLength (10)`, parent-configurable) resets on a wrong answer, but
the attempt itself is recorded and weights update normally — only the streak
counter resets.

## 9. Persistence

`db/repo.ts` defines the `Repo` interface. Inside Tauri, `TauriSqliteRepo`
uses tauri-plugin-sql with migrations from `db/schema.ts`. In a plain
browser (dev), `LocalStorageRepo` implements the same interface. Backup =
one JSON file per child containing profile, snapshot, attempts, sessions and
achievements; restoring it recreates the child on another machine (§23).

## 10. Known limitations / next steps

- Rust toolchain required to build the Windows installer (`npm run tauri build`
  after `rustup` + `npm i -D @tauri-apps/cli @tauri-apps/plugin-sql`).
- Recall-type evidence (speech / parent-assisted) is modelled in types but no
  activity produces it yet; raise `minEvidenceTypesForLearned` once
  cross-representation activities ship as dedicated modes.
- Quantity questions currently use one object emoji per skill; §13 asks for
  more variation per render.
- Game shells (Balloon Pop etc.) are Phase 4: they should reuse
  `PlaySession`'s engine calls with different presentation.
