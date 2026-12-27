/**
 * N32: interiors and homes. Every door leads inside, to a map made from the building's kind and its household's class,
 * trade and wealth; the household is there when the crowd has them home (asleep in their beds at night); what they keep
 * is rolled the first time anyone touches the building, hidden things and a talker's secret letter among it; going into
 * a home uninvited is trespass, and whoever inside sees it shouts for the guard.
 */
import { CrowdSim, findPath, floorTiles, furnitureOn, interiorOf, interiorWalkable, doorstep, ITILE, type Snapshot } from "@garden-of-eden/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { WorldStore } from "../src/game/db.js";
import { roomSigns, solidWithFurniture } from "../src/view/frame.js";
import { checkGoodsBounds, enter, goodsOf, householdOf, interiorAt, lockedNow, makeWay, peopleInside, search, stepInside, take, type InsideCtx } from "../src/game/interior/inside.js";
import { syncBeasts } from "../src/game/realm/beasts.js";
import { figureTalkerId } from "../src/game/realm/notables.js";
import { newWorld } from "../src/game/save.js";
import { Town } from "../src/game/town.js";
import { materialisePeople } from "../src/store/materialise.js";
import { siteMap } from "../src/web/sites.js";
import { FakeProvider, always } from "./helpers.js";

vi.setConfig({ testTimeout: 180_000 });
beforeEach(() => {
  config.director = false;
  config.planning = false;
  config.realm = true;
});

const templates = loadCreatureTemplates();

function setup(seed = 1, kind?: "town" | "city") {
  const store = new WorldStore(":memory:");
  const world = newWorld({}, templates, always(0.5), seed);
  materialisePeople(world.realm!, store.people, world.day);
  syncBeasts(world.realm!, store.beasts, world.day);
  const town = new Town({ personas: {}, creatureTemplates: templates, world, llm: new FakeProvider(), store });
  const realm = world.realm!;
  const site = kind ? Object.values(realm.settlements).filter((x) => x.kind === kind && !x.abandoned).sort((a, b) => a.id.localeCompare(b.id))[0]!.id : world.player.site!;
  if (kind) world.player.site = site;
  const map = siteMap(realm.settlements[site]!, "village", realm);
  const roster = town.rosterAt(site, map, world.day)!;
  const sim = new CrowdSim({ id: map.id, w: map.w, h: map.h, tiles: map.tiles, buildings: map.buildings, zones: map.zones }, roster);
  const ctx = (hour: number, minute = 0): InsideCtx => ({
    realm,
    store,
    player: world.player,
    day: world.day,
    hour,
    minute,
    seed: realm.seed,
    map,
    sim,
    crowdDay: { weather: "clear", festival: false },
    personas: town.personas,
    relationship: (id) => town.agents[id]?.state.relationship ?? 0,
    world,
  });
  return { store, world, town, realm, site, map, roster, sim, ctx };
}

