import type { Mood, MoodKind } from "../mood/model.js";
import { crimes, SENTENCE_WORDS } from "../law/sentence.js";
import { seasonDays } from "../weather.js";
import type { WeekCtx } from "./ctx.js";
import { kinRows } from "./ctx.js";
import { count, JUS, jusDice } from "./state.js";

const SHOWN: Array<["stocks" | "flogging" | "hanging", string]> = [
  ["hanging", SENTENCE_WORDS.hanging],
  ["flogging", SENTENCE_WORDS.flogging],
  ["stocks", SENTENCE_WORDS.stocks],
];
const NEED = new Set(["petty_theft", "stealing_crops", "poaching", "theft"]);

/** Push a place's mood (N36) by a crowd's feeling: kept within 0..100, the cause kept for the admin and for talk. */
export function pushMood(m: Mood | undefined, kind: MoodKind, push: number, ref: string): void {
  if (!m) return;
  m[kind] = Math.max(0, Math.min(100, Math.round((m[kind] + push) * 10) / 10));
  m.causes = [{ ref, mood: kind, push }, ...(m.causes ?? [])].slice(0, 4);
}

/**
 * C8 punishment in public (N100). The sentences of the past week carried out in the square (N48: the stocks, a flogging, a hanging; a
 * thief flogged a second time is branded) draw the place. The crowd jeers one it has no love for (a heavy crime, a stranger, few kin) and
 * pelts them with rotten food, or pities one punished for need in a hungry time or with many kin about; jeers stir the place's anger, pity
 * its grief, and a hanging its fear too (N36 mood). Shown: the one in the stocks pelted with rotten food, and the gallows on the hill for a
 * season after a hanging.
 */
export function punishWeek(c: WeekCtx): void {
  const { realm, store, s, day, pl, sd } = c;
  delete pl.punished;
  if (pl.gallows !== undefined && day - pl.gallows > seasonDays()) delete pl.gallows;
  const rng = jusDice(realm, "punish", s.id, day);
  let best: { name: string; kind: "stocks" | "flogging" | "hanging" | "branded"; jeers: boolean; rank: number; id: string } | null = null;
  for (let d = day - 7; d < day; d++) {
    for (const e of store.eventsAt(s.id, d, ["sentence"])) {
      const hit = SHOWN.find(([, w]) => e.details.includes(w));
      if (!hit) continue;
      const crimeId = Object.keys(crimes()).find((k) => e.details.endsWith(`for ${crimes()[k]!.words}`)) ?? "theft";
      const weight = crimes()[crimeId]?.weight ?? 2;
      const row = store.people.get(e.actor);
      const kin = row ? kinRows(store, row).filter((k) => k.site === s.id).length : 0;
      const pity = (NEED.has(crimeId) && sd.famine > 0.2) || kin >= 4 || (weight <= 1 && rng() < 0.5);
      const jeers = !pity && (weight >= 3 || kin <= 1 || rng() < 0.6);
      let kind: "stocks" | "flogging" | "hanging" | "branded" = hit[0];
      if (kind === "flogging" && NEED.has(crimeId) && store.eventsAbout(e.actor, 100).filter((x) => x.kind === "sentence").length >= 2) kind = "branded";
      if (hit[0] === "hanging") pl.gallows = d;
      pushMood(s.mood as Mood | undefined, jeers ? "anger" : "grief", JUS.crowdPush(), `punished:${e.id}`);
      if (hit[0] === "hanging") pushMood(s.mood as Mood | undefined, "fear", Math.round(JUS.crowdPush() / 2), `hanged:${e.id}`);
      const rank = hit[0] === "hanging" ? 3 : hit[0] === "flogging" ? 2 : 1;
      if (!best || rank > best.rank) best = { name: row?.name ?? "someone", kind, jeers, rank, id: e.actor };
      count(realm, jeers ? "crowd-jeered" : "crowd-pitied");
    }
  }
  if (!best) return;
  pl.punished = { name: best.name, kind: best.kind, jeers: best.jeers };
  const witnesses = c.adults.slice(0, 6).map((r) => r.id);
  c.evt("pilloried", best.id, `pilloried:${best.id}:${day}`, `The crowd in the square of ${s.name} ${best.jeers ? "jeered and pelted" : "pitied"} ${best.name}, ${best.kind === "stocks" ? "in the stocks" : best.kind === "hanging" ? "at the gallows" : best.kind === "branded" ? "branded a thief" : "at the whipping post"}`, 2, { witnesses });
}
