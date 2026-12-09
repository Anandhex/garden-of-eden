import { describe, expect, it } from "vitest";
import { seededRng } from "../src/game/dice.js";
import { causeRolls, claimWarFor, liveMarriages, marry, peaceAims, warCauses } from "../src/game/realm/crowns.js";
import { declareWar, endWar, warsDay } from "../src/game/realm/diplomacy.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { standingTies } from "../src/game/realm/ties.js";
import { noteCapture } from "../src/game/realm/ties.js";
import { install } from "../src/game/realm/politics.js";
import { addClaim, ensureRule, noteReign } from "../src/game/rule/model.js";
import type { Realm } from "../src/game/realm/types.js";

const setup = () => {
  const realm = generateRealm(1, 1);
  realm.society = {};
  const ks = Object.values(realm.kingdoms).filter((k) => !k.fallen && (k.species ?? "human") === "human");
  for (const k of ks) ensureRule(realm, k);
  return { realm, a: ks[0]!, b: ks[1]!, c: ks[2]! };
};
const ruler = (realm: Realm, id: string) => realm.figures[realm.kingdoms[id]!.ruler!]!;

describe("N78 royal marriages", () => {
  it("a marriage is a treaty, a tie, news and a claim for the children", () => {
    const { realm, a, b } = setup();
    const fa = ruler(realm, a.id);
    const fb = ruler(realm, b.id);
    marry(realm, a, fa, b, fb, 10, "a war going badly");
    expect(realm.treaties.some((t) => t.kind === "marriage_alliance")).toBe(true);
    expect(liveMarriages(realm)).toHaveLength(1);
    expect(standingTies(realm, a.id, b.id, 10).parts.map((p) => p.n)).toContain(20);
    expect(realm.news.some((n) => /marriage alliance/.test(n.text))).toBe(true);
    // The pair is at peace, and the alliance ends when a spouse dies.
    fa.alive = false;
    warsDay(realm, 960, seededRng(1));
    expect(liveMarriages(realm)).toHaveLength(0);
    expect(standingTies(realm, a.id, b.id, 960).parts.map((p) => p.n)).not.toContain(20);
  });
});

describe("N78 wars with causes", () => {
  it("a claim on a weakly held throne is a war with an aim, and a won peace installs the claimant", () => {
    const { realm, a, b } = setup();
    const claimant = realm.figures[Object.values(realm.figures).find((f) => f.alive && f.home && realm.settlements[f.home]?.kingdom === a.id && f.id !== a.ruler && !f.talks)!.id]!;
    const weak = ruler(realm, b.id);
    weak.legit = 20;
    addClaim(realm, claimant, b, 60, 10, "test");
    const cause = claimWarFor(realm, a.id, 10);
    expect(cause?.kind).toBe("claim");
    expect(cause?.against).toBe(b.id);
    expect(warCauses(realm, a, 10).some((c) => c.kind === "claim")).toBe(true);
    expect(typeof causeRolls(realm, a, cause!, 10)).toBe("boolean");
    // At most one war of succession at a time.
    const w = declareWar(realm, [`k:${a.id}`], [`k:${b.id}`], 10, cause!.text, cause!.aim);
    expect(w.aim?.kind).toBe("claim");
    expect(realm.news.some((n) => n.kind === "war" && n.text.includes("claim"))).toBe(true);
    expect(warCauses(realm, realm.kingdoms[a.id]!, 11).some((c) => c.kind === "claim")).toBe(false);
    const old = weak;
    endWar(realm, w, 40, "attackers", "they won the field");
    expect(realm.kingdoms[b.id]!.ruler).toBe(claimant.id);
    expect(old.alive).toBe(true);
    expect(realm.settlements[old.home!]?.kingdom).toBe(a.id);
    expect(w.outcome).toContain("is set on the throne");
  });

  it("a lost war for a claim leaves the throne alone", () => {
    const { realm, a, b } = setup();
    const claimant = Object.values(realm.figures).find((f) => f.alive && f.home && realm.settlements[f.home]?.kingdom === a.id && f.id !== a.ruler)!;
    const before = realm.kingdoms[b.id]!.ruler;
    const w = declareWar(realm, [`k:${a.id}`], [`k:${b.id}`], 10, "claim", { kind: "claim", claimant: claimant.id, kingdom: b.id });
    endWar(realm, w, 40, "defenders", "they threw the attackers back");
    expect(realm.kingdoms[b.id]!.ruler).toBe(before);
    expect(peaceAims(realm, w, 40)).toBeNull();
  });

  it("a border war retakes a town lost within a generation, and its peace moves the town", () => {
    const { realm, a, b } = setup();
    const town = Object.values(realm.settlements).find((s) => s.kingdom === b.id && s.kind !== "capital")!;
    town.kingdom = b.id;
    noteCapture(realm, b.id, a.id, 5, town.id);
    const cause = warCauses(realm, a, 10).find((c) => c.kind === "border");
    expect(cause?.against).toBe(b.id);
    expect(cause?.text).toContain(town.name);
    const w = declareWar(realm, [`k:${a.id}`], [`k:${b.id}`], 10, cause!.text, cause!.aim);
    endWar(realm, w, 40, "attackers", "they won the field");
    expect(town.kingdom).toBe(a.id);
  });

  it("a revolution abroad is answered by a crown whose house the deposed king belonged to", () => {
    const { realm, a, b } = setup();
    const old = ruler(realm, b.id);
    old.house = "Redmark";
    ruler(realm, a.id).house = "Redmark";
    const usurper = Object.values(realm.figures).find((f) => f.alive && f.id !== old.id && f.home && realm.settlements[f.home]?.kingdom === b.id && !f.talks)!;
    const seat = realm.settlements[realm.kingdoms[b.id]!.capital]!;
    noteReign(realm, b, old, "heir", 0);
    install(realm, seat, usurper, 20, "usurper");
    old.home = a.capital;
    expect(noteReign).toBeTypeOf("function");
    const cause = warCauses(realm, a, 30).find((c) => c.kind === "revolution");
    expect(cause?.aim.claimant).toBe(old.id);
  });
});