describe("N32 step 2: interiors as different as their owners", () => {
  it("a serf's hovel and a merchant's house differ in size, rooms and furnishing; the same house is the same twice", () => {
    const hovel = interiorOf(1, "x", 3, { kind: "house", style: "hovel", cls: "serf", wealth: 0 });
    const merchant = interiorOf(1, "x", 4, { kind: "house", style: "merchant", cls: "merchant", trade: "merchant", wealth: 2 });
    expect(merchant.w * merchant.h).toBeGreaterThan(hovel.w * hovel.h * 2);
    expect(merchant.rooms.length).toBeGreaterThan(hovel.rooms.length);
    expect(hovel.furniture.some((f) => f.kind === "straw")).toBe(true);
    expect(hovel.furniture.some((f) => f.kind === "bed")).toBe(false);
    expect(merchant.furniture.some((f) => f.kind === "strongbox" || f.kind === "desk")).toBe(true);
    expect(Math.max(...merchant.furniture.map((f) => f.quality))).toBeGreaterThan(Math.max(...hovel.furniture.map((f) => f.quality)));
    expect(interiorOf(1, "x", 4, { kind: "house", style: "merchant", cls: "merchant", trade: "merchant", wealth: 2 })).toEqual(merchant);
    // The door is reachable from inside: the tile before it is floor.
    expect(interiorWalkable(merchant, merchant.door.x, merchant.door.y - 1)).toBe(true);
  });

  it("a town's own hovel and merchant's house come out as their households are", () => {
    const { ctx, map } = setup(1, "city");
    const c = ctx(12);
    const styles = new Map(map.buildings.map((b, i) => [b.style ?? b.kind, i]));
    const poor = styles.get("hovel") ?? styles.get("cottage");
    const rich = styles.get("merchant") ?? styles.get("craft");
    expect(poor).toBeDefined();
    expect(rich).toBeDefined();
    const a = interiorAt(c, poor!);
    const b = interiorAt(c, rich!);
    expect(b.w * b.h).toBeGreaterThan(a.w * a.h);
    expect(householdOf(c, rich!).wealth).toBeGreaterThanOrEqual(householdOf(c, poor!).wealth);
  });
});

describe("N32 step 7: homes show fortune", () => {
  it("the same house after a good year has better things than in a famine; its rooms stay where they are", () => {
    const { ctx, map, realm, site } = setup(1, "city");
    const s = realm.settlements[site]!;
    const c = ctx(12);
    const house = map.buildings.findIndex((b, i) => (b.style === "cottage" || b.style === "craft") && householdOf(c, i).members.length > 0);
    expect(house).toBeGreaterThanOrEqual(0);
    s.prosperity = 85;
    s.food = 90;
    const good = householdOf(c, house);
    const rich = interiorAt(c, house);
    s.prosperity = 20;
    s.food = 5;
    const lean = householdOf(c, house);
    const bare = interiorAt(c, house);
    expect(good.wealth).toBeGreaterThan(lean.wealth);
    expect([rich.w, rich.h, rich.rooms.length]).toEqual([bare.w, bare.h, bare.rooms.length]);
    const worth = (x: typeof rich) => x.furniture.reduce((a, f) => a + f.quality, 0);
    expect(worth(rich)).toBeGreaterThan(worth(bare));
  });
});

describe("N32 steps 1 and 4: going in, and who is there", () => {
  it("the inn is open: in by the door, out by the door", () => {
    const { ctx, map, world } = setup(1);
    const inn = map.buildings.findIndex((b) => b.kind === "inn");
    expect(inn).toBeGreaterThanOrEqual(0);
    const c = ctx(12);
    const r = enter(c, inn);
    expect(r.ok).toBe(true);
    expect(world.player.inside?.building).toBe(inn);
    expect(world.player.inside?.trespass).toBeUndefined();
    // Walk back to the door, on whichever side of the inn it is: one step, and out.
    const int = interiorAt(c, inn);
    const [dx, dy] = [int.door.x - world.player.inside!.x, int.door.y - world.player.inside!.y];
    expect(Math.abs(dx) + Math.abs(dy)).toBe(1);
    expect(stepInside(c, dx, dy).out).toBe(true);
    expect(world.player.inside).toBeUndefined();
  });

  it("at two in the morning the family is asleep in its beds; at noon a worker isn't home", () => {
    const { ctx, map, roster } = setup(1);
    const homes = new Map<number, number>();
    for (const p of roster.people) if (p.home !== undefined && p.job !== "guard") homes.set(p.home, (homes.get(p.home) ?? 0) + 1);
    const house = [...homes.entries()].filter(([i]) => map.buildings[i]?.kind === "house").sort((a, b) => b[1] - a[1])[0]![0];
    const night = ctx(2);
    const int = interiorAt(night, house);
    const inside = peopleInside(night, house, int);
    expect(inside.length).toBeGreaterThan(0);
    for (const p of inside) {
      expect(p.doing).toBe("asleep");
      expect(int.furniture.some((f) => (f.kind === "bed" || f.kind === "straw") && f.x === p.x && f.y === p.y)).toBe(true);
    }
    const workers = roster.people.filter((p) => p.home === house && ["farmer", "labourer", "smith", "miner", "porter"].includes(p.job)).map((p) => p.id);
    if (workers.length > 0) expect(peopleInside(ctx(11), house).some((p) => workers.includes(p.id))).toBe(false);
  });
});

