import { config } from "../../config.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { streamFor, unitFor } from "../dice.js";
import { killPerson } from "../people/index.js";
import { recordLifeEvent } from "../people/events.js";
import { traitsOfRow } from "../people/traits.js";
import { lose } from "../realm/beasts.js";
import { crowdHands, raiseAt } from "../realm/crowd.js";
import { balanceOf, payOut } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import type { Figure, Pack, Realm, Settlement } from "../realm/types.js";
import { HAND_WAGE, hire, type HireData } from "../roles/hire.js";
import { seasonDays } from "../weather.js";
import { kindOf } from "../wild/roster.js";
import { CELL_TILES } from "../wild/cells.js";
import { tileOf } from "@garden-of-eden/shared";
import type { Rec } from "../../store/recordStore.js";
import type { Plea } from "./model.js";

/**
 * Calls to arms (N81 step 4). A lord or the crown asked for help against a band too big for a party (a lair reported, a place raided)
 * may call for fighters instead of putting coin on its head. The heads of the places nearest the band (the asker's own and those under
 * the same lord) are summoned and cry the call in their squares. Townsfolk answer: the bold, those who fight or hunt for a living, and
 * the poor who need the pay. Each one who answers is a tracked row hired for a term (an N73 `hire`, paid from the lord's treasury), and
 * leaves their work for it (Anand, 2026-12-10): they are away with the muster (`people.away`, purpose "war") until it is over.
 *
 * Some days later the muster meets the band. The more and the better they are, the likelier they break it; some fall either way. Coin
 * on the band's head goes to the lord's treasury, and what it took in raids goes back to the places it took it from. Those who came home
 * go back to their work; a few of the bold, having found they have the stomach for it, stay on as adventurers (raised to figures, and
 * sworn to the adventurers' hall of their place if there is one). This is how many first take up arms.
 *
 * All of it runs in the realm's morning, in id order: a call is a record (`call`), its fighters hire records that name it.
 */

export const CALL_KIND = "call";

export const CALLS = {
  /** A band this big (or bigger) is past a party: a lord calls for fighters. */
  minBand: 6,
  /** Places summoned at most, and fighters wanted from each at most. */
  places: 3,
  perPlace: 6,
  /** Days from the call to the fight; the term they are hired for is a little longer (the walk home). */
  march: 3,
  homeDays: 2,
  /** The lord's treasury must hold this many times the wages. */
  canPay: 2,
  /** A band is called against once a season at most. */
  oncePer: 1,
  /** Chance each who answered falls: won, lost. */
  fallWon: 0.05,
  fallLost: 0.2,
  /** Chance one who came home from a win stays on as an adventurer (more for the bold). */
  stayOn: 0.15,
  stayBold: 0.2,
} as const;

/** Jobs that fight or hunt for a living: they answer first, and count double in the fight. */
const ARMED = ["adventurer", "sellsword", "guard", "hunter", "soldier"];
/** Work so poor the pay is reason enough. */
const POOR = ["labourer", "porter", "beggar", "washer", "server", "miner"];
const NEVER = new Set(["noble", "royal", "clergy", "slave", "gentry"]);
/** How hard each beast of a band fights, by its grade. */
const BEAST_WEIGHT: Record<string, number> = { G: 0.5, F: 0.75, E: 1, D: 1.5, C: 2, B: 3, A: 4, S: 6 };

export interface CallData {
  pack: string;
  /** The band in words ("eight goblins"). */
  band: string;
  /** The lord who called, and the treasury that pays (`s:<seat>`). */
  lord: string;
  lordName: string;
  payer: string;
  /** The plea it answers. */
  plea: string;
  /** The places summoned, and who answered from each. */
  places: string[];
  raised: string[];
  /** The day it was called (the fighters' hires are `hire:<called>:<row>`) and the day of the fight. */
  called: number;
  fight: number;
  /** How it went: won, lost, or the band was gone. */
  result?: "won" | "lost" | "gone";
  fell?: string[];
  stayed?: string[];
  words?: string;
}

export type Call = Rec<CallData>;

const bandWords = (p: Pack): string => {
  const k = kindOf(p.kind ?? "");
  return `${p.count} ${k?.plural ?? `${p.species.replace(/_/g, " ")}s`}`;
};

/** Where the band is, in tiles: its cell's middle, or the place it raided. */
function bandAt(realm: Realm, p: Pack, fallback: Settlement): { x: number; y: number } {
  if (p.cell) {
    const [cx, cy] = p.cell.split(":").map(Number) as [number, number];
    return { x: cx * CELL_TILES + CELL_TILES / 2, y: cy * CELL_TILES + CELL_TILES / 2 };
  }
  return { x: tileOf(fallback.pos.x), y: tileOf(fallback.pos.y) };
}

/** A call against this band lately (once a season). */
export const calledLately = (store: Pick<WorldStore, "records">, pack: string, day: number): boolean =>
  store.records.list<CallData>(CALL_KIND, (c) => c.data.pack === pack && c.since > day - CALLS.oncePer * seasonDays()).length > 0;

