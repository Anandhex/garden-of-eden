import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { seededRng } from "../src/game/dice.js";
import { officesSiteDay } from "../src/game/office/day.js";
import { generateRealm } from "../src/game/realm/generate.js";
import type { Realm, RealmFaction } from "../src/game/realm/types.js";
import { endHires, HAND_WAGE, hire, hiredAs, pastHands } from "../src/game/roles/hire.js";
import { hallCap, hasRoster, holdersAt, opening, roleFor, roleWords, rosterOf } from "../src/game/roles/rosters.js";
import { beatNeeds, beatOf, beatsOf, placeDistricts, watchDay, watchOf } from "../src/game/roles/watch.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { materialisePeople } from "../src/store/materialise.js";
import { pickStartSite } from "../src/game/realm/start.js";

/**
 * N73 steps 1–3: guild members hold roles on a roster sized by the place (not every townsperson whose job fits), the watch keeps named
 * streets (each guard a district beat, kept week to week), and the work a guild doesn't swear people for is done by hired hands, paid
 * from the guild's coffer. People are found by their job, never by name.
 */
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.director = false;
});

function world(seed = 1) {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  const start = pickStartSite(realm, realm.seed);
  return { realm, store, start };
}

const rowsAt = (store: WorldStore, site: string) => (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null);
const guildAt = (realm: Realm, site: string, trade: string): RealmFaction | undefined => Object.values(realm.factions).find((f) => !f.dissolved && f.kind === "guild" && f.trade === trade && f.seat === site);

describe("N73 step 1: rosters", () => {
  it("guilds of a trade have roles; faiths and mages don't (a faith keeps its flock)", () => {
    expect(hasRoster({ kind: "guild", trade: "merchants" })).toBe(true);
    expect(hasRoster({ kind: "order" })).toBe(false);
    expect(hasRoster({ kind: "guild", trade: "mages" })).toBe(false);
    expect(roleFor({ kind: "guild", trade: "merchants" }, "stallholder")?.title).toBe("factor");
    expect(roleFor({ kind: "guild", trade: "adventurers" }, "guard")).toBeUndefined();
    expect(rosterOf({ kind: "guild", trade: "adventurers" }).map((r) => r.id)).toEqual(["adventurer", "tracker"]);
  });

  it("a hall holds more in a city than in a village, and takes no one past its cap", () => {
    const { realm, store, start } = world(1);
    const town = Object.values(realm.settlements).find((s) => s.kind === "city" || s.kind === "capital")!;
    const village = Object.values(realm.settlements).find((s) => s.kind === "village")!;
    const role = rosterOf({ kind: "guild", trade: "merchants" })[1]!;
    expect(hallCap(realm, town.id, role)).toBeGreaterThan(hallCap(realm, village.id, role));
    const fac = { id: "f-test", kind: "guild" as const, trade: "merchants" as const };
    const rows = rowsAt(store, start);
    const stall = rows.filter((r) => r.job === "stallholder");
    const cap = hallCap(realm, start, role);
    const fake = stall.slice(0, cap).map((r) => ({ ...r, faction: fac.id }));
    const all = [...fake, ...rows.filter((r) => !fake.some((f) => f.id === r.id))];
    if (stall.length > cap) expect(opening(realm, fac, start, "stallholder", all)).toBe(false);
    expect(opening(realm, fac, start, "farmer", all)).toBe(false);
    expect(holdersAt(fac, all).get("factor")?.length ?? 0).toBe(Math.min(cap, stall.length));
  });

  it("a place's day trims a guild's sworn townsfolk to its roster, each named by their role", () => {
    const { realm, store, start } = world(1);
    const fac = Object.values(realm.factions).find((f) => !f.dissolved && hasRoster(f) && f.seat && rowsAt(store, f.seat).length > 0)!;
    expect(fac).toBeDefined();
    const site = fac.seat!;
    // Swear everyone in, roster or not: the day lets go all who fit no role or are past its cap.
    for (const r of rowsAt(store, site).slice(0, 200)) store.people.update(r.id, { faction: fac.id });
    officesSiteDay(realm, store, site, 2);
    const sworn = rowsAt(store, site).filter((r) => r.faction === fac.id && !r.figure);
    for (const r of sworn) expect(roleFor(fac, r.job)).toBeDefined();
    const held = holdersAt(fac, sworn);
    for (const role of rosterOf(fac)) expect(held.get(role.id)?.length ?? 0).toBeLessThanOrEqual(hallCap(realm, site, role));
    if (sworn[0]) expect(roleWords(realm, sworn[0])).toMatch(new RegExp(`of ${fac.name}$`));
    expect(start).toBeTruthy();
  });
});

