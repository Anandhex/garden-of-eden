import { addDeed, residents } from "./figures.js";
import { distance, neighbours } from "./generate.js";
import { transfer } from "./ledger.js";
import { realmNews, tally } from "./log.js";
import type { Realm, Settlement } from "./types.js";
import { streamFor } from "../dice.js";
import { perDay, seasonDays } from "../weather.js";
import { knob } from "../../catalog/tuning.js";

/**
 * What becomes of a place given up (economy's `growOrEmpty`): its last people move on, by household, to the nearest place that
 * will have them (a waystation inn has no roads of its own, so its people go to the place it answers to, or the nearest one);
 * a stubborn old household may stay on as squatters for a while; the head lays down the office and the coffers go to the
 * liege, and nothing more is paid in taxes. Then the liege decides, once, what to do with the land: send settlers to take
 * it up again (an inn on the road is worth keeping), take its fields for its own, or strike it from the rolls (a ruin that
 * those who left may come back to).
 */

/** Below this many people a waystation inn is given up: one household keeps an inn going, where a hamlet needs eight. */
export const WAY_HOLDS = knob("realm.way_holds", 4, [0, 16], "What becomes of a place given up (economy's `growOrEmpty`): its last people move on, by household, to the nearest place that will have them (a waystation inn has no roads of its own, so its people go to the place it answers to, or the...", { int: true });
/** Days after it is given up that the liege decides what to do with it. */
export const DECIDE_AFTER = knob("realm.decide_after", 6, [0, 24], "Days after it is given up that the liege decides what to do with it.", { int: true });
/** Chance a place given up keeps a squatter household: old folk who will not leave their hearths. */
export const SQUAT_CHANCE = knob("realm.squat_chance", 0.3, [0, 1], "Chance a place given up keeps a squatter household: old folk who will not leave their hearths.");
/** Most people a squatter household may have. */
export const SQUAT_MOST = knob("realm.squat_most", 4, [0, 16], "Most people a squatter household may have.", { int: true });
/** Share of squatter households that give up and leave over a year (taken a day at a time). */
export const SQUAT_LEAVE = knob("realm.squat_leave", 0.6, [0, 1], "Share of squatter households that give up and leave over a year (taken a day at a time).");
/** What sending settlers costs the liege, in copper (tools, seed, a winter's bread), and what they take with them. */
export const RESETTLE_COST = knob("realm.resettle_cost", 300, [0, 1200], "What sending settlers costs the liege, in copper (tools, seed, a winter's bread), and what they take with them.", { int: true });
/** A liege sends settlers only from a place with at least this many people. */
export const RESETTLE_FROM = knob("realm.resettle_from", 40, [0, 160], "A liege sends settlers only from a place with at least this many people.", { int: true });
/** How many settlers a liege sends: enough to hold a hamlet, or to keep an inn. */
export const SETTLERS = { hamlet: [8, 12], way: [4, 6] } as const;
/** How much more food a liege's fields give for each place's land it has taken in (two at most). */
export const CLAIM_FOOD = knob("realm.claim_food", 0.04, [0, 1], "How much more food a liege's fields give for each place's land it has taken in (two at most).");

export type LapseChoice = "resettle" | "claim" | "write-off";
export const CHOICE_WORDS: Record<LapseChoice, string> = { resettle: "is sending settlers", claim: "has taken its fields", "write-off": "has written it off" };

/** The smallest number of people a place holds before it is given up. */
export const holdsAt = (s: Settlement): number => (s.way ? WAY_HOLDS() : 8);

/** Somewhere a place's people can go: not a ruin, a lair, a stronghold. */
const open = (x: Settlement | undefined): x is Settlement => !!x && !x.abandoned && !x.fallen && !x.nomadic;

/**
 * Where the last people of a place go: a place one road away (not another inn), else the place it answers to, else the nearest
 * place of its own kingdom, else the nearest place at all. `can`: only places that can take them (where people are rows).
 */
export function refugeFor(realm: Realm, s: Settlement, can: (x: Settlement) => boolean = () => true): Settlement | undefined {
  const ok = (x: Settlement | undefined): x is Settlement => open(x) && x.id !== s.id && can(x);
  const byWorth = (a: Settlement, b: Settlement) => b.prosperity - a.prosperity || (a.id < b.id ? -1 : 1);
  const near = neighbours(realm, s.id).filter(ok);
  const road = near.filter((x) => !x.way).sort(byWorth)[0] ?? near.sort(byWorth)[0];
  if (road) return road;
  const liege = s.liege ? realm.settlements[s.liege] : undefined;
  if (ok(liege)) return liege;
  const byDistance = (a: Settlement, b: Settlement) => distance(realm, s.id, a.id) - distance(realm, s.id, b.id) || (a.id < b.id ? -1 : 1);
  const all = Object.values(realm.settlements).filter((x) => ok(x) && !x.way);
  return all.filter((x) => s.kingdom && x.kingdom === s.kingdom).sort(byDistance)[0] ?? all.sort(byDistance)[0];
}