describe("G7 Part B: up the stairs", () => {
  it("in the inn, walking onto the stairs goes up; upstairs is its own floor; walking on and back onto them comes down", () => {
    const { ctx, map, world } = setup(1);
    const inn = map.buildings.findIndex((b) => b.kind === "inn");
    const c = ctx(12);
    expect(enter(c, inn).ok).toBe(true);
    const int = interiorAt(c, inn);
    expect(int.floors).toBe(2);
    const s = int.stairs!;
    // Stand beside the stairs on the ground floor (somewhere walkable), then step onto them.
    const ins = world.player.inside!;
    const beside = ([[0, 1], [1, 0], [-1, 0], [0, -1]] as const).find(([dx, dy]) => interiorWalkable(int, s.x + dx, s.y + dy, 0))!;
    ins.x = s.x + beside[0];
    ins.y = s.y + beside[1];
    const up = stepInside(c, -beside[0], -beside[1]);
    expect(up.ok).toBe(true);
    expect(up.lines[0]).toMatch(/up the stairs/);
    expect(world.player.inside!.floor).toBe(1);
    // Off them upstairs, and back on: down again.
    const off = ([[0, 1], [1, 0], [-1, 0], [0, -1]] as const).find(([dx, dy]) => interiorWalkable(int, s.x + dx, s.y + dy, 1))!;
    expect(stepInside(c, off[0], off[1]).ok).toBe(true);
    expect(world.player.inside!.floor).toBe(1);
    const down = stepInside(c, -off[0], -off[1]);
    expect(down.lines[0]).toMatch(/down the stairs/);
    expect(world.player.inside!.floor).toBeUndefined();
  });
});

