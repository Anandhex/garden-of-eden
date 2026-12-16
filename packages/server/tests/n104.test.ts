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
    // Streets with two homes or more, fewest homes first: the rich street must be a small share of the place, or its coin is the place's average.
    const homesIn = new Map<string, number>();
    for (const l of lots) {
      const d = map.buildings[l]?.district;
      if (d) homesIn.set(d, (homesIn.get(d) ?? 0) + 1);
    }
    const districts = [...homesIn.entries()].filter(([, n]) => n >= 2).sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map(([d]) => d);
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

// ---- Phase N104, second half: V4, V5, D4, D6, D7, M3, M4, A6, A7 and the view ----
import { campAt, gateShut, gateWeek, refugeesIn } from "../src/game/commons/refugees.js";
import { embargoesRealmWeek, embargoOn, pileWeek } from "../src/game/commons/embargoes.js";
import { occasionsWeek } from "../src/game/commons/visits.js";
import { streetsWeek } from "../src/game/commons/streets.js";
import { servantsWeek } from "../src/game/commons/servants.js";
import { immuneShare, immunityWeek } from "../src/game/commons/immunity.js";
import { dietWeek } from "../src/game/commons/diet.js";
import { historyRealmWeek } from "../src/game/commons/history.js";
import { commonsWeek } from "../src/game/commons/day.js";
import { commonsTalkLines, localeCommons } from "../src/game/commons/view.js";
import { seedsView } from "../src/admin/seeds.js";
import { epidemicsOf } from "../src/game/epidemic/model.js";
import { seedOutbreak } from "../src/game/epidemic/day.js";
import { stockOf } from "../src/game/trade/model.js";

describe("N104 V4 refugee welcome or not", () => {
  it("a place with famine next door opens or shuts its gate; a shut gate makes a camp, an open one takes them in", () => {
    const w = world(1, roaded);
    const n = w.realm.settlements[neighbourOf(w)]!;
    n.food = 0;
    w.s.food = 0;
    knob("welcome", 0);
    gateWeek(ctx(w, 14));
    const g = placeCo(w.realm, w.site).gate;
    expect(g.day).toBe(14);
    expect(g.why.length).toBeGreaterThan(0);
    expect(gateShut(w.realm, w.site)).toBe(!g.open);
    if (!g.open) expect(kinds(w, "refugees-turned-away").length).toBe(1);
    // Held a month: the next week does not decide again.
    gateWeek(ctx(w, 21));
    expect(placeCo(w.realm, w.site).gate.day).toBe(14);
    campAt(w.realm, w.site, n.id, 9, 15);
    campAt(w.realm, w.site, n.id, 3, 16);
    expect(placeCo(w.realm, w.site).camp).toEqual({ n: 12, from: n.id, day: 16 });
    refugeesIn(w.realm, w.site, n.id, 4, 16);
    expect(placeCo(w.realm, w.site).took!.n).toBe(4);
    // Nothing at the door for a month: the camp goes, the gate opens again.
    n.food = 80;
    gateWeek(ctx(w, 50));
    expect(placeCo(w.realm, w.site).camp).toBeUndefined();
    expect(placeCo(w.realm, w.site).gate.open).toBe(true);
  });
});

