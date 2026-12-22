import { CrowdSim, type Journey } from "@garden-of-eden/shared";
import { describe, expect, it, vi } from "vitest";
import { crowdDayAt } from "../src/game/events-calendar.js";
import { alarmOf, battleNext, battleTick, FIGHTING, FORMING, groundOf, holdBattle, warCast } from "../src/game/live/battle.js";
import { livePlace, liveState } from "../src/game/live/model.js";
import { declareWar, warsDay } from "../src/game/realm/diplomacy.js";
import { rosterFromStore } from "../src/game/realm/townsfolk.js";
import { roadDataOf } from "../src/game/road/generateRoads.js";
import { armiesOf, type Army } from "../src/game/war/armies.js";
import { armyAt, armyTrips, marchOf, soldiersAt } from "../src/game/war/march.js";
import { siteMap } from "../src/web/sites.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { worldAt } from "./worlds.js";

/** N110: armies march by the roads, camp at the place they have come for, and fight there where the player can see it. */
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const DAY = 2;

function atWar(arrived: boolean) {
  const w = worldAt(1, 1);
  const { realm, store } = w;
  const site = w.start;
  const mine = realm.settlements[site]!.kingdom!;
  // Marched from the nearest big place, whoever's it is: what is tested is the road and the field, not whose quarrel it is.
  const home = Object.values(realm.settlements)
    .filter((s) => s.id !== site && !s.way && !s.abandoned && s.population > 150)
    .sort((a, b) => Math.hypot(a.pos.x - realm.settlements[site]!.pos.x, a.pos.y - realm.settlements[site]!.pos.y) - Math.hypot(b.pos.x - realm.settlements[site]!.pos.x, b.pos.y - realm.settlements[site]!.pos.y))[0]!;
  const foe = Object.keys(realm.kingdoms).filter((k) => k !== mine && !realm.kingdoms[k]!.fallen).sort()[0]!;
  const war = declareWar(realm, [`k:${foe}`], [`k:${mine}`], DAY - 1, "a test", { kind: "border", town: site } as never);
  const a: Army = {
    id: `army:${war.id}:${foe}`, war: war.id, party: `k:${foe}`, side: "attackers", since: 0, levy: {}, raised: { [home.id]: 12 }, status: "fighting",
    camp: { pos: { ...home.pos }, muster: home.id, target: site, supply: 10, morale: 70, marchDays: 1, arrived },
  };
  armiesOf(realm).push(a);
  const men = (store.people.loadSite(home.id, "full") as PersonRow[]).filter((r) => r.job !== "child" && !r.away && !r.persona).slice(0, 12);
  for (const r of men) store.people.update(r.id, { away: JSON.stringify({ journey: a.id, since: 0, purpose: "war", returns: true }) });
  return { ...w, ctx: { realm, store }, site, home: home.id, war, a, men: men.map((r) => r.id) };
}

describe("N110 war on the ground", () => {
  it("an army sets out by the road with its soldiers in column, and is somewhere on it until it gets there", () => {
    const s = atWar(false);
    armyTrips({ realm: s.realm, store: s.store, data: roadDataOf(s.realm), day: DAY, live: new Set(), ensure: () => {} });
    const j = marchOf(s.realm, s.a) as Journey;
    expect(j).toMatchObject({ kind: "army", id: s.a.id });
    expect(j.party.map((t) => t.person).sort()).toEqual([...s.men].sort());
    expect(j.path.at(-1)).toBe(s.site);
    expect(armyAt(s.realm, s.a, j.depart + 30)).toBeNull();
    // Asked again the next day, it is still the same march.
    armyTrips({ realm: s.realm, store: s.store, data: roadDataOf(s.realm), day: DAY + 1, live: new Set(), ensure: () => {} });
    expect(s.realm.journeys.filter((x) => (x as { id: string }).id === s.a.id).length).toBe(1);
  });

  it("a battle where the player is waits for its hour, is fought by the people who are there, and its dead lie where they fell", () => {
    const s = atWar(true);
    const { realm, store, site } = s;
    const lv = liveState(realm);
    lv.day = DAY;
    lv.hold = [site];
    // On a battle day the war leaves it for the clock.
    s.war.start = DAY - 7;
    for (let d = 0; d < 14 && !lv.places[site]?.battle; d++) {
      lv.day = DAY + d;
      warsDay(realm, DAY + d, () => 0.99);
    }
    expect(s.war.battles.length).toBe(0);
    const day = lv.day;
    const place = livePlace(realm, site);
    holdBattle(place, s.war.id, 700);
    const b = place.battle!;
    b.at = 700;
    expect(soldiersAt(store.people, realm, site, day * 1440).length).toBe(12);

    const map = siteMap(realm.settlements[site]!, "village", realm);
    const roster = rosterFromStore(store.people, realm, site, map, day)!;
    const sim = new CrowdSim({ id: map.id, w: map.w, h: map.h, tiles: map.tiles, buildings: map.buildings, zones: map.zones } as never, roster);
    const today = () => ({ ...crowdDayAt({ day, realm } as never, site), cast: warCast(s.ctx, site, day, sim, b), ...(alarmOf(b) ? { alarm: alarmOf(b)! } : {}) });
    const at = (id: string, m: number) => sim.at(sim.person(id)!, day, m, today());
    // In camp before it, near the camp.
    const g = groundOf(map as never)!;
    const camped = at(s.men[0]!, 9 * 60);
    expect(Math.hypot(camped.x - g.camp.x, camped.y - g.camp.y)).toBeLessThan(15);

    expect(battleNext(b)).toBe(700 - FORMING);
    expect(battleTick(s.ctx, site, day, 700 - FORMING, b, true)[0]).toMatch(/^Horns/);
    expect(battleTick(s.ctx, site, day, 700, b, true)[0]).toMatch(/lines meet/);
    expect(b.militia!.length).toBeGreaterThan(0);
    const line = [...b.attackers, ...b.militia!].map((id) => at(id, 730));
    expect(line.filter((p) => p.doing === "fighting").length).toBeGreaterThan(line.length * 0.7);
    // Everyone else is behind their door.
    const inIt = new Set([...b.attackers, ...b.defenders, ...b.militia!]);
    const others = roster.people.filter((p) => !inIt.has(p.id)).map((p) => at(p.id, 755));
    expect(others.filter((p) => !p.visible).length / others.length).toBeGreaterThan(0.8);
    expect(s.war.battles.length).toBe(0);

    battleTick(s.ctx, site, day, 700 + FIGHTING, b, true);
    expect(s.war.battles.length).toBe(1);
    expect(b.state).toBe("done");
    for (const id of b.fallen!.filter((x) => inIt.has(x) && sim.person(x))) expect(at(id, 1000)).toMatchObject({ doing: "lying dead", cast: { lying: true } });
    for (const o of realm.casualties) expect(o.who?.length ?? 0).toBeLessThanOrEqual(o.count);
  });
});