describe("N32 step 5: belongings and hidden things", () => {
  it("a hidden letter in the head's desk is one of their real secrets; reading it, the player knows it", () => {
    const { ctx, map, realm, site, town, world, store } = setup(1);
    town.meetNotables(site);
    const head = figureTalkerId(realm.settlements[site]!.leader!);
    const persona = town.personas[head]!;
    expect(persona).toBeTruthy();
    // Their depth gives most heads a secret; one is written for this seed's head if not.
    if (persona.secrets.length === 0) persona.secrets.push({ id: "skim", about: "the tithe barn", text: "I keep back a tenth of the tithe for myself." });
    const secret = persona.secrets[0]!;
    const hall = map.buildings.findIndex((b) => ["hall", "manor", "palace", "castle"].includes(b.kind ?? ""));
    expect(hall).toBeGreaterThanOrEqual(0);
    const c = ctx(12);
    const goods = goodsOf(c, hall);
    const letter = goods.find((g) => g.item === "letter" && g.owner === head)!;
    expect(letter.ref).toBe(`secret:${head}:${secret.id}`);
    expect(letter.hidden).toBe(1);
    // Stand by the desk it's in, search until it's found, and take it.
    const int = interiorAt(c, hall);
    const desk = int.furniture.find((f) => f.slot?.id === letter.slot)!;
    world.player.attributes.perception = 20;
    world.player.inside = { site, building: hall, x: desk.x, y: desk.y + 1 };
    if (!interiorWalkable(int, desk.x, desk.y + 1)) world.player.inside = { site, building: hall, x: desk.x + 1, y: desk.y };
    let found = "";
    for (let d = 1; d < 12 && !found.includes("letter"); d++) {
      world.day = d;
      found = search(ctx(12)).join(" ");
    }
    expect(found).toContain("letter");
    const read = take(ctx(12), letter.slot, "letter").join(" ");
    expect(read).toContain(secret.text);
    expect(world.player.facts ?? []).toContain(`${head}.${secret.id}`);
    expect(store.goods.of(site, hall)!.some((g) => g.item === "letter")).toBe(false);
  });

  it("what lay in furniture that is gone goes into what the house has now", () => {
    const { ctx, map, store, site } = setup(1);
    const inn = map.buildings.findIndex((b) => b.kind === "inn");
    goodsOf(ctx(12), inn);
    store.goods.put(site, inn, [{ slot: "gone:1", item: "wool", qty: 3, hidden: 0, owner: null, ref: null }, { slot: "gone:2", item: "coin", qty: 40, hidden: 1, owner: null, ref: null }]);
    store.goods.refit(site, inn, [{ id: "a", hidden: false }, { id: "b", hidden: true }]);
    for (const cold of [false, true]) {
      if (cold) store.goods.dropCache();
      const rows = store.goods.of(site, inn)!;
      expect(rows.find((r) => r.item === "wool")).toMatchObject({ slot: "a", qty: 3 });
      expect(rows.find((r) => r.item === "coin" && r.slot === "b")!.qty).toBeGreaterThanOrEqual(40);
      expect(rows.some((r) => r.slot.startsWith("gone"))).toBe(false);
    }
  });

  it("goods are kept only for buildings someone touched", () => {
    const { ctx, map, store } = setup(1);
    expect(store.goods.touched()).toBe(0);
    goodsOf(ctx(12), map.buildings.findIndex((b) => b.kind === "inn"));
    expect(store.goods.touched()).toBe(1);
    expect(checkGoodsBounds(store)[0]!.ok).toBe(true);
  });
});

describe("N32 step 6: trespass", () => {
  it("a merchant's door is locked; picked in the evening, a servant inside sees the intruder and the guard is called", () => {
    const { ctx, map, world, roster } = setup(1, "city");
    // A locked house with a servant or slave of the household living in it.
    const watched = map.buildings.findIndex((b, i) => ["house", "manor", "hall", "palace", "castle"].includes(b.kind ?? "") && roster.people.some((p) => p.home === i && (p.job === "servant" || p.cls === "slave")) && lockedNow(householdOf(ctx(21), i), 21, true));
    expect(watched).toBeGreaterThanOrEqual(0);
    expect(enter(ctx(21, 30), watched).locked).toBe(true);
    world.player.skills.lockpicking = 5;
    world.player.attributes.agility = 20;
    let lines: string[] = [];
    for (let d = 1; d < 30 && !(world.player.crimes ?? []).some((x) => x.kind === "trespass"); d++) {
      world.day = d;
      for (const h of [19, 20, 21]) {
        delete world.player.inside;
        lines = enter({ ...ctx(h, 10), day: d }, watched, true).lines;
        if ((world.player.crimes ?? []).some((x) => x.kind === "trespass")) break;
      }
    }
    const crime = (world.player.crimes ?? []).find((x) => x.kind === "trespass")!;
    expect(crime).toBeTruthy();
    expect(lines.join(" ")).toContain("shouts for the guard");
    expect(world.player.bounty).toBeGreaterThan(0);
    const ev = (world.events ?? []).find((e) => e.id === crime.event)!;
    expect(ev.kind).toBe("trespass");
    expect(ev.witnesses?.length).toBe(1);
  });

  it("a hovel is never locked; a cottage is at night", () => {
    expect(lockedNow({ kind: "house", style: "hovel", cls: "serf", wealth: 0 }, 2, false)).toBe(false);
    expect(lockedNow({ kind: "house", style: "cottage", cls: "commoner", wealth: 1 }, 2, true)).toBe(true);
    expect(lockedNow({ kind: "house", style: "cottage", cls: "commoner", wealth: 1 }, 12, true)).toBe(false);
    expect(lockedNow({ kind: "inn", wealth: 1 }, 2, true)).toBe(false);
  });
});

