import { cumulative, EATING_OUT, isWorkings, minePath, pointAt, seedOf, WALK_PACE, type OutSpell, type Plot, type RoadData, type RoadPlace, type RoadPoint } from "@garden-of-eden/shared";
import type { PeopleStore, PersonRow } from "../../store/peopleStore.js";
import type { FarmStore } from "../../store/farmStore.js";
import { plotsOf } from "../farm/fields.js";
import type { Realm } from "../realm/types.js";
import { ageOn } from "../realm/who.js";
import type { Town } from "../town.js";
import { siteMap } from "../../web/sites.js";
import { landOf, walkableAt } from "./ground.js";
import { oreCarter } from "./ore.js";
import { fieldsRound, placedAt } from "./placed.js";
import { shareOut, shoresOf, type Bank, type Shore } from "./shore.js";

/**
 * People going to work along the road (N26F decision 12). A town's miners walk out to its working mine and back, its
 * hunters to the edge of its woods, its fishers to the nearest water, the mine watch with the miners (road/watch.ts), and a carter brings the day's ore to
 * town each afternoon. A commute isn't a journey (a town's miners every day would flood `realm.journeys`): it is worked
 * out from the town's own people rows, like the crowd, as a pure function of the day and the minute, only for places
 * near the player, and nothing is saved. To their town's crowd they are "out" (the routines' `out:exit_road` and
 * `out:exit_woods`); this says where on the land they are for just as long as the crowd has them out (`spells`), so nobody is in
 * two places, and a holy day, a storm, a sickbed, a shut mine or the winter's work at home keeps them from the fields and the mine.
 * At work they work: along the rows of their strip, at the rock face and the heap, through the edge of the wood, at the water's edge.
 */
export interface Commute {
  person: string;
  name: string;
  job: "miner" | "hunter" | "herbalist" | "fisher" | "carter" | "guard" | "farmer";
  gender: string;
  cls: string;
  // ("carter": a porter of the place driving the ore cart today.)
  /** Their town. */
  from: string;
  /** Where they work: a road place's id, a plot's (`pl:`), or `water:<site>` (shore.ts). */
  to: string;
  /** Minutes of the day: when they leave the gate, and when they leave work to walk home. */
  out: number;
  back: number;
  /** What a carter carries in: the day's ore. */
  cargo?: Record<string, number>;
  /** When the town's own crowd has them out today, and at what (unknown for a town whose map was never made: then `out` and `back`). */
  spells?: OutSpell[];
  /** Which of those who work in the same place they are, and how many they are: each has their own row. */
  k?: number;
  crew?: number;
  /** A fisher's water, and their spot on its bank (none: out on it). */
  water?: { shore: Shore; bank?: Bank };
}

/** Someone on their way to work, at it, or on their way home. */
export interface CommuterSpot {
  x: number;
  y: number;
  where: "going" | "working" | "coming back";
  /** "reaping"; unset when only the hours are known. */
  doing?: string;
  hold?: string;
  facing?: "n" | "e" | "s" | "w";
  /** Down the mine, or out on the water: there, and not to be seen. */
  below?: true;
}

type Land = ReturnType<typeof landOf>;

/** The working mine and the woods of a place, as places on the road. */
export function workPlacesOf(data: RoadData, site: string): { mine?: RoadPlace; woods?: RoadPlace } {
  return { mine: data.places.find((p) => p.id === `workings:${site}`), woods: data.places.find((p) => p.id === `woods:${site}`) };
}

/** Ore a mine of this level gives in a day (what its carter brings in). */
export const ORE_PER_LEVEL = 2;

const jitter = (id: string, day: number, span: number) => (seedOf(`${id}|commute|${day}`) >>> 0) % span;

