import { afterEach, describe, expect, it, vi } from "vitest";
import { WorldStore } from "../src/game/db.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { setTuning } from "../src/catalog/tuning.js";
import { config } from "../src/config.js";
import { EVENT_KINDS } from "../src/game/events.js";
import { estatesPart } from "../src/game/estates/state.js";
import { siteMap } from "../src/web/sites.js";
import { cultureAt } from "../src/game/culture/model.js";
import { coCtx } from "../src/game/commons/ctx.js";
import { commonsPart, placeCo } from "../src/game/commons/state.js";
import { quartersWeek } from "../src/game/commons/quarters.js";
import { commonsDay } from "../src/game/commons/day.js";
import { ruinNear, ruinsRealmWeek } from "../src/game/commons/ruins.js";
import { bynameOf, characterWeek, claimsOf } from "../src/game/commons/character.js";
import { addStock } from "../src/game/trade/model.js";
import { fashionRealmWeek, fashionWeek, wornBy } from "../src/game/commons/fashion.js";
import { setPolicy } from "../src/game/realm/policy.js";
import { inKindWeek } from "../src/game/commons/inkind.js";
import { tradeOf } from "../src/game/trade/model.js";
import { fairWeek, neighboursRealmWeek } from "../src/game/commons/neighbours.js";
import { pairKey, standingOf, neighbourPrice } from "../src/game/commons/state.js";
import { feastOn } from "../src/game/feasts/day.js";
import { boundariesWeek } from "../src/game/commons/boundaries.js";
import { gamesWeek } from "../src/game/commons/games.js";

/**
 * N104, neighbours, streets and daily life (plans/n104-neighbours-and-daily-life.md). Each item is driven directly on a fresh realm with its
 * people as rows, one part of a place's week (or the realm's week) at a time; people are found by what they are, never by name. Rolls that
 * are rare by design are forced by their tuning knobs.
 */
vi.setConfig({ testTimeout: 120_000 });

const changed: string[] = [];
const knob = (k: string, v: number) => {
  changed.push(k);
  expect(setTuning({ key: `commons.${k}`, value: v }, 0, "test").ok).toBe(true);
};
afterEach(() => {
  for (const k of changed.splice(0)) setTuning({ key: `commons.${k}`, value: null }, 0, "test");
});

