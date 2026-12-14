import { afterEach, describe, expect, it, vi } from "vitest";
import { WorldStore } from "../src/game/db.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import type { Pack, RealmFaction } from "../src/game/realm/types.js";
import { setTuning } from "../src/catalog/tuning.js";
import { estatesPart } from "../src/game/estates/state.js";
import { grown } from "../src/game/liveness/common.js";
import { ITEM_TIERS } from "../src/game/items.js";
import { makeNotable } from "../src/game/items/notable.js";
import { recordLifeEvent } from "../src/game/people/events.js";
import { killPerson } from "../src/game/people/index.js";
import { jail } from "../src/game/law/trial.js";
import { calm, type Mood } from "../src/game/mood/model.js";
import { marketOf } from "../src/game/trade/model.js";
import { EVENT_KINDS } from "../src/game/events.js";
import { weekCtx } from "../src/game/justice/ctx.js";
import { racketsWeek } from "../src/game/justice/rackets.js";
import { gaolWeek } from "../src/game/justice/gaol.js";
import { stolenWeek } from "../src/game/justice/stolen.js";
import { watchWeek } from "../src/game/justice/watch.js";
import { swindlersWeek } from "../src/game/justice/swindlers.js";
import { kidnapWeek } from "../src/game/justice/kidnap.js";
import { punishWeek } from "../src/game/justice/punish.js";
import { bloodMoneyCustom, bloodWeek } from "../src/game/justice/blood.js";
import { informersWeek } from "../src/game/justice/informers.js";
import { blackWeek } from "../src/game/justice/black.js";
import { strikesWeek } from "../src/game/justice/strikes.js";
import { circuitsDay, courtsWeek } from "../src/game/justice/courts.js";
import { makeOutlaw, outlawsWeek } from "../src/game/justice/outlaws.js";
import { roadsWeek, shunnedRoads } from "../src/game/justice/roads.js";
import { crimeJusticeDay } from "../src/game/justice/day.js";
import { justiceTalkLines, localeJustice } from "../src/game/justice/view.js";
import { justicePart, roadId } from "../src/game/justice/state.js";

/**
 * N100, crime and justice (plans/n100-crime-and-justice.md). Each item is driven directly on a fresh realm with its people as rows, one
 * part of a place's week at a time; people are found by what they are, never by name. Rolls that are rare by design are forced by their
 * tuning knobs.
 */
vi.setConfig({ testTimeout: 120_000 });

const changed: string[] = [];
const knob = (k: string, v: number) => {
  changed.push(k);
  expect(setTuning({ key: `justice.${k}`, value: v }, 0, "test").ok).toBe(true);
};
afterEach(() => {
  for (const k of changed.splice(0)) setTuning({ key: `justice.${k}`, value: null }, 0, "test");
});

