import { CrowdSim, paceOf, type CrowdDay } from "@garden-of-eden/shared";
import { objectIndex } from "@garden-of-eden/shared/view";
import { describe, expect, it, vi } from "vitest";
import { crowdDayAt } from "../src/game/events-calendar.js";
import { lookOf, noticeCast, noticeTick } from "../src/game/live/notice.js";
import type { LivePlace } from "../src/game/live/model.js";
import { occasionsAt, withOccasions } from "../src/game/occasions/day.js";
import { stageOf } from "../src/game/occasions/ground.js";
import { bornMinute, deathOn, recordLifeEvent } from "../src/game/people/events.js";
import { rosterFromStore } from "../src/game/realm/townsfolk.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { countryFor, dressForHour, outfitFor, roomArt } from "../src/view/frame.js";
import { siteMap } from "../src/web/sites.js";
import { worldAt } from "./worlds.js";

/**
 * N123: how the street looks and moves. People walk at a pace of their own, loads are pushed from door to door, the dying have their last
 * hours and the newborn their first, the dead are carried out, and people look twice at a stranger with blood on them.
 */
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

type World = ReturnType<typeof worldAt>;
const townOf = (w: World): string => Object.values(w.realm.settlements).filter((s) => s.kind === "town" && !s.abandoned && !s.way).sort((a, b) => a.population - b.population || (a.id < b.id ? -1 : 1))[0]!.id;
const folkOf = (w: World, site: string): PersonRow[] => (w.store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && !r.persona && !r.figure && r.home !== null);

function placeAt(w: World, site: string, day: number, minute = 12 * 60) {
  const map = siteMap(w.realm.settlements[site]!, "village", w.realm);
  const roster = rosterFromStore(w.store.people, w.realm, site, map, day, (day - 1) * 1440 + minute)!;
  const sim = new CrowdSim({ id: map.id, w: map.w, h: map.h, tiles: map.tiles, buildings: map.buildings, zones: map.zones } as never, roster);
  const today: CrowdDay = withOccasions({ ...crowdDayAt({ day, realm: w.realm } as never, site), weather: "clear" }, occasionsAt(w.realm, w.store, site, day), stageOf(w.realm, site, map));
  const doing = (id: string, m = minute) => {
    const p = sim.person(id);
    return p ? sim.at(p, day, m, today).doing : null;
  };
  return { sim, today, roster, doing };
}

