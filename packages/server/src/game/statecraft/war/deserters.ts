import { config } from "../../../config.js";
import { makeOutlaw } from "../../justice/outlaws.js";
import { realmNews } from "../../realm/log.js";
import { peekArmies, type SoldierData } from "../../war/armies.js";
import { campOfArmy } from "../../war/campaign.js";
import { temperOf } from "../../chatter/person.js";
import { byIdOrder, type ScCtx } from "../ctx.js";
import { count, note, SC, scUnit, statecraftPart } from "../state.js";

/**
 * W10 deserters and scouts (N101), a place's week.
 * - Deserters: N55's soldiers may run in battle; here a soldier of this place in a hungry (no supply) or beaten (low heart) camp slinks off
 *   home along the back roads (the soldier's record ends deserted; the row is home). The honest and the brave go back to work; one of
 *   little honesty takes to the woods as an outlaw (N100 G8), and the rest beg. A few a week at most.
 * - Scouts: the first week an army of this place's muster is in the field, its hunters (if any marched) scout the enemy out: the camp's
 *   heart rises; an army without them blunders into the enemy and loses heart.
 * Shown: deserters slinking along back roads.
 */
export function desertersWeek(c: ScCtx): void {
  const { realm, s, day, store } = c;
  const armies = peekArmies(realm);
  let n = 0;
  for (const sol of store.records.openAt<SoldierData>("soldier", s.id, (x) => x.data.status === "serving").sort(byIdOrder)) {
    if (n >= 3) break;
    const a = armies.find((x) => x.id === sol.data.army);
    const camp = a ? campOfArmy(a) : undefined;
    const w = realm.wars.find((x) => x.id === sol.data.war);
    if (!a || !camp || !w || w.end !== undefined || (camp.supply > 0 && camp.morale >= 35)) continue;
    const r = sol.a ? store.people.get(sol.a) : null;
    if (!r || r.death !== null || !r.away) continue;
    const t = temperOf(r);
    if (scUnit(realm, "desert", r.id, day) >= SC.desert() * (1.5 - (t.bravery ?? 0.5))) continue;
    n++;
    store.records.end(sol.id, day, "deserted", { status: "deserted" });
    store.careers.endJob(r.id, `soldier:${sol.data.rank}`, day);
    store.people.update(r.id, { away: null });
    const back = store.people.get(r.id)!;
    const outlaw = config.society.justice && t.honesty < 0.3 && !!makeOutlaw(c, back, "having run from the army");
    if (!outlaw && t.honesty < 0.6 && back.job !== "beggar") store.people.update(r.id, { job: "beggar" });
    c.evt("deserted", r.id, `${r.id}:slunk:${sol.data.war}`, `${r.name} slunk away from the ${camp.supply <= 0 ? "hungry" : "beaten"} camp and came home by the back roads${outlaw ? ", and took to the woods" : t.honesty < 0.6 ? ", and begs now" : ""}`, 3);
    count(realm, "deserters");
  }
  if (n > 0) {
    c.pl.deserters = { n, day };
    note(realm, day, s.id, `${n} deserter(s) slunk home`);
  }
  // Scouts, the first week an army mustered here is in the field.
  const st = statecraftPart(realm);
  for (const a of armies.filter((x) => x.status === "fighting" && campOfArmy(x)?.muster === s.id && !st.scouted[x.id]).sort(byIdOrder)) {
    const camp = campOfArmy(a)!;
    st.scouted[a.id] = day;
    const hunter = store.records
      .list<SoldierData>("soldier", (x) => x.data.army === a.id && x.data.status === "serving")
      .map((x) => (x.a ? store.people.get(x.a) : null))
      .filter((x): x is NonNullable<typeof x> => !!x && x.death === null && x.job === "hunter")
      .sort(byIdOrder)[0];
    if (hunter) {
      camp.morale = Math.min(100, camp.morale + 5);
      c.evt("scouted", hunter.id, `scouted:${a.id}`, `${hunter.name} went ahead of the army as a scout and found the enemy's camp`, 2);
      count(realm, "scouted");
    } else {
      camp.morale = Math.max(0, camp.morale - SC.blunder());
      realmNews(realm, day, s.id, "war", `The army out of ${s.name}, with no scouts, blundered into the enemy and lost heart.`, 2, [s.name]);
      count(realm, "blunders");
    }
  }
  const ids = Object.keys(st.scouted);
  if (ids.length > 400) for (const id of ids.sort((x, y) => st.scouted[x]! - st.scouted[y]!).slice(0, ids.length - 400)) delete st.scouted[id];
}
