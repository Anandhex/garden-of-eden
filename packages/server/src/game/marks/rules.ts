import { seedOf } from "@garden-of-eden/shared";
import type { Mark } from "@garden-of-eden/shared/view";
import { config } from "../../config.js";
import type { MarkRow } from "../../store/markStore.js";
import { siteMap, type SiteMap } from "../../web/sites.js";
import type { WorldStore } from "../db.js";
import { deathWords, type DeathRecord } from "../people/death.js";
import { peekLive } from "../live/model.js";
import { FAMINE } from "../realm/economy.js";
import { orderAt } from "../unrest/hope.js";
import type { Realm, Settlement } from "../realm/types.js";
import { seasonDays } from "../weather.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Visible consequences (N31): marks laid over a place's map from what really happened there. Stored (`marks`): a house
 * burned in a raid (repaired by a day that depends on how well the place lives), scaffolding while the place builds, a
 * grave for everyone who died there (named, with the day and how, from N25's death records; faded after ten years).
 * Worked out when drawn, from the realm as it stands: empty stalls in a famine, the banners of the factions with a hall
 * here and the ruler's colours on the hall, and the extra guards of a curfew (N58 gives that a source). Lit windows are G6's.
 */

/** Days a burned house stands before it's repaired: a season in a place doing middling well, less if it thrives, more if poor. */
export function repairDays(s: Pick<Settlement, "prosperity">): number {
  return Math.max(3, Math.round(seasonDays() * (0.5 + (100 - s.prosperity) / 80)));
}

/** Graves older than this many years, with nobody left to tend them, fade to unnamed mounds. */
export const FADE_YEARS = knob("marks.fade_years", 10, [0, 40], "Graves older than this many years, with nobody left to tend them, fade to unnamed mounds.", { int: true });
/** Graves to a row of the graveyard. */
const ROW = 8;

const village = (realm: Realm, s: Settlement): SiteMap => siteMap(s, "village", realm);

/** The realm's day for every place's marks: burned houses after a raid, scaffolding for a project, and repairs. */
export function marksRealmDay(realm: Realm, store: WorldStore, day: number): void {
  store.marks.corner = (id) => realm.settlements[id]?.mapGrown;
  for (const s of Object.values(realm.settlements)) {
    if (s.way || s.abandoned) continue;
    // A raid today: one to three houses burned, by seed.
    if (s.lastRaided === day) {
      const m = village(realm, s);
      const houses = m.buildings.map((b, i) => ({ b, i })).filter((x) => x.b.kind === "house");
      const n = Math.min(houses.length, 1 + ((seedOf(`burn|${s.id}|${day}`) >>> 0) % 3));
      const order = [...houses].sort((a, b) => (seedOf(`burn|${s.id}|${day}|${a.i}`) >>> 0) - (seedOf(`burn|${s.id}|${day}|${b.i}`) >>> 0)).slice(0, n);
      for (const { b, i } of order) {
        store.marks.add({ id: `burn:${s.id}:${day}:${i}`, site: s.id, kind: "burned", x: b.x, y: b.y, w: b.w, h: b.h, building: i, ref: `raid:${day}:${s.id}`, label: "burned in the raid", since: day, ends: day + repairDays(s), data: null });
      }
    }
    // A place that recovers rebuilds faster: a burned house is put right by the sooner of when it was due and what the place can do now.
    for (const r of store.marks.of(s.id).values()) {
      if (r.kind !== "burned" || r.ends === null || r.ends <= day) continue;
      const sooner = Math.max(day, r.since + repairDays(s));
      if (sooner < r.ends) store.marks.update(s.id, r.id, { ends: sooner });
    }
    // Scaffolding while it builds; down when the building is done (or given up).
    const standing = [...store.marks.of(s.id).values()].filter((r) => r.kind === "scaffold" && r.ends === null);
    for (const r of standing) if (!s.project || r.ref !== `project:${s.project.building}`) store.marks.end(s.id, r.id, day);
    if (s.project && !standing.some((r) => r.ref === `project:${s.project!.building}` && r.ends === null)) {
      const m = village(realm, s);
      const z = m.zones.find((x) => x.id === "square") ?? m.zones[0];
      if (z) store.marks.add({ id: `scaffold:${s.id}:${s.project.building}:${day}`, site: s.id, kind: "scaffold", x: z.x1 + 1, y: z.y0, w: 3, h: 3, building: null, ref: `project:${s.project.building}`, label: `scaffolding: ${s.project.building} going up`, since: day, ends: null, data: null });
    }
  }
}

/** A yard block's graves (eight to a row, six rows), how many blocks side by side, and where plague pits go (past the blocks). */
const BLOCK = ROW * 6;
const BLOCKS = 3;
const PIT_X = BLOCKS * (ROW + 1);
/** The n-th grave's place in the yard: block by block; past the last block, round again over the oldest. */
function plot(n: number): { x: number; y: number } {
  const k = n % (BLOCK * BLOCKS);
  const block = Math.floor(k / BLOCK);
  const i = k % BLOCK;
  return { x: block * (ROW + 1) + (i % ROW), y: Math.floor(i / ROW) };
}
/** Died of an outbreak (N61) in this place: the death's note is the disease, not "illness". */
const isPlague = (rec: DeathRecord, site: string): boolean => rec.cause === "illness" && !!rec.note && rec.note !== "illness" && (rec.site === null || rec.site === site);

/** Where a place's graveyard is: beside its temple, or in a corner by the wall. */
function graveyardOf(m: SiteMap): { x: number; y: number } {
  const temple = m.buildings.find((b) => b.kind === "temple");
  if (temple) return { x: temple.x + temple.w + 1, y: temple.y };
  return { x: 3, y: 3 };
}

/**
 * A place's own day for its marks: a grave for each of its dead (died there, with a body: not the missing), in order,
 * rows filling up; old graves fade. Runs for a place worked out later too, so its graves are the same.
 */
export function marksSiteDay(realm: Realm, store: WorldStore, site: string, day: number): void {
  store.marks.corner = (id) => realm.settlements[id]?.mapGrown;
  const s = realm.settlements[site];
  if (!s || s.way) return;
  const dead = store.people.diedAt(site, day - 2);
  if (dead.length === 0 && day % 12 !== 0) return;
  const marks = store.marks.of(site);
  let count = [...marks.values()].filter((r) => r.kind === "grave").length;
  const dug = count;
  let yard: { x: number; y: number } | null = null;
  // B11 (N93): plague dead of one day go into a pit, not a grave each; the high-born into a tomb; a full yard is extended by a block
  // beside it, and past the last block old faded graves are dug over.
  const yards = config.society.lifecourse;
  const plague = yards ? dead.filter((r) => r.death && !marks.has(`grave:${r.id}`) && isPlague(JSON.parse(r.death) as DeathRecord, site)) : [];
  const pitted = new Set(plague.length >= 2 ? plague.map((r) => r.id) : []);
  if (pitted.size > 0) {
    yard ??= graveyardOf(village(realm, s));
    const recs = plague.map((r) => JSON.parse(r.death!) as DeathRecord);
    const pitDay = Math.max(...recs.map((x) => x.day));
    const pits = [...marks.values()].filter((m) => m.kind === "war_grave" && m.ref?.startsWith("pit:")).length;
    store.marks.add({ id: `pit:${site}:${pitDay}`, site, kind: "war_grave", x: yard.x + PIT_X, y: yard.y + (pits % 6) * 2, w: 3, h: 1, building: null, ref: `pit:${site}:${pitDay}`, label: `a plague pit: ${plague.length} dead of the ${recs[0]!.note ?? "sickness"}, day ${pitDay}`, since: pitDay, ends: null, data: null });
    for (const r of plague) store.marks.add({ id: `grave:${r.id}`, site, kind: "pitted", x: -1, y: -1, w: 1, h: 1, building: null, ref: r.id, label: null, since: pitDay, ends: pitDay, data: null });
  }
  for (const r of dead.sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (!r.death || marks.has(`grave:${r.id}`) || pitted.has(r.id)) continue;
    const rec = JSON.parse(r.death) as DeathRecord;
    if (rec.cause === "missing" || (rec.site !== null && rec.site !== site)) continue;
    yard ??= graveyardOf(village(realm, s));
    const at = yards ? plot(count) : { x: count % ROW, y: Math.floor(count / ROW) };
    if (yards && count >= BLOCK * BLOCKS) for (const g of marks.values()) if (g.kind === "grave" && g.data && g.x === yard.x + at.x && g.y === yard.y + at.y && g.ends === null) store.marks.end(site, g.id, day);
    const high = yards && ["noble", "royal", "gentry"].includes(r.cls);
    store.marks.add({ id: `grave:${r.id}`, site, kind: "grave", x: yard.x + at.x, y: yard.y + at.y, w: 1, h: 1, building: null, ref: r.id, label: `${high ? "the tomb of " : ""}${r.name}, died day ${rec.day}, ${deathWords(rec)}`, since: rec.day, ends: null, data: null });
    count++;
  }
  // Graves nobody tends any more fade to mounds without a name.
  if (day % 12 === 0) {
    // A wooden board lasts half as long as a tomb's stone: common graves lose their names after half the years (2026-12-17: a
    // ten-year run left 1,474 named graves in one city).
    const old = day - FADE_YEARS() * config.daysPerYear;
    const board = day - Math.ceil(FADE_YEARS() / 2) * config.daysPerYear;
    for (const g of marks.values()) if (g.kind === "grave" && g.since < (g.label?.startsWith("the tomb of ") ? old : board) && !g.data) store.marks.update(site, g.id, { label: "an old grave, the name worn away", data: JSON.stringify({ faded: true }) });
  }
  // A churchyard that fills faster than the boards rot: the oldest common graves are dug over and their bones go to the charnel house,
  // leaving room under the cap (2026-12-17: a city of 865 with 1,011 named graves, its dead of war and plague years). Done on any day
  // that dug new graves, not only once in twelve days: a hard fortnight, while the place's people (and so its cap) shrink, outran a
  // check every twelve days (2026-12-22, a six-year run: Saltton held 1,049 against a cap of 1,030).
  if (day % 12 === 0 || count > dug) {
    const named = [...marks.values()].filter((g) => g.kind === "grave" && !g.data && g.ends === null && !g.label?.startsWith("the tomb of ")).sort((a, b) => a.since - b.since || (a.id < b.id ? -1 : 1));
    const room = Math.floor(marksCap(s) * 0.9) - [...marks.values()].filter((g) => g.ends === null && !(g.kind === "grave" && g.data)).length;
    for (const g of named.slice(0, Math.max(0, -room))) store.marks.update(site, g.id, { label: "an old grave, its bones taken to the charnel house", data: JSON.stringify({ faded: true, charnel: day }) });
  }
}

/** The marks to draw on a place's map on a day: stored ones standing, and those worked out from the realm now. */
export function marksToDraw(realm: Realm, store: WorldStore | null, site: string, day: number, m: SiteMap): Mark[] {
  const s = realm.settlements[site];
  if (!s) return [];
  const out: Mark[] = (store?.marks.active(site, day) ?? []).map((r) => {
    const m = toMark(r);
    // B11 (N93): a fresh grave has flowers on it for a season, and mourners standing at it its first week (the colour tells the view).
    if (config.society.lifecourse && r.kind === "grave" && day - r.since <= seasonDays()) return { ...m, colour: day - r.since <= 7 ? MOURNERS : FLOWERS };
    return m;
  });
  // A fire burning now (N108), by building.
  const lv = peekLive(realm);
  for (const i of Object.keys((lv?.day === day ? lv.places[site]?.fire?.lit : undefined) ?? {})) {
    const b = m.buildings[Number(i)];
    if (b) out.push({ id: `burning:${i}`, kind: "burning", x: b.x, y: b.y, w: b.w, h: b.h, label: "on fire" });
  }
  // A famine: the market's stalls stand empty, more of them the hungrier the place.
  const market = m.zones.find((z) => z.id === "market") ?? m.zones.find((z) => z.id === "square");
  if (market && s.food < FAMINE()) {
    const n = Math.max(1, Math.ceil(((FAMINE() - s.food) / FAMINE()) * 6));
    for (let k = 0; k < n; k++) out.push({ id: `stall:${site}:${k}`, kind: "stall_empty", x: market.x0 + ((k * 2) % Math.max(1, market.x1 - market.x0 + 1)), y: market.y0 + Math.floor((k * 2) / Math.max(1, market.x1 - market.x0 + 1)), w: 1, h: 1, label: "an empty stall: nothing to sell" });
  }
  // Banners: each faction with a hall here on its building; the ruler's colours on the hall.
  for (const f of Object.values(realm.factions)) {
    if (f.dissolved || !f.branches.includes(site)) continue;
    const kind = f.kind === "guild" ? "guildhall" : f.kind === "cult" || f.kind === "order" ? "temple" : "hall";
    const b = m.buildings.find((x) => x.kind === kind) ?? m.buildings.find((x) => x.kind === "hall");
    if (b) out.push({ id: `banner:${f.id}`, kind: "banner", x: b.x, y: b.y - 1, w: 1, h: 1, label: `the banner of ${f.name}`, colour: "#b5763f" });
  }
  const k = s.kingdom ? realm.kingdoms[s.kingdom] : undefined;
  const hall = m.buildings.find((x) => x.kind === "palace" || x.kind === "castle" || x.kind === "hall");
  if (k && hall) out.push({ id: `colours:${site}`, kind: "banner", x: hall.x + hall.w - 1, y: hall.y - 1, w: 1, h: 1, label: `the colours of ${k.name}`, colour: k.color });
  // A curfew's extra guards (N58): at the ways out and in the square while it holds.
  for (const g of curfewGuards(realm, site, day, m)) out.push({ id: `guards:${site}:${g.x}:${g.y}`, kind: "guards", x: g.x, y: g.y, w: 1, h: 1, label: "guards posted for the curfew" });
  return out;
}

/** Where a curfew posts extra guards (N58): one at each way out of the place (four at most) and one in the square, while the curfew holds. */
export function curfewGuards(realm: Realm, site: string, day: number, m: SiteMap): Array<{ x: number; y: number }> {
  if (!orderAt(realm, site, day).curfew) return [];
  const out: Array<{ x: number; y: number }> = [];
  for (const e of [...m.gates, ...m.exits].slice(0, 4)) if (!out.some((o) => o.x === e.x && o.y === e.y)) out.push({ x: e.x, y: e.y });
  const sq = m.zones.find((z) => z.id === "square");
  if (sq) out.push({ x: Math.round((sq.x0 + sq.x1) / 2), y: Math.round((sq.y0 + sq.y1) / 2) });
  return out;
}

/** How long the marks a band leaves stand (N56): a season for a threat or a gibbet, until repaired for sabotage. */
const BAND_MARK_DAYS = () => Math.max(4, seasonDays());

/**
 * The marks of a band's work on a place's map (N56): a threat nailed to the hall door, the burned granary or fouled well after sabotage, a
 * gibbet in the square after a rising is put down. Stored with the day, so a place caught up later shows the same; they come down after a
 * season (sabotage when the place has repaired it, as a burned house is).
 */
export function bandMark(realm: Realm, store: WorldStore, site: string, day: number, kind: "notice" | "sabotaged" | "gibbet", label: string, ref: string): void {
  const s = realm.settlements[site];
  if (!s || s.way) return;
  const m = village(realm, s);
  const want = kind === "notice" ? ["hall", "palace", "castle"] : kind === "sabotaged" ? (/mill/.test(label) ? ["mill"] : /well/.test(label) ? ["well"] : ["granary", "barn", "mill"]) : [];
  const b = want.map((k) => m.buildings.find((x) => x.kind === k)).find(Boolean) ?? (kind === "gibbet" ? undefined : m.buildings.find((x) => x.kind === "hall") ?? m.buildings[0]);
  const sq = m.zones.find((z) => z.id === "square") ?? m.zones[0];
  const at = b ? { x: b.x + Math.floor(b.w / 2), y: b.y + b.h } : sq ? { x: sq.x0 + 1, y: sq.y0 + 1 } : null;
  if (!at) return;
  const id = `${kind}:${site}:${day}:${ref}`;
  if (store.marks.of(site).has(id)) return;
  store.marks.add({ id, site, kind, x: at.x, y: at.y, w: 1, h: 1, building: null, ref, label, since: day, ends: day + (kind === "sabotaged" ? repairDays(s) : BAND_MARK_DAYS()), data: null });
}

/** A grave's colour in the view (N93): mourners at it, or fresh flowers. */
export const MOURNERS = "#2a2a30";
export const FLOWERS = "#c8506a";
const toMark = (r: MarkRow): Mark => ({ id: r.id, kind: r.kind as Mark["kind"], x: r.x, y: r.y, w: r.w, h: r.h, ...(r.label ? { label: r.label } : {}) });

/**
 * Most named marks standing in a place (N31's `marks-bounded`), graves counted only while named: a floor of 600, and for a
 * big place ten years of its dead (graves stay named that long) at a hard year's rate of 50 in 1,000, half its people.
 */
export const MARKS_CAP = knob("marks.marks_cap", 600, [0, 2400], "Most named marks standing in a place (N31's `marks-bounded`), graves counted only while named: a floor of 600, and for a big place ten years of its dead (graves stay named that long) at a hard year's rate of 50 in 1,000, half its people.", { int: true });
// Six in ten of its people since 2026-12-17: a big place buries refugees, travellers and soldiers who die there besides its own, and its
// people may be fewer now than through the ten years its graves stay named (ten-year runs: 698 and 737 graves in two capitals, 7% over).
export const marksCap = (s: Pick<Settlement, "population">): number => Math.max(MARKS_CAP(), Math.round(s.population * 0.6));

/** N31's bounds: `marks-bounded` and `ruins-repaired` (no burned house in a place that thrives now still stands burned after a season). */
export function checkMarkBounds(realm: Realm, store: WorldStore, day: number): Array<{ name: string; ok: boolean; detail: string }> {
  let most = 0;
  let where = "";
  let over = 0;
  let slow = 0;
  let kinds = "";
  let people = 0;
  for (const s of Object.values(realm.settlements)) {
    if (s.way) continue;
    const marks = [...store.marks.of(s.id).values()];
    const named = marks.filter((r) => (r.ends === null || r.ends > day) && !(r.kind === "grave" && r.data)).length;
    if (named > most) {
      most = named;
      where = s.name;
      people = s.population;
      const byKind = new Map<string, number>();
      for (const r of marks) if ((r.ends === null || r.ends > day) && !(r.kind === "grave" && r.data)) byKind.set(r.kind, (byKind.get(r.kind) ?? 0) + 1);
      kinds = [...byKind.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => `${n} ${k}`).join(", ");
    }
    if (named > marksCap(s)) over++;
    // Judged on what still stands: a house burned while the place was poor took longer, and is put right once it thrives.
    if (s.prosperity >= 60) slow += marks.filter((r) => r.kind === "burned" && (r.ends === null || r.ends > day) && day - r.since > seasonDays()).length;
  }
  return [
    { name: "marks-bounded", ok: over === 0, detail: `at most ${most} marks standing${where ? ` (${where}, ${people} people: ${kinds})` : ""}; ${over} places over their cap (600, or six in ten of their people)` },
    { name: "ruins-repaired", ok: slow === 0, detail: `${slow} burned houses in thriving places left longer than a season` },
  ];
}