const ageOf = (r: PersonRow, day: number): number => (day - r.born_day) / config.daysPerYear;

/** Would this townsperson answer a call to arms? The bold, those who fight for a living, the poor who need the pay. */
function answers(seed: number, r: PersonRow, day: number, callId: string): boolean {
  const age = ageOf(r, day);
  if (age < 16 || age > 50 || NEVER.has(r.cls) || r.captive) return false;
  const brave = traitsOfRow(r).bravery;
  const u = unitFor(seed, "call-answer", callId, r.id);
  if (ARMED.includes(r.job)) return u < 0.4 + brave * 0.5;
  if (POOR.includes(r.job)) return u < brave * 0.6;
  return u < Math.max(0, brave - 0.6);
}

/**
 * The lord `lord` (deciding for the place `seat`) calls for fighters against `pack`, for plea `p`. Null when the band is not one to call
 * against, the lord cannot pay, or nobody answers. Otherwise the call, with its fighters away to the muster.
 */
export function callToArms(realm: Realm, store: WorldStore, p: Plea, lord: Figure, seat: Settlement, pack: Pack, day: number): Call | null {
  if (!config.society.pleas || pack.count < CALLS.minBand || calledLately(store, pack.id, day)) return null;
  const home = realm.settlements[p.site ?? ""] ?? seat;
  const at = bandAt(realm, pack, home);
  const near = Object.values(realm.settlements)
    .filter((s) => !s.abandoned && !s.fallen && (s.id === home.id || s.id === seat.id || s.liege === seat.id))
    .map((s) => ({ s, d: Math.hypot(tileOf(s.pos.x) - at.x, tileOf(s.pos.y) - at.y) }))
    .sort((a, b) => a.d - b.d || a.s.id.localeCompare(b.s.id))
    .slice(0, CALLS.places)
    .map((x) => x.s);
  const term = CALLS.march + CALLS.homeDays;
  const payer = `s:${seat.id}`;
  const each = HAND_WAGE() * term;
  const affords = Math.floor(balanceOf(realm, payer) / (each * CALLS.canPay));
  const want = Math.min(affords, Math.max(CALLS.minBand, pack.count + 2), CALLS.perPlace * near.length);
  if (want < 2 || near.length === 0) return null;
  const id = `call:${pack.id}:${day}`;
  const busy = new Set(store.records.list<HireData>("hire", (h) => h.ended === null).map((h) => h.a ?? ""));
  const employer = { id: lord.id, name: lord.name } as PersonRow;
  const raised: PersonRow[] = [];
  const places: string[] = [];
  for (const s of near) {
    const n = Math.min(CALLS.perPlace, want - raised.length);
    if (n <= 0) break;
    const rows = crowdHands(realm, day, { site: s.id, n, jobs: ARMED, exclude: busy, ref: `${id}:${s.id}`, only: (r) => answers(realm.seed, r, day, id) });
    if (!rows) continue;
    places.push(s.id);
    const head = s.leader ? realm.figures[s.leader] : undefined;
    // The head cries the call in the square, whoever comes.
    recordLifeEvent(realm, store, { kind: "call-to-arms", actor: head?.alive ? head.id : lord.id, site: s.id, day, key: `${id}:${s.id}`, details: `${head?.alive ? head.name : "The crier"} cried ${lord.name}'s call to arms in ${s.name}, against ${bandWords(pack)}: ${rows.length} answered`, importance: 4 });
    if (rows.length === 0) continue;
    const taken = hire(realm, store, { employer, inst: payer, role: "levy", pool: rows, n: rows.length, days: term, day, why: id, rng: streamFor(realm.seed, "call-hire", id, s.id), site: s.id, now: true });
    for (const r of taken) {
      busy.add(r.id);
      store.people.update(r.id, { away: JSON.stringify({ journey: id, since: (day - 1) * 1440 + 8 * 60, purpose: "war", returns: true }) });
      recordLifeEvent(realm, store, { kind: "levied", actor: r.id, target: lord.id, site: s.id, day, key: id, details: `${r.name} answered ${lord.name}'s call to arms against ${bandWords(pack)}, and left their work for it`, importance: 3 });
      raised.push(r);
    }
  }
  if (raised.length === 0) return null;
  const data: CallData = { pack: pack.id, band: bandWords(pack), lord: lord.id, lordName: lord.name, payer, plea: p.id, places, raised: raised.map((r) => r.id), called: day, fight: day + CALLS.march };
  store.records.put<CallData>({ id, kind: CALL_KIND, site: seat.id, a: lord.id, b: null, since: day, status: "open", ended: null, data });
  realmNews(realm, day, seat.id, "beast", `${lord.name} called the people of ${places.map((x) => realm.settlements[x]!.name).join(", ")} to arms against ${bandWords(pack)}; ${raised.length} answered.`, 3, [lord.name]);
  tally(realm, "calls_made");
  tally(realm, "call_fighters", raised.length);
  return store.records.get<CallData>(id)!;
}

