import { afterEach, describe, expect, it, vi } from "vitest";
import { WorldStore } from "../src/game/db.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import type { Pack } from "../src/game/realm/types.js";
import { setTuning } from "../src/catalog/tuning.js";
import { config } from "../src/config.js";
import { estatesPart } from "../src/game/estates/state.js";
import { ecologyOf, newRegion } from "../src/game/ecology/model.js";
import { forgetPacks } from "../src/game/realm/packIndex.js";
import { killBeast, seedPack } from "../src/game/realm/beasts.js";
import { plotsOf } from "../src/game/farm/fields.js";
import { placeSc } from "../src/game/statecraft/state.js";
import { seasonOf, weatherAtSite } from "../src/game/weather.js";
import { yearOf } from "@garden-of-eden/shared";
import { EVENT_KINDS } from "../src/game/events.js";
import { huCtx } from "../src/game/husbandry/ctx.js";
import { husbandryPart, placeHu } from "../src/game/husbandry/state.js";
import { plaguesRealmWeek, plaguesWeek } from "../src/game/husbandry/plagues.js";
import { animalsAt, animalsWeek } from "../src/game/husbandry/animals.js";
import { clearingWeek } from "../src/game/husbandry/clearing.js";
import { fallowWeek, forcedPlot } from "../src/game/husbandry/fallow.js";
import { climateRealmWeek, climateWeek, decadeOf, leanOf, snowLies } from "../src/game/husbandry/climate.js";
import { beastMind, beastsWeek } from "../src/game/husbandry/beasts.js";
import { minesWeek } from "../src/game/husbandry/mines.js";
import { winterWeek } from "../src/game/husbandry/winter.js";
import { crowdsOf, weatherLifeWeek } from "../src/game/husbandry/weatherlife.js";
import { nightDanger, nightWeek } from "../src/game/husbandry/night.js";
import { orchardsWeek, plantingsAt } from "../src/game/husbandry/orchards.js";
import { husbandryDay, husbandryWeek } from "../src/game/husbandry/day.js";
import { livingHerd } from "../src/game/husbandry/herd.js";
import { keptBy, localeMounts } from "../src/game/husbandry/mounts.js";
import { fireWanted } from "../src/view/frame.js";
import { beastCard, husbandryTalkLines, localeHusbandry } from "../src/game/husbandry/view.js";
import { worldAt } from "./worlds.js";

/**
 * N102, land and animals (plans/n102-land-and-animals.md). Each item is driven directly on a fresh realm with its people as rows, one part of
 * a place's week (or the realm's week) at a time; people are found by what they are, never by name. Rolls that are rare by design are forced
 * by their tuning knobs.
 */
vi.setConfig({ testTimeout: 120_000 });

const changed: string[] = [];
const knob = (k: string, v: number) => {
  changed.push(k);
  expect(setTuning({ key: `husbandry.${k}`, value: v }, 0, "test").ok).toBe(true);
};
afterEach(() => {
  for (const k of changed.splice(0)) setTuning({ key: `husbandry.${k}`, value: null }, 0, "test");
});

