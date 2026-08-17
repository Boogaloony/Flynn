import type { SkillDef } from "../engine/types";

/**
 * Phase 2 content pack: uppercase letters, lowercase letters, case matching,
 * numerals 1-10, quantities 1-10, quantity/numeral matching, basic colours.
 * Content lives here, never inside UI components (§2). Skills are atomic (§4)
 * and prerequisites form the learning graph (letters -> case matching;
 * quantity + numeral -> matching).
 */

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const QUANTITY_OBJECTS = ["🍎", "⚽", "🐟", "🎈", "🌟", "🐤", "🚗", "🌼"];

export const COLOURS: { name: string; hex: string }[] = [
  { name: "red", hex: "#e53935" },
  { name: "blue", hex: "#1e88e5" },
  { name: "yellow", hex: "#fdd835" },
  { name: "green", hex: "#43a047" },
  { name: "orange", hex: "#fb8c00" },
  { name: "purple", hex: "#8e24aa" },
  { name: "pink", hex: "#ec407a" },
  { name: "brown", hex: "#6d4c41" },
];

export function buildSkills(): SkillDef[] {
  const skills: SkillDef[] = [];

  LETTERS.forEach((L, i) => {
    const l = L.toLowerCase();
    skills.push({
      id: `letter.upper.${L}`,
      subject: "letters",
      category: "letters.upper",
      skillType: "letter.recognition",
      label: `Recognise uppercase ${L}`,
      prompt: `Find the letter ${L}`,
      display: { kind: "text", value: L },
      prerequisites: [],
      defaultOrder: i,
      evidenceType: "recognition",
    });
    skills.push({
      id: `letter.lower.${l}`,
      subject: "letters",
      category: "letters.lower",
      skillType: "letter.recognition",
      label: `Recognise lowercase ${l}`,
      prompt: `Find the small letter ${L}`,
      display: { kind: "text", value: l },
      prerequisites: [`letter.upper.${L}`],
      defaultOrder: i,
      evidenceType: "recognition",
    });
    skills.push({
      id: `letter.case.${L}`,
      subject: "letters",
      category: "letters.caseMatch",
      skillType: "letter.caseMatch",
      label: `Match ${L} to ${l}`,
      prompt: `Find the small letter that matches big ${L}`,
      display: { kind: "text", value: l },
      promptDisplay: { kind: "text", value: L },
      prerequisites: [`letter.upper.${L}`, `letter.lower.${l}`],
      defaultOrder: i,
      evidenceType: "crossRepresentation",
    });
  });

  for (let n = 1; n <= 10; n++) {
    const obj = QUANTITY_OBJECTS[(n - 1) % QUANTITY_OBJECTS.length];
    skills.push({
      id: `number.numeral.${n}`,
      subject: "numbers",
      category: "numbers.numerals",
      skillType: "number.recognition",
      label: `Recognise numeral ${n}`,
      prompt: `Find the number ${n}`,
      display: { kind: "text", value: String(n) },
      prerequisites: [],
      defaultOrder: n - 1,
      evidenceType: "recognition",
    });
    skills.push({
      id: `number.quantity.${n}`,
      subject: "numbers",
      category: "numbers.quantities",
      skillType: "quantity.counting",
      label: `Count ${n} object${n > 1 ? "s" : ""}`,
      prompt: `Find ${n} ${n > 1 ? "things" : "thing"}`,
      display: { kind: "quantity", value: obj, count: n },
      prerequisites: [],
      defaultOrder: n - 1,
      evidenceType: "recognition",
    });
    skills.push({
      id: `number.match.${n}`,
      subject: "numbers",
      category: "numbers.match",
      skillType: "quantity.numeralMatch",
      label: `Match ${n} objects to numeral ${n}`,
      prompt: `Count the things, then find that number`,
      display: { kind: "text", value: String(n) },
      promptDisplay: { kind: "quantity", value: obj, count: n },
      prerequisites: [`number.numeral.${n}`, `number.quantity.${n}`],
      defaultOrder: n - 1,
      evidenceType: "crossRepresentation",
    });
  }

  COLOURS.forEach((c, i) => {
    skills.push({
      id: `colour.${c.name}`,
      subject: "colours",
      category: "colours.basic",
      skillType: "colour.identification",
      label: `Identify ${c.name}`,
      prompt: `Find the colour ${c.name}`,
      display: { kind: "colour", value: c.name, colour: c.hex },
      prerequisites: [],
      defaultOrder: i,
      evidenceType: "recognition",
    });
  });

  return skills;
}

export interface CategoryMeta {
  id: string;
  subject: string;
  /** Parent-facing name in the curriculum page. */
  label: string;
  /** Child-facing name on game tiles. */
  shortLabel: string;
  emoji: string;
  /** §9: bootstrapped with a small starting set when a profile is created. */
  bootstrap: boolean;
}

/**
 * Category metadata in curriculum-page order. This is the single source of
 * truth for subject/category presentation — game tiles, parent tabs and
 * profile bootstrapping all derive from here.
 */
export const CATEGORIES: CategoryMeta[] = [
  { id: "letters.upper", subject: "letters", label: "Uppercase letters", shortLabel: "Big letters", emoji: "🔠", bootstrap: true },
  { id: "letters.lower", subject: "letters", label: "Lowercase letters", shortLabel: "Small letters", emoji: "🔡", bootstrap: false },
  { id: "letters.caseMatch", subject: "letters", label: "Matching big and small letters", shortLabel: "Matching", emoji: "🔗", bootstrap: false },
  { id: "numbers.numerals", subject: "numbers", label: "Numbers 1-10", shortLabel: "Numbers", emoji: "🔢", bootstrap: true },
  { id: "numbers.quantities", subject: "numbers", label: "Counting 1-10", shortLabel: "Counting", emoji: "🍎", bootstrap: false },
  { id: "numbers.match", subject: "numbers", label: "Matching amounts to numbers", shortLabel: "Matching", emoji: "🔗", bootstrap: false },
  { id: "colours.basic", subject: "colours", label: "Colours", shortLabel: "Colours", emoji: "🎨", bootstrap: true },
];

export interface SubjectMeta {
  subject: string;
  label: string;
  emoji: string;
}

export const SUBJECT_META: SubjectMeta[] = [
  { subject: "letters", label: "Letters", emoji: "🔤" },
  { subject: "numbers", label: "Numbers", emoji: "🔢" },
  { subject: "colours", label: "Colours", emoji: "🎨" },
];

export const SUBJECTS = SUBJECT_META.map((s) => s.subject);
