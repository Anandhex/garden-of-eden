/**
 * The frame builder (G5): what an adapter draws, for the view box round the player. Everything the browser used
 * to work out for itself is here: where the townsfolk are (CrowdSim), who is on the road (partyAt), the land
 * (chunks cut into 16×16 patches), who E talks to, labels and hover text. It reads the game and never writes it.
 */
import {
  CLASS_RANK,
  CLASS_WORDS,
  CrowdSim,
  Ground,
  JOB_INFO,
  STEPS_PER_SECOND,
  findPath,
  isHostile,
  isSolidGround,
  markKey,
  partyAt,
  journeyLine,
  tileDistance,
  type Chat,
  type CrowdPos,
  type Snapshot,
} from "@garden-of-eden/shared";
import { dress, houseLook, OBJECT_IDS, templateById, templateForStyle, TERRAIN_IDS, type Actor, type Frame, type MadeKind, type Patch, type ScapeInput, type Stand } from "@garden-of-eden/shared/view";
import { outfitOf } from "../game/gear.js";
import { groundAt } from "../game/road/ground.js";
import { floraTile, landGround, patchFlora, seatGround } from "./flora.js";
import { countryTerrain, isNewLand, landOfKind, type FloraTile } from "@garden-of-eden/shared";
import { heightSeed, patchHeights, patchRelief, type HeightCtx, type LandKind } from "./height.js";
import type { Land, ViewHost } from "./host.js";
import { folkNeeds } from "../game/table/view.js";
import { formOf } from "../game/invent/creatures.js";
import { catalog } from "../catalog/catalog.js";
import { TRADES } from "../game/ambition/kinds.js";
import { npcGender } from "../world/names.js";
import { streetLights } from "../game/town/dressing.js";
import { actOf, armEveryone, makeOf, shapeOf } from "./act.js";
import { ownStand, placeAll, standFor, type Placed } from "./stands.js";

export const PATCH = 16;
/** Tiles drawn beyond the adapter's viewport on each side. */
export const MARGIN = 6;
const STEP_MS = Math.round(1000 / STEPS_PER_SECOND);
/** Crowd conversations shown at once, and how far apart they must be. */
const BUBBLES = 6;

const T = (id: (typeof TERRAIN_IDS)[number]) => TERRAIN_IDS.indexOf(id);
const O = (id: NonNullable<(typeof OBJECT_IDS)[number]>) => OBJECT_IDS.indexOf(id);

/** A journey's colour by its kind (N26). */
/** What an engine needs to build a person's body from parts (look.species/sex/age/cls/job/culture), only what is known. */
/** Inner life (N98) on an actor: `look.mind` and `look.kin`, and the words in the hover text. */
function withMind(a: Actor, m: import("../game/mind/view.js").FolkMind | null): void {
  if (!m) return;
  a.look.kin = m.kin;
  if (m.mind.strain > 0 || m.mind.tags.length || m.mind.with) a.look.mind = m.mind;
  if (m.words.length) a.tip = `${a.tip ?? ""} · ${m.words.join(", ")}`;
}

function whoLook(w: { species?: string; sex?: string; years?: number; stage?: string; cls?: string; job?: string; culture?: string }): Partial<Actor["look"]> {
  const out: Partial<Actor["look"]> = {};
  if (w.species) out.species = w.species;
  if (w.sex === "female" || w.sex === "f") out.sex = "f";
  else if (w.sex === "male" || w.sex === "m") out.sex = "m";
  if (w.stage) out.age = w.stage === "young" ? "child" : (w.stage as "adult" | "elder" | "venerable");
  else if (w.years !== undefined) out.age = w.years < 16 ? "child" : w.years < 60 ? "adult" : w.years < 80 ? "elder" : "venerable";
  if (w.cls) out.cls = w.cls;
  if (w.job) out.job = w.job;
  if (w.culture) out.culture = w.culture;
  return out;
}

export const KIND_COLOR: Record<string, string> = { caravan: "#b5763f", courier: "#d9a441", market: "#9aa86a", kin: "#b58aa0", work: "#a08a6a", officials: "#6a7fa8", patrol: "#4f6fa0", pilgrims: "#c9c3b0", adventurers: "#b5503f", refugees: "#8a7a5f", migrants: "#8a7a5f", coach: "#7a9b57", tourney: "#c0392b", crowd: "#b79a5a", army: "#7a2f2f" };

/** The art each piece of furniture is drawn with (N32): a straw bed is a bed, a desk a table. */
const FURNITURE_ART: Record<string, NonNullable<(typeof OBJECT_IDS)[number]>> = {
  bed: "props/bed", straw: "props/bed", table: "props/table", desk: "props/table", loom: "props/table", hearth: "props/hearth", forge: "props/hearth",
  chest: "props/chest", strongbox: "props/chest", shelf: "props/shelf", rack: "props/shelf", anvil: "props/anvil", altar: "props/altar",
  barrel: "props/barrel", counter: "props/counter", bench: "props/bench", pew: "props/bench", throne: "props/bench", cell: "props/bar",
  cupboard: "props/shelf", wardrobe: "props/shelf", workbench: "props/table", oven: "props/hearth", sacks: "props/barrel", crates: "props/chest", candles: "props/altar", lectern: "props/altar", font: "props/altar",
};

/**
 * The facts of what can be heard where the player stands (N29): the place, the hour, the weather, the people within twelve
 * tiles by what they're doing, the buildings within twenty, wildlife and hostiles near, water, the mood, the day's events.
 */
export function soundOf(s: Snapshot, sim: CrowdSim | null, pos: CrowdPos[], land: Land | null): ScapeInput {
  const me = s.position;
  const minute = s.time.hour * 60 + s.time.minute;
  const working: Record<string, number> = {};
  let people = 0;
  let chatting = 0;
  let children = 0;
  if (sim) {
    pos.forEach((p, k) => {
      if (!p.visible && p.inside === undefined) return;
      if (Math.abs(p.x - me.x) > 12 || Math.abs(p.y - me.y) > 12) return;
      const who = sim.roster.people[k]!;
      people++;
      if (who.job === "child") children++;
      if (/work|forge|smith|baking|loom|at the/.test(p.doing)) working[who.job] = (working[who.job] ?? 0) + 1;
      if (/chat|ease|break|festival/.test(p.doing)) chatting++;
    });
  }
  const buildings = s.road || s.inside ? [] : s.map.buildings.map((b) => ({ kind: b.kind ?? "house", d: Math.round(Math.hypot(b.x + b.w / 2 - me.x, b.y + b.h / 2 - me.y)), dx: Math.round(b.x + b.w / 2 - me.x) })).filter((b) => b.d <= 20);
  const wildlife = s.creatures.filter((c) => c.growth === "wild").map((c) => ({ species: c.kind, d: Math.round(Math.hypot(c.x - me.x, c.y - me.y)), dx: Math.round(c.x - me.x) })).filter((w) => w.d <= 30);
  const predatorsNear = s.creatures.some((c) => c.aggressive && Math.hypot(c.x - me.x, c.y - me.y) <= 60);
  let water: "river" | "sea" | undefined;
  if (land && s.road) {
    for (let dy = -6; dy <= 6 && !water; dy += 3) for (let dx = -6; dx <= 6 && !water; dx += 3) if (groundAt(land, me.x + dx, me.y + dy) === Ground.water) water = "river";
  } else if (!s.road && !s.inside) {
    for (let dy = -8; dy <= 8 && !water; dy += 2) for (let dx = -8; dx <= 8 && !water; dx += 2) if (s.map.tiles[me.y + dy]?.[me.x + dx] === "water") water = "river";
  }
  // The later lands sound as themselves wherever one stands in them; the older ones by the ground underfoot.
  const country = s.road && land ? countryTerrain(land.data, me.x, me.y) : undefined;
  const biome = country && isNewLand(country) ? country : s.road ? (land ? ({ [Ground.tree]: "forest", [Ground.hill]: "hills", [Ground.rock]: "hills", [Ground.marsh]: "marsh", [Ground.reeds]: "marsh", [Ground.sand]: "coast" } as Record<number, string>)[groundAt(land, me.x, me.y)] : undefined) : undefined;
  const events = [...s.time.events, ...(s.time.festival ? ["festival"] : [])];
  return {
    where: s.inside ? { kind: "interior", building: s.inside.kind } : s.road ? { kind: "road", ...(biome ? { biome } : {}) } : { kind: "site", area: s.site.area.id },
    minute,
    season: s.time.season,
    weather: s.time.weather,
    near: { people, working, chatting, children },
    buildings,
    ...(wildlife.length ? { wildlife } : {}),
    ...(water ? { water } : {}),
    ...(predatorsNear ? { predatorsNear } : {}),
    ...(s.site.moodLevels ? { mood: s.site.moodLevels } : {}),
    ...(events.length ? { events } : {}),
  };
}

export const ROAD_LAND: Partial<Record<number, LandKind>> = { [Ground.water]: "water", [Ground.ford]: "ford", [Ground.marsh]: "marsh", [Ground.reeds]: "marsh", [Ground.bridge]: "bridge", [Ground.road]: "road", [Ground.hill]: "hill", [Ground.cave]: "hill", [Ground.ore]: "hill", [Ground.scree]: "hill", [Ground.red]: "hill" };

/** How the land's height is made here (G7 Part B): open land, a place's levelled pads, or none inside a building. */
function heightCtx(s: Snapshot, land: Land | null, mapId: string): HeightCtx | null {
  if (s.inside) return null;
  if (land) return { seed: heightSeed(`road:${land.gates.keys().next().value ?? ""}`), open: true, kind: (x, y) => ROAD_LAND[groundAt(land, x, y)] ?? "land" };
  const tiles = s.map.tiles;
  return { seed: heightSeed(mapId), open: false, kind: (x, y) => (tiles[y]?.[x] === "water" ? "water" : "land"), pads: s.map.buildings, bounds: { w: s.map.w, h: s.map.h } };
}

