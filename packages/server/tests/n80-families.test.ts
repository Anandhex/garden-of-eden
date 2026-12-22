/**
 * N80 part 1: a new world starts with families. Grown people are married to each other by the match rules, children have a mother and
 * father of the right age and class and live in their house with their father's surname, and the same seed gives the same families.
 */
import { describe, expect, it } from "vitest";
import { CLASS_RANK, type SocialClass } from "@garden-of-eden/shared";
import { WorldStore } from "../src/game/db.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { ageFrom, canCourtAt, closeKin, courtingAgeOf } from "../src/game/people/rules.js";
import { LIVES } from "../src/game/people/rates.js";
import { config } from "../src/config.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { worldAt } from "./worlds.js";

function rolled(seed = 1): PersonRow[] {
  const { realm, store } = worldAt(seed, 1);
  return Object.keys(realm.settlements).flatMap((id) => store.people.loadSite(id, "full") as PersonRow[]);
}

describe("N80 families from day one", () => {
  const rows = rolled(1);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const day = 1;
  const surname = (n: string) => n.split(" ")[1];

  it("marries most settled grown people, both ways, within the rules", () => {
    const grown = rows.filter((r) => r.job !== "child" && canCourtAt(r.species, ageFrom(r.born_day, day)));
    const married = grown.filter((r) => r.spouse);
    expect(married.length / grown.length).toBeGreaterThan(0.45);
    expect(married.length / grown.length).toBeLessThan(0.9);
    for (const r of married) {
      const s = byId.get(r.spouse!)!;
      expect(s.spouse).toBe(r.id);
      expect(s.gender).not.toBe(r.gender);
      expect(s.site).toBe(r.site);
      expect(Math.abs(ageFrom(s.born_day, day) - ageFrom(r.born_day, day))).toBeLessThanOrEqual(config.family.maxAgeGap);
      expect(Math.abs(CLASS_RANK[s.cls as SocialClass] - CLASS_RANK[r.cls as SocialClass])).toBeLessThanOrEqual(1);
      expect(["priest", "acolyte"]).not.toContain(r.job);
    }
    // Middle-aged people are mostly married now.
    const settled = grown.filter((r) => ageFrom(r.born_day, day) >= 35 && ageFrom(r.born_day, day) < 60);
    expect(settled.filter((r) => r.spouse).length / settled.length).toBeGreaterThan(0.6);
  });

  it("gives children parents of the right age and class, in their house, with their name", () => {
    const kids = rows.filter((r) => r.job === "child");
    const withParents = kids.filter((r) => r.mother);
    expect(withParents.length / kids.length).toBeGreaterThan(0.6);
    for (const c of withParents) {
      const m = byId.get(c.mother!)!;
      const f = byId.get(c.father!)!;
      expect(m.spouse).toBe(f.id);
      const at = ageFrom(m.born_day, day) - ageFrom(c.born_day, day);
      expect(at).toBeGreaterThanOrEqual(courtingAgeOf(c.species));
      expect(at).toBeLessThanOrEqual(LIVES.fertileUntil);
      expect([m.cls, f.cls]).toContain(c.cls);
      expect(surname(c.name)).toBe(surname(f.name));
      if (!c.master_id) expect(c.home).toBe(f.home);
    }
    // No couple has more than the most children a couple may have.
    const count = new Map<string, number>();
    for (const r of rows) if (r.mother) count.set(r.mother, (count.get(r.mother) ?? 0) + 1);
    expect(Math.max(...count.values())).toBeLessThanOrEqual(LIVES.maxChildren);
  });

  it("never marries siblings", () => {
    const parentsOf = (id: string) => {
      const r = byId.get(id);
      return r ? [r.mother, r.father].filter((x): x is string => !!x) : [];
    };
    for (const r of rows) if (r.spouse) expect(closeKin(parentsOf, r.id, r.spouse, 1)).toBe(false);
    // There are marriages to check: with none, the loop above checks nothing.
    expect(rows.some((r) => r.spouse)).toBe(true);
  });

  it("is the same for the same seed", () => {
    const again = rolled(1);
    expect(again.map((r) => `${r.id}|${r.spouse}|${r.mother}|${r.father}|${r.name}|${r.home}`)).toEqual(rows.map((r) => `${r.id}|${r.spouse}|${r.mother}|${r.father}|${r.name}|${r.home}`));
  });
});
