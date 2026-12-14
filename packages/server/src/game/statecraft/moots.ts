import { config } from "../../config.js";
import { sitesAt, siteLabel } from "../works/sites.js";
import { ageOf } from "../liveness/common.js";
import { byIdOrder, type ScCtx } from "./ctx.js";
import { count, note, SC, scUnit } from "./state.js";

/**
 * G15 village moots (N101). A village or hamlet holds its moot under the old tree on some weeks: the grown folk gather; when the reeve's
 * year is out (or the post is empty) the moot chooses one (the best regarded of the grown, the eldest farmer on a tie): in a village it is
 * the N69 office `reeve` (game/office), held by the chosen row; a hamlet's reeve is the moot's own. The moot settles a couple of small
 * quarrels (light open grievances between its own people are let go), and shares out common work: a turn on a building site of the place
 * (N96: man-days added), else hedging and ditching the common fields. Shown: villagers gathered under the moot tree.
 */
export function mootsWeek(c: ScCtx): void {
  const { realm, s, day, pl, store } = c;
  if (s.kind !== "village" && s.kind !== "hamlet") return;
  if (scUnit(realm, "moot", s.id, day) >= SC.moot()) return;
  const crowd = c.adults.filter((r) => scUnit(realm, "moot-go", r.id, day) < 0.5).sort(byIdOrder);
  if (crowd.length < 3) return;
  // The reeve.
  const key = `s:${s.id}|reeve`;
  const office = s.kind === "village" ? realm.offices?.[key] : undefined;
  const cur = pl.reeve ? c.byId.get(pl.reeve.id) : undefined;
  const termOut = !pl.reeve || day - pl.reeve.since >= SC.reeveYears() * config.daysPerYear || !cur;
  if (termOut) {
    const regard = (r: (typeof crowd)[number]) => (r.renown ?? 0) + (r.job === "farmer" ? 3 : 0) + Math.min(10, ageOf(r, day) / 6);
    const chosen = [...crowd].sort((a, b) => regard(b) - regard(a) || a.born_day - b.born_day || byIdOrder(a, b))[0]!;
    pl.reeve = { id: chosen.id, name: chosen.name, since: day };
    // The office is the moot's to fill only when a townsperson (or nobody) holds it, never over a named figure.
    const free = !office || !office.holder || office.holder === "townsfolk" || !!office.row;
    if (s.kind === "village" && free) realm.offices[key] = { inst: `s:${s.id}`, post: "reeve", holder: chosen.id, row: true, town: true, name: chosen.name, since: day, skill: 0.5, skim: office?.skim ?? 0, took: 0, unpaid: 0 };
    c.evt("reeve-chosen", chosen.id, `reeve:${s.id}:${day}`, `The moot of ${s.name} chose ${chosen.name} as reeve under the old tree`, 3, { witnesses: crowd.slice(0, 8).map((r) => r.id) });
    note(realm, day, s.id, `the moot chose ${chosen.name} as reeve`);
  }
  // Small quarrels let go.
  const ours = new Set(c.rows.map((r) => r.id));
  const quarrels = store.social
    .openAt(s.id)
    .filter((g) => ours.has(g.who) && ours.has(g.against) && g.weight < 0.4)
    .sort((a, b) => a.id - b.id)
    .slice(0, 2);
  for (const g of quarrels) store.social.settle(g.id, day);
  // Common work.
  const site = sitesAt(realm, s.id).filter((x) => x.done < x.need).sort(byIdOrder)[0];
  let work = "hedging and ditching the common fields";
  if (site) {
    site.done = Math.min(site.need, site.done + crowd.length);
    work = `a turn at ${siteLabel(site)}`;
  }
  pl.moot = { crowd: Math.min(16, crowd.length), settled: quarrels.length, work };
  c.evt("moot", pl.reeve?.id ?? crowd[0]!.id, `moot:${s.id}:${day}`, `${s.name} held its moot under the old tree: ${quarrels.length} quarrel${quarrels.length === 1 ? "" : "s"} settled, and the work shared out (${work})`, 2, { witnesses: crowd.slice(0, 8).map((r) => r.id) });
  count(realm, "moots");
}