type R = ReturnType<typeof generateRealm>;
function world(seed = 1, pick?: (realm: R, store: WorldStore, id: string) => boolean, min = 60) {
  const { realm, store } = worldAt(seed, 1);
  const site = Object.keys(realm.settlements)
    .sort()
    .find((id) => store.people.count(id) >= min && !realm.settlements[id]!.way && (!pick || pick(realm, store, id)))!;
  expect(site).toBeDefined();
  const rowsAt = (at: string) => (store.people.loadSite(at, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && !r.captive);
  return { realm, store, site, rowsAt, s: realm.settlements[site]! };
}
type W = ReturnType<typeof world>;
const ctx = (w: W, day: number, at = w.site) => huCtx(w.realm, w.store, w.realm.settlements[at]!, w.rowsAt(at), day);
const kinds = (w: W, kind: string) => w.store.recentEvents({ limit: 5000 }).filter((e) => e.kind === kind);
const purses = (w: W, coin: number, o: { ox?: boolean } = {}, at = w.site) => {
  const e = estatesPart(w.realm);
  for (const r of w.rowsAt(at)) if (r.home !== null) e.purses[`hh:${at}:${r.home}`] = { coin, debt: 0, missed: 0, inc: 0, out: 0, rent: 0, tax: 0, week: 0, ...(o.ox ? { ox: true } : {}) };
};
/** The first day on or after `from` in a season. */
const dayIn = (season: string, from = 7): number => {
  let d = from;
  while (seasonOf(d) !== season) d++;
  return d;
};
/** A wolf pack living by a place (a copy of one of the realm's packs). */
const wolves = (w: W, o: Partial<Pack> = {}): Pack => {
  const p = { id: `pk_test_${Object.keys(w.realm.packs).length}`, species: "wolf", near: w.site, count: 5, cap: 8, tier: "F", alpha: null, bounty: 0, hunger: 0.6, ...o } as Pack;
  w.realm.packs[p.id] = p;
  forgetPacks(w.realm);
  return p;
};

describe("N102 X1 animal plagues and pests", () => {
  it("a murrain kills cattle and is carried along a road to a neighbour, which takes it up on its own week", () => {
    const w = world(1, (r, _s, id) => r.settlements[id]!.roads.some((x) => !!r.settlements[x] && !r.settlements[x]!.way));
    knob("murrain", 1);
    plaguesWeek(ctx(w, 14));
    const pl = placeHu(w.realm, w.site);
    expect(pl.pest?.kind).toBe("murrain");
    expect(pl.pest!.dead).toBeGreaterThan(0);
    expect(kinds(w, "murrain").length).toBe(1);
    expect(localeHusbandry(w.realm, w.site, 14)!.pest!.burning).toBe(true);
    knob("murrain", 0);
    knob("spread", 1);
    const to = w.s.roads.find((x) => !!w.realm.settlements[x] && !w.realm.settlements[x]!.way)!;
    placeHu(w.realm, to);
    plaguesRealmWeek(w.realm, 21);
    expect(placeHu(w.realm, to).caught?.kind).toBe("murrain");
    if (w.store.people.count(to) > 0) {
      plaguesWeek(ctx(w, 22, to));
      expect(placeHu(w.realm, to).pest?.from).toBe(w.site);
    }
  });
  it("rats get into a full granary and eat the stores", () => {
    const w = world(2);
    knob("murrain", 0);
    knob("rats", 1);
    w.s.food = 80;
    plaguesWeek(ctx(w, 14));
    expect(placeHu(w.realm, w.site).pest?.kind).toBe("rats");
    expect(w.s.food).toBeLessThan(80);
    expect(kinds(w, "granary-rats").length).toBe(1);
  });
});

describe("the herd: every beast has an id and an owner", () => {
  it("each head of cattle and sheep is named and belongs to a household; the ones a murrain takes are known, and lie till burned", () => {
    const w = world(1);
    knob("murrain", 0);
    husbandryWeek(w.realm, w.store, w.s, w.rowsAt(w.site), 14);
    const pl = placeHu(w.realm, w.site);
    const herd = pl.herd!;
    expect(livingHerd(pl, "cow").length).toBe(pl.cattle);
    expect(new Set(herd.map((b) => b.id)).size).toBe(herd.length);
    const nameOf = (id: string) => w.store.people.get(id);
    const seen = localeHusbandry(w.realm, w.site, 14, nameOf)!;
    expect(seen.beasts.length).toBeGreaterThan(0);
    for (const b of seen.beasts) {
      const card = beastCard(w.realm, b.id, 14, nameOf)!;
      expect(card.owner, b.id).toBeDefined();
      expect(card.body).toContain(card.owner!.name);
      expect(card.body).toContain(b.id);
      expect(b.tip).toContain(card.owner!.name);
    }
    expect(beastCard(w.realm, "cow-nowhere-1", 14)).toBeNull();
    const before = new Set(livingHerd(pl, "cow").map((b) => b.id));
    knob("murrain", 1);
    plaguesWeek(ctx(w, 21));
    const gone = pl.herd!.filter((b) => b.died === 21);
    expect(gone.length).toBe(pl.pest!.dead);
    for (const b of gone) expect(before.has(b.id) || b.born === 21).toBe(true);
    expect(livingHerd(pl, "cow").length).toBe(pl.cattle);
    expect(localeHusbandry(w.realm, w.site, 21)!.beasts.some((b) => b.dead)).toBe(true);
    // Two days on they are burned: no carcasses, no fire, though the murrain runs on.
    const later = localeHusbandry(w.realm, w.site, 23)!;
    expect(later.beasts.some((b) => b.dead)).toBe(false);
    expect(later.pest!.burning).toBe(false);
  });
  it("a horse, a hound or a wolf that comes with someone has an id of its own, the same each day, and its owner's name", () => {
    const w = world(1);
    const nameOf = (id: string) => w.store.people.get(id);
    const rider = w.rowsAt(w.site)[0]!;
    const [a, b] = keptBy(w.realm, "horse", rider.id, 2, 14, "being ridden", nameOf);
    expect(a!.id).not.toBe(b!.id);
    expect(a!.tip).toContain(rider.name);
    expect(keptBy(w.realm, "horse", rider.id, 1, 14, "being ridden", nameOf)[0]!.id).toBe(a!.id);
    const card = beastCard(w.realm, a!.id, 14, nameOf)!;
    expect(card.owner).toEqual({ id: rider.id, name: rider.name });
    expect(card.body).toContain(a!.id);
    // The lord's hounds, and the wolves of a real band at the edge.
    const lord = Object.values(w.realm.settlements).find((s) => s.leader && w.realm.figures[s.leader])!;
    estatesPart(w.realm).places[lord.id] = { ...estatesPart(w.realm).places[lord.id], hunt: 20 } as never;
    const hounds = localeMounts(w.realm, lord.id, 14, w.store)!.hunt!;
    expect(new Set(hounds.map((h) => h.id)).size).toBe(3);
    expect(hounds[0]!.tip).toContain(w.realm.figures[lord.leader!]!.name);
    const p = wolves(w);
    placeHu(w.realm, w.site).door = { n: 2, kind: "wolf", took: "a cow", day: 14, pack: p.id };
    const seen = localeMounts(w.realm, w.site, 14, w.store)!.wolves!;
    expect(seen.length).toBe(2);
    expect(beastCard(w.realm, seen[0]!.id, 14)!.body).toContain("Belongs to no one");
  });
  it("a fire outdoors burns in the dark, the cold and at meals, not on a mild afternoon", () => {
    expect(fireWanted(14, 1, "summer")).toBe(false);
    expect(fireWanted(12, 1, "spring")).toBe(false);
    expect(fireWanted(14, 1, "winter")).toBe(true);
    expect(fireWanted(18, 1, "summer")).toBe(true);
    expect(fireWanted(23, 0, "summer")).toBe(true);
  });
});

describe("N102 X2 domestic animals", () => {
  it("households keep named beasts; a family's ox dies and the purse loses it; horses are sold purse to purse", () => {
    const w = world(1);
    purses(w, 300, { ox: true });
    animalsWeek(ctx(w, 14));
    const oxen = animalsAt(w.realm, w.site).filter((a) => a.kind === "ox");
    expect(oxen.length).toBeGreaterThan(0);
    expect(oxen[0]!.name.length).toBeGreaterThan(0);
    expect(localeHusbandry(w.realm, w.site, 14)!.oxen.length).toBeGreaterThan(0);
    knob("ox_death", 1);
    animalsWeek(ctx(w, 21));
    expect(kinds(w, "ox-died").length).toBeGreaterThan(0);
    const dead = Object.values(husbandryPart(w.realm).animals).find((a) => a.kind === "ox" && a.died === 21)!;
    expect(estatesPart(w.realm).purses[dead.hh]!.ox).toBeUndefined();
    knob("ox_death", 0);
    // A horse sale: one household's horse to another's, the price moving between their purses (no coin made or lost).
    const st = husbandryPart(w.realm);
    const hhs = [...new Set(w.rowsAt(w.site).filter((r) => r.home !== null).map((r) => `hh:${w.site}:${r.home}`))].sort();
    st.animals.hx = { id: "hx", kind: "horse", name: "Bay", hh: hhs[0]!, site: w.site, lot: Number(hhs[0]!.split(":")[2]), born: 0, sex: "m" };
    const owners = () => Object.fromEntries(Object.values(st.animals).filter((a) => a.kind === "horse" && a.died === undefined).map((a) => [a.id, a.hh]));
    const total = () => Object.entries(estatesPart(w.realm).purses).filter(([k]) => k.startsWith(`hh:${w.site}:`)).reduce((n, [, p]) => n + p.coin, 0);
    animalsWeek(ctx(w, 28));
    const was = owners();
    const coin = total();
    knob("horse_sale", 1);
    knob("horse_theft", 0);
    animalsWeek(ctx(w, 35));
    const now = owners();
    expect(Object.keys(was).some((id) => now[id] !== undefined && now[id] !== was[id])).toBe(true);
    expect(total()).toBe(coin);
    expect(kinds(w, "horse-sold").length).toBeGreaterThan(0);
  });
});

describe("N102 X3 clearing and regrowth", () => {
  it("a growing place clears forest for a field (timber and deer go); a shrunken place's fields go back to scrub and woods", () => {
    const w = world(1);
    const r = (ecologyOf(w.realm).regions[w.site] ??= newRegion(w.realm, w.s));
    r.stock.timber = r.cap.timber;
    const t0 = r.stock.timber;
    knob("clear", 1);
    placeHu(w.realm, w.site).peak = 1;
    const day = dayIn("spring", 49);
    clearingWeek(ctx(w, day));
    const pl = placeHu(w.realm, w.site);
    expect(pl.cleared).toBe(1);
    expect(r.stock.timber).toBeLessThan(t0);
    expect(r.taken?.timber ?? 0).toBeGreaterThan(0);
    expect(localeHusbandry(w.realm, w.site, day)!.stumps).toBe(true);
    expect(kinds(w, "forest-cleared").length).toBe(1);
    pl.peak = w.rowsAt(w.site).length * 3;
    knob("regrow", 0.1);
    for (let k = 1; k <= 6 && pl.regrown === 0; k++) clearingWeek(ctx(w, day + 7 * k));
    expect(pl.regrown).toBe(1);
    expect(kinds(w, "scrub-returned").length).toBe(1);
  });
});

describe("N102 X4 tired soil and fallow", () => {
  it("a greedy lord forces the land (the fallow field is sown); years of it bring a poor decade", () => {
    const w = world(1, (r, _s, id) => !!r.settlements[id]!.leader && !!r.figures[r.settlements[id]!.leader!]?.alive);
    w.realm.figures[w.s.leader!]!.greed = 0.95;
    knob("forced", 0);
    const day = 14;
    const pl = placeHu(w.realm, w.site);
    pl.course = { year: yearOf(day, config.daysPerYear) - 1, rest: 0.08, forced: true, plots: [] };
    pl.forcedYears = 4;
    fallowWeek(ctx(w, day));
    expect(pl.course!.forced).toBe(true);
    expect(pl.poorUntil).toBeGreaterThan(day);
    expect(kinds(w, "land-forced").length).toBeGreaterThan(0);
    const year = yearOf(day, config.daysPerYear);
    const fallow = plotsOf(w.realm, w.s, day).filter((p) => p.kind !== "meadow" && p.kind !== "orchard" && p.kind !== "paddock" && (p.field + year) % 3 === 2);
    if (fallow.length > 0) expect(fallow.some((p) => forcedPlot(w.realm, w.site, year, p))).toBe(true);
    // A lord who keeps the course rests a third.
    w.realm.figures[w.s.leader!]!.greed = 0.1;
    w.s.food = 60;
    pl.course = { ...pl.course!, year: year - 1 };
    fallowWeek(ctx(w, day + 7));
    expect(pl.course!.forced).toBe(false);
    expect(localeHusbandry(w.realm, w.site, day + 7)!.fallow!.forced).toBe(false);
  });
});

describe("N102 X6 long climate swings", () => {
  it("decades lean warm or cold from the seed; a cold one keeps the snow later and costs the short ends of the growing season", () => {
    const w = world(1);
    const l = leanOf(w.realm, 3);
    expect(Math.abs(l)).toBeLessThanOrEqual(0.6 + 1e-9);
    expect(leanOf(w.realm, 3)).toBe(l);
    climateRealmWeek(w.realm, 14);
    expect(husbandryPart(w.realm).climate.decade).toBe(decadeOf(14));
    husbandryPart(w.realm).climate.lean = -0.6;
    const spring = dayIn("spring", 48);
    expect(snowLies(w.realm, spring)).toBe(true);
    expect(snowLies(w.realm, dayIn("summer", 48))).toBe(false);
    w.s.food = 50;
    climateWeek(ctx(w, spring));
    expect(w.s.food).toBeLessThan(50);
  });
});

describe("N102 X7 wild beasts that learn", () => {
  it("a pack hunted hard grows wary (timid, moved off); a named beast remembers who killed its own", () => {
    const w = world(1);
    const hunter = w.rowsAt(w.site).find((r) => !r.figure && r.job !== "child")!;
    const p = wolves(w);
    seedPack(w.store.beasts, w.realm, p, 10);
    const rows = w.store.beasts.living(p.id);
    killBeast(w.realm, w.store.beasts, rows[0]!.id, 12, "hunted", hunter.id);
    killBeast(w.realm, w.store.beasts, rows[1]!.id, 13, "hunted", hunter.id);
    // A leader risen since (a named beast): it remembers who killed its own.
    p.alpha = Object.values(w.realm.figures).find((f) => f.alive)!.id;
    knob("wary", 2);
    beastsWeek(ctx(w, 14));
    const m = beastMind(w.realm, p.id)!;
    expect(m.wary).toBeGreaterThan(14);
    expect(p.timid).toBeGreaterThan(14);
    expect(m.grudge).toContain(hunter.id);
    expect(placeHu(w.realm, w.site).wary).toContain(p.id);
    expect(kinds(w, "beast-wary").length).toBe(1);
    expect(husbandryTalkLines(w.realm, hunter, 14).some((x) => x.includes("snares"))).toBe(true);
  });
});

describe("N102 X8 mines that run out and are found", () => {
  it("a worked-out mine's prospectors strike a new vein: a boom; bad air lays a miner low", () => {
    const w = world(1);
    w.s.buildings.mine = 1;
    ecologyOf(w.realm).deposits[w.site] = { site: w.site, start: 100, ore: 0, closed: 5, prospecting: 3 };
    knob("strike", 1);
    minesWeek(ctx(w, 14));
    const d = ecologyOf(w.realm).deposits[w.site]!;
    expect(d.ore).toBeGreaterThan(0);
    expect(d.closed).toBeUndefined();
    const pl = placeHu(w.realm, w.site);
    expect(pl.mine).toBe("working");
    expect(pl.boom).toBeGreaterThan(14);
    expect(localeHusbandry(w.realm, w.site, 14)!.mine!.boom).toBe(true);
    expect(kinds(w, "vein-found").length).toBe(1);
    knob("strike", 0);
    d.ore = 0;
    minesWeek(ctx(w, 21));
    expect(pl.mine).toBe("out");
    const miner = w.rowsAt(w.site).find((r) => !r.figure && r.job !== "child")!;
    w.store.people.update(miner.id, { job: "miner" });
    d.ore = 50;
    knob("bad_air", 1);
    minesWeek(ctx(w, 28));
    expect(kinds(w, "bad-air").length).toBe(1);
  });
});

describe("N102 X9 hungry beasts at the door", () => {
  it("in a hard winter hungry wolves come to the edge of a place and take a dog or a cow; nobody is killed", () => {
    const w = world(1);
    husbandryPart(w.realm).climate.lean = -0.6;
    wolves(w);
    knob("door", 1);
    knob("bite", 1);
    const day = dayIn("winter", 48);
    const before = w.store.people.livingCount(w.site);
    winterWeek(ctx(w, day));
    const pl = placeHu(w.realm, w.site);
    expect(pl.door?.n).toBeGreaterThan(0);
    expect(kinds(w, "wolves-at-door").length).toBe(1);
    expect(kinds(w, "beast-bite").length).toBe(1);
    expect(w.store.people.livingCount(w.site)).toBe(before);
    expect(localeHusbandry(w.realm, w.site, day)!.door!.kind).toBe("wolf");
  });
});

describe("N102 X10 weather in daily life", () => {
  it("the week's weather is lived (rain, snow, heat); crowds follow today's weather to the tavern, the river or the sledding hill", () => {
    const w = world(1);
    weatherLifeWeek(ctx(w, 21));
    const pl = placeHu(w.realm, w.site);
    expect(pl.weather).toBeDefined();
    expect(pl.weather!.rain + pl.weather!.snow + pl.weather!.hot).toBeLessThanOrEqual(14);
    let wet = 1;
    while (wet < 400 && !["rain", "storm"].includes(weatherAtSite(w.realm, w.site, wet))) wet++;
    expect(crowdsOf(w.realm, w.site, wet)!.tavern).toBeGreaterThan(0);
    let snow = 1;
    while (snow < 400 && weatherAtSite(w.realm, w.site, snow) !== "snow") snow++;
    if (snow < 400) expect(crowdsOf(w.realm, w.site, snow)!.sled).toBeGreaterThan(0);
  });
});

describe("N102 X11 night is dangerous", () => {
  it("a walled place shuts its gates at dusk; beasts near make the night dangerous and bring a fright", () => {
    const w = world(1);
    w.s.buildings.walls = 1;
    wolves(w);
    const d = nightDanger(w.realm, w.s, 14);
    expect(d).toBeGreaterThanOrEqual(0);
    expect(d).toBeLessThanOrEqual(1);
    knob("night", 1);
    w.s.buildings.walls = 0;
    nightWeek(ctx(w, 14));
    const pl = placeHu(w.realm, w.site);
    expect(pl.danger).toBeGreaterThan(0);
    w.s.buildings.walls = 1;
    nightWeek(ctx(w, 21));
    expect(pl.gates).toBe(true);
    expect(localeHusbandry(w.realm, w.site, 21)!.night!.gates).toBe(true);
  });
});

describe("N102 X12 orchards and long plantings", () => {
  it("a household plants (coin out of its purse); years later it bears and feeds the stores; the enemy burns it in war", () => {
    const w = world(1);
    purses(w, 500);
    knob("plant", 1);
    orchardsWeek(ctx(w, 14));
    const p = plantingsAt(w.realm, w.site)[0]!;
    expect(p).toBeDefined();
    expect(estatesPart(w.realm).purses[p.hh]!.coin).toBe(480);
    expect(kinds(w, "planted").length).toBe(1);
    expect(localeHusbandry(w.realm, w.site, 14)!.plantings[0]!.grown).toBe(0);
    knob("plant", 0);
    for (const x of plantingsAt(w.realm, w.site)) {
      x.kind = "orchard";
      x.bears = 15;
    }
    const summer = dayIn("summer", 48);
    w.s.food = 50;
    orchardsWeek(ctx(w, summer));
    expect(p.bore).toBe(true);
    expect(w.s.food).toBeGreaterThan(50);
    expect(kinds(w, "orchard-bore").length).toBeGreaterThan(0);
    placeSc(w.realm, w.site).scorched = summer + 200;
    for (let k = 1; k <= 20 && p.burned === undefined; k++) orchardsWeek(ctx(w, summer + 7 * k));
    expect(p.burned).toBeDefined();
    expect(kinds(w, "orchard-burned").length).toBeGreaterThan(0);
  });
});

describe("N102 the whole", () => {
  it("runs through husbandryDay, is shown in the place view and the talk, and names its events", () => {
    const w = world(1);
    for (let d = 1; d <= 14; d++) husbandryDay(w.realm, w.store, d);
    const seen = Object.keys(husbandryPart(w.realm).places);
    expect(seen.length).toBeGreaterThan(0);
    expect(localeHusbandry(w.realm, seen[0]!, 14)).not.toBeNull();
    for (const k of ["murrain", "granary-rats", "crop-blight", "ox-died", "forest-cleared", "land-forced", "beast-wary", "vein-found", "wolves-at-door", "sledding", "night-scare", "planted", "orchard-burned"]) expect((EVENT_KINDS as readonly string[]).includes(k)).toBe(true);
    const r = w.rowsAt(w.site)[0]!;
    expect(Array.isArray(husbandryTalkLines(w.realm, r, 14))).toBe(true);
  });
});
