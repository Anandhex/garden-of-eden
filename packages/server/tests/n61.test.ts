import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Journey } from "@garden-of-eden/shared";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { epidemicsDay, seedOutbreak, stepOutbreak } from "../src/game/epidemic/day.js";
import { epidemicsOf, gatesShut, type Outbreak } from "../src/game/epidemic/model.js";
import { conditionsOf } from "../src/game/people/conditions.js";
import { advanceWorld } from "../src/game/people/world.js";
import { generateRealm } from "../src/game/realm/generate.js";
import type { Realm } from "../src/game/realm/types.js";
import { roadDataOf } from "../src/game/road/generateRoads.js";
import { journeysOf, launch } from "../src/game/road/journeys.js";
import { shortest } from "../src/game/road/paths.js";
import { materialisePeople } from "../src/store/materialise.js";

/**
 * N61: epidemics. A plague that starts in a capital reaches another place only after a carrier arrives, kills people at a rate that
 * depends on crowding, a city shuts its gates, and it burns out.
 */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.society.epidemics = true;
});

const capitalOf = (realm: Realm) => Object.values(realm.settlements).filter((s) => s.kind === "capital" && !s.abandoned).sort((a, b) => a.id.localeCompare(b.id))[0]!;

/** Run an outbreak's counts alone (no gates, no spreading) until it ends. */
function runAlone(realm: Realm, site: string, exposed: number): Outbreak {
  const o = seedOutbreak(realm, site, "plague", 1, { via: "a test" }, exposed)!;
  for (let d = 1; d <= 400 && o.ended === undefined; d++) stepOutbreak(realm, realm.settlements[site]!, o, d, false);
  return o;
}

describe("N61 step 1: the counts", () => {
  it("burns out, and kills more of a crowded place than of a sparse one", () => {
    const realm = generateRealm(1, 1);
    const cap = capitalOf(realm);
    const hamlet = Object.values(realm.settlements).filter((s) => (s.kind === "village" || s.kind === "hamlet") && !s.abandoned && !s.way && s.population >= 40).sort((a, b) => a.id.localeCompare(b.id))[0]!;
    const popCap = cap.population;
    const popHam = hamlet.population;
    const big = runAlone(realm, cap.id, Math.max(2, Math.round(popCap * 0.01)));
    const small = runAlone(realm, hamlet.id, Math.max(2, Math.round(popHam * 0.01)));
    // Both end: nobody sick or sickening.
    expect(big.ended).toBeDefined();
    expect(small.ended).toBeDefined();
    expect((big.E ?? 0) + (big.I ?? 0)).toBeLessThan(1);
    // The crowded capital peaks higher and loses a bigger share of its people.
    expect(big.peak!).toBeGreaterThan(small.peak!);
    expect(big.dead / popCap).toBeGreaterThan(small.dead / popHam);
    // The dead came off the place's people (they are a number here).
    expect(cap.population).toBeLessThan(popCap);
  });
});

describe("N61 step 2: real people", () => {
  it("the dead of an outbreak are rows of the place, dead of the disease named", () => {
    const realm = generateRealm(1, 1);
    const store = new WorldStore(":memory:");
    materialisePeople(realm, store.people, 1);
    const cap = capitalOf(realm);
    const live = new Set([cap.id]);
    advanceWorld(realm, store, 2, { live });
    const o = seedOutbreak(realm, cap.id, "plague", 2, { via: "a test" }, Math.round(cap.population * 0.05))!;
    // Keep it running at full tilt for the test: no gates.
    o.known = 2;
    o.quarantine = undefined;
    const sd = conditionsOf(realm, cap, 3);
    expect(sd.plague).toBe(0);
    const days = advanceWorld(realm, store, 14, { live });
    expect(conditionsOf(realm, cap, 14).disease).toBe("the plague");
    const ofIt = days.flatMap((d) => d.steps.filter((s) => s.site === cap.id).flatMap((s) => s.deaths)).filter((d) => d.record.cause === "illness" && d.record.note === "the plague");
    expect(ofIt.length).toBeGreaterThan(0);
    // Each is a row of the place, now dead.
    for (const d of ofIt) expect(store.people.get(d.id)?.death).toBeTruthy();
  });
});

