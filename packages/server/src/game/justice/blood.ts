import { settleAll } from "../chatter/grievance.js";
import { cultureAt } from "../culture/model.js";
import { parseDeath } from "../people/death.js";
import type { CaseData } from "../law/trial.js";
import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import type { WeekCtx } from "./ctx.js";
import { kinRows, purseToPurse } from "./ctx.js";
import { count, JUS, jusDice } from "./state.js";

/** Cultures whose custom settles a killing with a payment to the kin (N53 templates of the hills, the steppe and the forest). */
export const bloodMoneyCustom = (realm: Realm, site: string): boolean => ["steppe", "highland", "forest"].includes(cultureAt(realm, site)?.template ?? "");

/**
 * C9 blood money (N100). Where the place's culture (N53) holds to it, a killing of the past week among its people is settled by a payment
 * from the killer's household to the dead one's kin, before witnesses, instead of a feud (N45) or a trial (N48): the households' purses
 * move, the kin's grievances against the killer are settled, and a case still open against the killer for it is closed. Not every family
 * agrees, and a killer's household with nothing cannot pay. Shown: the payment handed over in the square with the elders looking on.
 */
export function bloodWeek(c: WeekCtx): void {
  const { realm, store, s, day, pl } = c;
  delete pl.blood;
  if (!bloodMoneyCustom(realm, s.id)) return;
  const rng = jusDice(realm, "blood", s.id, day);
  for (const dead of store.people.diedAt(s.id, day - 7)) {
    const rec = parseDeath(dead.death);
    if (!rec || rec.day >= day || rec.cause !== "murder" || !rec.killer) continue;
    const killer = c.byId.get(rec.killer);
    if (!killer) continue;
    const kin = kinRows(store, dead).filter((k) => k.site === s.id && k.id !== killer.id);
    const head = kin[0];
    if (!head || rng() >= JUS.settle()) continue;
    const paid = purseToPurse(c.purseOf(killer), c.purseOf(head), JUS.blood());
    if (paid <= 0) continue;
    for (const k of kin) settleAll(store, k.id, killer.id, day);
    for (const cs of store.records.openAt<CaseData>("case", s.id, (x) => x.data.accused === killer.id && (x.data.crime === "killing" || x.data.crime === "murder"))) store.records.end(cs.id, day, "settled");
    const witnesses = c.adults.filter((r) => r.id !== killer.id && r.id !== head.id).slice(0, 5).map((r) => r.id);
    c.evt("blood-money", killer.id, `blood:${dead.id}`, `${killer.name} paid ${paid} copper to ${head.name} for the death of ${dead.name}, before the elders of ${s.name}`, 4, { target: head.id, witnesses, why: "the custom of blood money" });
    realmNews(realm, day, s.id, "justice", `In ${s.name}, ${killer.name} paid blood money to the kin of ${dead.name}, and the feud is ended.`, 2, [s.name]);
    pl.blood = { from: killer.name, to: head.name, amount: paid };
    count(realm, "blood-money");
  }
}