function world(seed = 1, pick?: (realm: ReturnType<typeof generateRealm>, store: WorldStore, id: string) => boolean) {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  const site = Object.keys(realm.settlements)
    .sort()
    .find((id) => store.people.count(id) >= 120 && (!pick || pick(realm, store, id)))!;
  const rowsAt = (at: string) => (store.people.loadSite(at, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && !r.captive);
  const rows = () => rowsAt(site);
  return { realm, store, site, rows, rowsAt, s: realm.settlements[site]! };
}
type W = ReturnType<typeof world>;
const ctx = (w: W, day: number, at = w.site) => weekCtx(w.realm, w.store, w.realm.settlements[at]!, w.rowsAt(at), day);
const adults = (w: W, day = 14, at = w.site) => w.rowsAt(at).filter((r) => grown(r, day) && !r.figure && r.job !== "child");
const kinds = (w: W, kind: string) => w.store.recentEvents({ limit: 5000 }).filter((e) => e.kind === kind);
const traits = (w: W, r: PersonRow, t: { honesty?: number; greed?: number; bravery?: number }) =>
  w.store.people.update(r.id, { traits: JSON.stringify({ ambition: 0.5, loyalty: 0.5, greed: t.greed ?? 0.5, bravery: t.bravery ?? 0.5, potential: ITEM_TIERS[0], ...(t.honesty !== undefined ? { honesty: t.honesty } : {}) }) });
/** Every household of a place with a purse of `coin`. */
const purses = (w: W, coin: number, at = w.site) => {
  const e = estatesPart(w.realm);
  for (const r of w.rowsAt(at)) if (r.home !== null) e.purses[`hh:${at}:${r.home}`] = { coin, debt: 0, missed: 0, inc: 0, out: 0, rent: 0, tax: 0, week: 0 };
};
const purseOf = (w: W, r: PersonRow, at = w.site) => estatesPart(w.realm).purses[`hh:${at}:${r.home}`];
const gang = (w: W, members: PersonRow[]) => {
  const id = `gang:${w.site}:1`;
  w.store.records.put({ id, kind: "gang", site: w.site, a: members[0]!.id, b: null, since: 1, status: "open", ended: null, data: { name: "the Rat Boys", leader: members[0]!.id, members: members.map((m) => m.id), turf: "the docks", jobs: 0, heat: 0.3, fights: 0, wins: 0 } });
  return id;
};
const faction = (w: W, f: Partial<RealmFaction> & { id: string; kind: RealmFaction["kind"] }) => {
  w.realm.factions[f.id] = { name: f.id, creed: "", leader: null, members: [], seat: w.site, branches: [], wealth: 500, founded: 0, stances: {}, ...f } as RealmFaction;
  return w.realm.factions[f.id]!;
};
const band = (w: W, o: Partial<Pack>) => {
  const p = { id: "band_test", species: "bandit", near: "", cell: "0:0", kind: "bandits", count: 5, cap: 10, tier: "D", alpha: null, bounty: 0, ...o } as Pack;
  w.realm.packs[p.id] = p;
  return p;
};

describe("N100 C2 protection rackets", () => {
  it("a gang calls on shops: some pay into the leader's household, those who refuse have their windows smashed; the thugs show", () => {
    const w = world();
    knob("racket", 1);
    knob("racket_shops", 4);
    const as = adults(w);
    gang(w, as.slice(0, 4));
    as.slice(10, 16).forEach((r, i) => w.store.people.update(r.id, { shop: 1000 + i }));
    purses(w, 50);
    racketsWeek(ctx(w, 14));
    const pl = justicePart(w.realm).places[w.site]!;
    expect(pl.thugs.length).toBe(4);
    expect(kinds(w, "protection").length + kinds(w, "shop-smashed").length).toBe(4);
    const v = localeJustice(w.realm, w.site, 14)!;
    expect(v.thugs.length).toBeGreaterThan(0);
  });
});

describe("N100 C3 gaols and escapes", () => {
  it("a prisoner's kin bring food to the grate; one with nobody goes hungry; a break-out runs to the woods", () => {
    const w = world();
    const as = adults(w);
    const withKin = as.find((r) => r.spouse && as.some((x) => x.id === r.spouse) && r.home !== null)!;
    const alone = as.find((r) => !r.spouse && !r.mother && !r.father && w.store.people.childrenOf(r.id).length === 0)!;
    purses(w, 50);
    jail(w.store, withKin, 100, 10, "theft");
    if (alone) jail(w.store, alone, 100, 10, "theft");
    const outlawed: string[] = [];
    gaolWeek(ctx(w, 14), (r) => outlawed.push(r.id));
    const pl = justicePart(w.realm).places[w.site]!;
    expect(pl.grate.length).toBe(1);
    if (alone) expect(pl.hungry).toBe(1);
    expect(localeJustice(w.realm, w.site, 14, w.store)!.gaol!.prisoners).toBeGreaterThanOrEqual(1);
    knob("breakout", 1);
    gaolWeek(ctx(w, 21), (r) => outlawed.push(r.id));
    expect(outlawed.length).toBeGreaterThanOrEqual(1);
    expect(kinds(w, "jailbreak").length).toBeGreaterThanOrEqual(1);
  });
});

describe("N100 C4 stolen goods that travel", () => {
  const nearMarket = (realm: ReturnType<typeof generateRealm>, store: WorldStore, id: string) =>
    realm.settlements[id]!.roads.some((n) => ["town", "city", "capital"].includes(realm.settlements[n]?.kind ?? "") && store.people.count(n) >= 50);
  it("a den lifts a named item, it turns up on a far stall, and someone from home knows it again", () => {
    const w = world(1, nearMarket);
    knob("steal", 1);
    knob("spot", 1);
    const as = adults(w);
    w.store.records.put({ id: `den:${w.site}`, kind: "den", site: w.site, a: null, b: null, since: 1, status: "open", ended: null, data: { guild: "thieves_t", stash: 0, coin: 0, ranks: {}, heat: 0, thefts: 0, fenced: 0, arrests: 0 } });
    w.store.people.update(as[0]!.id, { faction: "thieves_t" });
    const owner = as[5]!;
    const item = makeNotable(w.realm, w.store, { base: "silver ring", tier: "C", holder: owner.id, holderName: owner.name, day: 1, how: "inherited", name: "the Wren Ring" });
    expect(item.holder).toBe(owner.id);
    stolenWeek(ctx(w, 14));
    // The den lifts one of the place's named items (this one, or another a townsperson holds).
    const stall = Object.values(justicePart(w.realm).stalls)[0]!;
    expect(stall).toBeDefined();
    expect(stall.at).not.toBe(w.site);
    expect(w.store.notables.get(stall.item)!.holder).toBe(`site:${stall.at}`);
    expect(localeJustice(w.realm, stall.at, 15)!.stall!.item).toBe(stall.name);
    stolenWeek(ctx(w, 21, stall.at));
    expect(stall.seen ?? stall.sold).toBeDefined();
    if (stall.seen) expect(w.store.notables.get(stall.item)!.holder).toBe(stall.owner);
  });
});

describe("N100 C5 a watch that can be bought", () => {
  it("a greedy guard takes the guild's coin and the gang cools; a crooked captain is found out and replaced", () => {
    const w = world();
    const as = adults(w);
    const g = gang(w, as.slice(0, 4));
    faction(w, { id: "thieves_c5", kind: "guild", trade: "thieves", wealth: 500 });
    const guards = as.slice(10, 13);
    for (const r of guards) w.store.people.update(r.id, { job: "guard" });
    traits(w, guards[0]!, { honesty: 0.05, greed: 0.95 });
    traits(w, guards[1]!, { honesty: 0.9 });
    traits(w, guards[2]!, { honesty: 0.9 });
    purses(w, 10);
    watchWeek(ctx(w, 14));
    const pl = justicePart(w.realm).places[w.site]!;
    expect(pl.captain).toBeDefined();
    if (pl.pocketed > 0) expect(localeJustice(w.realm, w.site, 14)!.watch!.pocketing).toBe(true);
    expect(w.store.records.get<{ heat: number }>(g)!.data.heat).toBeLessThanOrEqual(0.3);
    pl.captain = { id: guards[0]!.id, name: guards[0]!.name, crooked: true, since: 1 };
    knob("found_out", 1);
    watchWeek(ctx(w, 21));
    expect(pl.captain?.crooked ?? false).toBe(false);
    expect(w.store.records.list("case").some((c) => c.b === guards[0]!.id)).toBe(true);
  });
});

describe("N100 C6 swindlers on the road", () => {
  it("a sly one takes to the road, gulls a few where they work and moves on", () => {
    const w = world();
    knob("swindler", 1);
    knob("caught", 0);
    const sly = adults(w)[3]!;
    traits(w, sly, { honesty: 0.01 });
    w.store.people.update(sly.id, { shop: null, job: "labourer" });
    purses(w, 30);
    swindlersWeek(ctx(w, 14));
    const sw = Object.values(justicePart(w.realm).swindlers)[0]!;
    expect(sw).toBeDefined();
    swindlersWeek(ctx(w, 21));
    expect(sw.gulled).toBeGreaterThan(0);
    expect(sw.at === w.site ? w.s.roads.length : 1).toBeGreaterThan(0);
    expect(kinds(w, "swindle").length).toBeGreaterThanOrEqual(2);
  });
});

describe("N100 C7 kidnap and ransom", () => {
  it("a band that raided carries one off with a ransom note; the family pays (or the men ride out) and they come home", () => {
    const w = world();
    knob("take", 1);
    knob("rescue", 1);
    band(w, { foe: w.site, lastAttack: 10 });
    kidnapWeek(ctx(w, 14));
    const k = Object.values(justicePart(w.realm).captives)[0]!;
    expect(k).toBeDefined();
    expect(w.store.people.get(k.id)!.captive).toBeTruthy();
    expect(localeJustice(w.realm, w.site, 14)!.captives).toBe(1);
    purses(w, 1000);
    for (const r of adults(w).slice(20, 26)) w.store.people.update(r.id, { job: "guard" });
    kidnapWeek(ctx(w, 21));
    expect(["ransomed", "rescued"]).toContain(k.fate);
    expect(w.store.people.get(k.id)!.captive).toBeNull();
  });
});

describe("N100 C8 punishment in public", () => {
  it("the stocks draw a crowd that jeers or pities, and the place's mood moves", () => {
    const w = world();
    w.s.mood = calm();
    const r = adults(w)[7]!;
    recordLifeEvent(w.realm, w.store, { kind: "sentence", actor: r.id, site: w.site, day: 10, details: `${r.name} was put in the stocks for a day for petty theft`, importance: 3 });
    punishWeek(ctx(w, 14));
    const pl = justicePart(w.realm).places[w.site]!;
    expect(pl.punished?.kind).toBe("stocks");
    const m = w.s.mood as Mood;
    expect(m.anger + m.grief).toBeGreaterThan(0);
    expect(localeJustice(w.realm, w.site, 14)!.punished!.kind).toBe("stocks");
  });
});

describe("N100 C9 blood money", () => {
  it("where the custom allows, a killer's household pays the dead one's kin and the grievance is settled", () => {
    let w: W | null = null;
    for (let seed = 1; seed <= 6 && !w; seed++) {
      const x = world(seed);
      const s = Object.keys(x.realm.settlements).sort().find((id) => x.store.people.count(id) >= 80 && bloodMoneyCustom(x.realm, id));
      if (s) w = { ...x, site: s, s: x.realm.settlements[s]!, rows: () => x.rowsAt(s) };
    }
    if (!w) return; // no hill, steppe or forest culture in these worlds
    knob("settle", 1);
    const as = adults(w);
    const dead = as.find((r) => r.spouse && as.some((x) => x.id === r.spouse))!;
    const killer = as.find((r) => r.id !== dead.id && r.id !== dead.spouse && r.home !== dead.home && r.home !== null)!;
    purses(w, 200);
    expect(killPerson(w.realm, w.store, dead.id, { cause: "murder", day: 10, killer: killer.id })).toBe(true);
    bloodWeek(ctx(w, 14));
    expect(kinds(w, "blood-money").length).toBe(1);
    expect(purseOf(w, killer)!.coin).toBeLessThan(200);
    expect(localeJustice(w.realm, w.site, 14)!.blood!.amount).toBeGreaterThan(0);
  });
});

describe("N100 C10 informers", () => {
  it("the watch turns a gang hand and the gang buys a guard; an informer unmasked is beaten or turned out", () => {
    const w = world();
    knob("inform", 1);
    knob("unmask", 0);
    const as = adults(w);
    gang(w, as.slice(0, 4));
    const guard = as[12]!;
    w.store.people.update(guard.id, { job: "guard" });
    traits(w, guard, { honesty: 0.2, greed: 0.9 });
    informersWeek(ctx(w, 14));
    const inf = Object.values(justicePart(w.realm).informers);
    expect(inf.some((x) => x.side === "watch")).toBe(true);
    expect(inf.some((x) => x.side === "gang")).toBe(true);
    knob("unmask", 1);
    informersWeek(ctx(w, 21));
    expect(kinds(w, "informer-unmasked").length).toBeGreaterThanOrEqual(1);
    expect(localeJustice(w.realm, w.site, 21)!.informer).toBeDefined();
  });
});

describe("N100 C11 black markets", () => {
  it("dear bread opens a black market at the back doors, sold to households at a mark-up", () => {
    const w = world();
    const as = adults(w);
    w.store.people.update(as[2]!.id, { job: "merchant" });
    marketOf(w.realm, w.site).price.bread = 40;
    purses(w, 100);
    blackWeek(ctx(w, 14));
    const pl = justicePart(w.realm).places[w.site]!;
    expect(pl.black?.goods).toContain("bread");
    expect(kinds(w, "black-trade").length).toBe(1);
  });
});

describe("N100 E11 strikes and guild fights", () => {
  it("a guild under a heavy tax shuts its workshops; an outsider of the trade is fined", () => {
    const w = world();
    knob("strike", 1);
    const g = faction(w, { id: "guild_smiths_t", kind: "guild", trade: "smiths" });
    const as = adults(w);
    as.slice(0, 4).forEach((r, i) => w.store.people.update(r.id, { faction: g.id, job: "smith", shop: 2000 + i }));
    as.slice(4, 6).forEach((r, i) => w.store.people.update(r.id, { faction: null, job: "smith", shop: 2100 + i }));
    w.s.taxRate = 0.4;
    purses(w, 100);
    strikesWeek(ctx(w, 14));
    const pl = justicePart(w.realm).places[w.site]!;
    expect(pl.strike?.why).toBe("the tax");
    expect(localeJustice(w.realm, w.site, 14)!.strike).toBeDefined();
    expect(kinds(w, "strike").length).toBe(1);
  });
});

describe("N100 G3 travelling courts", () => {
  it("a serious case waits in gaol for the judge's circuit and is put before the court when the judge sits", () => {
    const w0 = world();
    circuitsDay(w0.realm, 7);
    const circuit = Object.values(justicePart(w0.realm).circuits).find((c) => c.towns.some((t) => w0.store.people.count(t) >= 60))!;
    expect(circuit).toBeDefined();
    const site = circuit.towns.find((t) => w0.store.people.count(t) >= 60)!;
    const w: W = { ...w0, site, s: w0.realm.settlements[site]!, rows: () => w0.rowsAt(site) };
    const accused = adults(w)[4]!;
    w.store.records.put({ id: "case:test:murder", kind: "case", site, a: null, b: accused.id, since: 10, status: "open", ended: null, data: { crime: "murder", accused: accused.id } });
    circuit.at = circuit.towns.find((t) => t !== site) ?? site;
    courtsWeek(ctx(w, 14));
    expect(w.store.records.get<{ assize?: number }>("case:test:murder")!.data.assize).toBeGreaterThan(1000);
    expect(w.store.records.open("jail", (j) => j.a === accused.id).length).toBe(1);
    circuit.at = site;
    circuit.arrived = 15;
    circuit.until = 40;
    courtsWeek(ctx(w, 21));
    expect(w.store.records.get<{ assize?: number }>("case:test:murder")!.data.assize).toBe(21);
    expect(kinds(w, "assize").length).toBe(1);
    expect(localeJustice(w.realm, site, 21)!.court!.judge).toBe(circuit.judgeName);
  });
});

describe("N100 G8 outlaws in the woods", () => {
  it("one with a price on their head takes to the woods, robs travellers, and may be pardoned", () => {
    const w = world();
    knob("outlaw", 1);
    knob("rob", 1);
    const r = adults(w)[6]!;
    recordLifeEvent(w.realm, w.store, { kind: "sentence", actor: r.id, site: w.site, day: 10, details: `${r.name} was put a price on for banditry`, importance: 3 });
    outlawsWeek(ctx(w, 14));
    const o = justicePart(w.realm).outlaws[r.id]!;
    expect(o).toBeDefined();
    expect(w.store.people.get(r.id)!.away).toContain("outlaw");
    expect(localeJustice(w.realm, w.site, 14)!.outlaws!.wanted[0]!.name).toBe(r.name);
    purses(w, 100);
    o.near = w.site;
    outlawsWeek(ctx(w, 21));
    expect(o.robbed + (o.fate ? 1 : 0)).toBeGreaterThan(0);
    if (!o.fate) {
      knob("pardon", 1);
      knob("rob", 0);
      outlawsWeek(ctx(w, 28));
      expect(o.fate).toBe("pardoned");
      expect(w.store.people.get(r.id)!.away).toBeNull();
    }
    expect(makeOutlaw(ctx(w, 35), adults(w, 35)[8]!, "for a test")).not.toBeNull();
  });
});

describe("N100 R7 road safety", () => {
  it("bands near make a road dangerous; the place sends a patrol; a deadly road is shunned", () => {
    const w = world(1, (realm, _s, id) => realm.settlements[id]!.roads.some((n) => n > id && !realm.settlements[n]!.way));
    knob("patrol_at", 0.05);
    knob("deadly_at", 0.1);
    band(w, { near: w.site, count: 6 });
    w.s.treasury = 1000;
    roadsWeek(ctx(w, 14));
    const to = w.s.roads.filter((n) => n > w.site && !w.realm.settlements[n]!.way).sort()[0]!;
    const rd = justicePart(w.realm).roads[roadId(w.site, to)]!;
    expect(rd.danger).toBeGreaterThan(0);
    expect(rd.patrol).toBe(21);
    expect(shunnedRoads(w.realm, undefined)?.has(roadId(w.site, to))).toBe(true);
    expect(localeJustice(w.realm, w.site, 14)!.road).toBeDefined();
  });
});

describe("N100 the realm's day, events, talk", () => {
  it("runs each place's week without error, keeps its event kinds known, and talks of a strike", () => {
    const w = world();
    for (const k of ["protection", "shop-smashed", "captive-taken", "assize", "outlawed", "road-patrol", "blood-money", "strike"]) expect(EVENT_KINDS).toContain(k);
    for (let d = 7; d <= 21; d++) crimeJusticeDay(w.realm, w.store, d);
    expect(justicePart(w.realm).places).toBeDefined();
    const pl = justicePart(w.realm).places[w.site] ?? (justicePart(w.realm).places[w.site] = { week: 21, thugs: [], smashed: [], grate: [], hungry: 0, pocketed: 0, fined: 0, waiting: 0 });
    const r = adults(w)[0]!;
    pl.strike = { guild: "g1", name: "the Weavers", until: 40, lots: [], why: "the tax", colour: 1 };
    expect(justiceTalkLines(w.realm, { ...r, faction: "g1" }, 22).some((l) => l.includes("the tax"))).toBe(true);
  });
});
