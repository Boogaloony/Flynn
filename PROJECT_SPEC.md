# Adaptive Children's Learning Software

Complete product, architecture and adaptive-learning brief for Claude
Primary objective: Build an installable, local-first Windows learning
application that continuously learns what each child knows, what they
are currently learning, how quickly they respond, and what they may be
forgetting. The software should concentrate on a small active set of
skills while continuously checking long-term retention. \## 1. Product
principles - Installable Windows desktop application; not dependent on a
browser or internet connection. - Local-first storage. Child learning
data remains on the computer by default. - Multiple child profiles, each
with independent progress and settings. - Every small concept is tracked
as an individual skill rather than only tracking broad subject
percentages. - Introduce new material gradually instead of exposing the
child to an entire alphabet, number range or subject at once. -
Concentrate predominantly on approximately three active learning targets
at a time. - Previously learned material must remain eligible for
retention testing and can automatically return to active learning if
forgotten. - Correctness, consistency, response time, recency, question
type and confusion patterns all contribute evidence. - Games are
presentation mechanisms. The central learning engine owns all learning
state. - Architecture must support future expansion into literacy,
phonics, maths, spelling, reading and general knowledge. \## 2.
Recommended technical architecture Unless there is a strong technical
reason to change it, use TypeScript + React for the interface, Tauri for
the desktop shell/Windows packaging, and SQLite for persistent local
storage. - Separate UI, learning engine, question generation, games,
content, audio, persistence, reports, achievements and profiles. - Do
not create giant files or embed educational content directly throughout
UI components. - Games should request a skill/question from the learning
engine rather than deciding what the child should learn. - Keep the
adaptive engine deterministic/testable where possible and use seeded
randomness for automated tests. - Retain raw attempt history so future
algorithms can recalculate mastery/weight from historical data. \## 3.
Child profiles - First name or nickname; optional age/date of birth;
avatar. - Date learning began, total learning time, sessions
completed. - Subject progress, individual skill states, achievements and
certificates. - Parent-configurable subjects, session lengths, game
preferences and starting knowledge. - Backup and restore of all profile
data. \## 4. Skill model and learning graph Track atomic skills. Do not
store only statements such as 'letters = 70% learned'. A concept can
have multiple representations and relationships. \### Example letter
skills - Recognise uppercase A. - Recognise lowercase a. - Match A to a
and a to A. - Hear the letter name and select A. - Hear the phonetic
sound and select the corresponding letter. - Recognise the same letter
across different fonts and positions. \### Example number skills -
Recognise numeral 3. - Hear 'three' and select 3. - Recognise/count
three objects. - Match three objects to numeral 3 and numeral 3 to three
objects. - Later: compare quantities, sequences and arithmetic involving
3. \### Example colour skills - Identify red. - Hear 'red' and select a
red item. - Find a red object among distractors. - Match objects by
colour. Represent prerequisites as a learning graph, e.g. quantity
recognition -\> numeral recognition -\> quantity/numeral matching -\>
counting -\> comparison -\> arithmetic. Similar graphs should exist for
letters -\> case matching -\> phonics -\> words. \## 5. Core adaptive
weight model Each introduced skill has a dynamic practice weight. Lower
weight means the evidence suggests stronger knowledge; higher weight
means the skill needs more practice. Weight is NOT the same as mastery
status, selection probability, or confidence. Keep these concepts
separate. - Suggested bounded weight range: 1 to 100. - A new skill
begins at a configurable preset, normally high. - A correct answer
reduces weight multiplicatively, with the multiplier determined by
response speed and other evidence. - A wrong answer increases weight
gradually, e.g. +5 as the starting rule, with optional small increases
for repeated consecutive errors. - Weights are clamped to the configured
minimum and maximum. - Learned status uses a cutoff (initially around
weight \<= 10), but crossing the cutoff alone is not enough:
consistency/evidence requirements must also be satisfied. - Skills at
weight \<= 20 can be considered sufficiently established to contribute
to the child's timing calibration, provided they have enough attempts.
\### Why multiplicative correct answers A rule such as weight = weight x
multiplier means a strong correct answer has a larger absolute effect
while the skill is weak and a smaller absolute effect when it is already
well learned. This naturally makes the final movement toward learned
status require consistent evidence. Illustrative normal-speed sequence
using x0.90: 100 -\> 90 -\> 81 -\> 72.9 -\> ... -\> 11.8 -\> 10.6 -\>
9.6. \### Wrong answers Start with a simple +5 wrong-answer rule.
Consider a mild consecutive-error escalation such as +5, +6, +7, then +8
for further consecutive errors. Avoid huge jumps from a single mistake.
A learned skill that is genuinely being forgotten will rise through
repeated failed retention checks and naturally return to active
learning. \## 6. Response-time adaptive multiplier For correct answers,
use a smooth multiplier range approximately from x0.80 for very fast
responses to x0.95 for very slow responses. Do not permanently define
'fast' and 'slow' using universal seconds for every child and task. \###
Cold-start timing - For a new child/new skill category, use preset
timing assumptions. - An initial example could treat \<=1.5 seconds as
very fast (near x0.80) and \>=10 seconds as very slow (near x0.95), with
a smooth interpolation between them. - Timing starts only after the
question is fully presented and spoken instructions have finished. \###
Personalised timing calibration As data accumulates, derive the expected
response time from the child's own secure skills. Use skills with weight
\<=20 and sufficient evidence. Prefer robust statistics such as a
rolling median/trimmed distribution rather than a simple mean, because
children may be distracted and produce extreme outliers. - Maintain an
overall child baseline as a fallback. - Maintain subject baselines
(letters, colours, maths, etc.). - Maintain skill-type baselines (visual
letter recognition, sound-to-symbol, quantity counting, single-digit
addition, etc.). - Maintain individual skill history where enough data
exists. - Compare like with like: a 4-second response to letter
recognition is not equivalent to 4 seconds for arithmetic. - For maths,
use difficulty bands; e.g. single-digit addition and two-digit addition
should have different expected times. Conceptually compute responseRatio
= responseTime / expectedTimeForComparableTasks, then map that ratio
smoothly to a multiplier between about 0.80 and 0.95. Exact constants
must be configurable and covered by tests. \### Gradual calibration Do
not abruptly switch from preset timing to child-specific timing. Blend
them according to evidence confidence, e.g. expectedTime =
presetTime*(1-confidence) + learnedBaseline*confidence. Confidence rises
as sufficient reliable data accumulates. \## 7. Learned status and
consistency Weight \<=10 means a skill is eligible to be declared
learned, not automatically learned. The system needs evidence that the
low weight reflects consistency rather than a lucky run. - Require a
configurable number/proportion of recent correct answers (for example 5
of the last 6). - Require adequate total evidence/attempt count. -
Require evidence across more than one valid representation/question type
where appropriate. - Treat repeated very slow correct answers as weaker
evidence than fluent correct answers. - Use hysteresis so a skill does
not bounce constantly between learned and learning. For example, enter
learned at \<=10 with evidence; only clearly revoke it after the weight
rises sufficiently or repeated retention failures occur. - Learned is
never permanent. It is a current evidence-based state. \## 8.
Three-skill active learning set The child should predominantly learn
approximately three skills at a time. Calculate all available skill
weights and identify the highest-priority active skills. Apply a
configurable active-set multiplier to their selection weights. - The
active set should dominate question selection but not exclude review
material. - Do not simply cycle through the same three items in a
predictable pattern. - Avoid the same skill more than twice
consecutively except in explicit focused-practice mode. - When an active
skill becomes learned, it frees a slot and the next appropriate new/weak
skill can enter. - If a previously learned skill is forgotten and its
weight rises, it can displace a current active skill and return to
concentrated practice. Example progression can resemble A/B/C -\> B/C/D
-\> C/D/E, but it must not be rigid. If A is later forgotten, the active
set may become A/D/E or another combination determined by current
evidence. \## 9. Controlled introduction of new material - Only
introduced/unlocked skills participate in normal selection. - Begin with
a very small set, e.g. A, B and C. - When one active skill reaches
learned status with sufficient consistency, introduce the next
appropriate skill. - Use prerequisite/readiness rules so the system
cannot accidentally expose the child to an entire subject too quickly. -
Parents can mark material as already known, but the system should
periodically verify it. \## 10. Retention and forgetting - Learned
skills remain in a review pool with low normal selection probability. -
Schedule deliberate retention probes after increasing intervals. - A
fast correct retention response confirms the skill and can extend its
review interval. - A wrong retention response increases its weight;
repeated failures increase it further. - If its weight becomes
sufficiently high, the skill automatically returns to the active
learning set. - The system should learn both what the child is learning
and what the child is forgetting. \## 11. Recognition, recall and
evidence quality Do not treat every correct answer as equal evidence.
Recognition from multiple choices is weaker evidence than recall. Track
question/evidence type so mastery can eventually require a mixture of
evidence. - Recognition: select A from choices. - Cross-representation:
match uppercase A to lowercase a. - Sound-to-symbol: hear a letter/sound
and select it. - Recall: shown a symbol and independently name it
(future speech recognition or parent-assisted mode). - Application: use
the knowledge in a word, count, comparison or arithmetic task. \## 12.
Confusion tracking Record not only that an answer was wrong but what the
child selected. Build confusion statistics. If the child repeatedly
confuses b/d, p/q, 6/9, or similar phonetic/visual concepts, generate
targeted contrast exercises. \## 13. Question and content variation -
Randomise answer positions and distractors. - Use multiple
fonts/representations where pedagogically appropriate. - For quantities,
vary objects: balls, apples, animals, etc. - Avoid ambiguous
distractors. - Use seeded randomness in tests. - Do not let a child
master a skill merely by memorising one game's visual arrangement. \##
14. Initial learning activities and games \### Core activities - Find
It: spoken instruction asks child to select a letter, number, colour,
shape or quantity. - Uppercase/lowercase matching. - Sound-to-letter
matching. - Quantity-to-number and number-to-quantity matching. - Colour
identification and object+colour combinations. - Sorting by category,
colour, shape, case or type. \### Game shells - Balloon Pop: pop the
requested answer. - Feed the Monster: feed the requested
letter/number/object. - Matching Pairs: A/a, numeral/quantity,
picture/word, etc. - Treasure Hunt: find requested items in a scene. -
Train Game: correct answers move/build a train. - Build It: correct
answers assemble a rocket, robot, dinosaur, vehicle or house. - Odd One
Out. - What Comes Next? for sequences/patterns when developmentally
appropriate. All games must submit attempts to the same central learning
engine. Never create separate 'learned in Balloon Game' state. \## 15.
Audio and child interface - Every child-facing instruction should be
speakable because young children may not read. - Replay instruction
button. - Volume, music, sound-effects and spoken-instruction
controls. - Architect audio so system/generated speech can later be
replaced by recorded voice assets. - Use positive teaching feedback
rather than harsh 'wrong' sounds. - After an error, show/highlight the
correct concept and teach it, then test it again later rather than
immediately spamming it. - Large targets, minimal text, simple
navigation and no accidental access to parent settings. \## 16. Learning
modes - Balanced: mix activities automatically. - Visual: greater visual
recognition/matching emphasis. - Listening: greater spoken/sound
emphasis. - Game Based: present most questions inside game shells. -
Focused Practice: concentrate on weak skills. - Review: concentrate on
previously learned skills. - Custom: parent selects subjects, games,
difficulty, session length, whether new concepts can be introduced and
review intensity. All modes must share the same central
adaptive-learning state and algorithm. \## 17. Sessions - 5, 10 or 20
questions. - 5-minute or 10-minute sessions. - Free Play. - Recommended
Session chosen by the adaptive engine. - Mix difficult questions with
familiar successes to avoid frustration. - Avoid long uninterrupted runs
of one question format. \## 18. Reports and parent area - Learning time
today/week/total. - Questions attempted, accuracy and response-time
summaries. - Newly learned skills, currently learning skills,
mastered/secure skills and skills needing help. - Recently
declining/forgotten skills. - Confusion pairs/patterns. - Milestones and
certificates. - Filter by letters, phonics, numbers, counting, colours,
shapes and future subjects. - Per-skill view: weight, status, attempts,
accuracy, typical response time, last reviewed, recent trend and
recommendation. - Create Progress Report button for a clean
on-screen/printable report; later PDF export. \## 19. Certificates,
milestones and rewards - Certificates must require genuine
learned/mastered evidence, not one lucky answer. - Examples: First 3
Letters, 5 Letters, 10 Letters, Uppercase Alphabet, Lowercase Alphabet,
Numbers 1-10, Counting to 10, Colour Master, First Phonics Sounds. -
Also allow effort milestones such as 100/500 questions or session
streaks, clearly distinguished from knowledge mastery. - Certificate
includes child name, achievement, date, illustration and print button. -
Optional stars, stickers, badges, backgrounds, character accessories and
game themes. - No advertising, gambling mechanics, loot boxes or
manipulative monetisation. \## 20. Parent controls - Enable/disable
subjects and games. - Choose starting material and manually mark
already-known skills. - Reset a skill, subject or entire profile. -
Adjust session duration and new-material/review intensity. - Inspect why
a skill is being practised. - Manually adjust difficulty when needed. -
Backup and restore data. \## 21. Data model Likely entities: - Child,
Subject, Skill, SkillRelationship, SkillState, QuestionTemplate,
Attempt, Session, Game, Achievement, EarnedAchievement, Certificate,
Settings, TimingBaseline, ConfusionStat. \### Attempt record minimum -
child ID, skill ID, question/evidence type, game/activity, difficulty
band. - time presented, time audio/instruction finished, time answered,
measured response duration. - correct/incorrect, selected answer,
correct answer. - weight before and after, multiplier/penalty applied,
session ID. - distractors/representation metadata where useful for later
analysis. Retain raw attempts. Aggregates are caches/derived data, not
the only historical record. \## 22. Future curriculum - Literacy:
alphabet, phonics, beginning/ending sounds, blending, CVC words, sight
words, spelling, vocabulary, sentences, comprehension. - Maths:
recognition, counting, comparisons, addition, subtraction,
multiplication, division, sequences, fractions, money, time,
measurement. - General learning: colours, shapes, animals, body parts,
objects, weather, days/months, emotions, directions and categories. -
Parent-created content can later use familiar photos/objects for
counting, colours, words and recognition. \## 23. Privacy and
reliability - No online account required for initial version. - No
external child analytics or advertising IDs. - Offline operation after
installation. - Backup/export so progress survives moving computers. -
Future optional sync must not be required by the core architecture. \##
24. Development phases \### Phase 1 - Foundation - Windows application
shell and installer path. - SQLite database and migrations. - Child
profiles. - Skill/relationship model. - Attempt recording. - Adaptive
weight engine and timing calibration. - Session manager. - Parent area
and basic reporting. - Automated tests for the adaptive engine. \###
Phase 2 - First content - Uppercase letters. - Lowercase letters. -
Numbers 1-10. - Quantities 1-10. - Basic colours. \### Phase 3 - Core
activities - Find It. - Case matching. - Quantity/number matching. -
Colour identification. - Sound-to-letter identification. \### Phase 4 -
Game shells - Balloon Pop. - Feed the Monster. - Memory Matching. -
Treasure Hunt. - Build It. \### Phase 5 - Progress systems -
Achievements. - Certificates. - Progress reports. - Printing. - Parent
recommendations. \## 25. Adaptive-engine tests - New skill starts high
and receives concentrated exposure. - Fast correct answers reduce weight
more than slow correct answers. - Wrong answers raise weight
gradually. - A skill cannot become learned solely because it crosses
weight 10 without consistency evidence. - A learned skill remains
eligible for retention probes. - Repeated failed retention probes push
an old skill back into the active top three. - When one of the active
three becomes learned, a new appropriate skill is introduced. -
Anti-repetition rules prevent monotonous drilling. - Timing baselines
begin from presets and progressively adapt to the child. - Timing
calibration uses comparable secure skills and resists outliers. - Math
difficulty bands maintain separate timing expectations. - Confusion
pairs are detected from wrong selections. - All games update the same
global skill state. \## 26. Implementation requirements for Claude 1.
Before writing large amounts of code, propose the architecture, folder
structure, database schema, skill model, weight algorithm,
timing-calibration algorithm and game/content interfaces. 1. Identify
any ambiguity or algorithmic risk that could produce misleading learning
measurements. 1. Keep all important constants configurable: learned
cutoff, calibration cutoff, active-set size, active multiplier, correct
multiplier range, wrong-answer increments, consistency window, retention
intervals and timing confidence thresholds. 1. Write unit tests for the
learning engine before trusting it. 1. Implement Phase 1 first. Run
tests and the application. 1. Review for architectural problems and
refactor before adding more content. 1. Maintain developer documentation
explaining the adaptive algorithm and why each variable exists. 1. Do
not optimise for merely making a colourful demo. The adaptive learning
engine, data integrity and extensibility are the primary product. \##
27. Key behavioural summary The intended learning loop is: introduce a
small number of skills -\> heavily practise roughly the three
highest-priority skills -\> reduce their weights through consistent
correct responses, with faster fluent responses producing stronger
reductions -\> require consistency before declaring a skill learned -\>
introduce another skill when a slot is genuinely freed -\> continue
periodic retention probes on learned material -\> raise weights when
retention fails -\> automatically return forgotten skills to
concentrated practice. Most important design constraint: The software
must adapt to the individual child. Response-time expectations should
begin with safe presets and then be recalibrated from the child's own
secure, comparable skills. The same adaptive mechanism must remain
usable as the curriculum grows from letters and colours into maths and
more complex learning.

