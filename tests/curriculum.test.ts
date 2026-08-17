import { describe, expect, it } from "vitest";
import { cfg, makeEngine, testSkills, tick } from "./helpers";

describe("controlled introduction (§9, §28.3, §28.4)", () => {
  it("no new item becomes available while any introduced item is >= 30 (§28.10)", () => {
    const engine = makeEngine(testSkills(6));
    const now = tick();
    engine.bootstrapCategory("cat", undefined, now); // A, B, C at weight 100
    expect(engine.peekNext("cat", undefined)).toBeNull();
    engine.stateOf("s.A").weight = 25;
    engine.stateOf("s.B").weight = 29;
    engine.stateOf("s.C").weight = 30; // still at the threshold -> blocked
    expect(engine.peekNext("cat", undefined)).toBeNull();
    engine.stateOf("s.C").weight = 29.9;
    expect(engine.peekNext("cat", undefined)?.id).toBe("s.D");
  });

  it("parent override can introduce despite the readiness rule (§28.3)", () => {
    const engine = makeEngine(testSkills(5));
    engine.bootstrapCategory("cat", undefined, tick());
    expect(engine.peekNext("cat", undefined)).toBeNull();
    const d = engine.introduceNext("cat", undefined, tick(), true);
    expect(d?.id).toBe("s.D");
    expect(engine.stateOf("s.D").status).toBe("learning");
    expect(engine.stateOf("s.D").weight).toBe(100);
  });

  it("only one skill is introduced per Learn New Thing action (§28.3)", () => {
    const engine = makeEngine(testSkills(6));
    engine.bootstrapCategory("cat", undefined, tick());
    engine.introduceNext("cat", undefined, tick(), true);
    const introduced = engine.introducedStates().length;
    expect(introduced).toBe(4); // 3 bootstrap + exactly 1 new
  });

  it("drag-and-drop order changes the next locked skill without corrupting state (§28.10)", () => {
    const engine = makeEngine(testSkills(6));
    engine.bootstrapCategory("cat", undefined, tick());
    for (const id of ["s.A", "s.B", "s.C"]) engine.stateOf(id).weight = 10;
    engine.stateOf("s.A").attempts = 7;
    expect(engine.peekNext("cat", undefined)?.id).toBe("s.D");
    // parent moves F to the front (e.g. F = Flynn, §28.4)
    const parentOrder = ["s.F", "s.A", "s.B", "s.C", "s.D", "s.E"];
    expect(engine.peekNext("cat", parentOrder)?.id).toBe("s.F");
    // existing state untouched
    expect(engine.stateOf("s.A").attempts).toBe(7);
    expect(engine.stateOf("s.A").weight).toBe(10);
    expect(engine.stateOf("s.D").status).toBe("locked");
  });

  it("prerequisites gate introduction (§4 learning graph)", () => {
    const skills = testSkills(3);
    skills[2].prerequisites = ["s.A"]; // C requires A learned
    const engine = makeEngine(skills, cfg({ bootstrapSkillsPerCategory: 2 }));
    engine.bootstrapCategory("cat", undefined, tick());
    engine.stateOf("s.A").weight = 5;
    engine.stateOf("s.B").weight = 5;
    expect(engine.peekNext("cat", undefined)).toBeNull(); // A not LEARNED yet
    engine.stateOf("s.A").status = "learned";
    expect(engine.peekNext("cat", undefined)?.id).toBe("s.C");
  });

  it("'knows it' enters practice at weight 20; 'learning it' at 50 (§20)", () => {
    const engine = makeEngine(testSkills(4));
    const now = tick();
    engine.markKnown("s.A", now);
    engine.markLearning("s.B", now);
    expect(engine.stateOf("s.A")).toMatchObject({ status: "learning", weight: 20 });
    expect(engine.stateOf("s.B")).toMatchObject({ status: "learning", weight: 50 });
  });

  it("'learning it' blocks new introductions; 'knows it' does not", () => {
    const engine = makeEngine(testSkills(4));
    engine.markKnown("s.A", tick()); // weight 20 < readiness 30
    expect(engine.peekNext("cat", undefined)?.id).toBe("s.B");
    engine.markLearning("s.B", tick()); // weight 50 >= readiness 30
    expect(engine.peekNext("cat", undefined)).toBeNull();
  });
});
