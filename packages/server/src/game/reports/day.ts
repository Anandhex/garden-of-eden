import { config } from "../../config.js";
import type { WorldStore } from "../db.js";
import { unitFor, type Rng } from "../dice.js";
import { lose } from "../realm/beasts.js";
import { sink } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import { casualty, settlementSide } from "../realm/military.js";
import type { Pack, Realm, Settlement } from "../realm/types.js";
import { packSide } from "../realm/wilds.js";
import { homeCell, type Cell } from "../wild/cells.js";
import { kindOf } from "../wild/roster.js";
import { peekWild } from "../wild/state.js";
import { ITEM_TIERS, type ItemTier } from "../items.js";
import { openPlea } from "../pleas/troubles.js";
import { capList, diceFor, dueToday, livedIn } from "../liveness/common.js";
import { reportsOf, type Report, type ReportsState } from "./model.js";

/**
 * Reports that can be wrong (N84). What a place knows of the bands of the wild is what reached it:
 *
 * 1. **Sightings:** a raid tells the place raided the truth; a band within two cells of a place is now and then seen by its hunters and
 *    herders, near the truth but not quite; N85's tribes moving, splitting and gathering are seen where they pass.
 * 2. **Word along the roads:** on a place's weekday its fresh reports go to the places a road joins it to. Each telling may grow the
 *    number (fear, most often), shrink it (scorn), or make the kind something worse ("orcs" for goblins); the sureness falls each hop.
 * 3. **Scares:** a frightened place may start a report of nothing at all.
 * 4. **Acting on belief:** a place weighs the strongest thing it believes is out there against its own guard (N13's strength, walls and
 *    all). Far over it: a **panic** (market days lost, its people afraid) and its head asks its liege for help (N81's chain, a petition
 *    about the band, graded by what is *believed*). Within reach: it sends a **hunt** sized to the belief, paid from its coffers. A hunt
 *    against too small a belief is beaten; against "a hundred orcs" for ten it wastes coin; against a scare it finds nothing. Either way
 *    the truth comes out: the report is corrected and a false one is news.
 */
export const REPORTS = {
  /** A band within this many cells of a place can be seen. */
  reach: 2,
  /** Chance a week a band within reach is seen. */
  seen: 0.25,
  /** Reports older than this are forgotten; no word goes on past `hops`. */
  freshDays: 45,
  hops: 4,
  /** Each telling's sureness. */
  sureFall: 0.75,
  /** A scare a week, in a place afraid (times its fear, 0..1). */
  scare: 0.03,
  /** Panic when the belief is this many times the guard; a hunt when it is under `hunt` times the guard. */
  panic: 1.6,
  hunt: 1.0,
  /** Days between hunts from one place, and how long a panic lasts. */
  huntEvery: 30,
  panicDays: 10,
  /** Copper a hunter is paid. */
  wage: 4,
  kept: 40,
} as const;

/** What a kind is called by those who fear it: a worse kind, for a frightened retelling. */
const WORSE: Record<string, string> = { goblin: "orc", kobold: "goblin", gnoll: "orc", wolf: "wolves and worse", hobgoblin: "orc", orc: "ogre" };

const wordOf = (p: Pack): string => {
  const k = p.kind ? kindOf(p.kind) : undefined;
  return k?.source ?? p.species;
};

/** A place hears of a band: it keeps the newer, surer word. */
function hear(st: ReportsState, site: string, key: string, r: Report): void {
  const at = (st.at[site] ??= {});
  const had = at[key];
  if (had && !had.corrected && had.day >= r.day - 7 && had.sure >= r.sure) return;
  at[key] = r;
}

/** Someone saw a band (N85's moves and marches, a raid): the places whose land is within reach of the cell hear it, near the truth. */
export function noteSighting(realm: Realm, cell: Cell | null, band: string, day: number, how: string): void {
  if (!config.society.reports || !cell) return;
  const p = realm.packs[band];
  const st = reportsOf(realm);
  const w = peekWild(realm);
  if (!p || !w) return;
  for (const s of livedIn(realm)) {
    const c = homeCell(w.cells, s.pos);
    if (!c || Math.max(Math.abs(c.cx - cell.cx), Math.abs(c.cy - cell.cy)) > REPORTS.reach) continue;
    const u = unitFor(realm.seed, "sight-count", band, s.id, day);
    hear(st, s.id, band, { band, kind: wordOf(p), count: Math.max(1, Math.round(p.count * (0.8 + 0.5 * u))), sure: 0.7, source: how === "raid" ? "raid" : "seen", hops: 0, day });
  }
}

