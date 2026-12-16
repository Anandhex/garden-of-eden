import { config } from "../../config.js";
import { temperOf } from "../chatter/person.js";
import { ageOf } from "../liveness/common.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { byIdOrder, hhOf, POOR, purseMove, RICH, type CoCtx } from "./ctx.js";
import { COM, commonsPart, coUnit, count, note } from "./state.js";

/** A master is cruel by temper: hot and unforgiving. */
export const cruelMaster = (r: Pick<PersonRow, "id" | "cls" | "traits" | "outlook">): boolean => {
  const t = temperOf(r);
  return t.temper > 0.7 && t.forgiveness < 0.35;
};

/**
 * D7 servants and masters (N104), a place's week. A rich household (royal, noble, gentry or merchant, with coin to pay) short of servants
 * may take one from a poor family: a young labourer, washer or porter, who becomes a servant to the head of the house (`master_id`, their
 * work at the master's door) and still sleeps at home, so the wage goes to their family's purse each week (purse to purse). A master is
 * kind or cruel by temper. A servant of a cruel master may steal from the house (coin to their family) or walk out; a servant of a kind
 * one for ten years is loyal for life. Servants already living in a master's house (made with the town) are counted too, and they are the
 * ones who learn the household's secrets (N46: servants under the same roof); those taken on here sleep at home and hear less, so secrets
 * don't grow from them. Shown: servants fetching water at a rich house and following their masters about.
 */
export function servantsWeek(c: CoCtx): void {
  const { realm, store, s, day, pl } = c;
  const st = commonsPart(realm);
  const wage = COM.wage();
  // Those taken on here: paid, kept or lost.
  for (const sv of Object.values(st.servants).filter((x) => x.site === s.id && x.left === undefined).sort(byIdOrder)) {
    const r = c.byId.get(sv.id);
    const m = c.byId.get(sv.master);
    if (!r || !m || r.master_id !== sv.master || r.job !== "servant") {
      sv.left = day;
      continue;
    }
    if (purseMove(c, sv.hh, sv.from, wage) < wage) {
      // A master who cannot pay loses the servant.
      store.people.update(r.id, { job: "labourer", master: null, master_id: null, work: "streets" });
      sv.left = day;
      note(realm, day, s.id, `${r.name} left ${m.name}'s service unpaid`);
      continue;
    }
    if (sv.cruel) {
      if (coUnit(realm, "steal", r.id, day) < COM.steal() * (1 + (1 - temperOf(r).honesty))) {
        purseMove(c, sv.hh, sv.from, wage * 3);
        pl.stole = day;
        count(realm, "servants-stole");
        c.evt("servant-stole", r.id, `stole:${r.id}:${day}`, `${r.name} slipped coin from ${m.name}'s strongbox, and nobody was the wiser`, 1, { target: m.id, why: "a cruel master" });
      } else if (coUnit(realm, "walkout", r.id, day) < 0.02) {
        store.people.update(r.id, { job: "labourer", master: null, master_id: null, work: "streets" });
        sv.left = day;
        count(realm, "servants-left");
        c.evt("master-cruel", r.id, `walkout:${r.id}:${day}`, `${r.name} walked out of ${m.name}'s service, unable to bear the beatings any longer`, 2, { target: m.id, why: "a cruel master" });
      }
    } else if (sv.loyal === undefined && day - sv.since >= 10 * config.daysPerYear) {
      sv.loyal = day;
      count(realm, "servants-loyal");
      c.evt("servant-loyal", r.id, `loyal:${r.id}`, `${r.name} has served ${m.name}'s house ten years, and would not leave it for the world`, 1, { target: m.id });
    }
  }
  if (pl.stole !== undefined && day - pl.stole > 28) delete pl.stole;
  // Rich households short of servants take one from a poor family.
  const serving = new Map<string, number>();
  for (const r of c.adults) if (r.job === "servant" && r.master_id) serving.set(r.master_id, (serving.get(r.master_id) ?? 0) + 1);
  const taken = new Set<string>();
  for (const h of c.households) {
    if (!h.rows.some((r) => RICH.has(r.cls))) continue;
    if ((c.purseOf(h.key)?.coin ?? 0) < wage * 10) continue;
    if ((serving.get(h.head.id) ?? 0) >= COM.servantsMax()) continue;
    if (coUnit(realm, "hire", h.key, day) >= COM.hire()) continue;
    const pick = c.adults
      .filter((r) => !taken.has(r.id) && r.home !== h.lot && POOR.has(r.cls) && ["labourer", "washer", "porter"].includes(r.job) && !r.master_id && r.away === null && ageOf(r, day) <= 30)
      .filter((r) => !!hhOf(r) && !!c.purseOf(hhOf(r)!))
      .sort((a, b) => coUnit(realm, "servant-who", a.id, day) - coUnit(realm, "servant-who", b.id, day) || byIdOrder(a, b))[0];
    if (!pick) continue;
    taken.add(pick.id);
    store.people.update(pick.id, { job: "servant", master_id: h.head.id, master: h.head.name, work: `front:${h.lot}` });
    const cruel = cruelMaster(h.head);
    st.servants[pick.id] = { id: pick.id, name: pick.name, master: h.head.id, masterName: h.head.name, site: s.id, hh: h.key, from: hhOf(pick)!, since: day, ...(cruel ? { cruel: true } : {}) };
    count(realm, "servants-hired");
    c.evt("servant-hired", pick.id, `hired:${pick.id}:${day}`, `${pick.name} went into service in ${h.head.name}'s house in ${s.name}, for ${wage} copper a week to the family`, 1, { target: h.head.id });
  }
  // The counts the view shows: servants at work in the place's houses, and those at a cruel master.
  const masters = new Map(c.rows.map((r) => [r.id, r]));
  const all = c.adults.filter((r) => r.job === "servant" && r.master_id && masters.has(r.master_id));
  pl.servants = all.length + taken.size;
  pl.cruel = all.filter((r) => cruelMaster(masters.get(r.master_id!)!)).length;
}