describe("N123 the street", () => {
  it("people walk at a pace of their own: the small, the old and the laden slower, and everyone in snow", () => {
    const of = (age: number) => paceOf({ id: "t_x_1", age });
    expect(of(30)).toBeGreaterThanOrEqual(5);
    expect(of(30)).toBeLessThan(7);
    expect(of(8)).toBeLessThan(of(30));
    expect(of(80)).toBeLessThan(of(65));
    expect(paceOf({ id: "t_x_1", age: 30 }, undefined, "handcart")).toBeLessThan(of(30));
    expect(paceOf({ id: "t_x_1", age: 30 }, { weather: "snow" })).toBeLessThan(of(30));
  });

  it("porters take loads from the gate and the market to the people who asked for them", () => {
    const w = worldAt(1, 1);
    const site = townOf(w);
    const { sim, today } = placeAt(w, site, 3);
    const porters = sim.roster.people.filter((p) => p.job === "porter" && today.tasks!.some((t) => t.hold === "handcart" && t.ids!.includes(p.id)));
    expect(porters.length).toBeGreaterThan(0);
    const seen = new Set<string>();
    for (const p of porters.slice(0, 5)) for (let m = 8 * 60; m < 18 * 60; m += 15) {
      const at = sim.at(p, 3, m, today);
      if (at.cast?.hold === "handcart") seen.add(at.doing);
    }
    expect([...seen].some((d) => /^bringing /.test(d))).toBe(true);
    // Whoever it is for lives here and works there.
    const names = new Set(sim.roster.people.map((p) => p.name));
    for (const d of seen) if (/^bringing /.test(d)) expect(names.has(d.replace(/^bringing .* to /, "")), d).toBe(true);
  });

  it("someone who dies in bed is there until their hour, and is carried out the next day", () => {
    const w = worldAt(1, 1);
    const site = townOf(w);
    const r = folkOf(w, site).find((x) => x.job !== "child")!;
    w.store.people.update(r.id, { death: JSON.stringify({ cause: "illness", day: 2, hour: 15, site }) });
    recordLifeEvent(w.realm, w.store, { kind: "funeral", actor: r.id, site, day: 2, details: `${r.name} was carried to the churchyard`, importance: 2 });
    expect(placeAt(w, site, 2, 9 * 60).doing(r.id)).toBe("in bed, dying");
    expect(placeAt(w, site, 2, 17 * 60).doing(r.id)).toBeNull();
    expect(occasionsAt(w.realm, w.store, site, 2).tasks.some((t) => t.hold === "bier")).toBe(false);
    const bear = occasionsAt(w.realm, w.store, site, 3).tasks.find((t) => t.hold === "bier")!;
    expect(bear.doing).toContain("to the grave");
    const next = placeAt(w, site, 3);
    expect(next.doing(r.id)).toBeNull();
    expect(next.sim.at(next.sim.person(bear.ids![0]!)!, 3, bear.from + 5, next.today).cast?.hold).toBe("bier");
  });

  it("neither the hour nor the minute of a birth or a death can be learned", () => {
    const realm = { seed: 1 };
    const births = Array.from({ length: 300 }, (_, i) => bornMinute(realm, `t_x_${i}`, 5));
    const deaths = Array.from({ length: 300 }, (_, i) => deathOn(realm, { id: `t_x_${i}`, death: JSON.stringify({ day: 5, hour: 7, cause: "illness" }) }, 5)!.minute);
    for (const l of [births, deaths]) expect(new Set(l.map((m) => m % 60)).size).toBeGreaterThan(50);
    expect(new Set(births.map((m) => Math.floor(m / 60))).size).toBe(24);
    expect(deaths.every((m) => m >= 420 && m < 480)).toBe(true);
  });

  it("a child born today is not there before its hour, and its mother is in labour", () => {
    const w = worldAt(1, 1);
    const site = townOf(w);
    const here = new Map(folkOf(w, site).map((x) => [x.id, x]));
    // A child whose hour falls in the day, so there is a before to look at.
    const [child, day] = [...here.values()].filter((x) => x.job === "child" && x.mother && here.has(x.mother)).flatMap((x) => [2, 3, 4, 5].map((d) => [x, d] as const)).find(([x, d]) => bornMinute(w.realm, x.id, d) > 11 * 60 && bornMinute(w.realm, x.id, d) < 20 * 60)!;
    w.store.people.update(child.id, { born_day: day });
    const e = recordLifeEvent(w.realm, w.store, { kind: "birth", actor: child.mother!, target: child.id, key: child.id, site, day, details: "a birth", importance: 3 });
    const born = bornMinute(w.realm, child.id, day);
    expect(Math.floor(born / 60)).toBe(e.hour);
    const before = placeAt(w, site, day, born - 60);
    expect(before.sim.person(child.id)).toBeUndefined();
    expect(before.doing(child.mother!)).toBe("in labour");
    const after = placeAt(w, site, day, born + 10);
    expect(after.sim.person(child.id)).toBeDefined();
    expect(after.doing(child.mother!)).toMatch(/^at home with little/);
  });

  it("people stop and look at blood, wounds and a blade, once each, and think the worse or the better of it", () => {
    const w = worldAt(1, 1);
    const site = townOf(w);
    const { sim, today } = placeAt(w, site, 2, 11 * 60);
    const out = sim.all(2, 660, today).map((at, i) => ({ at, p: sim.roster.people[i]! })).find((x) => x.at.visible && x.p.age > 14)!;
    const world = { day: 2, hour: 11, minute: 0, realm: w.realm, player: { hp: 10, maxHp: 10, equipment: { weapon: "iron sword" }, inventory: {} } } as never as Parameters<typeof lookOf>[0] & { player: { bloodiedAt?: number; hp: number; equipment: object } };
    expect(lookOf(world)).toBe("armed");
    world.player.equipment = {};
    expect(lookOf(world)).toBeNull();
    world.player.hp = 3;
    expect(lookOf(world)).toBe("wounded");
    const place: LivePlace = { scenes: [], fights: 0 };
    const eyes = { site, sim, today, world: world as never, at: { x: out.at.x, y: out.at.y } };
    const said = noticeTick({ realm: w.realm, store: w.store }, eyes, place, 660);
    expect(said).toHaveLength(1);
    const first = place.notices!.now!.who;
    const cast = noticeCast(place, sim);
    expect(sim.at(sim.person(first)!, 2, 661, { ...today, cast }).doing).toBe("looking at your wounds");
    // Nobody else for a while; then not the same one again.
    expect(noticeTick({ realm: w.realm, store: w.store }, eyes, place, 662)).toEqual([]);
    noticeTick({ realm: w.realm, store: w.store }, eyes, place, 675);
    expect(place.notices!.now!.who === first).toBe(false);
  });

  it("lights and hoods come out with the dark and the rain, and a shop's shelves show what there is to sell", () => {
    const actors = Array.from({ length: 40 }, (_, i) => ({ id: `t_${i}`, kind: "folk", x: 0, y: 0, look: { sprite: "people/body" }, label: "", flags: [] })) as never as Parameters<typeof dressForHour>[0];
    dressForHour(actors, { time: { weather: "rain", season: "summer" }, inside: null } as never, 0.2);
    expect(actors.filter((a) => a.look.hold === "lantern").length).toBeGreaterThan(10);
    expect(actors.filter((a) => a.look.life?.includes("hood")).length).toBeGreaterThan(20);
    const room = { inside: { furniture: [{ kind: "shelf", x: 1, y: 1 }, { kind: "counter", x: 2, y: 1 }] }, map: { tiles: [] } } as never;
    expect([0.05, 0.3, 0.7].map((n) => roomArt(room, 1, 1, n)[1])).toEqual([objectIndex("props/shelf_bare"), objectIndex("props/shelf"), objectIndex("props/shelf_full")]);
  });

  it("people dress for the season, the weather and the country", () => {
    const ids = Array.from({ length: 200 }, (_, i) => `t_${i}`);
    const share = (kind: string | undefined, time: { season: string; weather: string; snow?: boolean }, country?: "cold" | "hot") => ids.filter((id) => outfitFor(id, undefined, time as never, country) === kind).length / ids.length;
    const summer = { season: "summer", weather: "clear" };
    const winter = { season: "winter", weather: "clear" };
    expect(share("linen", summer)).toBeGreaterThan(0.4);
    expect(share("fur", summer) + share("wool", summer)).toBe(0);
    expect(share("linen", summer, "hot")).toBeGreaterThan(share("linen", summer));
    expect(share("linen", winter)).toBe(0);
    expect(share("fur", { ...winter, snow: true })).toBeGreaterThan(share("fur", winter));
    expect(share("cloak", { season: "autumn", weather: "rain" })).toBeGreaterThan(share("cloak", { season: "autumn", weather: "clear" }));
    expect(["snow", "mountain", "desert", "jungle", "plains", undefined].map(countryFor)).toEqual(["cold", "cold", "hot", "hot", undefined, undefined]);
    // The same person dresses the same way every time, and a guard keeps to the uniform.
    expect(ids.map((id) => outfitFor(id, undefined, winter as never))).toEqual(ids.map((id) => outfitFor(id, undefined, winter as never)));
    expect(outfitFor("t_1", "guard", { ...winter, snow: true } as never)).toBe("cloak");
    // Coats come off indoors, and nobody chooses for the player.
    const make = () => [...ids, "player"].map((id) => ({ id, kind: id === "player" ? "player" : "folk", x: 0, y: 0, look: { sprite: id === "player" ? "people/player" : "people/body" }, label: "", flags: [] })) as never as Parameters<typeof dressForHour>[0];
    const out = make();
    dressForHour(out, { time: winter, inside: null } as never, 1);
    expect(out.filter((a) => a.look.wear).length).toBeGreaterThan(150);
    expect(out.at(-1)!.look.wear).toBeUndefined();
    const inn = make();
    dressForHour(inn, { time: winter, inside: { kind: "inn" } } as never, 1);
    expect(inn.filter((a) => a.look.wear).length).toBe(0);
  });
});
