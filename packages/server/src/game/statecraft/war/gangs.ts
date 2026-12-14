import type { PrisonerData } from "../../war/aftermath.js";
import { siteLabel, sitesAt } from "../../works/sites.js";
import { byIdOrder, type ScCtx } from "../ctx.js";
import { count, note, SC } from "../state.js";

/**
 * W11 prisoners at work (N101). The convicts in a place's gaol (N48 `jail`) and, at a crown's capital, the prisoners of war it holds for
 * ransom (N55) are put to work in chains under guard: a turn on the place's building site (N96, man-days added, unpaid: G9's forced
 * labour), else mending its palisade and ditch (N91), else its roads. Until their time is served, or they are ransomed or exchanged at the
 * peace (which their records already do). Shown: chained gangs working under guard.
 */
export function gangsWeek(c: ScCtx): void {
  const { realm, s, day, store, pl } = c;
  const convicts = store.records.open<{ until: number }>("jail", (j) => j.site === s.id && j.data.until > day && j.since < day);
  const pows = c.k && c.k.capital === s.id ? store.records.open<PrisonerData>("prisoner", (p) => p.data.captor === `k:${c.k!.id}` && p.since < day).length : 0;
  const n = Math.min(12, convicts.length + pows);
  if (n < 2) return;
  const labour = n * SC.gangWork();
  const site = sitesAt(realm, s.id).filter((x) => x.done < x.need).sort(byIdOrder)[0];
  let work = "the roads";
  if (site) {
    site.done = Math.min(site.need, site.done + labour);
    site.corvee = true;
    work = siteLabel(site);
  } else if (s.works && ((s.works.palisade !== undefined && s.works.palisade < 100) || (s.works.ditch !== undefined && s.works.ditch < 100))) {
    if (s.works.palisade !== undefined && s.works.palisade < 100) s.works.palisade = Math.min(100, s.works.palisade + labour / 4);
    else s.works.ditch = Math.min(100, (s.works.ditch ?? 0) + labour / 4);
    work = "the palisade and ditch";
  }
  pl.gang = { n, work };
  const one = convicts.map((j) => j.a).filter((x): x is string => !!x).sort()[0] ?? c.adults.find((r) => r.job === "guard")?.id;
  if (one) c.evt("chain-gang", one, `gang:${s.id}:${day}`, `A gang of ${n} prisoners worked in chains on ${work} at ${s.name}, under guard`, 1);
  count(realm, "gang-weeks");
  note(realm, day, s.id, `${n} prisoners in chains on ${work}`);
}