/** Who of a place walks out to work along the road today, and when. */
export function commutesOf(realm: Realm, people: PeopleStore, site: string, day: number, data: RoadData, farm?: FarmStore): Commute[] {
  const s = realm.settlements[site];
  if (!s || s.abandoned || s.fallen) return [];
  const { mine, woods } = workPlacesOf(data, site);
  const rows = (people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && ageOn(r, day) >= 14);
  const out: Commute[] = [];
  // Farmers walk out to a plot their household holds (N26G decision 5).
  const who = (r: PersonRow) => ({ person: r.id, name: r.name, gender: r.gender, cls: r.cls });
  const held = new Map<string, string[]>();
  if (farm && s.fields?.kept) for (const p of farm.plotsOf(site).values()) held.set(p.holder, [...(held.get(p.holder) ?? []), p.id]);
  for (const r of rows.sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const ours = r.home !== null ? held.get(`hh:${site}:${r.home}`) : undefined;
    if ((r.job === "farmer" || r.cls === "serf") && ours && ours.length > 0) {
      out.push({ ...who(r), job: "farmer", from: site, to: ours[jitter(r.id, day, ours.length)]!, out: 330 + jitter(r.id, day, 60), back: 990 + jitter(r.id, day + 1, 60) });
      continue;
    }
    if (r.job === "miner" && mine) out.push({ ...who(r), job: "miner", from: site, to: mine.id, out: 360 + jitter(r.id, day, 60), back: 960 + jitter(r.id, day + 1, 60) });
    else if (r.job === "fisher") out.push({ ...who(r), job: "fisher", from: site, to: `water:${site}`, out: 330 + jitter(r.id, day, 60), back: 900 + jitter(r.id, day + 1, 90) });
    else if ((r.job === "hunter" || r.job === "herbalist") && woods) out.push({ ...who(r), job: r.job, from: site, to: woods.id, out: 330 + jitter(r.id, day, 90), back: 900 + jitter(r.id, day + 1, 120) });
  }
  // The day's ore comes to town on a cart: one carter of the place, the day's output aboard.
  const carter = mine && oreCarter(rows, day);
  if (carter && mine && out.some((c) => c.job === "miner")) out.push({ ...who(carter), job: "carter", from: site, to: mine.id, out: 720 + jitter(carter.id, day, 60), back: 900, cargo: { "iron ore": ORE_PER_LEVEL * (s.buildings.mine ?? 1) } });
  return out;
}

/** The road between a place's gate and a work place on it: the points, gate first. */
function wayTo(data: RoadData, site: string, to: RoadPlace): RoadPoint[] | null {
  const road = data.roads.find((r) => r.id === to.road);
  if (!road) return null;
  const cum = cumulative(road.pts);
  const fromT = road.a === site ? 0 : road.length;
  const n = Math.max(2, Math.ceil(Math.abs(to.t - fromT) / 20));
  const pts: RoadPoint[] = [];
  for (let i = 0; i <= n; i++) pts.push(pointAt(road.pts, cum, fromT + ((to.t - fromT) * i) / n));
  // Off the road to it: to a mine's mouth by its own path, round the hill if need be.
  pts.push(...(isWorkings(to) ? minePath(to) : [to.at]));
  return pts;
}

/** Minutes at one spot of the work before the next step along it, and minutes a miner keeps at one part of the work. */
const ALONG = 3;
const SHIFT = 20;
/** The places of the work above ground at a mine, across its mouth: picks at the rock face and at the heaps, and those who carry between. */
const MINE_WORK: ReadonlyArray<{ deep: number; face: number } | { heap: number }> = [
  { deep: 0, face: -2 }, { heap: 4 }, { deep: 0, face: 3 }, { heap: -4 }, { deep: 0, face: -3 }, { deep: 0, face: 2 }, { heap: 5 }, { deep: -2, face: 4 }, { deep: 0, face: -4 }, { heap: -5 }, { deep: -2, face: -4 }, { heap: 3 },
];
/** How far along the wood's edge a hunter ranges (tiles). */
const RANGE = 9;

/** The nearest tile to one that can be stood on, out on the open land. */
function standable(land: Land | undefined, x: number, y: number): { x: number; y: number } {
  if (!land) return { x, y };
  for (let r = 0; r <= 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && walkableAt(land, x + dx, y + dy) && !placedAt(land, x + dx, y + dy)) return { x: x + dx, y: y + dy };
  return { x, y };
}

