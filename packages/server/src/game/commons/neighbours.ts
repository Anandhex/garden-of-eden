import { cultureAt } from "../culture/model.js";
import { peekEstates } from "../estates/state.js";
import { feastOn, FEAST_NAMES } from "../feasts/day.js";
import { realmNews } from "../realm/log.js";
import type { Realm, Settlement } from "../realm/types.js";
import { atWarWith } from "../statecraft/wards.js";
import { peekTrade } from "../trade/model.js";
import { config } from "../../config.js";
import { livedIn } from "../liveness/common.js";
import { byIdOrder, neighbours, type CoCtx } from "./ctx.js";
import { clamp, COM, commonsPart, coUnit, count, note, pairKey, r2, standingOf } from "./state.js";

/** What neighbours call a place's people, by its land (V1 talk). */
export const OVER_THE_HILL: Record<string, string> = { hills: "those folk over the hill", marsh: "those bog-trotters", coast: "those fish-eaters", forest: "those woodfolk", plains: "those flatlanders", valley: "those valley folk", desert: "those sand-eaters", snow: "those frostbeards", mountain: "those goat-legs", steppe: "those horse-eaters", moor: "those heather-chewers", jungle: "those leaf-wearers", volcanic: "those soot-faces", badlands: "those dust-swallowers", lakeland: "those web-feet" };

/** Where a pair's standing comes to rest, and the reasons, from what joins and divides them. */
export function restOf(realm: Realm, a: Settlement, b: Settlement, wed: number, trade: number): { rest: number; why: string[] } {
  const why: Array<[string, number]> = [];
  if (cultureAt(realm, a.id)?.id === cultureAt(realm, b.id)?.id) why.push(["the same ways", 0.15]);
  else why.push(["other ways", -0.1]);
  if (a.kingdom && a.kingdom === b.kingdom) why.push(["one crown", 0.1]);
  else if (a.kingdom && b.kingdom) {
    if (atWarWith(realm, a.kingdom, b.kingdom)) why.push(["their crowns at war", -0.5]);
    else {
      const op = realm.kingdoms[a.kingdom]?.opinion?.[b.kingdom] ?? 0;
      if (Math.abs(op) >= 20) why.push([op > 0 ? "crowns on good terms" : "crowns at odds", op / 200]);
    }
  }
  if (wed > 0) why.push([`${wed} marriage${wed === 1 ? "" : "s"} between them`, Math.min(0.3, wed * 0.06)]);
  if (trade > 0) why.push(["trade on the road between them", Math.min(0.2, trade * 0.04)]);
  const rest = clamp(why.reduce((n, [, x]) => n + x, 0), -1, 1);
  return { rest, why: why.sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).map(([w]) => w) };
}

/**
 * V1 neighbours with a history (N104), the realm's week. Every pair of lived places joined by a road has a standing, bitter (-1) to friendly
 * (1): it drifts toward what joins and divides them (the same ways, one crown or crowns at war, marriages between their households from
 * the N97 dowry books, trade on the road between them), and is pushed by what they did to each other this week (each place's nudges: a
 * fair's brawl, a boundary fight, a game lost, a feast shared), which are folded in here. The standing shapes help (a friendly neighbour is
 * the first to send grain in a famine: trade/ship.ts `sendRelief`), prices (a load sold to a friendly neighbour fetches a little less, a
 * bitter one more) and fairs (greetings or jeers and brawls).
 */
