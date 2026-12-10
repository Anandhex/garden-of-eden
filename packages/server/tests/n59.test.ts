import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { addGrievance } from "../src/game/chatter/grievance.js";
import { unitFor } from "../src/game/dice.js";
import { festivalOn } from "../src/game/events-calendar.js";
import type { LifeCtx } from "../src/game/people/step.js";
import { advanceWorld } from "../src/game/people/world.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { policyOf, setPolicy } from "../src/game/realm/policy.js";
import type { Realm } from "../src/game/realm/types.js";
import { escape, escapeChance, foundLiberation, raidDay, refugeFor, type LiberationData, type RunawayData } from "../src/game/unrest/runaways.js";
import { unrestState } from "../src/game/unrest/memory.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { materialisePeople } from "../src/store/materialise.js";

/**
 * N59: runaways and liberation. A mistreated slave escapes during a festival, is sheltered by a free kingdom whose relations with the
 * slave kingdom then fall, founds a liberation group that frees others in a raid, and the slave kingdom cracks down. A free kingdom
 * with a "return" policy hands a runaway back for coin and its commoners resent it.
 */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.society.unrest = true;
  config.society.runaways = true;
  config.society.armies = true;
});

/** The slave kingdom, the free kingdoms, and a slave village in it with a small watch. */
function setting(realm: Realm, store: WorldStore) {
  const slaver = Object.values(realm.kingdoms).find((k) => k.laws.slavery)!;
  const free = Object.values(realm.kingdoms).filter((k) => !k.laws.slavery);
  const village = Object.values(realm.settlements)
    .filter((s) => s.kingdom === slaver.id && s.kind === "village")
    .map((s) => ({ s, rows: store.people.loadSite(s.id, "full") as PersonRow[] }))
    .filter((x) => x.rows.filter((r) => r.cls === "slave" && r.job !== "child").length >= 3 && x.rows.filter((r) => r.job === "guard").length <= 3)
    .sort((a, b) => a.s.id.localeCompare(b.s.id))[0]!;
  return { slaver, free, village: village.s, rows: village.rows };
}

/** A cruel master: many wrongs against the slave, held open. */
function mistreat(store: WorldStore, slave: PersonRow, master: string, day: number): void {
  for (let i = 0; i < 6; i++) addGrievance(store, { who: slave.id, against: master, cause: `flogged:${i}`, weight: 0.5, day });
}