/** The realm's day: raids tell the truth, places on their weekday see what's about, pass word on, and act on what they believe. */
export function reportsDay(realm: Realm, store: WorldStore | undefined, day: number): void {
  const st = reportsOf(realm);
  const w = peekWild(realm);
  if (!w) return;
  // A raid today: the place raided knows it as it is.
  for (const p of Object.values(realm.packs)) {
    if (!p.cell || p.lastAttack !== day || !p.foe || p.count <= 0) continue;
    const at = (st.at[p.foe] ??= {});
    const had = at[p.id];
    if (had && Math.abs(had.count - p.count) > Math.max(2, p.count * 0.5)) wrong(realm, st, p.foe, p.id, had.count, p.count, `it raided them`, day);
    at[p.id] = { band: p.id, kind: wordOf(p), count: p.count, sure: 0.95, source: "raid", hops: 0, day };
  }
  for (const s of livedIn(realm)) {
    if (!dueToday(s.id, day)) continue;
    const rng = diceFor(realm, "reports", s.id, day);
    forget(st, s.id, day);
    seeAbout(realm, st, s, day, rng);
    scare(realm, st, s, day, rng);
    passOn(realm, st, s, day, rng);
    act(realm, store, st, s, day, rng);
  }
  for (const [site, pn] of Object.entries(st.panic)) if (pn.until < day) delete st.panic[site];
}

function forget(st: ReportsState, site: string, day: number): void {
  const at = st.at[site];
  if (!at) return;
  for (const [k, r] of Object.entries(at)) if (day - r.day > REPORTS.freshDays) delete at[k];
  if (Object.keys(at).length === 0) delete st.at[site];
}

/** The place's hunters and herders see bands within reach: the number a guess, near the truth. */
function seeAbout(realm: Realm, st: ReportsState, s: Settlement, day: number, rng: Rng): void {
  const w = peekWild(realm)!;
  const c = homeCell(w.cells, s.pos);
  if (!c) return;
  for (const p of Object.values(realm.packs).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (!p.cell || p.count <= 0) continue;
    const pc = w.cells[p.cell];
    if (!pc || Math.max(Math.abs(pc.cx - c.cx), Math.abs(pc.cy - c.cy)) > REPORTS.reach) continue;
    if (rng() >= REPORTS.seen) continue;
    hear(st, s.id, p.id, { band: p.id, kind: wordOf(p), count: Math.max(1, Math.round(p.count * (0.7 + 0.7 * rng()))), sure: 0.6, source: "seen", hops: 0, day });
  }
}

/** A frightened place may start a report of nothing at all. */
function scare(realm: Realm, st: ReportsState, s: Settlement, day: number, rng: Rng): void {
  const fear = Math.min(1, ((s.mood as { fear?: number } | undefined)?.fear ?? 0) / 100 + (st.panic[s.id] ? 0.3 : 0));
  if (rng() >= REPORTS.scare * (0.3 + fear)) return;
  const kinds = ["wolf", "goblin", "orc", "bear"];
  const kind = kinds[Math.floor(rng() * kinds.length)]!;
  hear(st, s.id, `scare:${st.next++}`, { band: "", kind, count: 4 + Math.floor(rng() * 20), sure: 0.4, source: "scare", hops: 0, day });
  tally(realm, "scares");
}

/** Word along the roads: each fresh report to each place a road joins, changed a little in the telling. */
function passOn(realm: Realm, st: ReportsState, s: Settlement, day: number, rng: Rng): void {
  const at = st.at[s.id];
  if (!at) return;
  for (const [key, r] of Object.entries(at).sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (r.hops >= REPORTS.hops || r.corrected || day - r.day > 14) continue;
    for (const to of [...s.roads].sort()) {
      const t = realm.settlements[to];
      if (!t || t.abandoned || t.way) continue;
      const roll = rng();
      // Fear grows a tale most often; scorn shrinks it now and then; a frightened telling makes the kind worse.
      const factor = roll < 0.55 ? 1.2 + 0.8 * rng() : roll < 0.8 ? 0.9 + 0.2 * rng() : 0.5 + 0.3 * rng();
      const kind = rng() < 0.12 && WORSE[r.kind] ? WORSE[r.kind]! : r.kind;
      hear(st, to, key, { ...r, kind, count: Math.max(1, Math.round(r.count * factor)), sure: Math.round(r.sure * REPORTS.sureFall * 100) / 100, source: `told:${s.id}`, hops: r.hops + 1 });
    }
  }
}

/** How strong a place believes a report is: so many of its kind, as strong as the real band's kind, or a man-and-a-half each for a scare. */
function believedStrength(realm: Realm, r: Report): number {
  const p = r.band ? realm.packs[r.band] : undefined;
  const per = p && p.count > 0 ? packSide(realm, p).strength / p.count : 6;
  return r.count * per * (WORSE[r.kind] === undefined && !p ? 1.3 : 1);
}

