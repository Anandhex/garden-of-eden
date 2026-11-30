import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { collapse, disastersDay, fire, fireChance, rescueMiners } from "../src/game/disaster/day.js";
import { fightersOf, spreadFire } from "../src/game/disaster/fire.js";
import { disastersOf, mineShut } from "../src/game/disaster/model.js";
import { repairDays } from "../src/game/marks/rules.js";
import { advanceWorld } from "../src/game/people/world.js";
import { seasonYield } from "../src/game/realm/harvest.js";
import { generateRealm } from "../src/game/realm/generate.js";
import type { Realm, Settlement } from "../src/game/realm/types.js";
import { seasonDays, yearNo } from "../src/game/weather.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import type { PlayerState } from "../src/npc/types.js";

/**
 * N62: disasters. A fire in a crowded town spreads more than one in a hamlet, the burned houses show and are rebuilt, a drought hits
 * harvests, and a mine collapse traps named miners the player can try to save.
 */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.society.disasters = true;
});

const first = (realm: Realm, kind: string): Settlement => Object.values(realm.settlements).filter((s) => s.kind === kind && !s.way && !s.abandoned && !s.species).sort((a, b) => a.id.localeCompare(b.id))[0]!;

describe("N62 step 1: chances", () => {
  it("a dense town with a forge is likelier to burn than a hamlet on the same dry day", () => {
    const realm = generateRealm(1, 1);
    const town = first(realm, "town");
    const hamlet = first(realm, "hamlet");
    town.buildings.smithy = Math.max(1, town.buildings.smithy ?? 0);
    expect(fireChance(town, 10, 1.4)).toBeGreaterThan(fireChance(hamlet, 10, 1.4));
    // Drier is likelier.
    expect(fireChance(town, 10, 1.6)).toBeGreaterThan(fireChance(town, 10, 1));
  });
});

describe("N62 step 2: fire", () => {
  it("a fire in a crowded town spreads more than one in a hamlet", () => {
    const realm = generateRealm(1, 1);
    const town = first(realm, "city");
    const hamlet = first(realm, "hamlet");
    let inTown = 0;
    let inHamlet = 0;
    for (let d = 1; d <= 40; d++) {
      inTown += spreadFire(realm, town, d, { dry: 1.3, fighters: fightersOf(town) }).burned.length;
      inHamlet += spreadFire(realm, hamlet, d, { dry: 1.3, fighters: fightersOf(hamlet) }).burned.length;
    }
    expect(inTown).toBeGreaterThan(inHamlet);
  });
});

describe("N62 step 3: marks and rebuilding", () => {
  it("the burned buildings show on the map and are rebuilt", () => {
    const realm = generateRealm(1, 1);
    const store = new WorldStore(":memory:");
    const s = first(realm, "town");
    const st = disastersOf(realm);
    // A fire on a very dry day, until one takes hold.
    let d = fire(realm, st, s, 5, 2, { store });
    for (let day = 6; d.burned!.length === 0 && day < 40; day++) d = fire(realm, st, s, day, 2, { store });
    expect(d.burned!.length).toBeGreaterThan(0);
    const shown = store.marks.active(s.id, d.day).filter((m) => m.kind === "burned" && m.ref === `fire:${d.day}:${s.id}`);
    expect(shown.length).toBe(d.burned!.length);
    expect(realm.news.some((n) => n.at === s.id && n.text.startsWith(`Fire in ${s.name}`))).toBe(true);
    // Rebuilt by the day the marks end: a season or so, by how well the place does.
    const by = d.day + repairDays(s);
    expect(store.marks.active(s.id, by).filter((m) => m.ref === `fire:${d.day}:${s.id}`)).toEqual([]);
  });
});

describe("N62 step 4: drought", () => {
  it("a drought year's harvest comes in thinner", () => {
    const realm = generateRealm(1, 1);
    const s = first(realm, "village");
    const autumn = seasonDays() * 2 + 2;
    const normal = seasonYield(realm, s, autumn, false).now;
    disastersOf(realm).droughts[s.id] = yearNo(autumn);
    const dry = seasonYield(realm, s, autumn, false).now;
    expect(dry).toBeLessThan(normal);
    // A drought is judged from the season's rain, for every place, on the first day of autumn: in ten years, some.
    const realm2 = generateRealm(1, 1);
    for (let y = 0; y < 10; y++) disastersDay(realm2, y * config.daysPerYear + seasonDays() * 2 + 1);
    expect(disastersOf(realm2).list.filter((x) => x.kind === "drought").length).toBeGreaterThan(0);
  });
});

describe("N62 step 5: mine collapse and rescue", () => {
  it("traps named miners; the player can dig some out; the rest are lost if not reached in time; the mine is shut meanwhile", () => {
    const realm = generateRealm(1, 1);
    const store = new WorldStore(":memory:");
    materialisePeople(realm, store.people, 1);
    // A place with miners among its people.
    const s = Object.values(realm.settlements)
      .filter((x) => (x.buildings.mine ?? 0) > 0 && !x.abandoned && !x.way && (store.people.loadSite(x.id, "full") as PersonRow[]).filter((r) => r.job === "miner" && r.death === null).length >= 3)
      .sort((a, b) => a.id.localeCompare(b.id))[0]!;
    expect(s).toBeTruthy();
    const live = new Set([s.id]);
    advanceWorld(realm, store, 2, { live });
    const d = collapse(realm, disastersOf(realm), s, 3, { store, live });
    expect(d.trapped!.length).toBeGreaterThanOrEqual(3);
    for (const id of d.trapped!) expect(store.people.get(id)!.job).toBe("miner");
    expect(realm.news.some((n) => n.at === s.id && /fallen in/.test(n.text) && n.text.includes(store.people.get(d.trapped![0]!)!.name))).toBe(true);
    expect(mineShut(realm, s.id, 4)).toBe(true);
    // The player digs, with a strong back and good luck.
    const player = { name: "Wren", site: s.id, attributes: { strength: 16 }, hp: 20, maxHp: 20, renown: 0 } as unknown as PlayerState;
    const r = rescueMiners(realm, store, player, 4, () => 0.99);
    expect(r.ok).toBe(true);
    expect(r.saved.length).toBeGreaterThan(0);
    for (const id of r.saved) expect(d.rescued).toContain(id);
    // Days go by: the rest are dug out or lost; the lost are dead rows.
    for (let day = 4; day <= 12 && d.ended === undefined; day++) disastersDay(realm, day, { store, live });
    expect(d.ended).toBeDefined();
    for (const id of r.saved) expect(store.people.get(id)!.death).toBeNull();
    for (const id of d.lost!) expect(JSON.parse(store.people.get(id)!.death!).cause).toBe("accident");
    expect(d.rescued!.length + d.lost!.length).toBe(d.trapped!.length);
  });
});
