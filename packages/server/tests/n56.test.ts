import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { applyInteraction } from "../src/game/chatter/apply.js";
import type { LifeCtx } from "../src/game/people/step.js";
import { advanceWorld } from "../src/game/people/world.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { reachesAt } from "../src/game/realm/log.js";
import type { Realm } from "../src/game/realm/types.js";
import { bandsOf, revolt, type Band, type BandData } from "../src/game/unrest/bands.js";
import { grievanceTotals, overThreshold } from "../src/game/unrest/totals.js";
import type { CaseData } from "../src/game/law/trial.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { materialisePeople } from "../src/store/materialise.js";
import { worldHash } from "../src/game/hash.js";
import { longOnly } from "./long.js";

/**
 * N56: grievances and uprisings. A noble who abuses several commoners is targeted by a band they founded, which recruits through
 * gossip and revolts; the revolt's outcome is news across the realm.
 */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.society.unrest = true;
});

/** Villages with a noble among their people and a small watch. */
function villagesWithNobles(realm: Realm, store: WorldStore): Array<{ site: string; noble: PersonRow; victims: PersonRow[] }> {
  const out: Array<{ site: string; noble: PersonRow; victims: PersonRow[] }> = [];
  for (const s of Object.values(realm.settlements).sort((a, b) => a.id.localeCompare(b.id))) {
    if (s.kind !== "village" || !s.kingdom) continue;
    const rows = store.people.loadSite(s.id, "full") as PersonRow[];
    const noble = rows.find((r) => (r.cls === "noble" || r.cls === "gentry") && r.death === null && r.job !== "child");
    const guards = rows.filter((r) => r.job === "guard").length;
    if (!noble || guards > 3) continue;
    const victims = rows.filter((r) => (r.cls === "commoner" || r.cls === "serf") && r.job !== "child" && r.job !== "guard" && r.death === null).slice(0, 14);
    out.push({ site: s.id, noble, victims });
  }
  return out;
}

/** The noble humiliates and insults each of them, more than once, before witnesses. */
function abuse(ctx: LifeCtx, noble: PersonRow, victims: PersonRow[], day: number): void {
  let slot = 0;
  for (const v of victims) {
    for (const kind of ["humiliate", "insult", "humiliate"] as const) {
      applyInteraction(ctx, { a: noble.id, b: v.id, kind, day, minute: -1, site: noble.site, witnesses: victims.filter((w) => w.id !== v.id).slice(0, 3).map((w) => w.id) }, `abuse:${slot++}`);
    }
  }
}

