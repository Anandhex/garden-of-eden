import { config } from "../../config.js";
import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { byIdOrder, type ScCtx } from "./ctx.js";
import { colourOf, count, note, peekStatecraft, SC, scUnit, statecraftPart, type Progress } from "./state.js";

/**
 * G13 the ruler on progress, the realm's part (once a week): a ruler at peace sets out round the realm's towns (the nearest few of the
 * capital first), a week or two at each, then home. Returns the kingdoms whose ruler is away (their lords grow bold: G12 feuds come easier).
 */
export function progressRealmWeek(realm: Realm, day: number): Set<string> {
  const st = statecraftPart(realm);
  const away = new Set<string>();
  for (const k of Object.values(realm.kingdoms).filter((x) => !x.fallen).sort(byIdOrder)) {
    const p = st.progress[k.id];
    const ruler = k.ruler ? realm.figures[k.ruler] : undefined;
    const atWar = realm.wars.some((w) => w.end === undefined && (w.attackers.includes(`k:${k.id}`) || w.defenders.includes(`k:${k.id}`)));
    if (p && p.ended === undefined) {
      if (!ruler?.alive || ruler.id !== p.ruler || atWar) {
        p.ended = day;
        continue;
      }
      if (day >= p.until) {
        const i = p.towns.indexOf(p.at);
        const next = p.towns[i + 1];
        if (!next) {
          p.ended = day;
          note(realm, day, k.capital, `${p.rulerName} home from progress`);
          continue;
        }
        p.at = next;
        p.arrived = day;
        p.until = day + 7 * SC.progressWeeks();
      }
      away.add(k.id);
      continue;
    }
    if (!ruler?.alive || atWar || (p?.ended !== undefined && day - p.ended < config.daysPerYear)) continue;
    if (scUnit(realm, "progress", k.id, day) >= SC.progress()) continue;
    const cap = realm.settlements[k.capital];
    if (!cap) continue;
    const towns = Object.values(realm.settlements)
      .filter((s) => s.kingdom === k.id && s.id !== k.capital && !s.way && !s.abandoned && !s.fallen && (s.kind === "town" || s.kind === "city"))
      .sort((a, b) => Math.hypot(a.pos.x - cap.pos.x, a.pos.y - cap.pos.y) - Math.hypot(b.pos.x - cap.pos.x, b.pos.y - cap.pos.y) || (a.id < b.id ? -1 : 1))
      .slice(0, 4)
      .map((s) => s.id);
    if (towns.length === 0) continue;
    const np: Progress = { k: k.id, ruler: ruler.id, rulerName: ruler.name, towns, at: towns[0]!, arrived: day, until: day + 7 * SC.progressWeeks(), since: day, colour: colourOf(realm, k.name), held: [] };
    st.progress[k.id] = np;
    away.add(k.id);
    realmNews(realm, day, k.capital, "politics", `${ruler.name} sets out on a progress through ${k.name}: ${towns.map((t) => realm.settlements[t]!.name).join(", ")}.`, 2, [ruler.name]);
    count(realm, "progresses");
  }
  return away;
}

/**
 * G13 the ruler on progress, a place's week: where the court has come (from before today), the ruler holds court: petitions are heard
 * (some of the place's people), and the ruler's support rises (N69) where they have shown their face. Shown: a royal procession on the
 * road and in the square.
 */
export function progressWeek(c: ScCtx): void {
  const { realm, s, day } = c;
  const p = c.k ? statecraftPart(realm).progress[c.k.id] : undefined;
  if (!p || p.ended !== undefined || p.at !== s.id || p.arrived >= day || p.held.includes(s.id)) return;
  const ruler = realm.figures[p.ruler];
  if (!ruler?.alive) return;
  p.held.push(s.id);
  ruler.support = Math.min(20, (ruler.support ?? 0) + 2);
  const petitioners = c.adults.filter((r) => scUnit(realm, "petition", r.id, day) < 0.04).sort(byIdOrder).slice(0, 6);
  for (const r of petitioners) c.evt("petition-heard", r.id, `petition:${r.id}:${day}`, `${r.name} knelt before ${ruler.name} at ${s.name} and was heard`, 2, { target: ruler.person ?? ruler.id });
  c.pl.court = { ruler: ruler.name, petitions: petitioners.length };
  c.evt("royal-progress", ruler.person ?? ruler.id, `progress:${p.k}:${s.id}:${p.since}`, `${ruler.name} held court at ${s.name} on progress, and heard ${petitioners.length} petitions`, 3, { witnesses: petitioners.map((r) => r.id) });
  realmNews(realm, day, s.id, "politics", `${ruler.name} holds court at ${s.name} on progress.`, 2, [ruler.name, s.name]);
  count(realm, "courts-held");
  note(realm, day, s.id, `${ruler.name} held court (${petitioners.length} petitions)`);
}

/** The progress at (or arriving at) a place, for the view. */
export const progressAt = (realm: Realm, site: string): Progress | undefined => Object.values(peekStatecraft(realm)?.progress ?? {}).find((p) => p.ended === undefined && p.at === site);