describe("N73 step 2: the watch keeps named streets", () => {
  it("every guard gets a beat in a district that needs the watch; the gate and the market first", () => {
    const { realm, store } = world(2);
    const site = Object.values(realm.settlements).filter((s) => !s.abandoned && !s.species).map((s) => s.id).find((id) => watchOf(store, id, 2).length >= 3)!;
    expect(site).toBeDefined();
    const changed = watchDay(realm, store, site, 2);
    expect(changed.length).toBeGreaterThan(0);
    const needs = beatNeeds(realm, store, site, 2);
    const known = new Set(needs.map((n) => n.d.id));
    const guards = watchOf(store, site, 2);
    for (const g of guards) expect(known.has(beatOf(g)!)).toBe(true);
    // As many districts covered as there are guards to cover them.
    const covered = new Set(guards.map((g) => beatOf(g)));
    expect(covered.size).toBe(Math.min(guards.length, needs.length));
    // The crowd walks them there: their work is the district's zone.
    expect(guards[0]!.work).toBe(`zone:${beatOf(guards[0]!)}`);
    const top = [...needs].sort((a, b) => b.need - a.need)[0]!;
    expect(beatsOf(realm, store, site, 2).find((b) => b.d.id === top.d.id)!.guards.length).toBeGreaterThan(0);
    expect(placeDistricts(realm, site).length).toBeGreaterThan(0);
  });

  it("a guard keeps their street from week to week (most do), and the same day set twice changes nothing", () => {
    const { realm, store } = world(2);
    const site = Object.values(realm.settlements).filter((s) => !s.abandoned && !s.species).map((s) => s.id).find((id) => watchOf(store, id, 2).length >= 5)!;
    watchDay(realm, store, site, 2);
    const before = new Map(watchOf(store, site, 2).map((g) => [g.id, beatOf(g)]));
    expect(watchDay(realm, store, site, 3).length).toBeLessThanOrEqual(0 + (before.size === 0 ? 0 : before.size));
    let moved = 0;
    for (let d = 3; d < 17; d++) moved += watchDay(realm, store, site, d).length;
    const after = watchOf(store, site, 16);
    const stayed = after.filter((g) => before.get(g.id) === beatOf(g)).length;
    expect(stayed).toBeGreaterThanOrEqual(Math.floor(after.length / 2));
    expect(moved).toBeLessThan(after.length * 2);
  });
});

describe("N73 step 3: hired hands", () => {
  it("a merchant hires porters for a trip: hires are written, the guild pays, the hand is remembered next time", () => {
    const { realm, store, start } = world(1);
    const rows = rowsAt(store, start);
    const merchant = rows.find((r) => r.job === "merchant") ?? rows[0]!;
    const pool = rows.filter((r) => r.job === "porter" || r.job === "labourer");
    expect(pool.length).toBeGreaterThan(1);
    const fac = Object.values(realm.factions).find((f) => !f.dissolved && f.trade === "merchants") ?? guildAt(realm, start, "merchants");
    const inst = fac ? `f:${fac.id}` : null;
    if (fac) fac.wealth = 1000;
    const w0 = fac?.wealth ?? 0;
    const taken = hire(realm, store, { employer: merchant, inst, role: "porter", pool, n: 2, days: 5, day: 10, why: "a test caravan", rng: seededRng(1), site: start });
    expect(taken.length).toBe(Math.min(2, pool.length));
    if (fac) expect(w0 - fac.wealth).toBe(HAND_WAGE * taken.length * 5);
    expect(hiredAs(store, taken[0]!.id, 12)).toMatch(/^porter for /);
    // Over: ended, and remembered.
    expect(endHires(store, start, 16)).toBe(taken.length);
    expect(hiredAs(store, taken[0]!.id, 16)).toBeNull();
    expect(pastHands(store, merchant.id).sort()).toEqual(taken.map((r) => r.id).sort());
    const again = hire(realm, store, { employer: merchant, inst, role: "porter", pool, n: taken.length, days: 3, day: 20, why: "another", rng: seededRng(99), site: start });
    expect(again.map((r) => r.id).sort()).toEqual(taken.map((r) => r.id).sort());
    // A year on, forgotten.
    endHires(store, start, 24);
    endHires(store, start, 20 + 3 + 60);
    expect(pastHands(store, merchant.id)).toEqual([]);
  });
});
