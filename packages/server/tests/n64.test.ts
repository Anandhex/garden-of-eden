import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { seededRng } from "../src/game/dice.js";
import { candidates, foundKingdom, HELD_OUT, NEEDS, newKingdomsDay } from "../src/game/kingdoms/day.js";
import { kingdomsOf, noteBirth, standing, type Birth } from "../src/game/kingdoms/model.js";
import { advanceRealm } from "../src/game/realm/day.js";
import { endWar, warOf } from "../src/game/realm/diplomacy.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { breakAway } from "../src/game/realm/politics.js";
import { policyOf } from "../src/game/realm/policy.js";
import type { Kingdom, Realm, Settlement } from "../src/game/realm/types.js";
import { checkSocietyBounds } from "../src/game/society/bounds.js";
import { longOnly } from "./long.js";

/**
 * N64: new kingdoms. A place that broke away after a revolt holds out, becomes a kingdom with a crown and laws from its birth, is
 * recognised by a neighbour and attacked by its old liege, can fall or merge back, and never pushes the count past the cap.
 */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

beforeEach(() => {
  config.realm = true;
  config.realmSeed = undefined;
  config.society.newKingdoms = true;
  config.maxKingdoms = 12;
});

const year = () => config.daysPerYear;

/** A town of a kingdom (with these laws) breaks away on day 10 by `how`, its liege's war on it ends, and it grows strong enough. */
function heldOut(realm: Realm, want: (k: Kingdom) => boolean, how: Birth): { s: Settlement; old: Kingdom; day: number } {
  const old = Object.values(realm.kingdoms).filter(want).sort((a, b) => a.id.localeCompare(b.id))[0]!;
  const s = Object.values(realm.settlements).filter((x) => x.kingdom === old.id && x.kind === "town" && !x.way).sort((a, b) => a.id.localeCompare(b.id))[0]!;
  breakAway(realm, s, 10, seededRng(1));
  noteBirth(realm, s.id, how);
  const w = warOf(realm, `s:${s.id}`);
  if (w) endWar(realm, w.war, 20, "defenders", "the town held");
  s.population = Math.max(s.population, NEEDS.population + 50);
  s.treasury = Math.max(s.treasury, NEEDS.treasury * 3);
  s.buildings.walls = Math.max(1, s.buildings.walls ?? 0);
  realm.figures[s.leader!]!.renown = Math.max(realm.figures[s.leader!]!.renown, NEEDS.renown + 10);
  // The first day of the weekly check after it has held out.
  let day = 10 + HELD_OUT();
  while (day % 7 !== 0) day++;
  return { s, old, day };
}

describe("N64 step 1: the trigger and the cap", () => {
  it("a free place that has held out meets the rules; at the cap it stays a free city, and below it becomes a kingdom", () => {
    const realm = generateRealm(1, 1);
    const { s, day } = heldOut(realm, () => true, "breakaway");
    // Not before it has held out.
    expect(candidates(realm, 10 + HELD_OUT() - 1).map((x) => x.id)).not.toContain(s.id);
    expect(candidates(realm, day).map((x) => x.id)).toContain(s.id);
    const before = standing(realm);
    config.maxKingdoms = before;
    newKingdomsDay(realm, day);
    expect(s.kingdom).toBeNull();
    expect(kingdomsOf(realm).waiting[s.id]).toBe(day);
    expect(realm.news.some((n) => n.at === s.id && /free city/.test(n.text))).toBe(true);
    config.maxKingdoms = before + 1;
    newKingdomsDay(realm, day + 7);
    expect(s.kingdom).not.toBeNull();
    expect(standing(realm)).toBe(before + 1);
  });
});

describe("N64 steps 2–3: founding, laws and culture", () => {
  it("a town that rose against a serf-keeping crown becomes a kingdom with a crown, a ruler and no serfs", () => {
    const realm = generateRealm(1, 1);
    const { s, old, day } = heldOut(realm, (k) => k.laws.serfdom, "revolt");
    const lead = realm.figures[s.leader!]!;
    const k = foundKingdom(realm, s, day);
    expect(k.capital).toBe(s.id);
    expect(k.ruler).toBe(lead.id);
    expect(lead.role).toBe("ruler");
    expect(realm.factions[k.crown]?.kind).toBe("crown");
    expect(realm.factions[k.crown]!.members).toContain(lead.id);
    expect(lead.faction).toBe(k.crown);
    expect(s.kingdom).toBe(k.id);
    expect(k.founded).toEqual({ day, from: old.id, how: "revolt" });
    expect(k.laws.serfdom).toBe(false);
    expect(k.opinion[old.id]).toBeLessThan(0);
    expect(old.opinion[k.id]).toBeLessThanOrEqual(-80);
    expect(old.opinion[`free:${s.id}`]).toBeUndefined();
    expect(k.culture).toBe(`c:${k.id}`); // its own culture now (kingdoms/culture.ts)
    // Its laws are written down: kept from the old crown where they fit.
    expect(Object.keys(k.policy ?? {}).length).toBeGreaterThan(10);
    expect(policyOf(realm, k.id, "inheritance", day)).toBe(policyOf(realm, old.id, "inheritance", day));
    expect(realm.news.some((n) => n.at === s.id && n.text.includes(`first ruler of ${k.name}`))).toBe(true);
  });

  it("a kingdom of slaves who freed themselves keeps no slaves and shelters runaways from its old crown; a lord's breakaway keeps the old laws", () => {
    const realm = generateRealm(1, 1);
    const { s, old, day } = heldOut(realm, (k) => k.laws.slavery, "liberation");
    const k = foundKingdom(realm, s, day);
    expect(old.laws.slavery).toBe(true);
    expect(k.laws.slavery).toBe(false);
    expect(policyOf(realm, k.id, `runaways:${old.id}`, day)).toBe("shelter");
    const realm2 = generateRealm(1, 1);
    const b = heldOut(realm2, (x) => x.laws.slavery, "breakaway");
    expect(foundKingdom(realm2, b.s, b.day).laws).toEqual(b.old.laws);
  });
});