/** The place is given up today: the head lays down the office, the coffers go to the liege, and the liege will decide. */
export function onAbandoned(realm: Realm, s: Settlement, to: Settlement | undefined, day: number): void {
  const head = s.leader ? realm.figures[s.leader] : undefined;
  if (head?.alive) addDeed(head, `was the last head of ${s.name}, before it was given up`);
  s.leader = null;
  for (const f of residents(realm, s.id)) f.home = to?.id ?? null;
  const liege = s.liege ? realm.settlements[s.liege] : undefined;
  const keeper = open(liege) ? liege : to;
  if (s.treasury > 0 && keeper) transfer(realm, `s:${s.id}`, `s:${keeper.id}`, s.treasury, `the coffers of ${s.name}, given up`, undefined, day);
  s.arrears = 0;
  s.project = null;
  s.lapsed = { day, liege: s.liege ?? null };
}

/** The squatters' ids at a place given up (empty if none). */
export const squattersOf = (s: Settlement): string[] => s.lapsed?.squatters ?? [];

/** How much more food the place's fields give for the land it has taken in (`CLAIM_FOOD` each, two at most). */
export function claimedFood(s: Settlement): number {
  return CLAIM_FOOD() * Math.min(2, s.claims?.length ?? 0);
}

/** Hooks into the people's day (rows), so this file needn't know them. */
export interface LapseRows {
  /** Living people at a place (rows), or null where its people are a count. */
  living(site: string): number | null;
  /** Send about `n` people from one place to another as households of settlers; returns how many went. */
  send(from: Settlement, to: Settlement, n: number, day: number): number;
  /** Squatter households at a place leave for `to` (all of them). */
  leave(s: Settlement, to: Settlement, day: number): number;
}

const peopleAt = (rows: LapseRows, s: Settlement): number => rows.living(s.id) ?? s.population;

/** Where a liege could send settlers from: itself, or a place near the one given up, with people to spare. */
function settlersFrom(realm: Realm, s: Settlement, liege: Settlement, rows: LapseRows): Settlement | undefined {
  const near = [liege, ...neighbours(realm, s.id).filter((x) => !x.way)];
  if (s.liege) for (const x of Object.values(realm.settlements)) if (x.liege === liege.id && !x.way && !near.includes(x) && distance(realm, s.id, x.id) < distance(realm, s.id, liege.id)) near.push(x);
  return near
    .filter((x) => open(x) && x.kingdom === liege.kingdom && peopleAt(rows, x) >= RESETTLE_FROM() && x.food > 30)
    .sort((a, b) => peopleAt(rows, b) - peopleAt(rows, a) || (a.id < b.id ? -1 : 1))[0];
}

const atWar = (realm: Realm, s: Settlement): boolean => realm.wars.some((w) => w.end === undefined && [...w.attackers, ...w.defenders].some((p) => p === `k:${s.kingdom}` || p === `s:${s.id}`));

/** The liege's choice: settlers if it has coin, peace and people to spare (or the place is an inn on its road), else the fields if near, else write it off. */
export function chooseFate(realm: Realm, s: Settlement, rows: LapseRows): LapseChoice {
  const liege = s.liege ? realm.settlements[s.liege] : undefined;
  if (!open(liege)) return "write-off";
  const from = settlersFrom(realm, s, liege, rows);
  if (from && !atWar(realm, liege) && liege.treasury >= RESETTLE_COST() * 2 && (s.way || liege.prosperity >= 40)) return "resettle";
  if (!s.way && (liege.roads.includes(s.id) || s.roads.includes(liege.id) || distance(realm, s.id, liege.id) < 6)) return "claim";
  return "write-off";
}

