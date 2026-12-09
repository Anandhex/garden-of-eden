import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { castDay, type Talker } from "../src/game/epidemic/cast.js";
import { epidemicsDay, seedOutbreak } from "../src/game/epidemic/day.js";
import { flightDay } from "../src/game/epidemic/flight.js";
import { diseaseOf, epidemicsOf, herbDemand, sicknessLineHere } from "../src/game/epidemic/model.js";
import { breachCheck } from "../src/game/epidemic/quarantine.js";
import { priceFactor } from "../src/game/events-calendar.js";
import { epidemicIll } from "../src/game/health.js";
import { crimes } from "../src/game/law/sentence.js";
import { playerCases } from "../src/game/law/player.js";
import { generateRealm } from "../src/game/realm/generate.js";
import type { Realm } from "../src/game/realm/types.js";
import { materialisePeople } from "../src/store/materialise.js";

/** N61, the rest: the talking cast falling ill, herb prices, quarantine as a crime, flight of the rich, far-off starts, the endemic ague. */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.society.epidemics = true;
});

const capitalOf = (realm: Realm) => Object.values(realm.settlements).filter((s) => s.kind === "capital" && !s.abandoned).sort((a, b) => a.id.localeCompare(b.id))[0]!;
const sick = (realm: Realm, site: string, disease = "plague", share = 0.3) => {
  const o = seedOutbreak(realm, site, disease, 1, { via: "a test" }, 5)!;
  const n = realm.settlements[site]!.population;
  Object.assign(o, { share, I: Math.round(n * share), E: 0, S: n - Math.round(n * share), known: 1, dead: 5 });
  return o;
};

describe("N61 rest: the cast", () => {
  it("talkers in a sick place fall ill and it shows; elsewhere they don't; once over they are spared", () => {
    const realm = generateRealm(1, 1);
    const cap = capitalOf(realm);
    const other = Object.values(realm.settlements).find((s) => s.id !== cap.id && !s.abandoned)!;
    sick(realm, cap.id);
    const mk = (i: number, site: string): Talker => ({ id: `t${i}`, name: `T${i}`, site, state: { illness: null } });
    const here = Array.from({ length: 40 }, (_, i) => mk(i, cap.id));
    const away = Array.from({ length: 40 }, (_, i) => mk(100 + i, other.id));
    const lines = castDay(realm, [...here, ...away], 2);
    const ill = here.filter((t) => t.state.illness);
    expect(ill.length).toBeGreaterThan(0);
    expect(lines.length).toBe(ill.length);
    expect(away.every((t) => !t.state.illness)).toBe(true);
    expect(epidemicIll(ill[0]!.state)).toBe(true);
    // Deterministic.
    const again = here.map((t) => mk(Number(t.id.slice(1)), cap.id));
    castDay(generateRealmWithSick(), again, 2);
    expect(again.filter((t) => t.state.illness).map((t) => t.id)).toEqual(ill.map((t) => t.id));
    // Over it, they are spared that disease.
    for (const t of ill) t.state.illness = null;
    castDay(realm, ill, 3);
    expect(ill.every((t) => !t.state.illness)).toBe(true);
  });
  it("the town's talk names the sickness", () => {
    const realm = generateRealm(1, 1);
    const cap = capitalOf(realm);
    sick(realm, cap.id);
    const line = sicknessLineHere({ realm, player: { site: cap.id } });
    expect(line).toMatch(/plague/i);
  });
});
function generateRealmWithSick(): Realm {
  const r = generateRealm(1, 1);
  sick(r, capitalOf(r).id);
  return r;
}

describe("N61 rest: herb prices", () => {
  it("the remedy is dearest, other herbs a little dearer, and nothing else changes", () => {
    const realm = generateRealm(1, 1);
    const cap = capitalOf(realm);
    expect(herbDemand(realm, cap.id, "kingsroot")).toBe(1);
    sick(realm, cap.id, "plague", 0.1);
    const remedy = herbDemand(realm, cap.id, "kingsroot");
    expect(remedy).toBeGreaterThan(1.5);
    expect(herbDemand(realm, cap.id, "sage")).toBeGreaterThan(1);
    expect(herbDemand(realm, cap.id, "sage")).toBeLessThan(remedy);
    expect(herbDemand(realm, cap.id, "iron sword")).toBe(1);
    const world = { realm, player: { site: cap.id }, day: 5, recentEvents: [] } as never;
    expect(priceFactor("kingsroot", world)).toBeGreaterThan(1.5);
  });
});