/** A road tile as terrain and object art. */
export function roadArt(g: number, x: number, y: number, host: Pick<ViewHost, "roadQuality">): [number, number] {
  if (g === Ground.road || g === Ground.bridge) {
    // How the road is kept (N96): grass coming through an overgrown one, a dirt track, a made road, paving; a bridge that is down is waded.
    const q = host.roadQuality?.(x, y);
    if (q?.crossing && g === Ground.bridge) return [T("terrain/ford"), 0];
    if (q && g === Ground.road) {
      if (q.quality === 0) return [((x * 7919 + y * 104729) >>> 0) % 5 < 2 ? T("terrain/grass") : T("terrain/path"), 0];
      if (q.quality === 1) return [T("terrain/path"), 0];
      if (q.quality >= 3) return [T("terrain/town"), 0];
    }
  }
  switch (g) {
    case Ground.tree: return [T("terrain/grass"), O("props/tree")];
    case Ground.rock: return [T("terrain/grass"), O("props/rock")];
    case Ground.reeds: return [T("terrain/marsh"), O("props/reeds")];
    case Ground.water: return [T("terrain/water"), 0];
    case Ground.sand: return [T("terrain/sand"), 0];
    case Ground.road: return [T("terrain/road"), 0];
    case Ground.bridge: return [T("terrain/bridge"), 0];
    case Ground.ford: return [T("terrain/ford"), 0];
    case Ground.field: return [T("terrain/field"), 0];
    case Ground.hill: return [T("terrain/hill"), 0];
    case Ground.marsh: return [T("terrain/marsh"), 0];
    case Ground.town: return [T("terrain/town"), 0];
    case Ground.wall: return [T("terrain/town"), O("buildings/wall")];
    case Ground.milestone: return [T("terrain/grass"), O("props/milestone")];
    case Ground.signpost: return [T("terrain/grass"), O("props/signpost")];
    case Ground.shrine: return [T("terrain/grass"), O("props/shrine")];
    case Ground.farmhouse: return [T("terrain/yard"), O("props/farmhouse")];
    case Ground.yard: return [T("terrain/yard"), 0];
    case Ground.bar: return [T("terrain/road"), O("props/bar")];
    case Ground.gate: return [T("terrain/road"), O("buildings/gate")];
    case Ground.thatch: return [T("terrain/yard"), O("props/thatch")];
    case Ground.stones: return [T("terrain/grass"), O("props/milestone")];
    case Ground.ruin: return [T("terrain/yard"), O("buildings/wall")];
    case Ground.cave: return [T("terrain/hill"), O("props/rock")];
    case Ground.herbs: return [T("terrain/field"), O("props/reeds")];
    case Ground.ore: return [T("terrain/hill"), O("props/rock")];
    case Ground.path: return [T("terrain/path"), 0];
    case Ground.snow: return [T("terrain/snow"), 0];
    case Ground.scree: return [T("terrain/scree"), 0];
    case Ground.ash: return [T("terrain/ash"), 0];
    case Ground.heath: return [T("terrain/heath"), 0];
    case Ground.dry: return [T("terrain/dry"), 0];
    case Ground.red: return [T("terrain/red"), 0];
    default: return [T("terrain/grass"), 0];
  }
}

/** A plot tile by its stage (N26G): bare earth, green shoots, tall grain, gold, stubble; and the marks of what happened. */
export function fieldArt(stage: number): [number, number] {
  if (stage >= 10) return [T("terrain/yard"), 0];
  if (stage === 0 || stage === 6 || stage === 7) return [T("terrain/path"), 0];
  if (stage >= 4) return [T("terrain/field"), O("props/reeds")];
  return [T("terrain/field"), 0];
}

/** A map tile (a place, N15/N16) as terrain and object art. */
export function placeArt(t: string | undefined, inBuilding: boolean): [number, number] {
  switch (t) {
    case "path": return [T("terrain/path"), 0];
    case "water": return [T("terrain/water"), 0];
    case "tree": return [T("terrain/grass"), O("props/tree")];
    // Under a building is a yard: its template covers it, except where a tent, cart or fire leaves the ground showing.
    case "wall": return inBuilding ? [T("terrain/yard"), 0] : [T("terrain/town"), O("buildings/wall")];
    case "door": return [T("terrain/path"), O("buildings/door")];
    case "floor": return [T("terrain/yard"), 0];
    case "stairs": return [T("terrain/yard"), O("buildings/stairs")];
    default: return [T("terrain/grass"), 0];
  }
}

/** What building `i` of a map is built of and how. */
export function lookOf(map: string, b: { kind?: string; name: string }, i: number, locale: Parameters<typeof houseLook>[0], style: Parameters<typeof templateForStyle>[3]): ReturnType<typeof houseLook> {
  const key = `${map}:${i}`;
  return houseLook(locale, { id: i, kind: b.kind ?? "house", template: templateForStyle(b.kind, b.name, key, style) }, key);
}

/** A building's door: the door tile inside its rectangle (the town generator put it there), or null. */
export function doorOf(tiles: string[][], b: { x: number; y: number; w: number; h: number }): { x: number; y: number } | null {
  for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (tiles[y]?.[x] === "door") return { x, y };
  return null;
}

/** What a room is called on its sign, by what it is for; a hall is named by its building. */
const ROOM_WORDS: Record<string, string> = { main: "Living room", bed: "Bedroom", work: "Workshop", store: "Storeroom", cell: "Cells", chapel: "Chapel", shop: "Shop" };
const HALL_WORDS: Record<string, string> = { inn: "Common room", guildhall: "Meeting hall" };

/** The signs of the building the player is in: its name over the door, and each room's where there is more than one. */
export function roomSigns(s: Snapshot): NonNullable<Frame["signs"]> {
  const ins = s.inside;
  if (!ins) return [];
  const out: NonNullable<Frame["signs"]> = [];
  const kind = ins.kind.replace(/_/g, " ");
  s.map.tiles.forEach((row, y) => row.forEach((t, x) => t === "door" && out.push({ id: `in:door:${ins.building}`, x, y, text: ins.name.toLowerCase().includes(kind) ? ins.name : `${ins.name} (${kind})`, kind: "place" })));
  const rooms = ins.rooms ?? [];
  if (rooms.length > 1) for (const r of rooms) out.push({ id: `in:room:${ins.building}:${r.id}`, x: r.x + (r.w - 1) / 2, y: r.y + (r.h - 1) / 2, text: r.kind === "hall" ? (HALL_WORDS[ins.kind] ?? "Great hall") : (ROOM_WORDS[r.kind] ?? r.kind), kind: "place" });
  return out;
}

/** A tile of the room the player is in (N32), as terrain and object art. */
export function roomArt(s: Snapshot, x: number, y: number, stocked?: number): [number, number] {
  const furn = s.inside?.furniture.find((q) => q.x === x && q.y === y);
  // Where there is a counter, the shelves are a shop's: as full as the place's stalls (N123).
  if (furn?.kind === "shelf" && stocked !== undefined && s.inside!.furniture.some((q) => q.kind === "counter")) return [T("terrain/yard"), O(stocked < 0.2 ? "props/shelf_bare" : stocked > 0.45 ? "props/shelf_full" : "props/shelf")];
  return furn ? [T("terrain/yard"), O(FURNITURE_ART[furn.kind] ?? "props/table")] : placeArt(s.map.tiles[y]?.[x], false);
}

/**
 * A building's lights (G6): one per window of its template, lit after dark while someone is home; and the
 * template's lamps (lit after dark), fires (burning while someone is in) and forge (at work by
 * day, or while the smith is in after dark). Facts of the simulation, so the server sends them; the glow is the
 * adapter's. A camp's fire burns only while there is a reason for one (`fireWanted`).
 */
export function buildingLights(i: number, template: string, b: { x: number; y: number; w: number; h: number; door: { x: number; y: number } | null }, st: { lit: boolean; dark: boolean; occupied: boolean; fires?: boolean; noOil?: boolean; forgeCold?: boolean }): NonNullable<Frame["lights"]> {
  const t = templateById(template);
  if (!t) return [];
  const d = dress(t, b);
  const on = (kind: string): boolean => {
    // N105: a lamp burns oil or tallow and goes dark without it; a forge without charcoal stands cold.
    if (kind === "lamp") return st.dark && !st.noOil;
    if (kind === "torch") return st.dark;
    if (kind === "fire") return template === "camp" ? st.fires !== false : st.occupied;
    if (kind === "forge") return !st.forgeCold && (st.lit || !st.dark);
    return st.lit;
  };
  const out: NonNullable<Frame["lights"]> = d.windows.map((w, k) => ({ id: `win:${i}:${k}`, x: w.x, y: w.y, kind: "window" as const, on: st.lit }));
  d.lights.forEach((l, k) => out.push({ id: `${l.kind}:${i}:${k}`, x: l.x, y: l.y, kind: (["lamp", "fire", "torch", "forge", "magic"].includes(l.kind) ? l.kind : "lamp") as "lamp", on: on(l.kind) }));
  return out;
}

/** The way someone at `from` faces to look at `to`. */
export function facingTo(from: { x: number; y: number }, to: { x: number; y: number }): "n" | "e" | "s" | "w" {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? "e" : "w") : dy >= 0 ? "s" : "n";
}

