/**
 * Every place whose people are real keeps its fields as plots (N26G), waystation inns included (2026-12-10: they were left out,
 * so the admin page's Fields card read "not built" for most of the places on the roads). Where a place still has no plots, the
 * admin page says the true reason in plain words.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { fieldsMissingWhy } from "../src/game/farm/fields.js";
import { advanceWorld } from "../src/game/people/world.js";
import { syncBeasts } from "../src/game/realm/beasts.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { materialisePeople } from "../src/store/materialise.js";
import { longOnly } from "./long.js";

vi.setConfig({ testTimeout: 900_000 });
beforeEach(() => {
  config.director = false;
  config.planning = false;
  config.fields = true;
});

function world(seed: number) {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  syncBeasts(realm, store.beasts, 1);
  return { realm, store };
}

describe("every place keeps its fields", () => {
  it("after its first days every place with real people has plots, waystations too; the admin reason is then empty", () => {
    const { realm, store } = world(1);
    for (let d = 2; d <= 4; d++) advanceWorld(realm, store, d, {});
    const peopled = Object.values(realm.settlements).filter((s) => !s.abandoned && store.people.count(s.id) > 0);
    const ways = peopled.filter((s) => s.way);
    expect(ways.length).toBeGreaterThan(10);
    for (const s of peopled) {
      expect(s.fields?.kept, s.id).toBe(true);
      expect(fieldsMissingWhy(s, store, new Set())).toBeNull();
      expect(store.farm.plotsOf(s.id).size, s.id).toBeGreaterThanOrEqual(4);
    }
  });

  it("a place's head of people counts those who moved in today, before they are written (settlers founding a hamlet)", () => {
    const { realm, store } = world(3);
    const from = Object.values(realm.settlements).find((x) => !x.abandoned && store.people.count(x.id) > 3)!;
    const before = store.people.count(from.id);
    const movers = (store.people.loadSite(from.id, "full") as Array<{ id: string }>).slice(0, 3);
    for (const r of movers) store.people.update(r.id, { site: "new_hamlet" });
    expect(store.people.count("new_hamlet")).toBe(3);
    expect(store.people.count(from.id)).toBe(before - 3);
    store.people.update(movers[0]!.id, { site: from.id });
    expect(store.people.count("new_hamlet")).toBe(2);
    expect(store.people.count(from.id)).toBe(before - 2);
    store.people.flush(1);
    expect(store.people.count("new_hamlet")).toBe(2);
    expect(store.people.count(from.id)).toBe(before - 2);
  });

  it("the admin reason names the real cause: FIELDS off, a head count only, a lazy place not yet worked out, or not a day lived yet", () => {
    const { realm, store } = world(2);
    const s = Object.values(realm.settlements).find((x) => !x.abandoned && x.population > 0 && store.people.count(x.id) > 0)!;
    expect(fieldsMissingWhy(s, store, new Set())).toMatch(/hasn't lived a day/);
    expect(fieldsMissingWhy(s, store, new Set([s.id]))).toMatch(/PEOPLE_LAZY/);
    expect(fieldsMissingWhy(s, null)).toMatch(/no database/);
    const counted = { ...s, id: "nobody-real-here" };
    expect(fieldsMissingWhy(counted, store, new Set())).toMatch(/head count/);
    config.fields = false;
    try {
      expect(fieldsMissingWhy({ ...s, fields: { plots: 4, kept: true, since: 1 } }, store)).toMatch(/FIELDS=off/);
    } finally {
      config.fields = true;
    }
    expect(fieldsMissingWhy({ ...s, abandoned: true }, store)).toMatch(/Nobody lives here/);
  });

  longOnly(it)("waystations feed themselves from their plots: over two years they stay fed (the same share stands as on the old formula)", () => {
    const { realm, store } = world(1);
    const ways = Object.values(realm.settlements).filter((s) => s.way && !s.abandoned).map((s) => s.id);
    const years = 2;
    let hungryDays = 0;
    let wayDays = 0;
    for (let d = 2; d <= years * config.daysPerYear; d++) {
      advanceWorld(realm, store, d, {});
      for (const id of ways) {
        const s = realm.settlements[id]!;
        if (s.abandoned) continue;
        wayDays++;
        if (s.food < 20) hungryDays++;
      }
    }
    const alive = ways.map((id) => realm.settlements[id]!).filter((s) => !s.abandoned);
    // Measured 2026-12-10, seed 1 over three years: half the waystations still stand (as many as on the old formula: inns on quiet roads
    // close), none was ever below 20 food, the median 73 (old formula: 73), the lowest 42 (old: 31).
    expect(alive.length / ways.length).toBeGreaterThanOrEqual(0.35);
    expect(hungryDays / wayDays).toBeLessThan(0.05);
    const food = alive.map((s) => s.food).sort((a, b) => a - b);
    expect(food[food.length >> 1]!).toBeGreaterThan(50);
    for (const s of alive) expect(s.fields?.kept, s.id).toBe(true);
  });
});
