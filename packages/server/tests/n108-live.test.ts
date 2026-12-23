import { CrowdSim, type CrowdDay } from "@garden-of-eden/shared";
import { describe, expect, it, vi } from "vitest";
import type { Deed } from "../src/game/choice/types.js";
import { crowdDayAt } from "../src/game/events-calendar.js";
import { holdChoices, holdFire } from "../src/game/live/hold.js";
import { heldToday, livePlace, liveState, type LiveScene } from "../src/game/live/model.js";
import { liveAct, liveOffers } from "../src/game/live/player.js";
import { liveCast, setOut } from "../src/game/live/stage.js";
import { liveDue, liveTick, settleLive, type LiveEyes } from "../src/game/live/tick.js";
import { choiceDay, choosersOf } from "../src/game/choice/day.js";
import { marksToDraw } from "../src/game/marks/rules.js";
import { rosterFromStore } from "../src/game/realm/townsfolk.js";
import { siteMap } from "../src/web/sites.js";
import type { SavedWorld } from "../src/game/save.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { worldAt } from "./worlds.js";

/**
 * N108: what goes on where the player is goes on by the clock. A quarrel is walked to, stood through and watched, and has happened only
 * when it is over; the player can step in before that. A fire breaks out at an hour and burns by the hour.
 */
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const DAY = 2;

function setup() {
  const w = worldAt(1, 1);
  const ctx = { realm: w.realm, store: w.store };
  const site = w.start;
  const map = siteMap(w.realm.settlements[site]!, "village", w.realm);
  const roster = rosterFromStore(w.store.people, w.realm, site, map, DAY)!;
  const sim = new CrowdSim({ id: map.id, w: map.w, h: map.h, tiles: map.tiles, buildings: map.buildings, zones: map.zones } as never, roster);
  const today: CrowdDay = crowdDayAt({ day: DAY, realm: w.realm } as never, site);
  const lv = liveState(w.realm);
  lv.day = DAY;
  lv.hold = [site];
  const place = livePlace(w.realm, site);
  const eyes: LiveEyes = { site, sim, today };
  const world = { day: DAY, hour: 10, minute: 0, events: [], position: { x: 0, y: 0 }, player: { name: "Tester", hp: 40, maxHp: 40, renown: 0, attributes: { strength: 12, charisma: 12, endurance: 12, agility: 12, intelligence: 10 } } } as unknown as SavedWorld;
  return { w, ctx, site, map, sim, today, place, eyes, world };
}

/** Two people of the place who are about at ten and can be brought together, with a quarrel between them on its way. */
function quarrel(s: ReturnType<typeof setup>): LiveScene {
  const people = s.sim.roster.people.filter((p) => p.age >= 18);
  for (const a of people) for (const b of people) {
    if (a === b) continue;
    const deed: Deed = { kind: "confrontation", interaction: "humiliate", actor: a.id, target: b.id, details: `${a.name} had it out with ${b.name}`, importance: 3, why: [["an old wrong", 1]] };
    const sc: LiveScene = { id: `${DAY}:${a.id}`, who: a.id, target: b.id, at: 600, state: "waiting", action: "confront", deeds: [deed] };
    if (!setOut(s.sim, s.today, DAY, 600, sc)) continue;
    s.place.scenes = [sc];
    return sc;
  }
  throw new Error("nobody can meet");
}
const done = (s: ReturnType<typeof setup>, sc: LiveScene) => s.w.store.eventsAt(s.site, DAY, ["confrontation"]).filter((e) => e.actor === sc.who);