export function neighboursRealmWeek(realm: Realm, day: number): void {
  const st = commonsPart(realm);
  // Marriages between the two places' households (N97 dowries owed or settled), and loads between them on the road (N94).
  const wed = new Map<string, number>();
  for (const d of Object.values(peekEstates(realm)?.dowries ?? {})) {
    const a = d.from.split(":")[1];
    const b = d.to.split(":")[1];
    if (a && b && a !== b) wed.set(pairKey(a, b), (wed.get(pairKey(a, b)) ?? 0) + 1);
  }
  const trade = new Map<string, number>();
  if (config.society.trade) for (const x of peekTrade(realm)?.ships ?? []) if (x.kind === "trade" && x.from !== x.to) trade.set(pairKey(x.from, x.to), (trade.get(pairKey(x.from, x.to)) ?? 0) + 1);
  const seen = new Set<string>();
  for (const a of livedIn(realm)) {
    for (const b of neighbours(realm, a)) {
      const key = pairKey(a.id, b.id);
      if (seen.has(key)) continue;
      seen.add(key);
      const { rest, why } = restOf(realm, a, b, wed.get(key) ?? 0, trade.get(key) ?? 0);
      const p = (st.pairs[key] ??= { standing: rest, since: day, why: why[0] ?? "" });
      const pushed = (st.places[a.id]?.nudge[b.id] ?? 0) + (st.places[b.id]?.nudge[a.id] ?? 0);
      const next = r2(clamp(p.standing + (rest - p.standing) * COM.restPull() + pushed, -1, 1));
      if (Math.sign(Math.round(next * 3)) !== Math.sign(Math.round(p.standing * 3))) p.since = day;
      p.standing = next;
      p.why = pushed < -0.05 ? "old fights" : pushed > 0.05 ? "a feast and a good turn" : (why[0] ?? p.why);
    }
  }
  // The nudges are folded in: what places do from today on is next week's.
  for (const p of Object.values(st.places)) if (Object.keys(p.nudge).length > 0) p.nudge = {};
  // Pairs no longer neighbours (a place lost) are let go.
  for (const k of Object.keys(st.pairs)) if (!seen.has(k)) delete st.pairs[k];
}

/**
 * V1 at the fair (a place's week): when the place holds a feast this week, its neighbours come; a friendly neighbour's folk are greeted and
 * the standing warms, a bitter one's are jeered (and the streets' brawl, D6, is likelier). Shown: villagers greeting or jeering each other
 * at the fair; NPCs talk about "those folk over the hill".
 */
export function fairWeek(c: CoCtx): void {
  const { realm, s, day, pl } = c;
  const feast = Array.from({ length: 7 }, (_, k) => feastOn(day + k)).find((f) => f !== null);
  if (!feast) return;
  const ns = neighbours(realm, s);
  if (ns.length === 0) return;
  const n = ns.slice().sort((a, b) => Math.abs(standingOf(realm, s.id, b.id)) - Math.abs(standingOf(realm, s.id, a.id)) || byIdOrder(a, b))[0]!;
  const sd = standingOf(realm, s.id, n.id);
  const friendly = sd >= 0;
  pl.fair = { with: n.id, day, friendly };
  pl.nudge[n.id] = (pl.nudge[n.id] ?? 0) + (friendly ? 0.03 : -0.02);
  const who = c.adults.slice().sort((a, b) => coUnit(realm, "fair", a.id, day) - coUnit(realm, "fair", b.id, day) || byIdOrder(a, b))[0];
  if (!who) return;
  if (friendly) {
    count(realm, "fair-greetings");
    c.evt("neighbours-greeted", who.id, `fair:${s.id}:${day}`, `At ${FEAST_NAMES[feast]} in ${s.name}, the folk of ${n.name} were welcomed like kin`, 1);
  } else {
    count(realm, "fair-jeers");
    c.evt("neighbours-jeered", who.id, `fair:${s.id}:${day}`, `At ${FEAST_NAMES[feast]} in ${s.name}, the folk of ${n.name} were jeered from the moment they came in`, 1);
    note(realm, day, s.id, `jeering the folk of ${n.name} at the fair`);
    if (sd <= -0.6) realmNews(realm, day, s.id, "life", `There is no love lost between ${s.name} and ${n.name}: their folk jeered each other at ${FEAST_NAMES[feast]}.`, 1, [s.name, n.name]);
  }
}