/** The realm's morning: musters whose day has come meet their band. In id order. */
export function callsDay(realm: Realm, store: WorldStore, day: number): void {
  for (const c of store.records.list<CallData>(CALL_KIND, (x) => x.ended === null && x.data.fight <= day)) fight(realm, store, c, day);
  // A year on, a call is history (and the records stay few).
  for (const c of store.records.list<CallData>(CALL_KIND, (x) => x.ended !== null && x.ended < day - 4 * seasonDays())) store.records.remove(c.id);
}

function fight(realm: Realm, store: WorldStore, c: Call, day: number): void {
  const d = c.data;
  const rows = d.raised.map((id) => store.people.get(id)).filter((r): r is PersonRow => !!r && r.death === null);
  const pack = realm.packs[d.pack];
  const lord = realm.figures[d.lord];
  const rng = streamFor(realm.seed, "call-fight", c.id, day);
  const fell: string[] = [];
  const stayed: string[] = [];
  let result: CallData["result"];
  let words: string;
  if (!pack || pack.count < 2) {
    result = "gone";
    words = `the muster found the ${d.band} gone`;
  } else {
    const ours = rows.reduce((a, r) => a + (ARMED.includes(r.job) ? 2 : 1), 0);
    const theirs = pack.count * (BEAST_WEIGHT[pack.tier] ?? 1);
    const won = rng() < ours / Math.max(1, ours + theirs);
    result = won ? "won" : "lost";
    const killed = won ? Math.max(1, Math.ceil(pack.count * (0.6 + 0.4 * rng()))) : Math.max(1, Math.ceil(pack.count * 0.25 * rng()));
    lose(pack, killed, day, `killed by ${d.lordName}'s muster`, d.lord);
    for (const r of rows) {
      if (rng() >= (won ? CALLS.fallWon : CALLS.fallLost)) continue;
      if (killPerson(realm, store, r.id, { cause: "beast", day, event: c.id, note: `fell in ${d.lordName}'s muster against the ${d.band}` })) fell.push(r.id);
    }
    if (won) {
      // The coin on its head goes to the lord who paid for the muster; what it took goes back to the places it took it from.
      if (pack.bounty > 0) {
        payOut(realm, d.payer, pack.bounty, `the bounty on ${d.band}, won by the muster`, undefined, day);
        pack.bounty = 0;
      }
      for (const [site, n] of Object.entries(pack.loot ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
        if (n > 0 && realm.settlements[site]) payOut(realm, `s:${site}`, n, `taken back from ${d.band}`, undefined, day);
        else if (n > 0 && realm.settlements[d.payer.slice(2)]) payOut(realm, d.payer, n, `taken back from ${d.band}`, undefined, day);
      }
      delete pack.loot;
    }
    words = won ? `the muster broke the ${d.band}, killing ${killed}` : `the ${d.band} drove the muster off`;
  }
  const home = rows.filter((r) => !fell.includes(r.id));
  store.people.returnHome(home.map((r) => r.id));
  // Their term ends: they go back to their work (their hires end at their place's next day).
  for (const r of rows) {
    const h = `hire:${d.called}:${r.id}`;
    if (store.records.has(h)) store.records.patch<HireData>(h, { data: { until: day } });
  }
  if (result === "won") {
    for (const r of home) {
      const brave = traitsOfRow(r).bravery;
      if (rng() >= CALLS.stayOn + (brave > 0.7 ? CALLS.stayBold : 0)) continue;
      const f = raiseAt(realm, r.site, r.id, day, `stayed on with a sword after ${d.lordName}'s muster`);
      if (!f) continue;
      f.role = "adventurer";
      f.home = r.site;
      const hall = Object.values(realm.factions)
        .filter((x) => x.dissolved === undefined && x.trade === "adventurers" && (x.seat === r.site || x.branches.includes(r.site)))
        .sort((a, b) => a.id.localeCompare(b.id))[0];
      if (hall && f.faction !== hall.id) {
        const old = f.faction ? realm.factions[f.faction] : undefined;
        if (old) old.members = old.members.filter((m) => m !== f.id);
        f.faction = hall.id;
        if (!hall.members.includes(f.id)) hall.members.push(f.id);
        store.people.update(r.id, { faction: hall.id });
      }
      stayed.push(r.id);
      recordLifeEvent(realm, store, { kind: "call-to-arms", actor: r.id, site: r.site, day, key: `${c.id}:stayed`, details: `${r.name} came home from the muster and stayed on as an adventurer${hall ? ` with ${hall.name}` : ""}`, importance: 4 });
    }
  }
  store.records.put<CallData>({ ...c, data: { ...d, result, fell, stayed, words } });
  store.records.end(c.id, day, result);
  realmNews(realm, day, c.site ?? null, "beast", `${lord?.name ?? d.lordName}'s muster: ${words}${fell.length ? `; ${fell.length} did not come home` : ""}.`, 3, [d.lordName]);
  tally(realm, `calls_${result}`);
  if (fell.length) tally(realm, "call_fallen", fell.length);
  if (stayed.length) tally(realm, "call_stayed_adventurers", stayed.length);
}