describe("N59: runaways and liberation", () => {
  it("a mistreated slave escapes at a festival, is sheltered, founds a liberation group that frees others, and the slave kingdom cracks down", () => {
    // The story is a runaway's, not a war's: a levy that marches the chosen slave off to an army (N55) is another test's (2026-12-10).
    config.society.armies = false;
    const realm = generateRealm(1, 1);
    const store = new WorldStore(":memory:");
    materialisePeople(realm, store.people, 1);
    const ctx: LifeCtx = { realm, store };
    const { slaver, free, village } = setting(realm, store);
    const fest = Array.from({ length: config.daysPerYear }, (_, i) => i + 1).find((d) => d > 4 && festivalOn(d))!;
    // Of all the kingdom's slaves, the one the dice favour on the festival (a fixed seed); their master turns cruel the day before.
    const slaves = Object.values(realm.settlements)
      .filter((s) => s.kingdom === slaver.id)
      .flatMap((s) => (store.people.loadSite(s.id, "full") as PersonRow[]).filter((r) => r.cls === "slave" && r.job !== "child" && r.master_id && r.death === null));
    const slave = slaves.sort((a, b) => unitFor(realm.seed, "escape", a.id, fest) - unitFor(realm.seed, "escape", b.id, fest))[0]!;
    const home = realm.settlements[slave.site]!;
    const refuge = refugeFor(realm, home, 1)!;
    expect(refuge).toBeTruthy();
    const live = new Set([home.id, village.id, refuge.id, slaver.capital]);
    const opinionBefore = realm.kingdoms[slaver.id]!.opinion[refuge.kingdom!] ?? 0;
    advanceWorld(realm, store, 2, { live });
    // Every free kingdom shelters runaways from the slave kingdom (set after the laws were first written down, on day 1).
    for (const k of free) setPolicy(realm, k.id, `runaways:${slaver.id}`, "shelter", 2, "a test", undefined, { quiet: true });
    advanceWorld(realm, store, fest - 1, { live });
    mistreat(store, store.people.get(slave.id)!, slave.master_id!, fest - 1);
    advanceWorld(realm, store, fest, { live });

    // Step 1: they ran on the festival.
    const run = store.records.list<RunawayData>("runaway", (r) => r.a === slave.id)[0]!;
    expect(run).toBeTruthy();
    expect(run.since).toBe(fest);
    expect(run.data.festival).toBe(true);
    expect(run.data.parts.some(([k]) => /festival/.test(k))).toBe(true);

    // Step 3: they reach the free kingdom and are sheltered (or caught on the road: then the same seed says so every time).
    for (let d = fest + 1; d <= fest + 12 && store.records.get<RunawayData>(run.id)!.status === "running"; d++) advanceWorld(realm, store, d, { live });
    const done = store.records.get<RunawayData>(run.id)!;
    expect(done.status).toBe("sheltered");
    const freed = store.people.get(slave.id)!;
    expect(freed.cls).toBe("commoner");
    expect(freed.site).toBe(refuge.id);
    expect(realm.kingdoms[slaver.id]!.opinion[refuge.kingdom!]).toBeLessThan(opinionBefore);

    // Step 4: they found a liberation group, which raids and frees others.
    let g = store.records.open<LiberationData>("liberation", (x) => x.data.against === slaver.id)[0];
    if (!g) g = foundLiberation(ctx, run.id, realm.day)!;
    expect(g.data.leader).toBe(slave.id);
    expect(realm.factions[g.data.faction]!.kind).toBe("rebels");
    let won = g.data.raids.find((r) => r.won);
    for (let d = realm.day + 1; !won && d < realm.day + 12; d++) {
      // The group strikes at the slave village nearest its camp among those whose people live here.
      const r = raidDay(ctx, store.records.get<LiberationData>(g.id)!, d, new Set([village.id, refuge.id]));
      if (r?.won) won = r;
    }
    expect(won).toBeTruthy();
    expect(won!.freed.length).toBeGreaterThan(0);
    for (const id of won!.freed) {
      const r = store.people.get(id)!;
      expect(r.cls).toBe("commoner");
      expect(r.faction).toBe(g.data.faction);
    }

    // Step 5: the slave kingdom hears of the raid and cracks down, the raid in its why.
    const raidNews = realm.news.find((n) => n.id === won!.news)!;
    expect(raidNews.kind).toBe("liberation");
    advanceWorld(realm, store, realm.day + 16, { live });
    const resp = (unrestState(realm).responses ?? []).filter((r) => r.kingdom === slaver.id);
    // (A raid whose news has reached the court: this one, or one of the group's later raids nearer the capital.)
    // (Its news may have dropped out of the realm's record by then, MAX_NEWS: the group's own raids keep their news ids.)
    const raids = new Set(realm.news.filter((n) => n.kind === "liberation").map((n) => n.id).concat(raidNews.id, ...(store.records.get<LiberationData>(g.id)?.data.raids ?? []).map((r) => r.news).filter((x): x is string => !!x)));
    expect(resp.some((r) => r.response === "repress" && r.refs.some((id) => raids.has(id)))).toBe(true);
    expect(realm.kingdoms[slaver.id]!.policy!.crackdown!.why).toMatch(/raided|freed|runaway/i);
  });

  it("a free kingdom that returns runaways hands one back for coin, and its commoners resent it", () => {
    const realm = generateRealm(1, 1);
    const store = new WorldStore(":memory:");
    materialisePeople(realm, store.people, 1);
    const ctx: LifeCtx = { realm, store };
    const { slaver, free, village } = setting(realm, store);
    const refuge = refugeFor(realm, village, 1)!;
    const refK = realm.kingdoms[refuge.kingdom!]!;
    const live = new Set([village.id, refuge.id]);
    advanceWorld(realm, store, 2, { live });
    for (const k of free) setPolicy(realm, k.id, `runaways:${slaver.id}`, "return", 2, "a test", undefined, { quiet: true });
    expect(policyOf(realm, refK.id, `runaways:${slaver.id}`, 2)).toBe("return");
    const slave = (store.people.loadSite(village.id, "full") as PersonRow[]).find((r) => r.cls === "slave" && r.job !== "child" && r.death === null && !r.away)!;
    const purse = realm.factions[refK.crown]!.wealth;
    // Only the border matters here: no catchers on the road for this one.
    const run = escape(ctx, slave, 3);
    store.records.patch<RunawayData>(run.id, { data: { ...run.data, refuge: refuge.id, arrives: 4 } });
    advanceWorld(realm, store, 5, { live });
    const done = store.records.get<RunawayData & { resent?: string[] }>(run.id)!;
    expect(done.status).toBe("returned");
    const back = store.people.get(slave.id)!;
    expect(back.site).toBe(village.id);
    expect(back.cls).toBe("slave");
    expect(back.away).toBeNull();
    expect(realm.factions[refK.crown]!.wealth).toBeGreaterThan(purse);
    expect(done.data.resent!.length).toBeGreaterThan(0);
    for (const id of done.data.resent!) expect(store.social.openBetween(id, refK.ruler!).some((g) => g.cause_ref === `return:${run.id}`)).toBe(true);
  });
});
