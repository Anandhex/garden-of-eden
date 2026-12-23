import { describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import type { Deed } from "../src/game/choice/types.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { WorldStore } from "../src/game/db.js";
import { holdChoices, holdFire } from "../src/game/live/hold.js";
import { liveState, peekLive } from "../src/game/live/model.js";
import { liveDue, liveTick, settleLive } from "../src/game/live/tick.js";
import { distance } from "../src/game/realm/generate.js";
import { newWorld } from "../src/game/save.js";
import { hashOf } from "../src/game/share/snapshots.js";
import { Town } from "../src/game/town.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { always, FakeProvider } from "./helpers.js";
import { worldAt } from "./worlds.js";

/** N121: the whole world lives by one clock, whoever is watching. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const DAY = 1;

/** A morning with the choices of a few places far from each other, and a fire in one, held for their hours. */
function morning() {
  const w = worldAt(1, 1);
  const ctx = { realm: w.realm, store: w.store };
  const sites = [...w.live].sort((a, b) => w.store.people.count(b) - w.store.people.count(a) || (a < b ? -1 : 1)).slice(0, 4);
  const lv = liveState(w.realm);
  lv.day = DAY;
  lv.hold = [...w.live];
  for (const site of sites) holdChoices(ctx, site, DAY);
  holdFire(w.realm, sites[1]!, DAY, 1);
  return { ...w, ctx, sites, lv };
}

describe("N121 one clock for the whole world", () => {
  it("a world lived minute by minute and one slept through come out the same", () => {
    const a = morning();
    expect(a.sites.reduce((n, s) => n + a.lv.places[s]!.scenes.length, 0)).toBeGreaterThan(20);
    for (let m = 0; m < 1440; m++) if (liveDue(a.realm, DAY, m)) liveTick(a.ctx, DAY, m, null);
    // Nothing is kept of what nobody saw.
    expect(a.sites.every((s) => a.lv.places[s]!.scenes.length === 0)).toBe(true);
    settleLive(a.ctx);
    const b = morning();
    settleLive(b.ctx);
    expect(hashOf(a.realm, a.store)).toBe(hashOf(b.realm, b.store));
  });

  it("what happens far away happens at its hour, and never before something earlier elsewhere", () => {
    const w = morning();
    const [late, early] = w.sites as [string, string];
    w.lv.places = {};
    const plant = (site: string, at: number) => {
      const [x, y] = (w.store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.job !== "child" && !r.persona && !r.away) as [PersonRow, PersonRow];
      const deed: Deed = { kind: "confrontation", interaction: "humiliate", actor: x.id, target: y.id, details: `${x.name} had it out with ${y.name}`, importance: 3, why: [["an old wrong", 1]] };
      w.lv.places[site] = { fights: 0, scenes: [{ id: `${DAY}:${x.id}`, who: x.id, target: y.id, at, state: "on", until: at, action: "confront", deeds: [deed] }] };
    };
    plant(late, 15 * 60 + 10);
    plant(early, 9 * 60 + 20);
    const at = (site: string) => w.store.eventsAt(site, DAY, ["confrontation"]).map((e) => e.hour);
    expect(liveDue(w.realm, DAY, 9 * 60)).toBe(false);
    liveTick(w.ctx, DAY, 9 * 60 + 20, null);
    expect([at(late), at(early)]).toEqual([[], [9]]);
    // Slept through together, they still come in the order of the day.
    plant(early, 10 * 60);
    const order: string[] = [];
    const keep = w.store.archiveEvent.bind(w.store);
    vi.spyOn(w.store, "archiveEvent").mockImplementation(((...args: Parameters<typeof keep>) => {
      order.push(JSON.stringify(args).includes('"hour":15') ? "late" : "early");
      return keep(...args);
    }) as typeof keep);
    liveTick(w.ctx, DAY, 20 * 60, null);
    expect(order.indexOf("late")).toBeGreaterThan(order.lastIndexOf("early"));
    expect(order).toContain("early");
    expect(at(late)).toEqual([15]);
  });

  it("the game holds every living place to the day's hours, not only those near the player", () => {
    Object.assign(config, { director: false, planning: false, realm: true });
    const templates = loadCreatureTemplates();
    const town = new Town({ personas: {}, creatureTemplates: templates, world: newWorld({}, templates, always(0.5), 1), llm: new FakeProvider(), generate: false, store: new WorldStore(":memory:") });
    const realm = town.world.realm!;
    // A handful living, the farthest from the player among them (the game itself has everyone living).
    const far = Object.keys(realm.settlements).filter((id) => id !== town.site()).sort((a, b) => distance(realm, town.site(), b) - distance(realm, town.site(), a) || (a < b ? -1 : 1));
    const living = [town.site(), ...far.slice(0, 5)];
    const was = config.peopleLive;
    config.peopleLive = living.join(",");
    town.passHours(24 - town.world.hour);
    const lv = peekLive(realm)!;
    expect(lv.day).toBe(town.world.day);
    config.peopleLive = was;
    expect(lv.hold).toEqual([...living].sort());
    expect(living.slice(1).some((id) => (lv.places[id]?.scenes.length ?? 0) > 0)).toBe(true);
  });
});