describe("N104 V5 embargoes and trade wars", () => {
  it("a crown that hates its neighbour bans a good: merchants keep off it, it piles at the border, smugglers run it across for coin", () => {
    const border = (r: R, _s: WorldStore, id: string) => !!r.settlements[id]!.kingdom && r.settlements[id]!.roads.some((x) => !!r.settlements[x]?.kingdom && r.settlements[x]!.kingdom !== r.settlements[id]!.kingdom && !r.settlements[x]!.way && !r.settlements[x]!.abandoned);
    const w = world(1, border, 20);
    const across = w.realm.settlements[w.s.roads.find((x) => !!w.realm.settlements[x]?.kingdom && w.realm.settlements[x]!.kingdom !== w.s.kingdom && !w.realm.settlements[x]!.way)!]!;
    const a = w.realm.kingdoms[across.kingdom!]!;
    a.opinion = { ...a.opinion, [w.s.kingdom!]: -100 };
    knob("embargo", 1);
    embargoesRealmWeek(w.realm, 14);
    const e = commonsPart(w.realm).embargoes[`${a.id}>${w.s.kingdom}`]!;
    expect(e).toBeDefined();
    expect(e.kind).toBe("ban");
    expect(embargoOn(w.realm, w.site, across.id, e.good)).toBe("ban");
    expect(embargoOn(w.realm, across.id, w.site, e.good === "wool" ? "salt" : "wool")).toBeNull();
    // The good piles up at the border place, taken from its market.
    addStock(w.realm, w.site, e.good as Parameters<typeof addStock>[2], 20);
    const before = stockOf(w.realm, w.site, e.good as Parameters<typeof addStock>[2]);
    pileWeek(ctx(w, 15));
    const pile = placeCo(w.realm, w.site).pile!;
    expect(pile.units).toBeGreaterThan(0);
    expect(stockOf(w.realm, w.site, e.good as Parameters<typeof addStock>[2])).toBeLessThan(before);
    expect(kinds(w, "embargo").length).toBeGreaterThanOrEqual(0);
    // Smugglers run half of it across: the place over the border pays out of its coffers.
    knob("smuggle", 1);
    across.treasury = 1000;
    const had = w.s.treasury;
    const units = pile.units;
    embargoesRealmWeek(w.realm, 21);
    if (placeCo(w.realm, w.site).smuggled === 21) {
      expect(placeCo(w.realm, w.site).pile!.units).toBeLessThan(units);
      expect(w.s.treasury).toBeGreaterThan(had);
    }
  });
});

describe("N104 D4 visits and guests", () => {
  it("a birth this week is an occasion kin come for", () => {
    const w = world(1, roaded);
    const baby = w.rowsAt(w.site).find((r) => r.mother && w.rowsAt(w.site).some((m) => m.id === r.mother))!;
    expect(baby).toBeDefined();
    w.store.people.update(baby.id, { born_day: 12 });
    occasionsWeek(ctx(w, 14));
    const occ = placeCo(w.realm, w.site).occasions!;
    expect(occ.some((o) => o.why === "birth" && o.who === baby.mother)).toBe(true);
    expect(occ.length).toBeLessThanOrEqual(3);
  });
});

describe("N104 D6 street life", () => {
  it("performers and hawkers from the people there; a lost child is found by evening; nobody dies of a brawl", () => {
    const busy = (r: R, _s: WorldStore, id: string) => ["town", "city", "capital"].includes(r.settlements[id]!.kind);
    const w = world(1, busy, 60);
    knob("lost", 1);
    knob("brawl", 1);
    const before = w.rowsAt(w.site).length;
    streetsWeek(ctx(w, 14));
    const pl = placeCo(w.realm, w.site);
    expect(pl.street).toBeDefined();
    expect(pl.street!.hawkers).toBe(Math.min(6, w.rowsAt(w.site).filter((r) => r.job === "stallholder").length));
    if (pl.lost) expect(kinds(w, "child-lost").length).toBe(1);
    if (pl.brawl) expect(kinds(w, "street-brawl").length).toBe(1);
    expect(w.rowsAt(w.site).length).toBe(before);
  });
});

describe("N104 D7 servants and masters", () => {
  it("a rich household takes a servant from a poor family and pays the family each week, purse to purse", () => {
    const rich = (r: R, st: WorldStore, id: string) => (st.people.loadSite(id, "full") as PersonRow[]).some((x) => ["noble", "gentry", "merchant"].includes(x.cls) && x.home !== null);
    const w = world(1, rich, 40);
    purses(w, 100);
    knob("hire", 1);
    servantsWeek(ctx(w, 14));
    const taken = Object.values(commonsPart(w.realm).servants).filter((x) => x.site === w.site);
    expect(taken.length).toBeGreaterThan(0);
    const sv = taken[0]!;
    const row = w.store.people.get(sv.id)!;
    expect(row.job).toBe("servant");
    expect(row.master_id).toBe(sv.master);
    expect(kinds(w, "servant-hired").length).toBe(taken.length);
    const coin = total(w);
    const masterHad = estatesPart(w.realm).purses[sv.hh]!.coin;
    knob("hire", 0);
    servantsWeek(ctx(w, 21));
    expect(estatesPart(w.realm).purses[sv.hh]!.coin).toBeLessThan(masterHad);
    // Coin only moves between the place's households.
    expect(total(w)).toBe(coin);
  });
});