/** The box of tiles in view: the adapter's viewport round the player, plus a margin. */
export function boxOf(s: Snapshot, view: { w: number; h: number }, open = false): Frame["box"] {
  const p = s.position;
  let x0 = p.x - Math.floor(view.w / 2) - MARGIN;
  let y0 = p.y - Math.floor(view.h / 2) - MARGIN;
  let x1 = x0 + view.w + 2 * MARGIN - 1;
  let y1 = y0 + view.h + 2 * MARGIN - 1;
  // On the open land (N106) a settlement has no edge to stop at.
  if (!s.road && !open) {
    x0 = Math.max(0, x0);
    y0 = Math.max(0, y0);
    x1 = Math.min(s.map.w - 1, x1);
    y1 = Math.min(s.map.h - 1, y1);
  }
  return { x0, y0, x1, y1 };
}

const inBox = (b: Frame["box"], x: number, y: number) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;

/** Is a tile one a walker can't enter (for the player's paths, and the routes NPCs are drawn along). */
export function solidOf(s: Snapshot, land: Land | null): (x: number, y: number) => boolean {
  if (s.road) return (x, y) => !land || isSolidGround(groundAt(land, x, y));
  return (x, y) => {
    const t = s.map.tiles[y]?.[x];
    return t === undefined || t === "tree" || t === "wall" || t === "water";
  };
}

/** `solid`, and in a room (N32) the furniture too: a step onto it is refused, so a way must be planned round it. The map calls those tiles floor. */
export function solidWithFurniture(s: { inside?: { furniture: Array<{ x: number; y: number }> } | null }, solid: (x: number, y: number) => boolean): (x: number, y: number) => boolean {
  if (!s.inside) return solid;
  const taken = new Set(s.inside.furniture.map((f) => `${f.x},${f.y}`));
  return (x, y) => solid(x, y) || taken.has(`${x},${y}`);
}

// ---------- the townsfolk ----------

/** The townsfolk's places this minute, worked out once per map and minute. */
export class CrowdClock {
  private key = "";
  pos: Placed[] = [];
  /** What is set out to work at in this place today (stands.ts). */
  stands: Stand[] = [];
  sim: CrowdSim | null = null;
  /** The stands of talkers with a work place of their own, by the talker: they stay when the talker is away. */
  private own = new Map<string, Stand>();
  private ownOf = "";

  at(s: Snapshot, sim: CrowdSim | null): Placed[] {
    if (!sim || !s.crowd || s.crowd.map !== sim.map.id) {
      this.sim = null;
      this.pos = [];
      this.stands = [];
      this.key = "";
      return this.pos;
    }
    const key = `${sim.map.id}:${s.time.day}:${s.time.hour * 60 + s.time.minute}`;
    if (key !== this.key || sim !== this.sim) {
      this.key = key;
      this.sim = sim;
      ({ pos: this.pos, stands: this.stands } = placeAll(sim, s.time.day, s.time.hour * 60 + s.time.minute, s.crowd.day));
    }
    return this.pos;
  }

  /** What the talkers of a map work at, on their own tiles. */
  talkers(s: Snapshot, wall: (x: number, y: number) => boolean): ReadonlyMap<string, Stand> {
    if (this.ownOf !== s.map.id) {
      this.ownOf = s.map.id;
      this.own.clear();
    }
    for (const n of s.npcs) {
      const kind = !n.away && !n.dead && !n.unconscious && !n.companion && !n.inCombat && !this.sim?.index.has(n.id) ? standFor(actOf(n.doing)) : undefined;
      const has = this.own.get(n.id);
      if (!kind || !Number.isInteger(n.x) || !Number.isInteger(n.y)) continue;
      const made = ownStand(kind, n.x, n.y, (x, y) => !wall(x, y));
      if (made.id !== has?.id) this.own.set(n.id, { ...made, id: `${n.id}:${made.id}` });
    }
    return this.own;
  }
}

/** "Ada Lowe, 34 — weaver (craftsman), the Weavers' Guild · at the loom". */
export function describeFolk(sim: CrowdSim, i: number, at: CrowdPos | undefined): string {
  const p = sim.roster.people[i];
  if (!p) return "";
  const job = JOB_INFO[p.job].words;
  const cls = CLASS_WORDS[p.cls];
  const what = p.job === "child" ? `child (${cls})` : job === cls ? job : `${job} (${cls})`;
  const master = p.master ? (p.cls === "slave" ? `, slave of ${p.master}` : p.cls === "serf" ? `, bound to ${p.master}` : p.job === "servant" ? `, serves ${p.master}` : "") : "";
  return `${p.name}, ${p.age} — ${what}${master}${p.factionName ? `, ${p.factionName}` : ""}${at ? ` · ${at.doing}` : ""}`;
}

/** The bubble for something a townsperson passed on (N33): short enough to read at a glance. */
export function gossipBubble(text: string): string {
  const line = `Did you hear? ${text.replace(/\.$/, "")}.`;
  return line.length > 70 ? `${line.slice(0, 68)}…` : line;
}

// ---------- the road's people ----------

export interface Traveller {
  id: string;
  x: number;
  y: number;
  name: string;
  role: string;
  kind: string;
  purpose: string;
  from: string;
  to: string;
  journey: string;
  /** Their place in the party (0 leads it, and has the cart), and what is known of them. */
  k?: number;
  gender?: string;
  cls?: string;
  /** Someone at their work, or on the way to it: what they have in their hands, and the cart they drive. */
  hold?: string;
  cart?: string;
  facing?: "n" | "e" | "s" | "w";
}

/** Kinds of journey ridden, and what the leader of the others brings along. */
const RIDDEN = new Set(["courier", "patrol", "officials", "tourney"]);
const CARTS: Record<string, string> = { caravan: "cart", market: "cart", coach: "coach", migrants: "handcart", refugees: "handcart" };
const CARRIED: Record<string, string> = { pilgrims: "staff", adventurers: "spear", patrol: "spear", army: "spear", crowd: "basket", tourney: "lance", courier: "scroll", refugees: "sack", migrants: "sack", market: "basket" };

/** What a traveller has with them on the road: a horse under them, the party's cart, or something in the hand. */
export function travelLook(t: Pick<Traveller, "kind" | "k" | "role" | "hold" | "cart">): Partial<Actor["look"]> {
  if (t.kind === "work") return t.cart ? { cart: t.cart } : t.hold ? { hold: t.hold } : {};
  const k = t.k ?? 0;
  const cart = CARTS[t.kind];
  // A caravan has a cart for every four people; the rest walk beside, its guards armed.
  if (cart && k % 4 === 0) return { cart };
  if (RIDDEN.has(t.kind)) return { mount: true, ...(CARRIED[t.kind] ? { hold: CARRIED[t.kind]! } : {}) };
  if (/guard|sellsword/.test(t.role)) return { hold: "spear" };
  return CARRIED[t.kind] ? { hold: CARRIED[t.kind]! } : {};
}

/** The people of the journeys near the player on the road, where they are this minute (the server's own formula). */
export function travellersNow(host: ViewHost, s: Snapshot, radius: number, from?: { x: number; y: number }): Traveller[] {
  const data = host.roadData();
  if (!s.road || !data) return [];
  const m = (s.time.day - 1) * 1440 + s.time.hour * 60 + s.time.minute;
  const out: Traveller[] = [];
  for (const j of host.journeysNear(radius, from)) {
    if (m < j.depart || m >= (j.ended ? Math.min(j.ended.minute, j.arrive) : j.arrive)) continue;
    const line = journeyLine(data, j.roads, j.path);
    partyAt(j, line, m).forEach((walks, k) => {
      const who = j.party[k]!;
      const p = host.heldSpot?.(who.person) ?? walks;
      if (Math.hypot(p.x - s.position.x, p.y - s.position.y) > radius) return;
      out.push({ id: who.person, x: p.x, y: p.y, name: who.name, role: who.role, kind: j.kind, purpose: j.purpose, from: host.placeName(j.path[0]!), to: host.placeName(j.path.at(-1)!), journey: j.id, k, gender: who.gender });
    });
  }
  // People going to and from work along the road (N26F): drawn and talked to like travellers.
  for (const c of host.commuters?.(radius, from) ?? []) if (Math.hypot(c.x - s.position.x, c.y - s.position.y) <= radius) out.push(c);
  // Under a settlement's real map (N106) they are in it, not on the road.
  return host.covered ? out.filter((t) => !host.covered!(Math.round(t.x), Math.round(t.y))) : out;
}

/** The move that goes with what someone does (act.ts), as a part of their look. */
function acting(doing: string | undefined, hold?: string, stand?: Stand | null): { act?: string } {
  // Work that needs something to work at is not done where there is none.
  const act = stand === null ? undefined : actOf(doing, hold);
  return act ? { act } : {};
}

/** The travellers in the box, as actors. */
export function travellerActors(travellers: Traveller[], box: Frame["box"], culture: string | undefined, host: Pick<ViewHost, "speciesOf">): Actor[] {
  return travellers
    .filter((t) => inBox(box, Math.round(t.x), Math.round(t.y)))
    .map((t) => ({ id: t.id, kind: "traveller", x: t.x, y: t.y, look: { sprite: "people/body", tint: KIND_COLOR[t.kind] ?? "#8a7a5f", ...whoLook({ species: host.speciesOf?.(t.id) ?? "human", ...(t.gender ? { sex: t.gender } : {}), ...(t.cls ? { cls: t.cls } : {}), years: 30, job: t.role, culture }), ...travelLook(t), ...(t.kind === "work" ? acting(t.purpose, t.hold) : {}) }, ...(t.facing ? { facing: t.facing } : {}), label: t.name, shortLabel: `[${t.kind === "work" ? t.role : t.kind}]`, tip: `${t.name}, ${t.role} of ${t.from}: ${t.purpose}`, flags: [] }));
}