type R = ReturnType<typeof generateRealm>;
function world(seed = 1, pick?: (realm: R, store: WorldStore, id: string) => boolean, min = 60) {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  const site = Object.keys(realm.settlements)
    .sort()
    .find((id) => store.people.count(id) >= min && !realm.settlements[id]!.way && (!pick || pick(realm, store, id)))!;
  expect(site).toBeDefined();
  const rowsAt = (at: string) => (store.people.loadSite(at, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && !r.captive);
  return { realm, store, site, rowsAt, s: realm.settlements[site]! };
}
type W = ReturnType<typeof world>;
const ctx = (w: W, day: number, at = w.site) => coCtx(w.realm, w.store, w.realm.settlements[at]!, w.rowsAt(at), day);
const kinds = (w: W, kind: string) => w.store.recentEvents({ limit: 5000 }).filter((e) => e.kind === kind);
const purses = (w: W, coin: number, at = w.site, only?: (lot: number) => boolean) => {
  const e = estatesPart(w.realm);
  for (const r of w.rowsAt(at)) if (r.home !== null && (!only || only(r.home))) e.purses[`hh:${at}:${r.home}`] = { coin, debt: 0, missed: 0, inc: 0, out: 0, rent: 0, tax: 0, week: 0 };
};
const total = (w: W, at = w.site) => Object.entries(estatesPart(w.realm).purses).filter(([k]) => k.startsWith(`hh:${at}:`)).reduce((n, [, p]) => n + p.coin, 0);
const roaded = (r: R, _s: WorldStore, id: string) => r.settlements[id]!.roads.some((x) => !!r.settlements[x] && !r.settlements[x]!.way && !r.settlements[x]!.abandoned);
const neighbourOf = (w: W) => w.s.roads.find((x) => !!w.realm.settlements[x] && !w.realm.settlements[x]!.way && !w.realm.settlements[x]!.abandoned)!;
void total;

describe("N104 events and switch", () => {
  it("every event kind it writes is known, and the switch turns the phase off", () => {
    for (const k of ["quarter-turned", "ruin-retaken", "byname-earned", "fashion-taken", "neighbours-jeered", "boundary-fight", "town-game", "refugees-turned-away", "embargo", "visit-kin", "street-brawl", "servant-hired", "childhood-fever", "lean-diet"]) expect(EVENT_KINDS).toContain(k);
    const w = world(1);
    config.society.commons = false;
    try {
      commonsDay(w.realm, w.store, 14);
      expect(w.realm.society?.commons).toBeUndefined();
    } finally {
      config.society.commons = true;
    }
  });
});

describe("N104 B4 quarters that change", () => {
  it("a street of rich households turns rich, one of poor ones poor, and newcomers from another people make a foreign quarter", () => {
    const w = world(1, (r, s, id) => ["town", "city", "capital"].includes(r.settlements[id]!.kind), 80);
    const map = siteMap(w.s, "village", w.realm);
    const rows = w.rowsAt(w.site);
    const lots = [...new Set(rows.map((r) => r.home).filter((h): h is number => h !== null))];
    const districts = [...new Set(lots.map((l) => map.buildings[l]?.district).filter((d): d is string => !!d))].sort();
    expect(districts.length).toBeGreaterThanOrEqual(2);
    const richD = districts[0]!;
    const poorD = districts[1]!;
    purses(w, 50);
    purses(w, 1000, w.site, (l) => map.buildings[l]?.district === richD);
    purses(w, 1, w.site, (l) => map.buildings[l]?.district === poorD);
    placeCo(w.realm, w.site).week = 7;
    quartersWeek(ctx(w, 14));
    const q = placeCo(w.realm, w.site).quarters;
    expect(q.some((x) => x.district === richD && x.kind === "rich")).toBe(true);
    expect(q.some((x) => x.district === poorD && x.kind === "poor")).toBe(true);
    expect(kinds(w, "quarter-turned").length).toBeGreaterThan(0);
    // Newcomers from a place of another people fill the poor street: it becomes a foreign quarter.
    const other = Object.values(w.realm.settlements).find((x) => cultureAt(w.realm, x.id)?.id !== cultureAt(w.realm, w.site)?.id)!;
    expect(other).toBeDefined();
    for (const r of rows) if (r.home !== null && map.buildings[r.home]?.district === poorD) w.store.people.update(r.id, { origin: JSON.stringify({ site: other.id, day: 1, why: "left" }) });
    knob("foreign", 0.2);
    quartersWeek(ctx(w, 21));
    expect(placeCo(w.realm, w.site).quarters.some((x) => x.district === poorD && x.kind === "foreign")).toBe(true);
    expect(commonsPart(w.realm).counts["quarter-foreign"]).toBe(1);
  });
});

describe("N104 B8 ruins that come back", () => {
  it("a place given up becomes a beasts' den, a neighbour carts its stones away and another searches it", () => {
    const w = world(1, roaded);
    const n = neighbourOf(w);
    const ruin = w.realm.settlements[n]!;
    ruin.abandoned = true;
    ruin.lapsed = { day: 1, liege: null, choice: "write-off" };
    knob("retake", 1);
    knob("cart", 1);
    knob("search", 0);
    const before = w.s.prosperity;
    ruinsRealmWeek(w.realm, w.store, 14);
    const pl = placeCo(w.realm, n);
    expect(pl.ruin?.state).toBe("beasts");
    expect(pl.ruin!.stones).toBeGreaterThan(0);
    knob("search", 1);
    ruinsRealmWeek(w.realm, w.store, 21);
    expect(commonsPart(w.realm).counts["stones-carted"]).toBeGreaterThanOrEqual(1);
    expect(Object.values(commonsPart(w.realm).places).some((p) => p.carted?.from === n)).toBe(true);
    if (placeCo(w.realm, w.site).carted) expect(w.s.prosperity).toBeGreaterThan(before - 1);
    // Squatters in it: smoke from their fire, and it can be searched.
    ruin.lapsed.squatters = ["x"];
    ruinsRealmWeek(w.realm, w.store, 28);
    expect(pl.ruin?.state).toBe("squatters");
    expect(pl.ruin?.found).toBeDefined();
    expect(ruinNear(w.realm, w.site)?.state).toBe("squatters");
  });
});

describe("N104 B9 a place's character", () => {
  it("a market full of horses for weeks makes the place known for them, on its map label", () => {
    const w = world(1);
    addStock(w.realm, w.site, "horses", 5000);
    expect(claimsOf(w.realm, w.site)[0]?.by).toBe("the Horses");
    knob("byname_after", 2);
    characterWeek(ctx(w, 14));
    expect(bynameOf(w.realm, w.site)).toBeNull();
    characterWeek(ctx(w, 21));
    expect(bynameOf(w.realm, w.site)).toBe(`${w.s.name} of the Horses`);
    expect(kinds(w, "byname-earned").length).toBe(1);
  });
});

describe("N104 E15 luxury and fashion", () => {
  it("a fashion starts at court, goes down the road, the rich buy silk, the commons copy it and a sumptuary law fines them", () => {
    const w = world(1, (r, s, id) => roaded(r, s, id) && !!r.settlements[id]!.kingdom);
    const k = w.realm.kingdoms[w.s.kingdom!]!;
    knob("fashion", 1);
    knob("fashion_spread", 1);
    fashionRealmWeek(w.realm, 14);
    const cap = placeCo(w.realm, k.capital);
    expect(cap.fashion).toBeDefined();
    expect(commonsPart(w.realm).fashions[k.id]!.cut).toBe(cap.fashion!.cut);
    // Carried to the place (from a neighbour that has it) and taken up on its week.
    const n = neighbourOf(w);
    placeCo(w.realm, n).fashion = { colour: "#7a1f3d", cut: "tall hennin", since: 1, commons: false };
    delete placeCo(w.realm, w.site).fashion;
    fashionRealmWeek(w.realm, 21);
    expect(placeCo(w.realm, w.site).caughtFashion?.from).toBeDefined();
    purses(w, 500);
    fashionWeek(ctx(w, 22));
    const pl = placeCo(w.realm, w.site);
    expect(pl.fashion?.cut).toBeDefined();
    expect(wornBy(w.realm, w.site, "noble")?.cut).toBe(pl.fashion!.cut);
    expect(wornBy(w.realm, w.site, "commoner")).toBeNull();
    // Months later the commons copy it; under a sumptuary law one is fined (minted into the coffers).
    setPolicy(w.realm, w.s.kingdom!, "sumptuary", "enforced", 30, "test");
    const tr = w.s.treasury;
    let fined = false;
    for (let d = 22 + 63; d < 22 + 63 + 7 * 40 && !fined; d += 7) {
      fashionWeek(ctx(w, d));
      fined = kinds(w, "sumptuary-fined").length > 0;
    }
    expect(pl.fashion!.commons).toBe(true);
    expect(fined).toBe(true);
    expect(w.s.treasury).toBeGreaterThan(tr);
  });
});

describe("N104 E20 pay in kind (built in N94, shown here)", () => {
  it("a week a load of grain leaves as payment shows a farmer paying with a sack", () => {
    const w = world(1);
    tradeOf(w.realm).ships.push({ id: "shipx", kind: "pay", good: "grain", units: 3, from: w.site, to: neighbourOf(w) ?? w.site, path: [w.site], depart: 14, arrive: 16, owner: `s:${w.site}`, guards: [], paid: 0, status: "road" });
    inKindWeek(ctx(w, 14));
    expect(placeCo(w.realm, w.site).inKind).toBe(14);
  });
});

describe("N104 V1 neighbours with a history", () => {
  it("a pair's standing rests by what joins them, old fights sour it, a fair jeers a bitter neighbour, and prices follow it", () => {
    const w = world(1, roaded);
    const n = neighbourOf(w);
    neighboursRealmWeek(w.realm, 14);
    const p = commonsPart(w.realm).pairs[pairKey(w.site, n)]!;
    expect(p).toBeDefined();
    const was = p.standing;
    // A boundary fight and a brawl this week: the standing sours.
    placeCo(w.realm, w.site).nudge[n] = -0.5;
    neighboursRealmWeek(w.realm, 21);
    expect(standingOf(w.realm, w.site, n)).toBeLessThan(was);
    expect(placeCo(w.realm, w.site).nudge[n]).toBeUndefined();
    expect(neighbourPrice(w.realm, w.site, n)).toBeGreaterThan(1 - 0.05 * was - 1e-9);
    // A bitter neighbour is jeered at the fair.
    p.standing = -0.8;
    let d = 22;
    while (!Array.from({ length: 7 }, (_, k) => feastOn(d + k)).some((f) => f !== null)) d++;
    fairWeek(ctx(w, d));
    const fair = placeCo(w.realm, w.site).fair;
    expect(fair).toBeDefined();
    if (fair!.with === n) {
      expect(fair!.friendly).toBe(false);
      expect(kinds(w, "neighbours-jeered").length).toBe(1);
    }
  });
});

describe("N104 V2 boundary and water quarrels", () => {
  it("two villages quarrel over the boundary: the lord judges, or they fight with staves (nobody dies) and the standing sours", () => {
    const small = (r: R, st: WorldStore, id: string) => ["hamlet", "village"].includes(r.settlements[id]!.kind) && r.settlements[id]!.roads.some((x) => ["hamlet", "village"].includes(r.settlements[x]?.kind ?? "") && !r.settlements[x]!.way);
    const w = world(1, small, 20);
    const deadBefore = w.rowsAt(w.site).length;
    knob("quarrel", 1);
    knob("judged", 0);
    boundariesWeek(ctx(w, 14));
    const q = placeCo(w.realm, w.site).quarrel!;
    expect(q.how).toBe("fought");
    expect(kinds(w, "boundary-fight").length).toBe(1);
    expect(placeCo(w.realm, w.site).nudge[q.with]).toBeLessThan(0);
    expect(w.rowsAt(w.site).length).toBe(deadBefore);
    knob("judged", 1);
    boundariesWeek(ctx(w, 21));
    const q2 = placeCo(w.realm, w.site).quarrel!;
    if (q2.day === 21 && q2.how === "judged") expect(kinds(w, "boundary-quarrel").length).toBe(1);
  });
});

describe("N104 V3 town against town", () => {
  it("at Midsummer a place plays its neighbour: a winner, maybe bruises, never a death, and the standing moves", () => {
    const w = world(1, roaded);
    let d = 8;
    while (!Array.from({ length: 7 }, (_, k) => feastOn(d + k)).some((f) => f === "midsummer")) d++;
    knob("game", 1);
    knob("hurt", 1);
    const before = w.rowsAt(w.site).length;
    gamesWeek(ctx(w, d));
    const g = placeCo(w.realm, w.site).game!;
    expect(g).toBeDefined();
    expect(g.hurt).toBeGreaterThan(0);
    expect(placeCo(w.realm, w.site).nudge[g.with]).toBeLessThan(0);
    expect(kinds(w, "town-game").length).toBe(1);
    expect(w.rowsAt(w.site).length).toBe(before);
    // Once a year only.
    gamesWeek(ctx(w, d + 1));
    expect(kinds(w, "town-game").length).toBe(1);
  });
});