/** Where someone is at their work, a minute of the day, and what they have in their hands there. */
function atWork(c: Commute, to: RoadPlace, plot: Plot | undefined, minute: number, doing: string | undefined, land?: Land): Pick<CommuterSpot, "x" | "y" | "hold" | "facing" | "below"> {
  const h = seedOf(c.person) >>> 0;
  const k = c.k ?? h % 8;
  const crew = Math.max(1, c.crew ?? 8);
  const eating = doing === EATING_OUT;
  if (plot) {
    // Strips are worked along their length, a row each; when there are more hands than rows, some start farther up.
    const [long, short] = plot.w >= plot.h ? [plot.w, plot.h] : [plot.h, plot.w];
    const xy = (a: number, b: number) => (plot.w >= plot.h ? { x: plot.x + a, y: plot.y + b } : { x: plot.x + b, y: plot.y + a });
    // They sit down to eat together at the end of the strip.
    if (eating) return standable(land, xy(Math.floor(k / short) % long, k % short).x, xy(Math.floor(k / short) % long, k % short).y);
    const row = crew >= short ? k % short : Math.floor(((k + 0.5) * short) / crew);
    const up = Math.floor(k / short) * Math.max(2, Math.floor(long / Math.ceil(crew / short)));
    const lap = Math.max(1, 2 * long - 2);
    const step = (Math.floor((minute + (h % ALONG)) / ALONG) + up) % lap;
    const p = xy(step < long ? step : lap - step, row);
    return standable(land, p.x, p.y);
  }
  // Toward the place from the road, and across it.
  const len = Math.hypot(to.at.x - to.on.x, to.at.y - to.on.y) || 1;
  // A mine's hill is always north of its mouth.
  const u = isWorkings(to) ? { x: 0, y: -1 } : { x: (to.at.x - to.on.x) / len, y: (to.at.y - to.on.y) / len };
  const spot = (deep: number, side: number) => standable(land, Math.round(to.at.x + u.x * deep - u.y * side), Math.round(to.at.y + u.y * deep + u.x * side));
  if (c.job === "miner") {
    if (eating) return spot(-3 - (Math.floor(k / 11) % 2), (k % 11) - 5);
    // Each keeps at one part of the work for a while and then takes the next; of a big crew most are down in the dark, turn about.
    const at = (k + Math.floor(minute / SHIFT)) % Math.max(crew, MINE_WORK.length);
    const work = MINE_WORK[at];
    if (!work) return { x: to.at.x, y: to.at.y, below: true };
    if ("face" in work) return { ...spot(work.deep, work.face), hold: "pick", facing: work.deep === 0 ? "n" : work.face < 0 ? "w" : "e" };
    // Out of the mouth with a sack of ore, to the heap, and back for the next.
    const full = Math.floor((minute + (h % 4)) / 2) % 2 === 0;
    return full ? { ...spot(-3, work.heap), hold: "sack" } : spot(-1, Math.sign(work.heap));
  }
  if (c.job === "carter") return spot(-3, 1);
  // Hunters and herbalists: along the edge of the wood, a little way on every few minutes.
  const n = Math.floor((minute + (h % 5)) / 5);
  const lap = 4 * RANGE;
  const s = (n + (h % lap)) % lap;
  return spot(-1 - ((h >>> 5) % 4), (s < lap / 2 ? s : lap - s) - RANGE);
}

/** Minutes a fisher keeps to one spot of the bank before they try the next. */
const CAST = 25;

/** Where a fisher stands at the water, facing it. More than there are banks for are out on it in the boats. */
function atWater(c: Commute, { shore, bank }: NonNullable<Commute["water"]>, minute: number): Pick<CommuterSpot, "x" | "y" | "facing" | "below"> {
  if (!bank) return { ...shore.at, below: true };
  const { x, y, facing } = bank.next && Math.floor((minute + ((seedOf(c.person) >>> 0) % CAST)) / CAST) % 2 === 1 ? bank.next : bank;
  return { x, y, facing };
}