describe("N64 step 4: recognition", () => {
  it("is recognised by a neighbour who dislikes its old liege, and attacked by its old liege", () => {
    const realm = generateRealm(1, 1);
    const { s, old, day } = heldOut(realm, () => true, "revolt");
    for (const w of realm.wars) if (w.end === undefined) endWar(realm, w, day - 1, "none", "test");
    old.weariness = 0;
    const other = Object.values(realm.kingdoms).find((x) => x.id !== old.id && !x.fallen && !x.founded)!;
    other.opinion[old.id] = -50;
    const k = foundKingdom(realm, s, day);
    for (let d = day + 1; d <= day + 30; d++) newKingdomsDay(realm, d);
    const nk = kingdomsOf(realm).born.find((x) => x.id === k.id)!;
    expect(nk.answers.find((a) => a.k === other.id)?.did).toBe("recognised");
    expect(realm.treaties.some((t) => t.kind === "non_aggression" && [t.a, t.b].includes(`k:${other.id}`) && [t.a, t.b].includes(`k:${k.id}`))).toBe(true);
    expect(nk.answers.find((a) => a.k === old.id)?.did).toBe("attacked");
    const w = warOf(realm, `k:${k.id}`)!;
    expect(w.war.attackers).toContain(`k:${old.id}`);
  });
});

describe("N64 step 5: endings", () => {
  it("a new kingdom whose places are all taken has fallen; one at long peace and on warm terms merges back", () => {
    const realm = generateRealm(1, 1);
    const { s, old, day } = heldOut(realm, () => true, "breakaway");
    const k = foundKingdom(realm, s, day);
    const before = standing(realm);
    s.kingdom = old.id;
    for (const x of Object.values(realm.settlements)) if (x.kingdom === k.id) x.kingdom = old.id;
    newKingdomsDay(realm, day + 1);
    expect(k.fallen).toBe(true);
    expect(standing(realm)).toBe(before - 1);
    expect(kingdomsOf(realm).born.find((x) => x.id === k.id)?.ended?.how).toBe("conquered");

    const realm2 = generateRealm(1, 1);
    const b = heldOut(realm2, () => true, "breakaway");
    const k2 = foundKingdom(realm2, b.s, b.day);
    for (const a of kingdomsOf(realm2).born[0]!.answers) a.did = "ignored";
    for (const w of realm2.wars) if (w.end === undefined) endWar(realm2, w, b.day, "none", "test");
    k2.opinion[b.old.id] = 70;
    b.old.opinion[k2.id] = 70;
    let d = b.day + 2 * year();
    while (d % 7 !== 0) d++;
    newKingdomsDay(realm2, d);
    expect(k2.fallen).toBe(true);
    expect(b.s.kingdom).toBe(b.old.id);
    expect(b.s.liege).toBe(b.old.capital);
    expect(realm2.figures[b.s.leader!]!.role).toBe("lord");
  });
});

describe("N64 step 7: years", () => {
  longOnly(it)("over years the count of kingdoms never passes the cap, and the bounds hold", () => {
    const realm = generateRealm(2, 1);
    // Other peoples' kingdoms are written down on the first day.
    advanceRealm(realm, 2);
    config.maxKingdoms = standing(realm) + 1;
    // Two places break away and hold out (any war on them they win), so the cap is tested.
    const free: Settlement[] = [];
    for (const k of Object.values(realm.kingdoms).slice(0, 2)) {
      const s = Object.values(realm.settlements).filter((x) => x.kingdom === k.id && x.kind === "town").sort((a, b) => a.id.localeCompare(b.id))[0]!;
      free.push(s);
      breakAway(realm, s, 2, seededRng(2));
      const w = warOf(realm, `s:${s.id}`);
      if (w) endWar(realm, w.war, 2, "defenders", "held");
      s.population = NEEDS.population + 100;
      s.treasury = NEEDS.treasury * 4;
      s.buildings.walls = 2;
      realm.figures[s.leader!]!.renown = 60;
    }
    let most = 0;
    for (let y = 1; y <= 3; y++) {
      for (let d = Math.max(3, (y - 1) * year() + 1); d <= y * year(); d += 6) {
        advanceRealm(realm, d);
        for (const s of free) {
          const w = s.kingdom === null ? warOf(realm, `s:${s.id}`) : null;
          if (w) endWar(realm, w.war, d, w.side === "defenders" ? "defenders" : "attackers", "they held out");
        }
        most = Math.max(most, standing(realm));
      }
    }
    expect(most).toBeLessThanOrEqual(config.maxKingdoms);
    expect(kingdomsOf(realm).born.length).toBeGreaterThanOrEqual(1);
    const bounds = checkSocietyBounds(realm, new WorldStore(":memory:")).filter((b) => b.phase === "N64");
    expect(bounds.length).toBeGreaterThan(0);
    for (const b of bounds) expect(b.ok, `${b.name}: ${b.detail}`).toBe(true);
  });
});