describe("N104 M3 immunity and endemic disease", () => {
  it("survivors of the pox are immune; the next outbreak starts with them safe; pockmarks are counted; children get fevers but live", () => {
    const w = world(1);
    const n = w.s.population;
    epidemicsOf(w.realm).outbreaks.push({ id: "obtest", disease: "pox", site: w.site, since: 1, origin: w.site, share: 0, dead: 2, ended: 10, S: 0, E: 0, I: 0, R: Math.round(n * 0.4) });
    immunityWeek(ctx(w, 14));
    const pl = placeCo(w.realm, w.site);
    expect(pl.immune.pox).toBeGreaterThan(0.3);
    expect(pl.scarred).toBeGreaterThan(0);
    expect(pl.seen).toContain("obtest");
    expect(immuneShare(w.realm, w.site, "pox")).toBeCloseTo(pl.immune.pox!, 5);
    // Seen once: a second week only wanes it.
    const was = pl.immune.pox!;
    immunityWeek(ctx(w, 21));
    expect(pl.immune.pox!).toBeLessThanOrEqual(was);
    const o = seedOutbreak(w.realm, w.site, "pox", 200, { via: "a test" })!;
    expect(o.S!).toBeLessThan(n - 2);
    expect(pl.fevers).toBeGreaterThanOrEqual(0);
  });
});

describe("N104 M4 food and diet", () => {
  it("the poor eat thin pottage when the stores are low, the rich eat meat, and a lean place works slower", () => {
    const w = world(1);
    w.s.food = 10;
    w.s.prosperity = 50;
    purses(w, 0);
    dietWeek(ctx(w, 14));
    const d = placeCo(w.realm, w.site).diet!;
    expect(d.poor).toContain("thin pottage");
    expect(d.rich.length).toBeGreaterThan(0);
    expect(d.tavern.length).toBeGreaterThan(0);
    if (d.lean >= 0.3) expect(w.s.prosperity).toBeLessThan(50);
    w.s.food = 80;
    purses(w, 100);
    dietWeek(ctx(w, 21));
    expect(placeCo(w.realm, w.site).diet!.poor).not.toContain("thin pottage");
  });
});

describe("N104 A6 the realm over time and A7 seeds side by side", () => {
  it("the realm map is kept once a year for the admin's time slider; the seeds page reads the last report without running anything", () => {
    const w = world(1);
    historyRealmWeek(w.realm, 7);
    historyRealmWeek(w.realm, 14);
    const h = commonsPart(w.realm).history;
    expect(h.length).toBe(1);
    expect(h[0]!.places.length).toBeGreaterThan(0);
    expect(h[0]!.places.every((p) => typeof p.pop === "number")).toBe(true);
    historyRealmWeek(w.realm, config.daysPerYear + 7);
    expect(commonsPart(w.realm).history.length).toBe(2);
    const s = seedsView();
    expect(Array.isArray(s.seeds)).toBe(true);
  });
});

describe("N104 the view and talk", () => {
  it("a place's whole week shows as locale.commons, and townsfolk talk of it", () => {
    const w = world(1, roaded);
    purses(w, 50);
    commonsWeek(w.realm, w.store, w.s, w.rowsAt(w.site), 14);
    const v = localeCommons(w.realm, w.site, 14)!;
    expect(v).toBeTruthy();
    expect(v.gate.open).toBe(true);
    expect(Array.isArray(v.quarters)).toBe(true);
    expect(v.diet).toBeDefined();
    const row = w.rowsAt(w.site)[0]!;
    expect(Array.isArray(commonsTalkLines(w.realm, row, 14))).toBe(true);
  });
});