END OF DEVELOPMENT BRIEF

## 28. Revised Learning Flow, Answer Difficulty, Confusion and Rewards

Important interpretation of the correct-answer multiplier: use a
multiplier between approximately x0.70 and x0.90, where a very fast
fluent answer is nearer x0.70 and a slow but correct answer is nearer
x0.90. Do not interpret this as 'remove 70-90%'. The multiplier itself
is the retained weight. Timing should later be calibrated against the
child's own secure, comparable skills as described earlier. \### 28.1
Core answer update rules - Correct answer: reduce the target skill
weight using the adaptive response-time multiplier, approximately x0.70
for very fast responses through x0.90 for slow correct responses. -
Wrong answer: add +5 to the requested/correct skill weight. - Also add
+5 to the incorrectly selected skill weight if the product owner wants
the main weight to reflect a possible confusion, but ALSO record the
separate directed confusion relationship described below. - Clamp all
weights to the configured minimum and maximum. - Keep all constants
configurable rather than hard-coded. Implementation caution: A wrong
selection does not always prove that the child has forgotten the
selected distractor. Therefore keep the +5 selected-answer penalty
configurable and preserve a separate confusion score. The confusion
matrix is the more reliable signal for targeted discrimination
exercises. \### 28.2 Directed confusion matrix - When the question asks
for F and the child selects A, increase the target F weight according to
the wrong-answer rule. - Record a directed confusion event F -\> A. -
Maintain counts/strength for each pair rather than only a global
wrong-answer count. - Repeated F -\> A errors should make A a more
likely distractor when F is tested. - If the reciprocal error A -\> F
also occurs, treat F/A as a strong two-way confusion pair and
deliberately generate contrast exercises. - Do not replace skill weights
with confusion scores. They answer different questions: weight = how
much practice this skill needs; confusion = what this skill is being
confused with. \### 28.3 Only one genuinely new skill at a time - Do not
require the child to learn three new concepts simultaneously. - Allow
only one current 'new' skill in a subject/category at a time. - Surround
the new skill with previously introduced/partially learned material. - A
new skill may only be introduced when ALL previously introduced skills
in that ordered curriculum/category are below weight 30, unless the
parent manually overrides this rule. - The threshold of 30 is a
readiness threshold, not the final learned threshold. The final learned
threshold and consistency test remain separate. - The parent can
manually choose when to introduce the next item with a 'Learn New Thing'
action, or allow an optional automatic mode later. \### 28.4 Ordered
curriculum with parent drag-and-drop control - Create a parent settings
page showing the learning order for each subject/category. - The parent
can drag and drop skills to change the order in which new skills are
introduced. - Allow skills to be inserted near the front because they
are personally meaningful to the child. - Example: a parent may place I
early because it connects to 'icy pole', C early because it connects to
'cookie', and F early because it connects to the child's name. - Allow
optional notes/associations on a skill, e.g. I = icy pole, C = cookie, F
= Flynn, so those associations can later be used in teaching prompts or
examples. - The adaptive engine still determines practice frequency
after a skill is introduced; curriculum order only controls what becomes
available next. \### 28.5 Adaptive number of answer choices Use the
target skill weight to control recognition difficulty. Suggested
starting mapping: - Treat these as configurable thresholds, not
immutable constants. - Difficulty should be allowed to step back
temporarily if performance collapses at a higher option count. - The
target skill's own weight determines how many choices are shown for that
question. - Distractors should be selected using known skills, current
weights, visual/phonetic similarity and the confusion matrix. - Do not
always use the easiest distractors. As the skill strengthens, include
more plausible/confusable alternatives. \### 28.6 Previous target
exclusion - When choosing the NEXT target skill, exclude the immediately
previous target skill from target-selection calculations. - Select the
next target by evaluating eligible weights after temporarily removing
the previous target. - The previous target may still appear as a
distractor/answer option in the next question. - This prevents the child
receiving the exact same requested skill repeatedly while still allowing
useful contrast. - After one intervening target question, the previous
skill becomes normally eligible again. - Focused-practice mode may
override this rule when explicitly configured. \### 28.7 Distractor
selection - Distractors are not purely random. - Prefer a mixture of
secure familiar skills, medium-weight skills and known confusion
partners. - A skill with a strong directed confusion score against the
current target should gain distractor priority. - The immediately
previous target can be used as a distractor even though it is excluded
from being the next target. - Avoid distractors that are ambiguous or
developmentally inappropriate. \### 28.8 Reward Mode / 'Get Reward'
button Create a dedicated child-facing reward challenge started by a
'Get Reward' button. This mode should use mostly developed/known skills
and at most ONE current new skill so the child is being tested for
consistency rather than being flooded with unfamiliar material. - Parent
configures the real-world reward label, for example 'icy pole',
'chocolate', 'cookie', sticker, activity or another reward. - Reward
Mode draws from developed/introduced skills using their weights, but
includes at most the single current new skill. - The hard/current new
skill should appear no more than once per reward sequence unless the
sequence restarts after an error. - The child must achieve 10 correct
answers in a row to win the configured reward. - Any wrong answer resets
the streak to 0. - The challenge continues until the child wins or the
parent/child exits the challenge. - Do not remove already-earned
progress from the child's normal learning records when the reward streak
resets; only the reward-streak counter resets. - Every reward-mode
answer still records a normal Attempt and updates skill
weights/confusion data. - Display the streak clearly, e.g. 7/10, without
shaming or harsh failure feedback when it resets. Recommended safeguard:
Because an endless 10-in-a-row challenge can become frustrating, include
an easy parent setting for streak length (default 10) and an exit/pause
control. The requested behaviour remains 10 consecutive correct answers
by default. \### 28.9 Example learning sequence - Suppose A, B and C are
already introduced and D is the current new skill at weight 100. - D
starts with 2-choice recognition questions. - As D's weight falls below
approximately 65, it can move to 3 choices. - Below approximately 50, it
can move to 4 choices. - Below approximately 35, it can move to 6
choices. - Between D questions, the target selector uses other eligible
skills and excludes the immediately previous target. - D may still
appear as a distractor in another skill's question. - If D is confused
with B repeatedly, B becomes a preferred distractor when testing D and
targeted D-vs-B exercises are generated. - The next new skill is not
introduced until every previously introduced skill in that category is
below 30 and the parent/automatic-new-skill rule permits it. \### 28.10
New automated tests required - Fast correct answers apply a multiplier
near x0.70; slow correct answers near x0.90; interpolation behaves
monotonically. - Wrong answers add the configured penalty to the correct
target and, when enabled, the selected distractor. - Directed confusion
F -\> A is recorded independently from skill weights. - The next target
never equals the immediately previous target under normal mode. - The
immediately previous target remains eligible as a distractor. - A weight
of 100 maps to 2 choices, 65 to 3 choices, 50 to 4 choices, and 35 to 6
choices according to configured boundary rules. - Difficulty can step
back if configured performance rules require it. - No new curriculum
item becomes available while any earlier introduced item in that
category has weight \>=30, unless overridden. - Drag-and-drop curriculum
order changes which locked skill is considered next without corrupting
existing skill state. - Reward Mode uses no more than one current new
skill. - Reward streak reaches success only after 10 consecutive correct
answers. - One wrong reward answer resets only the reward streak, while
the Attempt and normal adaptive updates are still retained.

### Adaptive answer-choice thresholds

  Target skill weight     Number of answer options
  --------------------- --------------------------
  100 down to 66                         2 choices
  65 down to 51                          3 choices
  50 down to 36                          4 choices
  35 and below                           6 choices

These thresholds are configurable and difficulty may step back if
performance collapses.