// ---------- who is near ----------

export interface Near {
  /** Who E talks to: an NPC, a townsperson or a traveller in reach. */
  talker: { id: string; name: string; x: number; y: number } | null;
  /** The creature F fights: the one engaged, else the closest in reach. */
  prey: Snapshot["creatures"][number] | null;
  /** The plant F picks (N125), when there is nothing to fight. */
  plant: NonNullable<Snapshot["plants"]>[number] | null;
}

/** From how many tiles off a plant is picked. */
export const PICK_REACH = 2;

export function nearOf(s: Snapshot, crowd: CrowdClock, travellers: Traveller[]): Near {
  const range = s.map.talkRange;
  const d = (p: { x: number; y: number }) => tileDistance(s.position, p);
  // A wild animal is hunted from further off than a fight is had (N125); what would fight back comes before it.
  const prey = s.creatures.find((c) => c.engaged) ?? s.creatures.filter((c) => d(c) <= (s.road ? (c.reach ?? range) : range)).sort((a, b) => Number(!!a.reach) - Number(!!b.reach) || d(a) - d(b))[0] ?? null;
  const plant = prey || !s.road ? null : ((s.plants ?? []).filter((x) => x.ready && d(x) <= PICK_REACH).sort((a, b) => d(a) - d(b))[0] ?? null);
  if (s.road) {
    const t = travellers.filter((x) => d(x) <= range).sort((a, b) => d(a) - d(b))[0];
    return { talker: t ? { id: t.id, name: t.name, x: t.x, y: t.y } : null, prey, plant };
  }
  const n = s.npcs.filter((x) => !x.dead && !x.away && d(x) <= range).sort((a, b) => d(a) - d(b))[0];
  let folk: { i: number; d: number } | null = null;
  const sim = crowd.sim;
  if (sim) {
    const promoted = new Set(s.npcs.map((x) => x.id));
    crowd.pos.forEach((p, i) => {
      if (!p.visible) return;
      const dd = d(p);
      if (p.doing === "lying dead") return;
      if (dd <= range && (!folk || dd < folk.d) && !promoted.has(sim.roster.people[i]!.id)) folk = { i, d: dd };
    });
  }
  const f = folk as { i: number; d: number } | null;
  if (f && sim && f.d < (n ? d(n) : Infinity)) {
    const p = crowd.pos[f.i]!;
    const who = sim.roster.people[f.i]!;
    return { talker: { id: who.id, name: who.name, x: p.x, y: p.y }, prey, plant };
  }
  return { talker: n ? { id: n.id, name: n.name, x: n.x, y: n.y } : null, prey, plant };
}

// ---------- the frame ----------

export interface FrameInput {
  s: Snapshot;
  host: ViewHost;
  crowd: CrowdClock;
  view: { w: number; h: number };
  /** The NPC the player is talking to (no E prompt over them). */
  talking: string | null;
  /** Patches the adapter already has: not cut again. */
  hasPatch: (key: string) => boolean;
  /** Crowd conversations and gossip to show this frame (chosen by the session once per minute). */
  chatter?: Frame["chatter"];
  gossip?: Frame["gossip"];
  /** On the open land (N106, view/world.ts): the box isn't cut to the map, and the land, its edges and its signs are made there. */
  open?: boolean;
}

/** Is there a reason to keep a fire outdoors: the dark, winter's cold or snow, or a meal to cook (morning, before noon, evening)? */
export function fireWanted(hour: number, light: number, season: string, snow = false): boolean {
  return light < 0.6 || season === "winter" || snow || (hour >= 6 && hour < 8) || hour === 11 || (hour >= 17 && hour < 21);
}

/** The daylight (0 night … 1 day) at an hour and minute: the old night overlay's curve. */
export function daylight(hour: number, minute: number): number {
  const h = hour + minute / 60;
  const dark = h < 5 || h >= 21 ? 0.45 : h < 6.5 ? (0.45 * (6.5 - h)) / 1.5 : h >= 19 ? (0.45 * (h - 19)) / 2 : 0;
  return Math.round((1 - dark / 0.45) * 100) / 100;
}

/** How tall someone stands, by age: a child just walking, a child at play, one half grown (other peoples' children only by their being children). */
function folkSize(age: number, child: boolean, species: string): number {
  if (species !== "human") return child ? 0.68 : 0.88;
  return age < 3 ? 0.44 : age < 6 ? 0.54 : age < 10 ? 0.64 : age < 14 ? 0.74 : 0.88;
}

/** How someone indoors looks: themselves, when they are one of the townsfolk (their own clothes, age and trade), else a plain figure. */
function indoorLook(sim: CrowdSim | null, id: string, species: string, culture: string | undefined): Actor["look"] {
  const i = sim?.index.get(id);
  const who = i === undefined ? undefined : sim!.roster.people[i];
  const child = who?.job === "child";
  return { sprite: "people/body", size: folkSize(who?.age ?? 30, child, species), tint: who?.color ?? "#8a7a5f", ...whoLook({ species, years: child ? 8 : (who?.age ?? 30), culture, ...(who ? { sex: who.gender, cls: who.cls, job: who.job } : {}) }) };
}

/** The weapon in the player's hand, by its shape (N123); one that is broken is put away. */
function weaponShown(p: Snapshot["player"]): string | null {
  const w = p.gear.weapon;
  if (!w || w.broken) return null;
  return shapeOf(w.item);
}

/** What follows someone on the ground and is not in their hand: a porter's cart, the bier behind the first of the bearers (N123). */
const WHEELED = new Set(["handcart", "bier"]);

/** What someone with a part in a scene holds and rides (shared crowd.ts `CrowdCast`). */
function castLook(at: CrowdPos | undefined): Partial<Actor["look"]> {
  const c = at?.cast;
  return c ? { ...(c.hold ? (WHEELED.has(c.hold) ? { cart: c.hold } : { hold: c.hold }) : {}), ...(c.mount ? { mount: true } : {}), ...(c.lying ? { lying: true } : {}), ...(c.fight ? { fight: true } : {}) } : {};
}

/** How wet the ground lies (N123): soaked while it rains, and drying through the morning after. */
function wetness(s: Pick<Snapshot, "time">, host: ViewHost): { wet?: number } {
  const wets = (w: string | undefined) => (w === "storm" ? 1 : w === "rain" ? 0.85 : 0);
  const h = s.time.hour + s.time.minute / 60;
  const now = wets(s.time.weather);
  // It takes the first hours of a rainy day to soak in; yesterday's dries by the afternoon.
  const was = wets(host.weatherBefore?.()) * Math.max(0, 1 - h / 15);
  const wet = Math.round(Math.max(was, now * Math.min(1, 0.4 + h / 8)) * 10) / 10;
  return wet > 0 && !s.time.snow ? { wet } : {};
}

/** A number of someone's own, 0 to 1, that stays theirs. */
const own = (id: string, salt: number): number => {
  let h = salt;
  for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) >>> 0;
  return (Math.imul(h, 2654435761) >>> 0) / 2 ** 32;
};

/** Whether people dress for the cold or for the heat in a land all year round: furs in the snows and the high mountains, linen in the desert and the jungle. */
export function countryFor(land: string | undefined): "cold" | "hot" | undefined {
  const cold = land === undefined ? 0 : landOfKind(land).cold;
  return cold >= 0.4 ? "cold" : cold <= -0.3 ? "hot" : undefined;
}

/**
 * What someone puts on for the season, the weather and the country they live in: linen in the heat, a wool coat or a cloak when it turns
 * cold, furs when snow lies. The same person makes the same choice every time, and not everyone has every kind. Undefined: what they
 * always wear. A guard keeps to the uniform, with a cloak over it.
 */
export function outfitFor(id: string, job: string | undefined, time: Pick<Snapshot["time"], "season" | "weather" | "snow">, country?: ReturnType<typeof countryFor>): string | undefined {
  const r = own(id, 9);
  const wet = time.weather === "rain" || time.weather === "storm";
  const seasons: Record<string, number> = { summer: 0, spring: 1, autumn: 2, winter: 3 };
  const step = (seasons[time.season] ?? 1) + (time.weather === "snow" || time.snow ? 1 : 0) + (country === "cold" ? 1 : country === "hot" ? -2 : 0);
  if (job === "guard") return step >= 3 || wet ? "cloak" : undefined;
  if (step >= 4) return r < 0.4 ? "fur" : r < 0.75 ? "wool" : "cloak";
  if (step === 3) return r < 0.12 ? "fur" : r < 0.62 ? "wool" : r < 0.92 ? "cloak" : undefined;
  if (step === 2) return r < 0.35 ? "wool" : r < (wet ? 0.85 : 0.5) ? "cloak" : undefined;
  if (step === 1) return wet && r < 0.5 ? "cloak" : r > 0.8 ? "linen" : undefined;
  return wet && r < 0.3 ? "cloak" : r > (step < 0 ? 0.1 : 0.4) ? "linen" : undefined;
}

/**
 * What the hour and the weather put on people (N123): a lantern or a torch in a free hand after dark, a cloak in the cold and the wet, a
 * hood when it rains or snows. Not everyone has one. Coats and cloaks come off indoors; summer linen stays on. The player wears what they
 * have put on themselves.
 */
