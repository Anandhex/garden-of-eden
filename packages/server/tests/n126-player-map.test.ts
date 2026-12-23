import { tileOf } from "@garden-of-eden/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { WorldStore } from "../src/game/db.js";
import { grantFavour, offerFavour, quoteFavour } from "../src/game/favours.js";
import { placeKnown } from "../src/game/known/model.js";
import { cellOf, cellSeen, lookAbout, seeAlong } from "../src/game/road/chart.js";
import { learnPlace, mapOf, wildNear } from "../src/game/road/wildPlaces.js";
import { newWorld } from "../src/game/save.js";
import { createNpcState } from "../src/npc/state.js";
import type { NpcState, PlayerState } from "../src/npc/types.js";
import { materialisePeople } from "../src/store/materialise.js";
import { chartOf } from "../src/view/known/chart.js";
import { always, brena } from "./helpers.js";

/**
 * N126: the player's own map. It fills in as they walk, tells the visited from the merely known, and a friend can draw them the country
 * round. Nothing they don't know is in what the browser is sent.
 */
vi.setConfig({ testTimeout: 120_000 });
beforeEach(() => {
  config.realm = true;
});

function setup() {
  const store = new WorldStore(":memory:");
  const world = newWorld({}, loadCreatureTemplates(), always(0.5), 1);
  const realm = world.realm!;
  materialisePeople(realm, store.people, world.day);
  const p = world.player;
  const home = realm.settlements[p.site!]!;
  const at = { x: tileOf(home.pos.x), y: tileOf(home.pos.y) };
  const chart = (q = at) => chartOf(realm, p, q, world.day, 12);
  return { world, realm, p, at, chart };
}

const friend = (affection: number, relationship: number): NpcState => Object.assign(createNpcState(brena), { metBefore: true, affection, relationship });
const byKnown = (c: ReturnType<typeof chartOf>, known: string) => c.places.filter((x) => x.known === known);

describe("N126 the player's map", () => {
  it("fills in as they walk, and what they have seen stays on it", () => {
    const { realm, p, at, chart } = setup();
    const far = { x: at.x + 700, y: at.y };
    expect(cellSeen(p.map, cellOf(at.x), cellOf(at.y))).toBe(false);
    lookAbout(realm, p, at, 1, 12);
    expect(cellSeen(p.map, cellOf(at.x), cellOf(at.y))).toBe(true);
    expect(cellSeen(p.map, cellOf(far.x), cellOf(far.y))).toBe(false);
    const before = p.map!.cells!;
    lookAbout(realm, p, at, 1, 12);
    expect(p.map!.cells).toBe(before);
    seeAlong(p, { pts: [at, far], cum: [0, 700] }, 700);
    expect(cellSeen(p.map, cellOf(far.x), cellOf(far.y))).toBe(true);
    // Seen country is in capitals; from far off, the first cell is still on it.
    const c = chart(far);
    const row = c.rows[cellOf(at.y) - c.y0 / c.cell]!;
    expect(row[cellOf(at.x) - c.x0 / c.cell]).toMatch(/[A-Z]/);
  });

  it("negative tiles have cells of their own", () => {
    const { p } = setup();
    seeAlong(p, { pts: [{ x: -300, y: -300 }, { x: -299, y: -300 }], cum: [0, 1] }, 1);
    expect(cellSeen(p.map, cellOf(-300), cellOf(-300))).toBe(true);
    expect(cellSeen(p.map, cellOf(300), cellOf(300))).toBe(false);
  });

  it("a place is told of, then seen, then visited", () => {
    const { realm, p, at, chart } = setup();
    const x = wildNear(realm, at.x, at.y, 2500)[0]!;
    const how = () => chart().places.find((q) => q.id === x.id)?.known;
    expect(how()).toBeUndefined();
    learnPlace(p, x, "told", 1);
    expect(how()).toBe("told");
    seeAlong(p, { pts: [{ x: x.x, y: x.y }, { x: x.x + 1, y: x.y }], cum: [0, 1] }, 1);
    expect(how()).toBe("seen");
    lookAbout(realm, p, { x: x.x, y: x.y }, 3, 12);
    expect(how()).toBe("been");
    expect(mapOf(p).been![x.id]).toBe(3);
  });

  it("sends nothing the player doesn't know, and looking changes nothing", () => {
    const { realm, p, chart } = setup();
    const was = JSON.stringify(p);
    const c = chart();
    expect(JSON.stringify(p)).toBe(was);
    for (const q of c.places) if (q.known !== "seen") expect(!!p.map?.pois[q.id] || placeKnown(p, q.id) !== null).toBe(true);
    // Only the ground round their feet: a new player's map is all but blank.
    expect(c.rows.join("").replace(/ /g, "").length).toBeLessThan(60);
    expect(Object.keys(realm.settlements).length).toBeGreaterThan(c.places.length);
  });
});

describe("N126 a map from a friend", () => {
  it("a stranger won't; a friend draws the country round, not visited, and is owed one", () => {
    const { world, p, chart } = setup();
    expect(quoteFavour(brena, friend(0, 0), world, "draw_map").ok).toBe(false);
    const st = friend(45, 45);
    expect(offerFavour(brena, st, world, "draw_map").ok).toBe(true);
    expect(grantFavour(brena, st, world).ok).toBe(true);
    expect(p.map!.sheets).toHaveLength(1);
    expect(st.owedFavours).toHaveLength(1);
    const c = chart();
    const drawn = byKnown(c, "map");
    expect(drawn.length).toBeGreaterThan(3);
    expect(drawn.every((q) => q.note.includes(brena.name) || q.note.includes("map"))).toBe(true);
    // Its country is there, in small letters: known of, not seen.
    expect(c.rows.join("")).toMatch(/[a-z]{10}/);
    expect(quoteFavour(brena, st, world, "draw_map").ok).toBe(false);
  });

  it("a close friend draws more, in place of the old one, and asks nothing for it", () => {
    const { world, p } = setup();
    const st = friend(45, 45);
    offerFavour(brena, st, world, "draw_map");
    grantFavour(brena, st, world);
    const first = { reach: p.map!.sheets![0]!.reach, places: Object.keys(p.map!.pois).length };
    const near = friend(90, 90);
    expect(offerFavour(brena, near, world, "draw_map").ok).toBe(true);
    grantFavour(brena, near, world);
    expect(p.map!.sheets).toHaveLength(1);
    expect(p.map!.sheets![0]!.reach).toBeGreaterThan(first.reach);
    const places = Object.keys(p.map!.pois).length;
    expect(places).toBeGreaterThan(first.places);
    // A sketch by hand, not a survey.
    expect(places).toBeLessThan(100);
    expect(near.owedFavours).toHaveLength(0);
  });

  it("the save keeps the map as plain data", () => {
    const { realm, p, at } = setup();
    lookAbout(realm, p, at, 1, 12);
    const back = JSON.parse(JSON.stringify(p)) as PlayerState;
    expect(cellSeen(back.map, cellOf(at.x), cellOf(at.y))).toBe(true);
  });
});