describe("N108 a day lived by the clock", () => {
  it("midnight leaves the day's choices for their hours, where the player is; whatever is left has happened by the next", () => {
    const s = setup();
    expect(heldToday(s.w.realm, s.site, DAY)).toBe(true);
    expect(heldToday(s.w.realm, s.site, DAY + 1)).toBe(false);
    // In a village some days nobody has anything on their mind: the first day somebody has.
    const day = [2, 3, 4, 5, 6, 7, 8].find((d) => choosersOf(s.ctx, s.site, d).length > 0)!;
    liveState(s.w.realm).day = day;
    expect(choiceDay(s.ctx, { site: s.site }, day).chose).toBe(0);
    holdChoices(s.ctx, s.site, day);
    expect(s.place.scenes.length).toBeGreaterThan(0);
    expect(s.place.scenes.every((x) => x.state === "waiting" && x.at >= 7 * 60 && x.at < 21.5 * 60)).toBe(true);
    expect(liveDue(s.w.realm, day, 7 * 60)).toBe(false);
    settleLive(s.ctx);
    expect(liveState(s.w.realm).places).toEqual({});
  });

  it("they walk to each other, stand in front of people, and it has happened only when it is over, at that hour", () => {
    const s = setup();
    const sc = quarrel(s);
    expect(sc.at).toBeGreaterThan(600);
    const spot = sc.spot!;
    const eyes = { ...s.eyes, at: spot };
    expect(liveTick(s.ctx, DAY, sc.at - 1, eyes)).toEqual([]);
    const begins = liveTick(s.ctx, DAY, sc.at, eyes);
    expect(begins.length).toBe(1);
    expect(sc.state).toBe("on");
    expect(done(s, sc)).toEqual([]);
    // Side by side on the map while it lasts.
    const today = { ...s.today, cast: liveCast(s.place, s.sim) };
    const at = (id: string) => s.sim.at(s.sim.person(id)!, DAY, sc.at + 3, today);
    expect(at(sc.who)).toMatchObject({ visible: true, ...{ x: sc.from!.x, y: sc.from!.y } });
    expect(at(sc.target!)).toMatchObject({ visible: true, x: spot.x, y: spot.y });
    expect(liveTick(s.ctx, DAY, sc.until!, eyes)[0]).toContain("had it out with");
    const e = done(s, sc);
    expect(e.length).toBe(1);
    expect(e[0]!.hour).toBe(Math.floor(sc.until! / 60));
  });

  it("stepping between them stops it; a poor try does not", () => {
    for (const [die, stopped] of [[0.99, true], [0, false]] as const) {
      const s = setup();
      const sc = quarrel(s);
      liveTick(s.ctx, DAY, sc.at, { ...s.eyes, at: sc.spot! });
      Object.assign(s.world, { hour: Math.floor(sc.at / 60), minute: sc.at % 60, position: { ...sc.spot! } });
      const offer = liveOffers(s.ctx, s.world, s.site)!;
      expect(offer.actions.map((a) => a.op)).toEqual(["livepart", "liveside", "liveside"]);
      const r = liveAct(s.ctx, s.world, s.site, "livepart", { scene: sc.id }, () => die);
      expect(r.ok).toBe(true);
      liveTick(s.ctx, DAY, 1439, s.eyes);
      expect(done(s, sc).length).toBe(stopped ? 0 : 1);
      expect(s.w.store.social.rel(sc.target!, "player")!.trust).toBeGreaterThan(0);
      expect(s.world.events!.some((e) => e.kind === "stepped-in")).toBe(true);
    }
  });

  it("a fire breaks out at its hour, burns where it can be seen, is fought by the place's own people, and leaves what a fire leaves", () => {
    const s = setup();
    holdFire(s.w.realm, s.site, DAY, 1);
    const f = s.place.fire!;
    expect(liveTick(s.ctx, DAY, f.at - 1, s.eyes)).toEqual([]);
    expect(liveTick(s.ctx, DAY, f.at, s.eyes)[0]).toMatch(/^Fire!/);
    expect(marksToDraw(s.w.realm, s.w.store, s.site, DAY, s.map).some((m) => m.kind === "burning")).toBe(true);
    expect(f.line!.every((id) => (s.w.store.people.get(id) as PersonRow).site === s.site)).toBe(true);
    expect(liveCast(s.place, s.sim).filter((c) => c.hold === "bucket").length).toBeGreaterThan(0);
    settleLive(s.ctx);
    expect(marksToDraw(s.w.realm, s.w.store, s.site, DAY, s.map).some((m) => m.kind === "burning")).toBe(false);
    const list = (s.w.realm.society!.disasters as { list: Array<{ kind: string; site: string; day: number }> }).list;
    expect(list.some((d) => d.kind === "fire" && d.site === s.site && d.day === DAY)).toBe(true);
  });
});