export function dressForHour(actors: Actor[], s: Pick<Snapshot, "time" | "inside">, light: number, land?: string): void {
  const country = countryFor(land);
  for (const a of actors) {
    if (a.look.sprite !== "people/body" || a.kind === "player" || a.look.lying || a.flags.includes("dead")) continue;
    const wear = outfitFor(a.id, a.look.job, s.time, country);
    if (wear && (!s.inside || wear === "linen")) a.look.wear = wear;
  }
  if (s.inside) return;
  const wet = s.time.weather === "rain" || s.time.weather === "storm" || s.time.weather === "snow";
  const cold = s.time.weather === "snow" || s.time.season === "winter";
  for (const a of actors) {
    if (a.look.sprite !== "people/body" && a.look.sprite !== "people/player") continue;
    if (a.look.lying || a.flags.includes("dead")) continue;
    if (light < 0.55 && a.kind !== "player" && a.look.age !== "child" && !a.look.hold && !a.look.cart && own(a.id, 7) < (a.look.job === "guard" ? 1 : 0.65)) a.look.hold = a.look.job === "guard" ? "torch" : "lantern";
    const tags = [...(cold || (wet && own(a.id, 3) < 0.9) ? ["cloak"] : []), ...(wet && own(a.id, 3) < 0.9 ? ["hood"] : [])];
    if (tags.length > 0) a.look.life = [...(a.look.life ?? []), ...tags];
  }
}

