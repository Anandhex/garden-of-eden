import { describe, expect, it } from "vitest";
import type { AdminContext } from "../src/admin/context.js";
import { tiesCardSections } from "../src/admin/society.js";
import { warsDay } from "../src/game/realm/diplomacy.js";
import { seededRng } from "../src/game/dice.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { standingTies, noteCapture, tiesSeason, restingOpinion } from "../src/game/realm/ties.js";
import type { Realm } from "../src/game/realm/types.js";

/** N78 step 1: standing ties between crowns, opinion drifting toward them, and the admin's why. */
const pair = (realm: Realm) => {
  const [a, b] = Object.values(realm.kingdoms).filter((k) => !k.fallen);
  return [a!, b!] as const;
};
const setLaw = (realm: Realm, k: string, key: string, value: string) => {
  const kk = realm.kingdoms[k]!;
  (kk.policy ??= {})[key] = { value, since: 0, why: "test" };
};
const words = (realm: Realm, a: string, b: string) => standingTies(realm, a, b, 10).parts.map((p) => p.words);

describe("N78 ties between crowns", () => {
  it("reads the parts for a crafted pair: faith, persecution, a taken town, councils", () => {
    const realm = generateRealm(1, 1);
    const [a, b] = pair(realm);
    realm.society = {};
    setLaw(realm, a.id, "state_faith", "f_one");
    setLaw(realm, b.id, "state_faith", "f_one");
    setLaw(realm, a.id, "heresy", "tolerate");
    setLaw(realm, b.id, "heresy", "tolerate");
    expect(standingTies(realm, a.id, b.id, 10).parts).toContainEqual({ words: "the same faith", n: 15 });
    setLaw(realm, b.id, "state_faith", "f_two");
    expect(standingTies(realm, a.id, b.id, 10).parts).toContainEqual({ words: "rival faiths", n: -10 });
    expect(words(realm, a.id, b.id).some((w) => w.includes("hunts"))).toBe(false);
    setLaw(realm, a.id, "heresy", "persecute");
    const hunt = standingTies(realm, b.id, a.id, 10).parts.find((p) => p.words.includes("hunts"));
    expect(hunt?.n).toBe(-15);
    // "none" is no faith: no faith part at all.
    setLaw(realm, a.id, "state_faith", "none");
    expect(words(realm, a.id, b.id).some((w) => w.includes("faith"))).toBe(false);
    // A town taken within a generation.
    expect(words(realm, a.id, b.id)).not.toContain("a town taken within a generation");
    noteCapture(realm, a.id, b.id, 5);
    expect(standingTies(realm, a.id, b.id, 10).parts).toContainEqual({ words: "a town taken within a generation", n: -10 });
    expect(standingTies(realm, a.id, b.id, 5000).parts.some((p) => p.words.includes("taken"))).toBe(false);
    // Councils, when the form of rule is there.
    (realm.kingdoms[a.id] as { rule?: unknown }).rule = { form: "council" };
    (realm.kingdoms[b.id] as { rule?: unknown }).rule = { form: "council" };
    expect(standingTies(realm, a.id, b.id, 10).parts).toContainEqual({ words: "both ruled by councils", n: 10 });
    const t = standingTies(realm, a.id, b.id, 10);
    expect(t.sum).toBe(t.parts.reduce((s, p) => s + p.n, 0));
  });

  it("other peoples are weighed by their stances", () => {
    const realm = generateRealm(1, 1);
    const [a, b] = pair(realm);
    a.species = "dwarf";
    b.species = "goblin";
    const p = standingTies(realm, a.id, b.id, 10).parts.find((x) => x.words.includes("peoples"));
    expect(p).toBeTruthy();
    expect(Math.abs(p!.n)).toBeLessThanOrEqual(20);
  });

  it("opinion drifts toward the ties' sum, not toward nothing", () => {
    const realm = generateRealm(1, 1);
    const [a, b] = pair(realm);
    realm.society = {};
    setLaw(realm, a.id, "state_faith", "f_one");
    setLaw(realm, b.id, "state_faith", "f_one");
    tiesSeason(realm, 10);
    const rest = restingOpinion(realm, a.id, b.id, 10);
    expect(rest).toBeGreaterThanOrEqual(15);
    a.opinion[b.id] = 0;
    for (let d = 11; d < 400; d++) warsDay(realm, d, seededRng(d));
    expect(a.opinion[b.id]).toBeGreaterThan(5);
  });

  it("the admin section lists every pair", () => {
    const realm = generateRealm(1, 1);
    const ctx = { world: () => ({ realm, day: 10 }), store: null } as unknown as AdminContext;
    const ks = Object.values(realm.kingdoms).filter((k) => !k.fallen);
    const s = tiesCardSections(ctx)[0]!;
    const rows = ("rows" in s ? s.rows : []) as unknown as string[][];
    expect(rows.length).toBe((ks.length * (ks.length - 1)) / 2);
    for (const r of rows) expect(r[1]).toMatch(/ties/);
  });
});