describe("every room can be walked into", () => {
  const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
  const kinds = [
    ...["inn", "smithy", "temple", "hall", "manor", "palace", "castle", "guildhall", "barracks", "granary", "market"].map((kind) => ({ kind, cls: "commoner" })),
    ...([["hovel", "serf"], ["cottage", "commoner"], ["cottage", "serf"], ["cottage", "gentry"], ["craft", "artisan"], ["merchant", "merchant"]] as const).map(([style, cls]) => ({ kind: "house", style, cls })),
  ];

  it.each(kinds)("$kind $style $cls: from the door, all the floor and every piece of furniture can be reached, upstairs too", (h) => {
    const cut: string[] = [];
    for (let i = 0; i < 60; i++) {
      const int = interiorOf(1, `site:${i}`, i % 40, { ...h, trade: ["smith", "weaver", "baker"][i % 3]!, wealth: i % 4 });
      expect(int.floors > 1).toBe(["inn", "hall", "manor", "palace", "castle", "guildhall"].includes(h.kind) || ("style" in h && (h.style === "craft" || h.style === "merchant")));
      for (let floor = 0; floor < int.floors; floor++) {
        const from = floor ? int.stairs! : { x: int.door.x, y: int.door.y - 1 };
        // The stairs lead off the floor, so they are no way across it.
        const open = (x: number, y: number) => interiorWalkable(int, x, y, floor) && floorTiles(int, floor)[y * int.w + x] === ITILE.floor;
        const seen = new Set([`${from.x},${from.y}`]);
        const next = [from];
        while (next.length) {
          const p = next.pop()!;
          for (const [dx, dy] of SIDES) {
            const q = { x: p.x + dx, y: p.y + dy };
            if (seen.has(`${q.x},${q.y}`) || !open(q.x, q.y)) continue;
            seen.add(`${q.x},${q.y}`);
            next.push(q);
          }
        }
        for (let y = 0; y < int.h; y++) for (let x = 0; x < int.w; x++) if (open(x, y) && !seen.has(`${x},${y}`)) cut.push(`${i}/${floor}: floor ${x},${y}`);
        for (const f of furnitureOn(int, floor)) if (!SIDES.some(([dx, dy]) => seen.has(`${f.x + dx},${f.y + dy}`))) cut.push(`${i}/${floor}: ${f.id}`);
        if (floor === 0) {
          expect(open(from.x, from.y)).toBe(true);
          if (!open(from.x, from.y - 1)) cut.push(`${i}: straight in from the door`);
        }
      }
    }
    expect(cut).toEqual([]);
  });

  it("a room is as big as its house, with the door where the house has it, whatever side that is", () => {
    const least = { hovel: 6, cottage: 12, craft: 20, merchant: 30 };
    for (const { w, h } of [{ w: 3, h: 2 }, { w: 4, h: 3 }, { w: 5, h: 3 }, { w: 5, h: 4 }, { w: 6, h: 5 }, { w: 7, h: 6 }])
      for (const [doors, out] of [[Array.from({ length: w }, (_, x) => ({ x, y: h - 1 })), { x: 0, y: 1 }], [Array.from({ length: w }, (_, x) => ({ x, y: 0 })), { x: 0, y: -1 }], [[{ x: 0, y: h >> 1 }].filter((d) => d.y < h - 1), { x: -1, y: 0 }], [[{ x: w - 1, y: h >> 1 }].filter((d) => d.y < h - 1), { x: 1, y: 0 }]] as const)
        for (const door of doors)
          for (const style of (["hovel", "cottage", "craft", "merchant"] as const).filter((k) => w * h >= least[k])) {
            const int = interiorOf(1, "x", door.x + door.y * 7, { kind: "house", style, cls: style === "hovel" ? "serf" : "commoner", wealth: 1, plot: { w, h, door } });
            expect([int.w, int.h]).toEqual([w + 2, h + 2]);
            // The floor is the tiles the house stands on; the door is in the ring of walls round them, straight out from the one outside.
            expect(int.door).toEqual({ x: door.x + 1 + out.x, y: door.y + 1 + out.y });
            const step = doorstep(int);
            expect(step).toEqual({ x: door.x + 1, y: door.y + 1 });
            expect(interiorWalkable(int, step.x, step.y)).toBe(true);
            expect(int.furniture.some((f) => f.kind === "bed" || f.kind === "straw")).toBe(true);
            for (const f of int.furniture) expect(f.x > 0 && f.y > 0 && f.x <= w && f.y <= h).toBe(true);
          }
  });

  it("a round tent is one room with all a house needs in it, on one floor", () => {
    for (const style of ["hovel", "cottage", "craft", "merchant"]) {
      const int = interiorOf(1, "x", 3, { kind: "house", style, cls: "commoner", wealth: 1, round: true });
      expect(int.rooms.length).toBe(1);
      expect(int.floors).toBe(1);
      expect(int.furniture.some((f) => f.kind === "bed" || f.kind === "straw")).toBe(true);
      expect(int.furniture.some((f) => f.slot)).toBe(true);
    }
  });

  it("a way across a room goes round the furniture, so no step of it is refused", () => {
    for (let i = 0; i < 40; i++) {
      const int = interiorOf(1, `site:${i}`, i % 40, { kind: ["market", "inn", "hall", "guildhall"][i % 4]!, cls: "commoner", trade: "baker", wealth: i % 4 });
      const wall = (x: number, y: number) => floorTiles(int)[y * int.w + x] === undefined || x < 0 || x >= int.w || floorTiles(int)[y * int.w + x] === ITILE.wall;
      const furniture = furnitureOn(int);
      const blocked = solidWithFurniture({ inside: { furniture } }, wall);
      const from = { x: int.door.x, y: int.door.y - 1 };
      expect(furniture.every((f) => blocked(f.x, f.y))).toBe(true);
      for (const f of furniture) {
        // Up to each piece, as a click on it walks.
        const path = findPath(from, (t) => Math.abs(t.x - f.x) + Math.abs(t.y - f.y) === 1, blocked);
        expect(path, `${i}: ${f.id}`).not.toBeNull();
        expect(path!.filter((t) => !interiorWalkable(int, t.x, t.y))).toEqual([]);
      }
    }
    const open = () => false;
    expect(solidWithFurniture({ inside: null }, open)).toBe(open);
  });

  it("someone standing where the player steps makes way, onto free floor, and nobody else moves", () => {
    const people = [{ id: "a", x: 3, y: 3 }, { id: "b", x: 4, y: 3 }];
    const floor = (x: number, y: number) => x > 0 && y > 0 && x < 6 && y < 4;
    expect(makeWay(people, { x: 3, y: 3 }, floor)).toEqual([{ id: "a", x: 2, y: 3 }, people[1]]);
    expect(makeWay(people, { x: 1, y: 1 }, floor)).toEqual(people);
  });

  it("indoors, a sign over the door says what the building is, and each room what it is for", () => {
    const tiles = [["wall", "wall", "wall"], ["wall", "floor", "wall"], ["wall", "door", "wall"]];
    const rooms = [{ id: "f0", kind: "hall", x: 1, y: 1, w: 1, h: 1 }, { id: "f1", kind: "store", x: 1, y: 1, w: 1, h: 1 }];
    const signs = roomSigns({ map: { tiles }, inside: { building: 2, kind: "inn", name: "Old Oak", rooms } } as unknown as Snapshot);
    expect(signs.map((s) => s.text)).toEqual(["Old Oak (inn)", "Common room", "Storeroom"]);
    expect(signs[0]).toMatchObject({ x: 1, y: 2 });
  });
});