/** The whole frame for the box (patches the adapter has are left out). */
export function buildFrame(f: FrameInput): Frame {
  const { s, host } = f;
  const culture = host.cultureStyle?.() ?? undefined;
  const townSpecies = host.townSpecies?.() ?? "human";
  // Someone from elsewhere (a visitor, a soldier of an army camped here) is of their own people.
  const folk = (id: string) => host.speciesOf?.(id) ?? townSpecies;
  const box = boxOf(s, f.view, f.open);
  const land = s.road ? host.land() : null;
  // Inside a building (N32) the crowd isn't drawn: only the people the interior has in it.
  const sim = s.road || s.inside ? null : host.crowd();
  const pos = f.crowd.at(s, sim);
  const travellers = s.road ? travellersNow(host, s, Math.max(f.view.w, f.view.h) + MARGIN * 2) : [];
  const near = nearOf(s, f.crowd, travellers);
  const works: ReadonlyMap<string, Stand> = s.road || s.inside ? new Map() : f.crowd.talkers(s, solidOf(s, land));
  const mapId = s.road ? "road" : s.map.id;

  // ---- terrain ----
  const patches: Patch[] = [];
  const heights = heightCtx(s, land, mapId);
  const stocked = s.inside ? host.locale?.()?.trade?.stalls : undefined;
  for (let py = f.open ? Infinity : Math.floor(box.y0 / PATCH); py <= Math.floor(box.y1 / PATCH); py++) {
    for (let px = Math.floor(box.x0 / PATCH); px <= Math.floor(box.x1 / PATCH); px++) {
      const key = `${mapId}:${px}:${py}`;
      if (f.hasPatch(key)) continue;
      const x0 = px * PATCH;
      const y0 = py * PATCH;
      const w = s.road ? PATCH : Math.min(PATCH, s.map.w - x0);
      const h = s.road ? PATCH : Math.min(PATCH, s.map.h - y0);
      if (w <= 0 || h <= 0) continue;
      // The fields in this patch (N26G): drawn by crop and stage, damage where it happened.
      const crops = new Map<string, string>();
      const fields = s.road ? host.fieldStages?.(x0, y0, w, h, crops) : undefined;
      const grown: FloraTile[] = [];
      const under = landGround(host, s.road ? { x: x0 + (w >> 1), y: y0 + (h >> 1) } : s.map.id.split(":")[0]!);
      const ground: number[] = [];
      const objects: number[] = [];
      // The streets laid with stone (N135).
      const paved = s.road || s.inside ? null : host.paved?.();
      for (let y = y0; y < y0 + h; y++) {
        for (let x = x0; x < x0 + w; x++) {
          const field = fields?.get(`${x},${y}`);
          const built = !s.inside && !s.road && s.map.buildings.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
          const [art, o] = s.inside ? roomArt(s, x, y, stocked) : field !== undefined ? fieldArt(field) : land ? roadArt(groundAt(land, x, y), x, y, host) : paved?.has(y * s.map.w + x) ? [T("terrain/town"), 0] : placeArt(s.map.tiles[y]?.[x], built);
          const g = s.inside ? art : under(art, o, !s.road);
          ground.push(g);
          objects.push(o);
          grown.push(s.inside ? "none" : floraTile(g, o, !s.road, built));
        }
      }
      if (!s.inside) seatGround(ground, objects, w);
      patches.push({ key, x0, y0, w, h, ground, objects, ...patchFlora(host, { x0, y0, w, h, ...(s.road ? {} : { site: s.map.id.split(":")[0]! }) }, grown, fields, crops), height: patchHeights(heights, x0, y0, w, h), ...(heights ? { relief: patchRelief(heights, x0, y0, w, h) } : {}) });
    }
  }

  // ---- buildings, lights and signs ----
  const light = daylight(s.time.hour, s.time.minute);
  const fires = fireWanted(s.time.hour, light, s.time.season, !!s.time.snow);
  const buildings: NonNullable<Frame["buildings"]> = [];
  const lights: NonNullable<Frame["lights"]> = [];
  const signs: NonNullable<Frame["signs"]> = [];
  if (!s.road) {
    // G10: the place's building style (its people's way, its land's walls) and its culture's colours, for painted roofs and awnings.
    const look = host.buildLook?.() ?? null;
    const paint = (color: string, i: number, kind: string | undefined) => (kind && look?.colours?.length ? look.colours[(i * 7 + 3) % look.colours.length]! : color);
    const inside = new Map<number, number[]>();
    pos.forEach((p, i) => p.inside !== undefined && (inside.get(p.inside) ?? inside.set(p.inside, []).get(p.inside)!).push(i));
    // A house that is someone's own shop (N40) bears their sign: N31's reserved lots are not built, so a new shop is a house's new use.
    const shops = new Map<number, string>();
    for (const p of sim?.roster.people ?? []) if (p.shop !== undefined && !shops.has(p.shop)) shops.set(p.shop, `${p.name.split(" ")[0]}'s ${TRADES[p.job]?.shop ?? "shop"}`);
    // A home that keeps a table (N127) has its sign before any shop's; an inn says that it is one.
    for (const [lot, text] of host.tableSigns?.() ?? []) shops.set(lot, text);
    s.map.buildings.forEach((b, i) => b.kind === "inn" && b.name && !/\binn\b/i.test(b.name) && shops.set(i, `${b.name}, inn`));
    const style = host.cultureStyle?.() ?? undefined;
    // N105: the lamps are out for want of oil, the forge cold for want of charcoal; and each home's wear for its hover tip.
    const needs = host.needsHere?.() ?? null;
    s.map.buildings.forEach((b, i) => {
      if (b.x + b.w < box.x0 || b.x > box.x1 || b.y + b.h < box.y0 || b.y > box.y1) return;
      const who = inside.get(i) ?? [];
      const sign = shops.get(i);
      const what = sign ?? (b.name || (b.kind === "house" ? "A house" : (b.kind ?? "A building")));
      const names = sim ? who.slice(0, 6).map((k) => sim.roster.people[k]!.name.split(" ")[0]) : [];
      const worn = needs?.homeTip(i);
      const tip = `${sim ? `${what}: ${who.length === 0 ? "nobody inside" : `${who.length} inside (${names.join(", ")}${who.length > 6 ? ", …" : ""})`}` : what}${worn ? `. ${worn[0]!.toUpperCase()}${worn.slice(1)}` : ""}`;
      // A window is lit after dark while someone is at home (G6: a fact, so the server says it).
      const lit = light < 0.6 && who.length > 0;
      const door = doorOf(s.map.tiles, b);
      const template = templateForStyle(b.kind, b.name, `${s.map.id}:${i}`, look?.style);
      // Smoke from the chimney while someone is in with a fire lit: the cold months, or after dark (N31).
      const smoke = who.length > 0 && (light < 0.6 || s.time.season === "winter" || s.time.season === "autumn");
      buildings.push({ id: i, x: b.x, y: b.y, w: b.w, h: b.h, kind: b.kind ?? "house", color: paint(b.color, i, b.kind), lit, label: sign ?? (b.name && b.name !== "Gate" ? b.name : ""), tip, template, door, ...(smoke ? { smoke: true } : {}), ...(style ? { style } : {}) });
      lights.push(...buildingLights(i, template, { ...b, door }, { lit, dark: light < 0.6, occupied: who.length > 0, fires, ...(needs?.noOil ? { noOil: true } : {}), ...(needs?.forgeCold ? { forgeCold: true } : {}) }));
    });
    // The lamps in the streets (N135): oil, which can run out, or the mages', which cannot.
    if (!s.inside) streetLights(host.dressing?.({ season: s.time.season, snow: !!s.time.snow }) ?? null).forEach((l, k) => {
      if (inBox(box, Math.floor(l.x), Math.floor(l.y))) lights.push({ id: `street:${k}`, x: l.x, y: l.y, kind: l.kind, on: light < 0.6 && (l.kind === "magic" || !needs?.noOil) });
    });
    for (const e of f.open ? [] : s.map.exits) {
      const arrow = e.x === 0 ? "◀" : e.x === s.map.w - 1 ? "▶" : e.y === 0 ? "▲" : "▼";
      signs.push({ id: `exit:${e.x}:${e.y}`, x: e.x, y: e.y, text: e.x === 0 || e.y === 0 ? `${arrow} ${e.label}` : `${e.label} ${arrow}`, kind: "exit" });
    }
  } else {
    for (const fp of host.roadData()?.footprints ?? []) {
      if (fp.x1 < box.x0 - 20 || fp.x0 > box.x1 + 20 || fp.y1 < box.y0 - 20 || fp.y0 > box.y1 + 20) continue;
      signs.push({ id: `place:${fp.id}`, x: (fp.x0 + fp.x1 + 1) / 2, y: fp.y0 - 0.2, text: fp.name, kind: "place" });
    }
  }

  // ---- actors ----
  const actors: Actor[] = [];
  const p = s.player;
  const ownArm = host.ownArms?.();
  actors.push({ id: "player", kind: "player", x: s.position.x, y: s.position.y, look: { sprite: "people/player", tint: "#3f7fd0", ...(p.body?.lit ? { hold: "lantern" } : weaponShown(p) ? { hold: weaponShown(p)!, make: makeOf(ownArm?.("player") ?? { item: p.gear.weapon!.item }) } : {}), ...(p.gear.clothes ? { wear: outfitOf({ equipment: { clothes: p.gear.clothes.item } })! } : {}), ...(p.bloodied || p.hp < p.maxHp * 0.5 ? { life: ["bloody"] } : {}), ...whoLook({ species: "human", years: 30, culture }) }, label: `${p.name} (YOU)`, tip: `${p.name}, level ${p.level}`, hp: p.hp / Math.max(1, p.maxHp), flags: [] });
  const promoted = new Set<string>();
  if (s.road) {
    for (const a of travellerActors(travellers, box, culture, host)) {
      promoted.add(a.id);
      actors.push(a);
    }
  } else {
    /** Is a talker at the work place they have: on its tile, and at that work. */
    const atOwn = (n: Snapshot["npcs"][number]) => standFor(actOf(n.doing)) === works.get(n.id)!.kind && Math.round(works.get(n.id)!.x) === n.x && Math.round(works.get(n.id)!.y) === n.y;
    const posOf = (id: string) => {
      const i = sim?.index.get(id);
      return i === undefined ? undefined : pos[i];
    };
    for (const n of s.npcs) {
      const mine = posOf(n.id);
      const stand = mine ? mine.stand : works.has(n.id) && atOwn(n) ? works.get(n.id) : undefined;
      promoted.add(n.id);
      if (n.away || !inBox(box, n.x, n.y)) continue;
      const flags: Actor["flags"] = [];
      if (n.dead) flags.push("dead");
      if (n.unconscious) flags.push("unconscious");
      if (n.inCombat) flags.push("engaged");
      if (n.pending.quest) flags.push("quest");
      if (n.busy) flags.push("busy");
      const nLife = host.lifeOf?.(n.id, n.age, n.name) ?? null;
      actors.push({
        id: n.id,
        kind: n.companion ? "companion" : "npc",
        x: n.x,
        y: n.y,
        look: { sprite: n.dead ? "fx/grave" : "people/body", tint: n.color, ...whoLook({ species: n.species, sex: npcGender(n.id), stage: n.ageStage, years: n.age, job: n.role, culture }), ...(nLife?.tags.length && !n.dead ? { life: nLife.tags } : {}), ...feelingLook(host, n.id, n.dead), ...(n.dead ? {} : { ...castLook(posOf(n.id)), ...acting(n.doing, posOf(n.id)?.cast?.hold, stand) }), ...(n.unconscious && !n.dead ? { lying: true } : {}) },
        ...(stand && !n.dead && !n.unconscious && !n.inCombat ? { at: stand.id, facing: stand.face } : {}),
        label: n.dead ? `${n.name} †` : (nLife?.byname ?? n.name),
        tip: `${n.name} — ${n.role} · ${n.doing}${nLife?.words.length ? ` · ${nLife.words.join(", ")}` : ""}`,
        hp: n.dead ? 1 : n.hp / Math.max(1, n.maxHp),
        flags,
      });
      if (!n.dead) withMind(actors[actors.length - 1]!, host.mindOf?.(n.id, n.name, s.time.hour) ?? null);
    }
  }
  for (const c of s.creatures) {
    if (!inBox(box, c.x, c.y)) continue;
    const person = c.kind === "bandit" || c.kind === "villager";
    const flags: Actor["flags"] = [];
    if (c.aggressive) flags.push("hostile");
    if (c.engaged) flags.push("engaged");
    // N95 step 5: a kind with a made body is drawn from its base art, tinted and scaled, with its features.
    const form = person ? undefined : formOf(c.kind);
    actors.push({ id: c.uid, kind: "creature", x: c.x, y: c.y, look: { sprite: person ? "people/body" : `creature/${form ? form.base : ["wolf", "bear", "boar", "spider", "horse"].includes(c.kind) ? c.kind : "beast"}`, tint: form?.tint ?? c.color, ...(person ? whoLook({ species: "human", years: c.age, job: c.kind }) : { species: c.kind }), ...(form ? { form, size: form.size } : {}), ...(c.herd && c.herd > 1 ? { herd: c.herd } : {}) }, ...(c.growth === "wild" ? { label: c.name, tip: c.warn ? `${c.name} (${c.warn}: poaching)` : c.name } : { label: `${c.name} [${c.rank}]`, shortLabel: `[${c.rank}]`, tip: `${c.name}, ${c.kind} [${c.rank}], ${c.growth}` }), hp: c.hp / Math.max(1, c.maxHp), flags });
  }
  // Herbs, berries, mushrooms and the rest on the land (N125).
  for (const p of s.plants ?? []) {
    if (!inBox(box, p.x, p.y)) continue;
    actors.push({ id: p.id, kind: "plant", x: p.x, y: p.y, look: { sprite: `plant/${p.cls}`, species: p.species, tint: p.ready ? "#7fae4c" : "#6f7f52", size: p.ready ? 1 : 0.8 }, label: p.name, tip: p.ready ? `${p.name}: something to pick` : `${p.name}, nothing to pick now`, flags: [] });
  }
  // Whoever rides or drives has horses of their own.
  for (const a of actors) {
    const n = a.look.mount ? 1 : a.look.cart === "coach" ? 2 : a.look.cart && !WHEELED.has(a.look.cart) ? 1 : 0;
    const own = n > 0 ? host.horsesOf?.(a.id, n, a.look.mount ? "being ridden" : `drawing a ${a.look.cart}`) : undefined;
    if (own?.length) a.look.beasts = own;
  }
  // A fire in the hearth or the forge of the building the player is in (N32).
  for (const q of s.inside?.furniture ?? []) if (q.kind === "hearth" || q.kind === "forge") lights.push({ id: `in-fire:${q.id}`, x: q.x, y: q.y, kind: "fire", on: true });
  // The player's own lantern, alight (N113).
  if (p.body?.lit) lights.push({ id: "player", x: s.position.x, y: s.position.y, kind: "torch", on: true });
  // The people inside the building the player is in (N32): where the interior puts them by what they're doing.
  for (const q of s.inside?.people ?? []) actors.push({ id: q.id, kind: "folk", x: q.x, y: q.y, look: { ...indoorLook(host.crowd(), q.id, townSpecies, culture), ...acting(q.doing) }, label: q.name.split(" ")[0]!, tip: `${q.name}: ${q.doing}`, flags: [] });
  if (sim) {
    pos.forEach((at, i) => {
      if (!at.visible || !inBox(box, at.x, at.y)) return;
      const who = sim.roster.people[i]!;
      if (promoted.has(who.id)) return;
      const flags: Actor["flags"] = [];
      if (CLASS_RANK[who.cls] >= 6) flags.push("noble");
      if (who.cls === "slave") flags.push("lowborn");
      // A whole life (N93): mourning dress, wounds, age, a byname over the head and in the hover text.
      const life = host.lifeOf?.(who.id, who.age, who.name) ?? null;
      actors.push({
        id: who.id,
        kind: "folk",
        x: at.x,
        y: at.y,
        look: { sprite: "people/body", tint: who.color, size: folkSize(who.age, who.job === "child", folk(who.id)), ...whoLook({ species: folk(who.id), sex: who.gender, years: who.job === "child" ? 8 : who.age, cls: who.cls, job: who.job, culture }), ...(CLASS_RANK[who.cls] >= 6 ? { trim: who.cls === "royal" ? "#ffe9a0" : "#f0d8f0" } : {}), ...(life?.tags.length ? { life: life.tags } : {}), ...feelingLook(host, who.id, false), ...castLook(at), ...acting(at.doing, at.cast?.hold, at.stand) },
        label: life?.byname ?? who.name.split(" ")[0]!,
        ...(at.stand ? { at: at.stand.id, facing: at.stand.face } : at.cast?.facing && !at.moving ? { facing: at.cast.facing } : {}),
        tip: life?.words.length ? `${describeFolk(sim, i, at)} · ${life.words.join(", ")}` : describeFolk(sim, i, at),
        flags,
      });
      // Land, money and class (N97): the household's purse and debts in the hover text; a skimming official's fine coat.
      const purse = host.purseOf?.(who.id, who.home) ?? null;
      if (purse) {
        const a = actors[actors.length - 1]!;
        if (purse.words.length) a.tip = `${a.tip} · ${purse.words.join(", ")}`;
        if (purse.tags.length) a.look.life = [...(a.look.life ?? []), ...purse.tags];
      }
      // Hunger, thirst, tiredness and cold (N128), and what there is to eat at home.
      const wants = folkNeeds(s.crowd ? sim.needsAt(who, s.time.day, s.time.hour * 60 + s.time.minute, s.crowd.day) : null, host.larderOf?.(who.home));
      if (wants.words.length || wants.tags.length) {
        const a = actors[actors.length - 1]!;
        if (wants.words.length) a.tip = `${a.tip} · ${wants.words.join(", ")}`;
        if (wants.tags.length) a.look.life = [...(a.look.life ?? []), ...wants.tags];
      }
      // Inner life (N98): strain, the drink, madness, a friend, the family face.
      withMind(actors[actors.length - 1]!, host.mindOf?.(who.id, who.name, s.time.hour) ?? null);
    });
  }
  // N98: friends walk together (one steps beside the other when both are near), the mad wander off the paths.
  if (sim) {
    const at = new Map(actors.map((a) => [a.id, a]));
    // Those with a part in a scene keep their place in it.
    const placed = new Set(pos.flatMap((q, i) => (q.cast || q.stand ? [sim.roster.people[i]!.id] : [])));
    const wall = solidOf(s, land);
    const open = (x: number, y: number) => inBox(box, x, y) && !wall(x, y);
    for (const a of actors) {
      if (placed.has(a.id) || a.at) continue;
      const w = a.look.mind?.with ? at.get(a.look.mind.with) : undefined;
      if (w && a.id > w.id && Math.abs(w.x - a.x) + Math.abs(w.y - a.y) <= 8 && open(w.x + 1, w.y)) {
        a.x = w.x + 1;
        a.y = w.y;
      }
      if (a.look.mind?.tags.includes("mad") && !a.look.mind.tags.includes("withdrawn")) {
        const k = (s.time.hour * 7 + a.id.length) % 5;
        if (open(a.x + k - 2, a.y + 2 - k)) {
          a.x += k - 2;
          a.y += 2 - k;
        }
      }
    }
  }

  armEveryone(actors, { mage: host.mageAt, school: host.schoolAt, own: ownArm }, !!s.inside);
  dressForHour(actors, s, light, host.country?.(s.road ? { x: s.position.x, y: s.position.y } : s.map.id.split(":")[0]!)?.land);

  // In a conversation the two face each other (the rest face the way they walk, the adapter's to draw).
  const other = f.talking ? actors.find((a) => a.id === f.talking) : undefined;
  if (other) {
    actors[0]!.facing = facingTo(actors[0]!, other);
    other.facing = facingTo(other, actors[0]!);
  }

  // ---- the prompt under whoever E or F acts on ----
  let prompt: Frame["prompt"] = null;
  if (near.prey && !f.talking) prompt = { text: near.prey.engaged ? "F: fight · R: run" : near.prey.reach ? `F: hunt${near.prey.warn ? " (poaching)" : ""}` : "F: fight", target: near.prey.uid, x: near.prey.x, y: near.prey.y, tone: near.prey.engaged ? "danger" : "fight" };
  else if (near.talker && f.talking !== near.talker.id && !s.npcs.find((n) => n.id === near.talker!.id)?.companion) {
    prompt = { text: `E: talk to ${near.talker.name}`, target: near.talker.id, x: near.talker.x, y: near.talker.y, tone: "talk" };
  } else if (near.plant && !f.talking) prompt = { text: `F: pick ${near.plant.name}`, target: near.plant.id, x: near.plant.x, y: near.plant.y, tone: "talk" };

  // ---- the place's whole plan: every building, so what is laid out round the town does not follow the view ----

  // ---- the place's locale (G8 locality): how its land, wealth and size change how its buildings are built ----
  const locale = s.road || s.inside ? null : host.locale?.() ?? null;
  // Its wealth in steps, so a place is not rebuilt for every day's small change.
  const built = locale && { ...locale, wealth: Math.round(locale.wealth * 10) / 10 };
  const style = built ? host.buildLook?.()?.style : undefined;
  const plan: NonNullable<Frame["plan"]> = s.road || s.inside ? [] : s.map.buildings.map((b, i) => {
    const look = lookOf(s.map.id, b, i, built, style);
    return { id: i, x: b.x, y: b.y, w: b.w, h: b.h, kind: b.kind ?? "house", door: doorOf(s.map.tiles, b), ...(look ? { look } : {}) };
  });

  // ---- what there is to hear (N29): facts only; the adapter's soundscape() decides the mix ----
  const sound = soundOf(s, sim, pos, land);
  signs.push(...roomSigns(s));

  return {
    sound,
    map: { id: mapId, name: s.road ? s.road.where : s.map.name, kind: s.road ? "road" : "place", w: s.road ? null : s.map.w, h: s.road ? null : s.map.h, ...(locale ? { locale } : {}) },
    box,
    patches,
    buildings,
    lights,
    signs,
    plan,
    stage: s.road || s.inside ? null : host.stage?.() ?? null,
    dressing: s.road || s.inside ? null : host.dressing?.({ season: s.time.season, snow: !!s.time.snow }) ?? null,
    stands: s.road || s.inside ? [] : [...f.crowd.stands, ...works.values()],
    ...(s.road || s.inside ? {} : { marks: host.marks?.() ?? [] }),
    made: madeKinds(),
    actors: { upsert: actors, remove: [] },
    player: { id: "player", x: s.position.x, y: s.position.y },
    ambience: { light, timeOfDay: s.time.timeOfDay, weather: s.time.weather, season: s.time.season, turn: Math.round(((((s.time.day - 1) * 4) / s.time.daysPerYear) % 1) * 100) / 100, ...(s.time.snow ? { snow: true } : {}), ...wetness(s, host), fires },
    prompt,
    fight: s.fight,
    chatter: f.chatter ?? [],
    gossip: f.gossip ?? [],
    // Quick walking (N26 Part C2): the adapter animates a step in the time the server takes over it.
    stepMs: Math.round(STEP_MS / (s.road?.quiet ?? 1)),
  };
}