/** The place weighs the worst it believes against its guard: panic and a plea up, or a hunt sized to the belief. */
function act(realm: Realm, store: WorldStore | undefined, st: ReportsState, s: Settlement, day: number, rng: Rng): void {
  const at = st.at[s.id];
  if (!at) return;
  const worst = Object.entries(at)
    .filter(([, r]) => !r.corrected && day - r.day <= REPORTS.freshDays)
    .map(([key, r]) => ({ key, r, strength: believedStrength(realm, r) }))
    .sort((a, b) => b.strength - a.strength || (a.key < b.key ? -1 : 1))[0];
  if (!worst) return;
  const guard = Math.max(1, settlementSide(realm, s).strength);
  if (worst.strength >= guard * REPORTS.panic) {
    if (st.panic[s.id]) return;
    st.panic[s.id] = { until: day + REPORTS.panicDays, band: worst.key, believed: worst.r.count };
    s.prosperity = Math.max(0, s.prosperity - 1);
    tally(realm, "panics");
    realmNews(realm, day, s.id, "beast", `${s.name} is in a fright: word is there are ${worst.r.count} ${plural(worst.r.kind)} out in the country${worst.r.source.startsWith("told:") ? `, so they say in ${realm.settlements[worst.r.source.slice(5)]?.name ?? "the next town"}` : ""}. Folk keep to their doors and the market is thin.`, 3, [s.name], { why: `a report ${worst.r.hops} tellings from whoever saw it` });
    // The head asks over their own head for help, graded by what is believed (N81).
    const head = s.leader ? realm.figures[s.leader] : undefined;
    if (store && head?.alive && config.society.pleas && worst.r.band) {
      const tier = ITEM_TIERS[Math.min(5, Math.floor(worst.r.count / 6))] as ItemTier;
      openPlea(store, { trouble: "lair", about: worst.r.band, asker: { id: head.id, name: head.name }, site: s.id, day, words: `${worst.r.count} ${plural(worst.r.kind)} said to be out round ${s.name}`, tier, status: "asked", door: "liege", level: 1 });
    }
    return;
  }
  if (worst.strength < guard * 0.25 || worst.strength > guard * REPORTS.hunt) return;
  const last = [...st.hunts].reverse().find((h) => h.site === s.id);
  if (last && day - last.day < REPORTS.huntEvery) return;
  hunt(realm, st, s, worst.key, worst.r, day, rng);
}

/** A hunt sized to the belief: men enough for what they think is there (half again), paid from the coffers; then the truth. */
function hunt(realm: Realm, st: ReportsState, s: Settlement, key: string, r: Report, day: number, rng: Rng): void {
  const men = Math.max(3, Math.ceil(r.count * 1.5));
  const cost = sink(realm, `s:${s.id}`, men * REPORTS.wage, `a hunt after ${r.count} ${plural(r.kind)} believed near ${s.name}`, undefined, day);
  if (cost <= 0) return;
  const p = r.band ? realm.packs[r.band] : undefined;
  const truth = p && p.count > 0 ? p.count : 0;
  let won = true;
  let text: string;
  if (!p || truth === 0) {
    text = `${s.name}'s hunt of ${men} went out after ${r.count} ${plural(r.kind)} and found nothing at all${r.source === "scare" ? ": there never was anything" : ""}`;
    wrong(realm, st, s.id, key, r.count, 0, "the hunt found nothing", day);
  } else {
    const ours = men * 4;
    const theirs = packSide(realm, p).strength;
    won = rng() < ours / (ours + theirs);
    if (won) {
      const killed = Math.max(1, Math.round(p.count * (0.3 + 0.4 * rng())));
      lose(p, killed, day, `killed by ${s.name}'s hunt`, s.id);
      text = `${s.name}'s hunt of ${men} went out after ${r.count} ${plural(r.kind)}, found ${truth}, and killed ${killed}`;
    } else {
      const dead = Math.max(1, Math.round(men * 0.2 * rng()));
      casualty(realm, s, "beast", dead, `hunt:${s.id}:${day}`, day, p.id);
      text = `${s.name}'s hunt of ${men}, sent after ${r.count} ${plural(r.kind)}, met ${truth} and was beaten; ${dead} did not come back`;
    }
    if (Math.abs(r.count - truth) > Math.max(2, truth * 0.5)) wrong(realm, st, s.id, key, r.count, truth, won ? "the hunt counted them" : "the hunt was beaten", day);
    else (st.at[s.id] ??= {})[key] = { ...r, count: truth, sure: 0.95, corrected: { day, truth, how: "the hunt" } };
  }
  st.hunts.push({ day, site: s.id, band: key, believed: r.count, truth, men, won, cost });
  capList(st.hunts, REPORTS.kept);
  tally(realm, "belief_hunts");
  realmNews(realm, day, s.id, "beast", `${text}.`, 3, [s.name], { why: `a report of ${r.count}, ${r.hops} tellings from the first` });
}

/** The truth came out and the belief was far off: corrected, and news, so the place is laughed at or mourned. */
function wrong(realm: Realm, st: ReportsState, site: string, key: string, believed: number, truth: number, how: string, day: number): void {
  const r = st.at[site]?.[key];
  if (r) r.corrected = { day, truth, how };
  st.wrong.push({ day, site, band: key, believed, truth, how });
  capList(st.wrong, REPORTS.kept);
  tally(realm, truth === 0 ? "false_alarms" : "wrong_reports");
}

const plural = (k: string): string => (k.endsWith("s") || k.includes(" ") ? k : k === "wolf" ? "wolves" : `${k}s`);
