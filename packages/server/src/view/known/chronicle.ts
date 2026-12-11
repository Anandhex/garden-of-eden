import type { SocietyRow } from "@garden-of-eden/shared";
import type { PlayerState } from "../../npc/types.js";
import type { WorldStore } from "../../game/db.js";
import { yearOf } from "../../game/chronicle/heartbeat.js";
import { newsLine } from "../../game/chronicle/log.js";
import { reviewId, type YearReview } from "../../game/chronicle/review.js";
import { sureWords } from "../../game/known/model.js";
import type { Realm } from "../../game/realm/types.js";
import type { Page } from "./pages.js";

/**
 * Reading the world for the player (N92): the admin's chronicle (A1), followed feed (A8) and year in review (A10), each cut down to what the
 * player knows: `player.known` (the refs they heard, when and how sure), `player.follows` (N34) and their own kingdom's review with only the
 * happenings they heard of. Nothing here imports the admin, and nothing writes.
 */
const placeName = (realm: Realm, id: string | null | undefined) => (id ? (realm.settlements[id]?.name ?? "somewhere") : "the realm");

/** Known entries looked at, at most (the most lately learned). */
const LOOK = 60;

/** The chronicle of days as the player knows it: what happened, dated when it happened and where, with when they heard. */
export function playerDays(realm: Realm, store: WorldStore | undefined, p: PlayerState, day: number, limit = 14): Page | null {
  const known = p.known ?? {};
  const refs = Object.keys(known)
    .filter((r) => r.startsWith("n:") || r.startsWith("e:"))
    .sort((a, b) => known[b]!.day - known[a]!.day || (a < b ? -1 : 1))
    .slice(0, LOOK);
  const lines: Array<{ day: number; text: string }> = [];
  for (const ref of refs) {
    const k = known[ref]!;
    let at: { day: number; site: string | null; text: string; importance: number } | null = null;
    if (ref.startsWith("n:")) {
      const n = newsLine(realm, store, ref);
      if (n) at = { day: n.day, site: n.site, text: k.text ?? n.text, importance: n.importance };
    } else if (store) {
      const e = store.eventById(ref.slice(2));
      if (e) at = { day: e.day, site: e.site ?? null, text: k.text ?? e.details, importance: e.importance };
    }
    if (!at || at.importance < 4 || at.day < day - 2 * 48) continue;
    lines.push({ day: at.day, text: `Day ${at.day}, ${placeName(realm, at.site)}: ${at.text}${k.day > at.day ? ` (you heard on day ${k.day}; ${sureWords(k.accuracy ?? 1)})` : ""}` });
  }
  if (lines.length === 0) return null;
  lines.sort((a, b) => b.day - a.day || (a.text < b.text ? -1 : 1));
  return { title: "The days, as you know them", rows: lines.slice(0, limit).map((l): SocietyRow => ({ text: l.text })) };
}

/** The people the player follows (N34), each with where they were last heard of and the latest words of them. */
export function playerFollowed(realm: Realm, p: PlayerState, day: number): Page | null {
  const f = p.follows ?? {};
  const ids = Object.keys(f).sort((a, b) => (f[b]!.heard.at(-1)?.day ?? f[b]!.since) - (f[a]!.heard.at(-1)?.day ?? f[a]!.since) || (a < b ? -1 : 1));
  if (ids.length === 0) return null;
  const rows: SocietyRow[] = [];
  for (const id of ids.slice(0, 12)) {
    const e = f[id]!;
    const lk = e.lastKnown;
    rows.push({ text: `★ ${e.name}: ${lk ? (lk.dead ? `dead, as you heard on day ${lk.day}` : `last heard of at ${placeName(realm, lk.site)} on day ${lk.day}`) : "no word yet"}.` });
    for (const h of e.heard.slice(-3).reverse()) rows.push({ text: `   Day ${h.day}: ${h.text} (${h.from}; ${sureWords(h.sure)})` });
  }
  void day;
  return { title: "People you follow", rows };
}

/** The year past in the player's kingdom (A10), as the criers tell it: the count and the crown, and the happenings the player heard of. */
export function playerYearPast(realm: Realm, store: WorldStore | undefined, p: PlayerState, day: number, perYear: number): Page | null {
  if (!store || !p.site) return null;
  const k = realm.settlements[p.site]?.kingdom;
  const year = yearOf(day, perYear) - 1;
  if (!k || year < 1) return null;
  const r = store.records.get<YearReview>(reviewId(year, k))?.data;
  if (!r) return null;
  const n = r.numbers;
  const rows: SocietyRow[] = [{ text: `The criers' count for ${r.name}: about ${n.people.toLocaleString("en")} people in ${n.places} places, ${n.people >= n.peopleBefore ? "more" : "fewer"} than a year ago; ${n.births} born, ${n.deaths} dead, ${n.weddings} weddings.` }];
  const crown = r.lines.find((l) => l.startsWith("The crown passed") || l.includes("reigned all the year") || l.includes("fell this year"));
  if (crown) rows.push({ text: crown });
  for (const b of r.big) if (p.known?.[b.ref]) rows.push({ text: `Day ${b.day}: ${b.text}` });
  return { title: `The year past (year ${year})`, rows };
}
