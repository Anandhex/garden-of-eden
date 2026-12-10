import type { JobRow } from "../../store/jobStore.js";
import type { WorldStore } from "../db.js";
import type { Rng } from "../dice.js";
import { recordLifeEvent } from "../people/events.js";
import { tally } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { isOpenPlea, type PleaData, type SickData } from "./model.js";
import { endPlea } from "./troubles.js";

/**
 * A plea's job on the board (N81): a healer fetched for the sick, the deer kept off a household's crops. Taken by a party like any board
 * job (market/day.ts), paid by whoever the plea's answer named (a place, a guild, a faith, or the asker from their own earnings).
 */

/** How hard it is, for a party's scoring: by its grade. */
const DANGER: Record<string, number> = { G: 2, F: 4, E: 8, D: 14, C: 22 };
export const pleaJobDanger = (j: Pick<JobRow, "tier">): number => DANGER[j.tier] ?? 30;

/** Is the plea still waiting on this job? */
export function pleaJobWanted(store: Pick<WorldStore, "records">, j: Pick<JobRow, "target">): boolean {
  const p = store.records.get<PleaData>(j.target ?? "");
  if (!p || !isOpenPlea(p)) return false;
  if (p.data.trouble !== "sick") return true;
  const s = store.records.get<SickData>(p.data.about);
  return !!s && s.ended === null && s.data.tended === undefined;
}

/** The job done, with this much strength: the sick tended, the deer driven off for a while. Returns whether it came to anything. */
export function pleaJobDone(realm: Realm, store: WorldStore, j: Pick<JobRow, "target" | "site" | "title">, by: string, byName: string, strength: number, day: number, rng: Rng): { ok: boolean; words: string } {
  const p = store.records.get<PleaData>(j.target ?? "");
  if (!p || !isOpenPlea(p)) return { ok: false, words: "it had been seen to already" };
  if (rng() >= Math.max(0.6, strength / (strength + 4 * (p.data.tier === "G" ? 1 : 2)))) return { ok: false, words: "came back with nothing done" };
  let words: string;
  if (p.data.trouble === "sick") {
    const s = store.records.get<SickData>(p.data.about);
    if (!s || s.ended !== null) return { ok: false, words: "it was over before they came" };
    store.records.put<SickData>({ ...s, data: { ...s.data, tended: day, by } });
    words = `brought a healer to ${s.data.name}`;
  } else words = `drove the deer off ${p.data.askerName}'s crops and set a watch on the fields`;
  endPlea(store, p, day, "done", `${byName} ${words}`);
  if (p.a && store.people.get(p.a)) recordLifeEvent(realm, store, { kind: "plea-answered", actor: by, target: p.a, site: p.site ?? j.site, day, key: `${p.id}:job`, details: `${byName} ${words}, for ${p.data.askerName}`, importance: 3 });
  tally(realm, "pleas_jobs_done");
  return { ok: true, words };
}