/** Where a commuter is at a minute of the day: on the way, at work, or not out (null: at home, or in town). */
export function commuterAt(c: Commute, data: RoadData, minuteOfDay: number, plots?: Plot[], land?: Land): CommuterSpot | null {
  const water = c.water;
  const plot = c.to.startsWith("pl:") ? plots?.find((p) => p.id === c.to) : undefined;
  const to = plot ? ({ at: { x: plot.x + Math.floor(plot.w / 2), y: plot.y + Math.floor(plot.h / 2) } } as RoadPlace) : water ? ({ at: water.shore.at } as RoadPlace) : data.places.find((p) => p.id === c.to);
  const fp = plot ? data.footprints.find((f) => f.id === c.from) : undefined;
  // To a plot: out of the nearest gate and straight across the fields.
  const gate = fp ? Object.values(fp.gates).sort((a, b) => Math.hypot(a.x - to!.at.x, a.y - to!.at.y) - Math.hypot(b.x - to!.at.x, b.y - to!.at.y))[0] : undefined;
  const way = plot ? (gate ? [gate, to!.at] : null) : water ? [water.shore.gate, ...(water.bank?.way ?? [water.shore.at])] : to ? wayTo(data, c.from, to) : null;
  if (!to || !way) return null;
  const cum = cumulative(way);
  const len = cum.at(-1)!;
  const walk = len / WALK_PACE;
  const on = (d: number, where: "going" | "coming back", hold?: string): CommuterSpot => {
    const p = pointAt(way, cum, d);
    const at = { x: Math.round(p.x), y: Math.round(p.y) };
    return { ...(water && land && !walkableAt(land, at.x, at.y) ? standable(land, at.x, at.y) : at), where, ...(hold ? { hold } : {}) };
  };
  if (c.spells) {
    const spell = c.spells.find((s) => minuteOfDay >= s.from && minuteOfDay < s.to);
    if (!spell) return null;
    const gone = minuteOfDay - spell.from;
    const left = spell.to - minuteOfDay;
    const part = spell.parts.filter((p) => p.from <= minuteOfDay).at(-1)!;
    // They are due back at the edge when the crowd has them there: they turn for home in time.
    if (Math.min(gone, left) < walk) return on(Math.min(gone, left) * WALK_PACE, gone <= left ? "going" : "coming back", part.hold);
    const { hold, ...at } = water ? { ...atWater(c, water, minuteOfDay), hold: undefined } : atWork(c, to, plot, minuteOfDay, part.doing, land);
    const tool = part.doing === EATING_OUT ? undefined : (hold ?? (c.job === "miner" || c.job === "carter" ? undefined : part.hold));
    return { ...at, where: "working", doing: part.doing, ...(tool ? { hold: tool } : {}) };
  }
  // A carter goes out empty after noon and comes back loaded; the rest go out in the morning and home after work.
  const there = c.out + walk;
  const leave = Math.max(there, c.back);
  if (minuteOfDay < c.out || minuteOfDay >= leave + walk) return null;
  if (minuteOfDay < there) return on(((minuteOfDay - c.out) / walk) * len, "going");
  if (minuteOfDay >= leave) return on(len - ((minuteOfDay - leave) / walk) * len, "coming back");
  return { ...(water ? { ...atWater(c, water, minuteOfDay), hold: "net" } : atWork(c, to, plot, minuteOfDay, undefined, land)), where: "working" };
}

/** Today's commutes of a place, with the hours its own crowd has each of them out, and their places among those they work with. */
function commutesToday(town: Town, site: string, data: RoadData): Commute[] {
  const realm = town.world.realm!;
  const s = realm.settlements[site];
  let all = commutesOf(realm, town.store!.people, site, town.world.day, data, town.store!.farm);
  // The town's map is only read here: one that was never made has its hours by rote.
  if (s?.mapFrozen && all.length > 0) {
    const { sim, day } = town.crowdSeen(site, siteMap(s, "village", realm));
    if (sim) {
      const minute = town.world.hour * 60 + (town.world.minute ?? 0);
      all = all.flatMap((c) => {
        const p = sim.person(c.person);
        if (!p) return [];
        const spells = sim.outOn(p, town.world.day, day);
        // Whoever has a part in something going on in the street (N108) is there.
        return spells.length === 0 || sim.at(p, town.world.day, minute, day).visible ? [] : [{ ...c, spells }];
      });
    }
  }
  const crews = new Map<string, number>();
  for (const c of all) crews.set(c.to, (c.k = crews.get(c.to) ?? 0) + 1);
  for (const c of all) c.crew = crews.get(c.to)!;
  return all;
}

type Walking = Commute & CommuterSpot;
const memo = new WeakMap<Town, Map<string, { key: string; all: Walking[] }>>();

