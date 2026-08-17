import { describe, expect, it } from "vitest";
import { emptyTimingState, expectedTimeMs, recordTimingSample } from "../src/engine/timing";
import { correctMultiplier } from "../src/engine/weight";
import { freshState } from "../src/engine/engine";
import { cfg, testSkills } from "./helpers";
import type { SkillDef } from "../src/engine/types";

const c = cfg();

function mathSkill(id: string, band: string): SkillDef {
  return {
    id,
    subject: "maths",
    category: "maths",
    skillType: band,
    label: id,
    prompt: id,
    display: { kind: "text", value: id },
    prerequisites: [],
    defaultOrder: 0,
    evidenceType: "recognition",
  };
}

function secureState(skillId: string) {
  return { ...freshState(skillId), status: "learning" as const, weight: 10, attempts: 10 };
}

describe("timing calibration (§6, §25)", () => {
  it("baselines begin from presets", () => {
    const skill = testSkills(1)[0]; // type "test.type" -> default 5s preset
    expect(expectedTimeMs(skill, emptyTimingState(), c)).toBe(5000);
  });

  it("progressively adapts to the child's own pace", () => {
    const skill = testSkills(1)[0];
    const t = emptyTimingState();
    const s = secureState(skill.id);
    for (let i = 0; i < 10; i++) recordTimingSample(t, skill, s, 2000, true, i, c);
    const expected = expectedTimeMs(skill, t, c);
    // confidence 10/20 = 0.5 -> blend of 5000 preset and 2000 baseline
    expect(expected).toBeCloseTo(3500, -2);
    for (let i = 0; i < 10; i++) recordTimingSample(t, skill, s, 2000, true, i, c);
    expect(expectedTimeMs(skill, t, c)).toBeCloseTo(2000, -2); // full confidence
  });

  it("does not calibrate from insecure skills or wrong answers (§6)", () => {
    const skill = testSkills(1)[0];
    const t = emptyTimingState();
    const insecure = { ...freshState(skill.id), status: "learning" as const, weight: 50, attempts: 10 };
    for (let i = 0; i < 10; i++) recordTimingSample(t, skill, insecure, 2000, true, i, c);
    const s = secureState(skill.id);
    for (let i = 0; i < 10; i++) recordTimingSample(t, skill, s, 2000, false, i, c);
    expect(expectedTimeMs(skill, t, c)).toBe(5000); // untouched preset
  });

  it("resists outliers via trimmed rolling median (§25)", () => {
    const skill = testSkills(1)[0];
    const t = emptyTimingState();
    const s = secureState(skill.id);
    for (let i = 0; i < 18; i++) recordTimingSample(t, skill, s, 2000, true, i, c);
    // two wild distraction outliers
    recordTimingSample(t, skill, s, 60000, true, 20, c);
    recordTimingSample(t, skill, s, 45000, true, 21, c);
    const expected = expectedTimeMs(skill, t, c);
    expect(expected).toBeLessThan(2500); // outliers did not drag the baseline up
  });

  it("math difficulty bands maintain separate timing expectations (§25)", () => {
    const single = mathSkill("m1", "math.addition.singleDigit");
    const double = mathSkill("m2", "math.addition.twoDigit");
    const t = emptyTimingState();
    for (let i = 0; i < 20; i++) {
      recordTimingSample(t, single, secureState("m1"), 4000, true, i, c);
      recordTimingSample(t, double, secureState("m2"), 12000, true, i, c);
    }
    const e1 = expectedTimeMs(single, t, c);
    const e2 = expectedTimeMs(double, t, c);
    expect(e2).toBeGreaterThan(e1 * 2);
  });

  it("cross-band fallback scales the preset by the child's speed factor", () => {
    // child consistently answers letters at half the preset speed
    const letter = mathSkill("L", "letter.recognition"); // preset 4s
    const t = emptyTimingState();
    for (let i = 0; i < 20; i++) recordTimingSample(t, letter, secureState("L"), 2000, true, i, c);
    // brand-new band with no samples of its own: two-digit addition, preset 15s
    const newBand = mathSkill("m3", "math.addition.twoDigit");
    newBand.subject = "letters"; // same subject so the ratio fallback applies
    const expected = expectedTimeMs(newBand, t, c);
    // NOT the letters' 2s baseline; scaled from the 15s preset (ratio 0.5)
    expect(expected).toBeGreaterThan(7000);
    expect(expected).toBeLessThan(15000);
  });

  it("a 4-second answer is fast for arithmetic but slow for letters (§6)", () => {
    // ratio-based multiplier: same seconds, different expectation
    const letterRatio = 4000 / 4000; // letters preset 4s
    const mathRatio = 4000 / 8000; // single-digit addition preset 8s
    expect(correctMultiplier(mathRatio, c)).toBeLessThan(correctMultiplier(letterRatio, c));
  });
});
