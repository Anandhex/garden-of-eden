import { beforeEach, describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { baseline } from "../src/game/mood/model.js";
import { conditionsOf } from "../src/game/people/conditions.js";
import type { LifeCtx } from "../src/game/people/step.js";
import { prosperityTarget, SQUALOR_PROSPERITY } from "../src/game/realm/economy.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { totalCoin, unaccounted, bookOf } from "../src/game/realm/ledger.js";
import type { Figure, Realm, Settlement } from "../src/game/realm/types.js";
import { careRealmDay, DONATE_EVERY, upkeepSiteDay } from "../src/game/upkeep/day.js";
import { careLine, careOf, CARE_START, FILTHY, squalorOf } from "../src/game/upkeep/model.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { materialisePeople } from "../src/store/materialise.js";

/**
 * N71: upkeep and neglect. A greedy head lets a town rot while a generous one keeps theirs; a rich resident pays to mend the streets;
 * a filthy place has robberies in its lanes and its people hold it against the head; dirt lowers prosperity, raises unease and is
 * carried to the people's day.
 */
beforeEach(() => {
  config.realm = true;
  config.society.upkeep = true;
  config.chatter = true;
});

const lived = (realm: Realm) => Object.values(realm.settlements).filter((s) => !s.abandoned && !s.way && !s.fallen).sort((a, b) => a.id.localeCompare(b.id));

/** Two towns with heads, side by side in the test. */
function twoTowns(realm: Realm): [Settlement, Settlement] {
  const towns = lived(realm).filter((s) => s.kind === "town" && s.leader && realm.figures[s.leader]?.alive);
  expect(towns.length).toBeGreaterThanOrEqual(2);
  return [towns[0]!, towns[1]!];
}

/** Hold everything the day reads still but the care, so only the head's will differs. */
function hold(s: Settlement): void {
  s.treasury = 50_000;
  s.prosperity = 50;
  delete s.lastRaided;
}

describe("N71: a place is kept by what its head and people put in", () => {
  it("a greedy head's town goes filthy within four years while a generous head's stays kept, and the fall is news with the why", () => {
    const realm = generateRealm(1, 1);
    const [greedy, generous] = twoTowns(realm);
    realm.figures[greedy.leader!]!.greed = 0.95;
    realm.figures[generous.leader!]!.greed = 0.05;
    // Nobody in the greedy head's town puts their own coin in either.
    for (const f of Object.values(realm.figures)) if (f.home === greedy.id) f.wealth = Math.min(f.wealth, 100);
    for (let d = 1; d <= config.daysPerYear * 4; d++) {
      hold(greedy);
      hold(generous);
      careRealmDay(realm, d);
    }
    expect(careOf(greedy)).toBeLessThan(FILTHY());
    expect(careOf(generous)).toBeGreaterThan(80);
    expect(greedy.careLow).toBeDefined();
    const news = realm.news.find((n) => n.kind === "neglect" && n.at === greedy.id);
    expect(news, "the fall into filth is news").toBeDefined();
    expect(news!.text).toContain(greedy.name);
    expect(news!.why).toContain(realm.figures[greedy.leader!]!.name);
    expect(careLine(greedy)).toContain("filthy");
    expect(careLine(generous)).toBeNull();
  });

  it("the head's spending and a donor's gift go through the ledger: the realm's coin is accounted for", () => {
    const realm = generateRealm(1, 1);
    const start = totalCoin(realm);
    const book = { ...bookOf(realm) };
    for (let d = 1; d <= config.daysPerYear; d++) careRealmDay(realm, d);
    expect(unaccounted(realm, start, book)).toBe(0);
  });

  it("a generous, well-off resident pays to mend the streets of a place going down: coin, a deed, renown and news", () => {
    const realm = generateRealm(1, 1);
    const [town] = twoTowns(realm);
    town.care = 40;
    town.treasury = 0;
    const donor: Figure = Object.values(realm.figures).find((f) => f.alive && f.home === town.id && f.id !== town.leader && f.role !== "beast")!;
    expect(donor).toBeDefined();
    // Only this one is rich and generous enough.
    for (const f of Object.values(realm.figures)) if (f.home === town.id && f.id !== donor.id) f.wealth = Math.min(f.wealth, 100);
    donor.wealth = 2000;
    donor.greed = 0.1;
    const renown = donor.renown;
    const day = DONATE_EVERY() + 5;
    careRealmDay(realm, day);
    expect(donor.wealth).toBeLessThan(2000);
    expect(donor.deeds.at(-1)).toContain(`streets of ${town.name}`);
    expect(donor.renown).toBeGreaterThan(renown);
    expect(realm.news.some((n) => n.at === town.id && n.text.includes(donor.name) && n.text.includes("mend the streets"))).toBe(true);
    // The gift bought more than a day of the people's own care could.
    expect(careOf(town)).toBeGreaterThan(41);
  });

  it("dirt lowers prosperity's target, raises unease and is carried to the people's day", () => {
    const realm = generateRealm(1, 1);
    const [town] = twoTowns(realm);
    const day = 10;
    const kept = prosperityTarget(realm, town, day);
    const calm = baseline(town).unease;
    expect(conditionsOf(realm, town, day).squalor).toBeUndefined();
    town.care = 0;
    expect(squalorOf(town)).toBe(1);
    expect(kept - prosperityTarget(realm, town, day)).toBeCloseTo(Math.min(kept, SQUALOR_PROSPERITY()), 5);
    expect(baseline(town).unease).toBe(calm + 20);
    expect(conditionsOf(realm, town, day).squalor).toBe(1);
  });

  it("a filthy place has robberies in its lanes, and its people hold the neglect against its head", () => {
    const realm = generateRealm(1, 1);
    const store = new WorldStore(":memory:");
    materialisePeople(realm, store.people, 1);
    const ctx: LifeCtx = { realm, store };
    const place = lived(realm).find((s) => (s.kind === "town" || s.kind === "village") && s.leader && realm.figures[s.leader]?.alive && store.people.count(s.id) > 100)!;
    expect(place).toBeDefined();
    place.care = 2;
    let robbed = 0;
    let caught = 0;
    let aggrieved = 0;
    for (let d = 1; d <= config.daysPerYear; d++) {
      const o = upkeepSiteDay(ctx, place.id, d);
      robbed += o.robbed;
      caught += o.caught;
      aggrieved += o.aggrieved;
    }
    expect(robbed + caught).toBeGreaterThan(0);
    expect(aggrieved).toBeGreaterThan(0);
    const against = store.social.openAgainst(place.leader!).filter((g) => g.cause_ref.startsWith(`neglect:${place.id}:`));
    expect(against.length).toBeGreaterThan(0);
    const thefts = store.dumpTable("events").filter((e) => e.site === place.id && String(e.why ?? "").includes("gone to ruin"));
    expect(thefts.length).toBe(robbed + caught);
    // The robbers are the place's own poor; nobody is made up.
    const ids = new Set((store.people.loadSite(place.id, "full") as PersonRow[]).map((r) => r.id));
    for (const e of thefts) expect(ids.has(String(e.actor))).toBe(true);
    // A kept place has none of it.
    const kept = lived(realm).find((s) => s.id !== place.id && store.people.count(s.id) > 100)!;
    kept.care = CARE_START();
    for (let d = 1; d <= 12; d++) expect(upkeepSiteDay(ctx, kept.id, d)).toEqual({ robbed: 0, caught: 0, aggrieved: 0 });
  }, 120_000);

  it("the same seed keeps the same streets, and UPKEEP=off leaves them be", () => {
    const run = () => {
      const realm = generateRealm(3, 1);
      for (let d = 1; d <= config.daysPerYear; d++) careRealmDay(realm, d);
      return lived(realm).map((s) => `${s.id}:${s.care}`).join(",");
    };
    expect(run()).toBe(run());
    config.society.upkeep = false;
    const realm = generateRealm(3, 1);
    for (let d = 1; d <= 20; d++) careRealmDay(realm, d);
    expect(lived(realm).every((s) => s.care === undefined)).toBe(true);
  });
});