/** Everyone of a place who is out at work or on the way this minute, as the land is drawn. Worked out once a minute. */
function commutersOf(town: Town, site: string): Walking[] {
  const realm = town.world.realm!;
  const land = landOf(realm);
  const minute = town.world.hour * 60 + (town.world.minute ?? 0);
  const key = `${town.world.day}|${minute}|${town.store!.people.revOf(site)}|${[...land.placed.values()].map((p) => p.rev).join(",")}`;
  const per = memo.get(town) ?? memo.set(town, new Map()).get(town)!;
  const hit = per.get(site);
  if (hit?.key === key) return hit.all;
  const plots = realm.settlements[site]?.fields?.kept ? fieldsRound(plotsOf(realm, realm.settlements[site]!, town.world.day), land, site) : undefined;
  const all = commutesToday(town, site, land.draw).flatMap((c) => {
    if (c.job === "fisher") c.water = shareOut(shoresOf(land, site, c.crew ?? 1), c.k ?? 0, c.crew ?? 1) ?? undefined;
    const at = commuterAt(c, land.draw, minute, plots, land);
    return at ? [{ ...c, ...at }] : [];
  });
  if (per.size > 12) per.clear();
  per.set(site, { key, all });
  return all;
}

/** What someone going to work, or at it, is about, in words. */
export function commuteWords(c: Walking): string {
  const place = c.to.startsWith("pl:") ? "field" : c.to.startsWith("woods:") ? "woods" : c.to.startsWith("water:") ? "water" : "mine";
  if (c.where !== "working") return `${c.where === "going" ? "on the way to" : "coming home from"} the ${place === "field" ? "fields" : place}${c.cargo && c.where === "coming back" ? " with the day's ore" : place === "water" && c.where === "coming back" ? " with the day's catch" : ""}`;
  if (c.job === "carter") return "loading the day's ore at the mine";
  if (c.job === "miner" && (c.doing === undefined || c.doing === "down the mine")) return c.hold === "sack" ? "carrying ore out of the mine" : c.hold || c.below ? "cutting ore at the mine" : c.doing ? "going back into the mine for more ore" : "at work at the mine";
  if (place === "water") return c.doing === EATING_OUT ? `${EATING_OUT} by the water` : "fishing at the water's edge";
  const doing = c.doing ?? "at work";
  return /\b(mine|fields?|hunting)\b/.test(doing) ? doing : `${doing}${place === "woods" ? " in the woods" : place === "mine" ? " at the mine" : ", out in the fields"}`;
}

/** Commuters near the player on the road now (or near `from`): whose, where, doing what. */
export function commutersNear(town: Town, radius: number, from?: RoadPoint): Walking[] {
  const realm = town.world.realm;
  const road = from ?? town.world.player.road;
  if (!realm || !road || !town.store) return [];
  // As the land is drawn (N106): work places and fields stand clear of the settlements' real maps.
  const data = landOf(realm).draw;
  const out: Walking[] = [];
  // Only places whose work places could be in reach.
  const sites = new Set(data.places.filter((p) => (p.id.startsWith("workings:") || p.id.startsWith("woods:")) && Math.hypot(p.at.x - road.x, p.at.y - road.y) <= 1200).map((p) => p.id.split(":")[1]!));
  // Places whose fields, or water to fish, could be in reach.
  for (const f of data.footprints) if (Math.hypot((f.x0 + f.x1) / 2 - road.x, (f.y0 + f.y1) / 2 - road.y) <= 900 && (realm.settlements[f.id]?.fields?.kept || /coast|marsh/.test(realm.settlements[f.id]?.terrain ?? ""))) sites.add(f.id);
  for (const site of sites) {
    for (const c of commutersOf(town, site)) {
      if (c.below) continue;
      // Someone who stopped for the player (hold.ts) stands there still.
      const wait = town.world.player.road?.held?.[c.person];
      const at = wait && !wait.freed ? { ...c, x: wait.x, y: wait.y } : c;
      if (Math.hypot(at.x - road.x, at.y - road.y) <= radius) out.push(at);
    }
  }
  return out;
}

/** The names of those at work at a place's mine now. */
export function minersAt(town: Town, site: string): string[] {
  if (!town.world.realm || !town.store) return [];
  return commutersOf(town, site)
    .filter((c) => c.job === "miner" && c.where === "working")
    .map((c) => c.name);
}