describe("N61 rest: breaking quarantine", () => {
  it("crossing a shut gate is sometimes seen, and then there is a case", () => {
    const realm = generateRealm(1, 1);
    const store = new WorldStore(":memory:");
    const cap = capitalOf(realm);
    const to = cap.roads[0]!;
    const o = sick(realm, cap.id);
    o.quarantine = 1;
    expect(crimes().quarantine).toBeTruthy();
    const p = { name: "Hero", society: {} } as never;
    let seen = 0;
    for (let d = 2; d < 30; d++) if (breachCheck({ realm, store }, p, to, cap.id, d).some((l) => /shouts for the reeve/.test(l))) seen++;
    expect(seen).toBeGreaterThan(0);
    expect(seen).toBeLessThan(28);
    expect(playerCases({ store }).length).toBeGreaterThan(0);
    // No gates shut: nothing.
    o.quarantine = undefined;
    expect(breachCheck({ realm, store }, p, to, cap.id, 40)).toEqual([]);
  });
});

describe("N61 rest: flight of the rich", () => {
  it("merchants leave a sick, known place with rows for a clean neighbour", () => {
    const realm = generateRealm(1, 1);
    const store = new WorldStore(":memory:");
    materialisePeople(realm, store.people, 1);
    const cap = capitalOf(realm);
    const near = cap.roads.map((r) => realm.settlements[r]!).filter((s) => !s.abandoned && s.population > 0);
    const live = new Set([cap.id, ...near.map((s) => s.id)]);
    const o = sick(realm, cap.id, "plague", 0.05);
    const before = store.people.livingCount(cap.id);
    for (let d = 2; d < 40 && !o.fled; d++) flightDay(realm, d, live, store);
    expect(o.fled ?? 0).toBeGreaterThan(0);
    expect(store.people.livingCount(cap.id)).toBeLessThanOrEqual(before);
    // Not once the gates are shut.
    const f = o.fled!;
    o.quarantine = 5;
    for (let d = 40; d < 60; d++) flightDay(realm, d, live, store);
    expect(o.fled).toBe(f);
  });
  it("numbers flee too, and may carry it", () => {
    const realm = generateRealm(1, 1);
    const cap = capitalOf(realm);
    const o = sick(realm, cap.id, "plague", 0.3);
    const pop = cap.population;
    for (let d = 2; d < 40; d++) flightDay(realm, d, new Set());
    expect(cap.population).toBeLessThan(pop);
    expect(o.fled ?? 0).toBeGreaterThan(0);
  });
});

describe("N61 rest: far-off starts and the endemic ague", () => {
  it("the ague comes back in autumn to dirty places, and passes without gates or blame", () => {
    const realm = generateRealm(1, 1);
    expect(diseaseOf("ague").endemic).toBe(true);
    const st = epidemicsOf(realm);
    // Two years of days, the starts and nothing else.
    for (let d = 1; d <= 96; d++) epidemicsDay(realm, d);
    const ague = st.outbreaks.filter((o) => o.disease === "ague");
    expect(ague.length).toBeGreaterThan(0);
    expect(ague.every((o) => o.quarantine === undefined && !o.blamed)).toBe(true);
    for (const o of ague) expect(o.via).toMatch(/autumn damp|from /);
  });
  it("starts come by caravans and from delvers' dungeons", () => {
    const realm = generateRealm(1, 1);
    const st = epidemicsOf(realm);
    for (const dg of Object.values(realm.dungeons)) dg.delves = 40;
    for (let d = 1; d <= 960; d++) {
      epidemicsDay(realm, d);
      for (const o of st.outbreaks) if (o.ended === undefined) o.ended = d;
    }
    const vias = st.outbreaks.map((o) => o.via ?? "");
    expect(vias.some((v) => /caravan from far lands/.test(v))).toBe(true);
    expect(vias.some((v) => /delvers who came up sick/.test(v))).toBe(true);
  });
});