/** Types of made kinds the view tells of (N95 step 7). */
const MADE_TYPES = new Set(["emotions", "traits", "creatures", "weapons"]);
/** How many of the newest made kinds a frame carries. */
const MADE_SHOWN = 8;

/** N95 step 7: the newest kinds the world made while it ran (not the admin's edits, not retired ones), newest first. */
export function madeKinds(): MadeKind[] {
  const out: MadeKind[] = [];
  for (const d of catalog.own()) {
    if (d.status !== "active" || !MADE_TYPES.has(d.type) || (d.origin !== "director" && d.origin !== "derived")) continue;
    let name = d.id.replace(/_/g, " ");
    try {
      const n = (JSON.parse(d.text) as { name?: unknown }).name;
      if (typeof n === "string" && n) name = n;
    } catch {
      // a kind whose text is not JSON keeps its id as a name
    }
    out.push({ type: d.type, id: d.id, name, born: d.born, cause: d.cause ?? "" });
  }
  out.sort((a, b) => b.born - a.born || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return out.slice(0, MADE_SHOWN);
}

/**
 * A few of the crowd's conversations in the box, quarrels first then nearest the player, far enough apart that the
 * bubbles don't sit on each other (the rule the browser used for the camera's box, now in one place).
 */
export function pickChatter(s: Snapshot, crowd: CrowdClock, box: Frame["box"]): NonNullable<Frame["chatter"]> {
  const sim = crowd.sim;
  if (!sim || !s.crowd || crowd.pos.length === 0) return [];
  // What is going on live comes first (N108): what those two are really saying to each other.
  const scenes = s.crowd.scenes ?? [];
  const spoken = new Set(scenes.flatMap((c) => [c.a, c.b]));
  const marks = s.crowd.marks && s.crowd.marks.length > 0 ? new Map(s.crowd.marks.map((m) => [markKey(m.a, m.b, m.k), m])) : undefined;
  const promoted = new Set(s.npcs.map((n) => n.id));
  const id = (i: number) => sim.roster.people[i]!.id;
  const chats = sim.chats(s.time.day, s.time.hour * 60 + s.time.minute, s.crowd.day, crowd.pos, box, marks).filter((c) => !promoted.has(id(c.a)) && !promoted.has(id(c.b)) && !spoken.has(id(c.a)) && !spoken.has(id(c.b)));
  const me = s.position;
  const d2 = (i: number) => (crowd.pos[i]!.x - me.x) ** 2 + (crowd.pos[i]!.y - me.y) ** 2;
  const quarrel = (c: Chat) => (c.kind && isHostile(c.kind) ? 0 : 1);
  chats.sort((a, b) => quarrel(a) - quarrel(b) || d2(a.a) - d2(b.a));
  const picked: Chat[] = [];
  for (const c of chats) {
    const a = crowd.pos[c.a]!;
    if (picked.every((o) => Math.abs(crowd.pos[o.a]!.x - a.x) >= 7 || Math.abs(crowd.pos[o.a]!.y - a.y) >= 4)) picked.push(c);
    if (picked.length >= BUBBLES) break;
  }
  return [...scenes.map((c) => ({ ...c, bow: false })), ...picked.map((c) => ({ a: id(c.a), b: id(c.b), lines: c.lines, hot: !!c.kind && isHostile(c.kind), bow: c.bow }))].slice(0, BUBBLES + 1);
}

// ---------- changes only ----------

/** What the adapter has, so a frame can send only what changed. */
export class SentFrame {
  map: string | null = null;
  patches = new Set<string>();
  actors = new Map<string, { json: string; x: number; y: number }>();
  buildings = new Map<number, string>();
  lights = new Map<string, string>();
  signs = "";
  plan = "";
  stage = "";
  dressing: Frame["dressing"] | undefined = undefined;
  stands = "";
  marks = "";
  sound = "";
  made = "";
  rest = "";

  reset(): void {
    this.map = null;
    this.patches.clear();
    this.actors.clear();
    this.buildings.clear();
    this.lights.clear();
    this.dressing = undefined;
    this.signs = this.plan = this.stage = this.stands = this.marks = this.sound = this.made = this.rest = "";
  }
}

/** Can someone walk straight from one tile to another without brushing a wall? (Their own two tiles don't count: a doorway is one.) */
export function straightWay(from: { x: number; y: number }, to: { x: number; y: number }, solid: (x: number, y: number) => boolean): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const n = Math.ceil(Math.hypot(dx, dy) * 4);
  const end = (x: number, y: number) => (x === Math.round(from.x) && y === Math.round(from.y)) || (x === Math.round(to.x) && y === Math.round(to.y));
  for (let i = 1; i < n; i++) {
    const x = from.x + (dx * i) / n;
    const y = from.y + (dy * i) / n;
    for (const ox of [-0.3, 0.3]) for (const oy of [-0.3, 0.3]) {
      const tx = Math.round(x + ox);
      const ty = Math.round(y + oy);
      if (!end(tx, ty) && solid(tx, ty)) return false;
    }
  }
  return true;
}

