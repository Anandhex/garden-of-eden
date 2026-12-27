/** Work that needs a bench, a table or a stall is done at one (view/stands.ts): never on open ground, never two at the same one. */
import { CrowdSim } from "@garden-of-eden/shared";
import { describe, expect, it, vi } from "vitest";
import { crowdDayAt } from "../src/game/events-calendar.js";
import { occasionsAt, withOccasions } from "../src/game/occasions/day.js";
import { stageOf } from "../src/game/occasions/ground.js";
import { rosterFromStore } from "../src/game/realm/townsfolk.js";
import { withYards } from "../src/game/town/dressing.js";
import { outsideDoor } from "../src/view/doors.js";
import { placeAll, placeOne } from "../src/view/stands.js";
import { siteMap } from "../src/web/sites.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { worldAt } from "./worlds.js";

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const day = 3;
function town() {
  const w = worldAt(1, 1);
  const s = Object.values(w.realm.settlements).find((x) => x.kind === "town" && !x.abandoned && !x.way)!;
  const map = siteMap(s, "village", w.realm);
  const roster = rosterFromStore(w.store.people, w.realm, s.id, map, day, (day - 1) * 1440)!;
  const sim = new CrowdSim(withYards({ id: map.id, w: map.w, h: map.h, tiles: map.tiles, buildings: map.buildings, zones: map.zones } as never, w.realm, s.id, map), roster);
  const today = withOccasions({ ...crowdDayAt({ day, realm: w.realm } as never, s.id), weather: "clear" }, occasionsAt(w.realm, w.store, s.id, day), stageOf(w.realm, s.id, map));
  return { sim, today };
}

describe("work stands", () => {
  const { sim, today } = town();

  it("puts each worker at a stand of their own, on ground they can stand on", () => {
    let working = 0;
    for (const minute of [8 * 60, 10 * 60, 13 * 60, 16 * 60]) {
      const { pos, stands } = placeAll(sim, day, minute, today);
      const ids = new Set(stands.map((s) => s.id));
      const taken = new Set<string>();
      for (const p of pos) {
        if (!p.stand) continue;
        working++;
        expect(ids.has(p.stand.id), p.doing).toBe(true);
        expect(taken.has(p.stand.id), `two at ${p.stand.id}`).toBe(false);
        taken.add(p.stand.id);
        expect(outsideDoor(sim.map.tiles, p.x, p.y), `${p.stand.id} at a door`).toBe(false);
        expect(Math.hypot(p.stand.x - p.x, p.stand.y - p.y), p.doing).toBeLessThan(1);
        expect(sim.stands(p.x, p.y), `${p.stand.id} on open ground`).toBe(true);
      }
    }
    expect(working).toBeGreaterThan(50);
  });

  it("keeps the stands where they are all day, and says the same of one person as of everyone", () => {
    const at = (minute: number) => JSON.stringify(placeAll(sim, day, minute, today).stands);
    expect(at(18 * 60)).toBe(at(8 * 60));
    const all = placeAll(sim, day, 10 * 60, today).pos;
    const i = all.findIndex((p) => p.stand);
    const one = placeOne(sim, sim.roster.people[i]!, day, 10 * 60, today);
    expect(one.stand?.id).toBe(all[i]!.stand!.id);
  });

  it("nobody stands right outside a door unless they are passing", () => {
    for (const minute of [9 * 60, 12 * 60, 19 * 60]) {
      const cast = new Set((today.cast ?? []).map((c) => c.id));
      placeAll(sim, day, minute, today).pos.forEach((p, i) => {
        if (p.visible && !p.moving && !cast.has(sim.roster.people[i]!.id)) expect(outsideDoor(sim.map.tiles, p.x, p.y), `${p.doing} at ${p.x},${p.y}`).toBe(false);
      });
    }
  });
});

describe("the way into a building", () => {
  it("is clear of those who work at a place, wherever in a place they stand and wander", () => {
    for (const seed of [2, 6, 7]) {
      const realm = generateRealm(seed, 1);
      for (const s of Object.values(realm.settlements).filter((x) => !x.abandoned && !x.way).slice(0, 12)) {
        const map = siteMap(s, "village", realm);
        for (const place of map.places) for (let i = 0; i < 6; i++) {
          const own = map.spotAt(place, `npc${i}`);
          if (!own) continue;
          expect(outsideDoor(map.tiles, own.x, own.y), `${s.name}, ${place}`).toBe(false);
          for (let k = 0; k < 12; k++) {
            const at = map.wanderSpot(place, `npc${i}`, k)!;
            expect(outsideDoor(map.tiles, at.x, at.y), `${s.name}, ${place}, wandering`).toBe(false);
          }
        }
      }
    }
  });
});