/** The day's business with places given up: squatters, the liege's choice, and settlers set out. Every day, after the realm's. */
export function lapsedDay(realm: Realm, day: number, rows: LapseRows): void {
  for (const s of Object.values(realm.settlements).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    // Given up before this was kept (an older save): its head, coffers and liege are dealt with now.
    if (s.abandoned && !s.fallen && !s.lapsed && s.ruinSince === undefined) onAbandoned(realm, s, refugeFor(realm, s), day);
    const l = s.lapsed;
    if (!l) continue;
    if (!s.abandoned || s.fallen) {
      // Taken up again by other means (resettled by those who fled, or overrun): the lapse is over.
      if (!s.abandoned) delete s.lapsed;
      continue;
    }
    // Nobody is head of a place given up, whoever may have been named to it since (a council, a claim, a post).
    if (s.leader) s.leader = null;
    const rng = streamFor(realm.seed, "lapsed", s.id, day);
    // Squatters give up, a few a year; with nobody grown left among them, the children are taken in.
    if (l.squatters?.length) {
      const to = refugeFor(realm, s, (x) => rows.living(x.id) !== null);
      if (to && rng() < perDay(SQUAT_LEAVE())) {
        rows.leave(s, to, day);
        l.squatters = [];
        realmNews(realm, day, s.id, "squatters", `The last folk who stayed on at ${s.name} have given up and gone to ${to.name}.`, 3, [s.name, to.name]);
      }
    }
    if (!l.choice && day - l.day >= DECIDE_AFTER()) {
      const choice = chooseFate(realm, s, rows);
      l.choice = choice;
      const liege = s.liege ? realm.settlements[s.liege] : undefined;
      tally(realm, `lapsed_${choice.replace("-", "_")}`);
      if (choice === "resettle") {
        l.due = day + seasonDays();
        realmNews(realm, day, s.id, "lapsed", `${liege!.name} will send settlers to take up ${s.name} again${s.way ? ": an inn on the road is worth keeping" : ""}.`, 4, [s.name, liege!.name]);
      } else if (choice === "claim") {
        liege!.claims = [...(liege!.claims ?? []), s.id];
        realmNews(realm, day, s.id, "lapsed", `${liege!.name} has taken the fields of ${s.name} for its own: its people will work them from there.`, 4, [s.name, liege!.name]);
      } else {
        if (liege) realmNews(realm, day, s.id, "lapsed", `${liege.name} has struck ${s.name} from its rolls: it is a ruin now, and anyone may take it up.`, 4, [s.name, liege.name]);
        s.liege = null;
        s.ruinSince ??= day;
      }
    }
    if (l.choice === "resettle" && l.due !== undefined && day >= l.due) {
      const liege = s.liege ? realm.settlements[s.liege] : undefined;
      const from = open(liege) ? settlersFrom(realm, s, liege, rows) : undefined;
      if (!open(liege) || !from || liege.treasury < RESETTLE_COST()) {
        // The money or the people ran out: written off after all.
        l.choice = "write-off";
        delete l.due;
        s.liege = null;
        s.ruinSince ??= day;
        tally(realm, "lapsed_write_off");
        continue;
      }
      const [lo, hi] = s.way ? SETTLERS.way : SETTLERS.hamlet;
      const want = lo + Math.floor(rng() * (hi - lo + 1));
      s.abandoned = false;
      s.kind = "hamlet";
      delete s.ruinSince;
      s.founded = { day, from: from.id, ...(liege.leader ? { by: liege.leader } : {}), how: `settled again for ${liege.name}` };
      transfer(realm, `s:${liege.id}`, `s:${s.id}`, RESETTLE_COST(), `settlers for ${s.name}`, undefined, day);
      const went = rows.send(from, s, want, day);
      delete s.lapsed;
      if (went === 0) {
        s.abandoned = true;
        s.lapsed = { ...l, choice: "write-off" };
        delete s.lapsed.due;
        s.liege = null;
        s.ruinSince ??= day;
        continue;
      }
      tally(realm, "lapsed_resettled");
      realmNews(realm, day, s.id, "resettled", `Settlers sent by ${liege.name} have taken up ${s.name} again: ${went} of them, from ${from.name}.`, 5, [s.name, liege.name, from.name]);
    }
  }
}

/** Where a place's people are a count: settlers are heads moved, and squatters are none. */
export const countRows: LapseRows = {
  living: () => null,
  send(from, to, n) {
    const k = Math.min(n, Math.max(0, from.population - RESETTLE_FROM() / 2));
    from.population -= k;
    to.population += k;
    return k;
  },
  leave: () => 0,
};

/** For the admin and the bounds: everyone living in a place given up, by place (squatters and those not yet gone). */
export function inTheWilds(realm: Realm, living: (site: string) => number): Array<{ site: string; name: string; people: number; squatters: number }> {
  return Object.values(realm.settlements)
    .filter((s) => s.abandoned && !s.fallen)
    .map((s) => ({ site: s.id, name: s.name, people: living(s.id), squatters: squattersOf(s).length }))
    .filter((x) => x.people > 0)
    .sort((a, b) => b.people - a.people || (a.site < b.site ? -1 : 1));
}