/**
 * The way round walls to draw a walker along between two tiles: the corners they turn at and the end. Undefined when the straight way is
 * clear, or there is none near enough (the adapter moves them straight).
 */
export function routeBetween(from: { x: number; y: number }, to: { x: number; y: number }, solid: (x: number, y: number) => boolean, budget: number): Array<{ x: number; y: number }> | undefined {
  const far = Math.abs(from.x - to.x) + Math.abs(from.y - to.y);
  if (far <= 1 || far > 40 || budget <= 0 || !Number.isInteger(to.x) || !Number.isInteger(to.y) || !Number.isInteger(from.x) || !Number.isInteger(from.y)) return undefined;
  if (straightWay(from, to, solid)) return undefined;
  const path = findPath(from, (t) => t.x === to.x && t.y === to.y, (x, y) => solid(x, y) && !(x === to.x && y === to.y), budget);
  if (!path || path.length > 60) return undefined;
  // Tile by tile it is all right angles: people walk from corner to corner.
  const out: Array<{ x: number; y: number }> = [];
  let at = from;
  for (let i = 0; i < path.length; i++) {
    const next = path[i + 1];
    if (next && straightWay(at, next, solid)) continue;
    at = path[i]!;
    out.push({ x: at.x, y: at.y });
  }
  return out;
}

/**
 * Turn a whole frame into what changed since `sent` (and remember it). A new map is sent whole. Actors that only
 * moved go as `move` entries, with a way round walls (`routes`) when the straight one isn't clear.
 */
/** Bytes of actors sent whole in one frame, beyond the player and the people one talks to (the rest come next frame). */
export const WHOLE_ACTOR_BYTES = 4500;
/** What a frame may spend on actors altogether: in a street where many walk, fewer are sent whole in the same frame. */
export const ACTOR_BYTES = 5500;
/** Always left for actors sent whole, however many walk, so that new ones do come in. */
const WHOLE_ACTOR_LEAST = 1000;

export function diffFrame(sent: SentFrame, full: Frame, solid: (x: number, y: number) => boolean): { frame: Frame; whole: boolean; empty: boolean; held: number } {
  const whole = sent.map !== full.map.id;
  if (whole) sent.reset();
  sent.map = full.map.id;
  for (const p of full.patches ?? []) {
    // The same ground drawn anew (a place that grew, a room's floor laid or taken up): the client keeps only the newest.
    const same = p.key.split(":").slice(0, 3).join(":");
    for (const k of sent.patches) if (k !== p.key && (k === same || k.startsWith(`${same}:`))) sent.patches.delete(k);
    sent.patches.add(p.key);
  }
  const upsert: Actor[] = [];
  const move: NonNullable<Frame["actors"]["move"]> = [];
  const routes: NonNullable<Frame["actors"]["routes"]> = [];
  const seen = new Set<string>();
  // Everyone but the player (who goes a step at a time) gets a way round walls when the straight one isn't clear.
  let budget = 30_000;
  const wayOf = (a: Actor, old: { x: number; y: number }) => {
    if (a.kind === "player" || Math.abs(a.x - old.x) + Math.abs(a.y - old.y) <= 1) return undefined;
    budget -= 100;
    const route = routeBetween(old, a, solid, Math.min(1500, budget));
    if (route) budget -= 200;
    return route;
  };
  // Actors sent whole in one frame stay under a byte budget (a step into a busy street, a bell that turns a crowd):
  // the player and the people one talks to always go, the rest past the budget wait for the next frame, which
  // sends them because the client still has their old look.
  // Those who only walk, and those who are gone, go in the same frame, so what they take comes off the budget first.
  const here = new Set<string>();
  let walking = 0;
  for (const a of full.actors.upsert) {
    here.add(a.id);
    const old = sent.actors.get(a.id);
    if (old && (old.x !== a.x || old.y !== a.y)) walking += JSON.stringify([a.id, a.x, a.y]).length + 1;
  }
  for (const id of sent.actors.keys()) if (!here.has(id)) walking += id.length + 3;
  let room = Math.max(WHOLE_ACTOR_LEAST, Math.min(WHOLE_ACTOR_BYTES, ACTOR_BYTES - walking));
  let held = 0;
  for (const a of full.actors.upsert) {
    seen.add(a.id);
    const { x, y, route: _r, ...rest } = a;
    const json = JSON.stringify(rest);
    const old = sent.actors.get(a.id);
    if (!old || old.json !== json) {
      const must = whole || a.kind === "player" || a.kind === "npc" || a.kind === "companion";
      if (!must && room - json.length < 0) {
        // Not this frame: an actor the client already has just moves; a new one comes in next frame.
        if (old && (old.x !== x || old.y !== y)) {
          move.push([a.id, x, y]);
          const route = wayOf(a, old);
          if (route) routes.push({ id: a.id, route });
          sent.actors.set(a.id, { json: old.json, x, y });
        }
        held++;
        continue;
      }
      room -= json.length + 16;
      const route = old && (old.x !== x || old.y !== y) ? wayOf(a, old) : undefined;
      upsert.push(route ? { ...a, route } : a);
    } else if (old.x !== x || old.y !== y) {
      const route = wayOf(a, old);
      move.push([a.id, x, y]);
      if (route) routes.push({ id: a.id, route });
    }
    sent.actors.set(a.id, { json, x, y });
  }
  const remove = [...sent.actors.keys()].filter((id) => !seen.has(id));
  for (const id of remove) sent.actors.delete(id);
  const frame: Frame = { ...full, actors: { upsert, move, routes, remove } };
  // Buildings and lights by id: a whole frame sends the lists, any other only what changed and the ids gone from view.
  const changed = <T extends { id: K }, K>(list: T[], had: Map<K, string>): { upsert: T[]; gone: K[] } => {
    const now = new Map(list.map((x) => [x.id, JSON.stringify(x)]));
    const upsert = list.filter((x) => had.get(x.id) !== now.get(x.id));
    const gone = [...had.keys()].filter((id) => !now.has(id));
    had.clear();
    for (const [id, json] of now) had.set(id, json);
    return { upsert, gone };
  };
  const b = changed(full.buildings ?? [], sent.buildings);
  const l = changed(full.lights ?? [], sent.lights);
  if (!whole) {
    if (b.upsert.length) frame.buildings = b.upsert;
    else delete frame.buildings;
    if (l.upsert.length) frame.lights = l.upsert;
    else delete frame.lights;
    if (b.upsert.length || b.gone.length || l.upsert.length || l.gone.length) frame.drop = { buildings: b.gone, lights: l.gone };
  }
  const signs = JSON.stringify(full.signs ?? []);
  if (signs === sent.signs && !whole) delete frame.signs;
  sent.signs = signs;
  const plan = JSON.stringify(full.plan ?? []);
  if (plan === sent.plan && !whole) delete frame.plan;
  sent.plan = plan;
  const stage = JSON.stringify(full.stage ?? null);
  if (stage === sent.stage && !whole) delete frame.stage;
  sent.stage = stage;
  // The same object until something in it changes (game/town/dressing.ts), so it need not be written out to be compared.
  if (full.dressing === sent.dressing && !whole) delete frame.dressing;
  sent.dressing = full.dressing;
  const stands = JSON.stringify(full.stands ?? []);
  if (stands === sent.stands && !whole) delete frame.stands;
  sent.stands = stands;
  const sound = JSON.stringify(full.sound ?? null);
  if (sound === sent.sound && !whole) delete frame.sound;
  sent.sound = sound;
  const marks = JSON.stringify(full.marks ?? []);
  if (marks === sent.marks && !whole) delete frame.marks;
  sent.marks = marks;
  const made = JSON.stringify(full.made ?? []);
  if (made === sent.made && !whole) delete frame.made;
  sent.made = made;
  if (!frame.patches?.length) delete frame.patches;
  if (!frame.chatter?.length) delete frame.chatter;
  if (!frame.gossip?.length) delete frame.gossip;
  const rest = JSON.stringify([full.box, full.player, full.ambience, full.prompt, full.fight, full.map]);
  const empty = !whole && upsert.length === 0 && move.length === 0 && remove.length === 0 && !frame.patches && !frame.buildings && !frame.lights && !frame.drop && !frame.signs && !frame.plan && frame.stage === undefined && frame.dressing === undefined && !frame.stands && !frame.marks && !frame.made && !frame.sound && !frame.chatter && !frame.gossip && rest === sent.rest;
  sent.rest = rest;
  if (move.length === 0) delete frame.actors.move;
  if (routes.length === 0) delete frame.actors.routes;
  return { frame, whole, empty, held };
}

/** N95: the mark of a felt feeling over a head (any kind the world knows), or nothing. */
function feelingLook(host: Pick<ViewHost, "feelingOf">, id: string, dead: boolean): { feeling?: { kind: string; colour: string } } {
  if (dead) return {};
  const f = host.feelingOf?.(id) ?? null;
  return f ? { feeling: f } : {};
}