describe("N56: a noble who abuses the commons is brought down by them", () => {
  it("counts the grievances, founds a band, recruits by word of mouth, rises, and the outcome is news across the realm", () => {
    const realm = generateRealm(1, 1);
    const store = new WorldStore(":memory:");
    materialisePeople(realm, store.people, 1);
    const ctx: LifeCtx = { realm, store };
    const [a, b] = villagesWithNobles(realm, store);
    expect(a && b).toBeTruthy();
    const kingdom = realm.settlements[a!.site]!.kingdom!;
    const capital = realm.kingdoms[kingdom]!.capital;
    const live = new Set([a!.site, b!.site, capital, ...realm.settlements[a!.site]!.roads, ...realm.settlements[b!.site]!.roads].filter((x) => realm.settlements[x]));
    advanceWorld(realm, store, 2, { live });
    abuse(ctx, a!.noble, a!.victims, 3);
    abuse(ctx, b!.noble, b!.victims, 3);

    // Step 1: the noble's weight of grievances is over the threshold (power over them; a quarrel among equals wouldn't count).
    const totals = grievanceTotals(ctx, a!.site, 3);
    const mine = totals.find((o) => o.against === a!.noble.id)!;
    expect(mine).toBeTruthy();
    expect(mine.aggrieved.length).toBeGreaterThanOrEqual(8);
    expect(overThreshold(mine, realm.settlements[a!.site]!.population, null)).toBe(true);

    // Step 2: a band is founded by the aggrieved, against the noble, with a creed; its members know its secret.
    advanceWorld(realm, store, 8, { live });
    const bandOf = (site: string, noble: string) => bandsOf(ctx).find((x) => x.site === site && x.data.target === noble);
    const band = bandOf(a!.site, a!.noble.id)!;
    expect(band).toBeTruthy();
    expect(mine.aggrieved).toContain(band.data.leader);
    expect(band.data.members.length).toBeGreaterThanOrEqual(3);
    expect(band.data.creed).toMatch(/Down with/);
    // (Someone who already holds more than they can keep may let it go: most do keep it.)
    const knowers = store.knowledge.holders(`s:${band.data.secret}`).map((k) => k.who);
    expect(band.data.members.filter((m) => knowers.includes(m)).length).toBeGreaterThanOrEqual(Math.ceil(band.data.members.length / 2));

    // Step 3: it recruits by word of mouth: new members heard of it from a member somewhere.
    // (Up to the day before the bands are ripe to rise, so the scenario can call each rising with a fixed roll.)
    advanceWorld(realm, store, 11, { live });
    const all = bandsOf(ctx).filter((x) => x.data.target === a!.noble.id || x.data.target === b!.noble.id);
    const heard = all.flatMap((x) => Object.values(x.data.joined)).filter((j) => /^heard of it from /.test(j.via));
    expect(heard.length).toBeGreaterThan(0);

    // Step 4: the risings. One wins (the noble is killed or taken), one is put down (members tried for sedition, the place afraid).
    const day = realm.day;
    const open = (site: string, noble: string): Band | undefined => store.records.open<BandData>("band", (x) => x.site === site && x.data.target === noble)[0];
    const results: Array<{ site: string; noble: string; outcome: string; news?: string; fear?: number }> = [];
    for (const [v, roll] of [[a!, 0.01], [b!, 0.99]] as const) {
      const done = all.find((x) => x.site === v.site && x.data.revolt);
      if (done) {
        results.push({ site: v.site, noble: v.noble.id, outcome: done.data.revolt!.outcome, ...(done.data.revolt!.news ? { news: done.data.revolt!.news } : {}) });
        continue;
      }
      const ob = open(v.site, v.noble.id);
      if (!ob) continue;
      const r = revolt(ctx, ob, day, () => roll);
      results.push({ site: v.site, noble: v.noble.id, outcome: r.outcome, ...(r.news ? { news: r.news } : {}), fear: ((realm.settlements[v.site]!.mood ?? {}) as Record<string, number>).fear ?? 0 });
    }
    expect(results.length).toBe(2);
    const won = results.find((r) => r.outcome === "won");
    const crushed = results.find((r) => r.outcome === "crushed");
    if (won) {
      const noble = store.people.get(won.noble)!;
      const held = store.records.open("jail", (j) => j.a === won.noble).length > 0;
      expect(noble.death !== null || held).toBe(true);
    }
    if (crushed) {
      const cases = store.records.list<CaseData>("case", (c) => c.data.crime === "sedition" && c.site === crushed.site);
      expect(cases.length).toBeGreaterThan(0);
      if (crushed.fear !== undefined) expect(crushed.fear).toBeGreaterThanOrEqual(30);
    }
    expect(won && crushed).toBeTruthy();

    // Step 5: the outcome is realm news, and travellers carry it to other places.
    const news = results.map((r) => realm.news.find((n) => n.id === r.news)).filter((n) => !!n);
    expect(news.length).toBe(2);
    for (const n of news) expect(n!.kind).toBe("revolt");
    advanceWorld(realm, store, realm.day + 12, { live });
    const elsewhere = news.some((n) => Object.keys(realm.settlements).some((s) => s !== n!.at && reachesAt(realm, n!, s) !== null));
    expect(elsewhere).toBe(true);
  });

  longOnly(it)("the same seed rises the same way twice (bands, risings and runaways leave the same world)", () => {
    const run = () => {
      const realm = generateRealm(1, 1);
      const store = new WorldStore(":memory:");
      materialisePeople(realm, store.people, 1);
      const ctx: LifeCtx = { realm, store };
      const [a] = villagesWithNobles(realm, store);
      const slaver = Object.values(realm.kingdoms).find((k) => k.laws.slavery)!;
      const live = new Set([a!.site, slaver.capital]);
      advanceWorld(realm, store, 2, { live });
      abuse(ctx, a!.noble, a!.victims, 3);
      advanceWorld(realm, store, 18, { live });
      return { hash: worldHash(realm, store), bands: bandsOf(ctx).map((b) => `${b.id}:${b.status}:${b.data.members.length}`).join(",") };
    };
    const one = run();
    const two = run();
    expect(one.bands).not.toBe("");
    expect(two.bands).toBe(one.bands);
    expect(two.hash).toBe(one.hash);
  });

  it("a quarrel between equals is not oppression", () => {
    const realm = generateRealm(1, 1);
    const store = new WorldStore(":memory:");
    materialisePeople(realm, store.people, 1);
    const ctx: LifeCtx = { realm, store };
    const [v] = villagesWithNobles(realm, store);
    const [bully, ...rest] = v!.victims;
    abuse(ctx, bully!, rest.filter((r) => r.cls === bully!.cls), 3);
    expect(grievanceTotals(ctx, v!.site, 3).find((o) => o.against === bully!.id)).toBeUndefined();
  });
});