describe("N61 step 3: carriers", () => {
  it("spreads only along the road from a sick place, and not at all from behind shut gates", () => {
    const realm = generateRealm(1, 1);
    const cap = capitalOf(realm);
    const o = seedOutbreak(realm, cap.id, "plague", 1, { via: "a test" }, 5)!;
    o.share = 0.2;
    o.I = Math.round(cap.population * 0.2);
    o.E = 0;
    o.S = cap.population - o.I;
    // Don't let it become known (no gates yet): one day of travellers.
    o.known = undefined;
    o.dead = 0;
    const st = epidemicsOf(realm);
    // Day by day until a traveller carries it (the gates kept open for the test).
    for (let d = 2; d <= 30 && !st.outbreaks.some((x) => x.from === o.id); d++) {
      epidemicsDay(realm, d);
      o.quarantine = undefined;
      Object.assign(o, { share: 0.2, I: Math.round(cap.population * 0.2) });
    }
    const spread = st.outbreaks.filter((x) => x.from === o.id);
    expect(spread.length).toBeGreaterThan(0);
    for (const x of spread) {
      expect(cap.roads).toContain(x.site);
      expect(x.via).toMatch(new RegExp(`from ${cap.name}`));
      expect(x.origin).toBe(cap.id);
    }
    // Nowhere off the capital's roads caught it on day one.
    expect(st.outbreaks.filter((x) => x.ended === undefined && x.site !== cap.id && !cap.roads.includes(x.site) && x.from === o.id)).toEqual([]);

    // The same, behind shut gates: nothing leaves.
    const realm2 = generateRealm(1, 1);
    const cap2 = capitalOf(realm2);
    const o2 = seedOutbreak(realm2, cap2.id, "plague", 1, { via: "a test" }, 5)!;
    Object.assign(o2, { share: 0.2, I: Math.round(cap2.population * 0.2), E: 0, quarantine: 1, known: 1 });
    for (let d = 2; d <= 10; d++) epidemicsDay(realm2, d);
    expect(epidemicsOf(realm2).outbreaks.filter((x) => x.from === o2.id)).toEqual([]);
  });

  it("a sick party brings it where it was going", () => {
    const realm = generateRealm(1, 1);
    const cap = capitalOf(realm);
    const to = [...cap.roads].sort()[0]!;
    const o = seedOutbreak(realm, cap.id, "plague", 1, { via: "a test" }, 5)!;
    Object.assign(o, { share: 0.9, I: Math.round(cap.population * 0.9), E: 0 });
    // A party that set out on day 1 and arrives on day 2 (both found by the day after).
    const j = { id: "jtest", kind: "trade", party: Array.from({ length: 6 }, (_, i) => ({ person: `p${i}`, name: `P${i}`, role: "carter" })), path: [cap.id, to], roads: [], depart: 8 * 60, arrive: 1440 + 9 * 60, timeline: [], pace: 1, purpose: "carting grain", returns: false } as unknown as Journey;
    journeysOf(realm).push(j);
    // Both places' people are rows: the journeys are their travellers (no road traffic in numbers between them).
    const live = new Set([cap.id, to]);
    epidemicsDay(realm, 2, { live });
    expect(epidemicsOf(realm).carrying?.jtest).toBe(o.id);
    epidemicsDay(realm, 3, { live });
    const there = epidemicsOf(realm).outbreaks.find((x) => x.site === to && x.from === o.id)!;
    expect(there).toBeTruthy();
    expect(there.via).toMatch(/journey jtest/);
  });
});

describe("N61 step 4: responses", () => {
  it("a city shuts its gates: no journeys out or in, news of it, and they open again when it has passed", () => {
    const realm = generateRealm(1, 1);
    const city = Object.values(realm.settlements).filter((s) => (s.kind === "city" || s.kind === "capital") && !s.abandoned).sort((a, b) => a.id.localeCompare(b.id))[0]!;
    const o = seedOutbreak(realm, city.id, "plague", 1, { via: "a test" }, Math.round(city.population * 0.03))!;
    let day = 2;
    for (; day < 60 && o.quarantine === undefined; day++) epidemicsDay(realm, day);
    expect(o.known).toBeDefined();
    expect(o.quarantine).toBeDefined();
    expect(gatesShut(realm, city.id)).toBe(true);
    expect(realm.news.some((n) => n.at === city.id && /shut its gates/.test(n.text))).toBe(true);
    // A journey out is turned back before it starts, and so is one in.
    const data = roadDataOf(realm);
    const next = [...city.roads].sort().find((x) => realm.settlements[x] && !realm.settlements[x]!.abandoned)!;
    const out = shortest(data, city.id, next)!;
    const party = [{ person: "x1", name: "X", role: "carter", gender: "male" as const }];
    expect(launch(realm, data, { kind: "caravan", party, path: out, depart: day * 1440, purpose: "carting" })).toBeNull();
    expect(launch(realm, data, { kind: "caravan", party, path: [...out].reverse(), depart: day * 1440, purpose: "carting" })).toBeNull();
    // It burns out; the gates open.
    for (; day < 400 && o.ended === undefined; day++) epidemicsDay(realm, day);
    expect(o.ended).toBeDefined();
    expect(gatesShut(realm, city.id)).toBe(false);
    expect(realm.news.some((n) => n.at === city.id && /opened its gates/.test(n.text))).toBe(true);
    // The same journey goes now.
    expect(launch(realm, data, { kind: "caravan", party, path: out, depart: day * 1440, purpose: "carting" })).not.toBeNull();
  });
});
