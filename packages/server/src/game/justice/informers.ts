import { addGrievance } from "../chatter/grievance.js";
import { gangsAtPlace, type GangData } from "../gangs/day.js";
import { killPerson } from "../people/index.js";
import { realmNews } from "../realm/log.js";
import { round2 } from "../liveness/common.js";
import type { WeekCtx } from "./ctx.js";
import { byIdOrder, greed, honesty } from "./ctx.js";
import { count, JUS, jusDice, justicePart } from "./state.js";

/**
 * C10 informers (N100). Where a gang works (N88) and the place keeps a watch, each side keeps its informers. The watch turns a gang hand
 * of little loyalty (a coward, or one owed nothing by the leader): each week they whisper, and the gang's heat rises (so the watch names its
 * leader sooner, N88). The gang buys a guard or a guard's kin: each week they warn it, and the heat falls. Now and then an informer is
 * unmasked: the watch's informer is beaten by the gang (rarely killed), the gang's man in the watch is turned out and before the law for
 * bribery. Shown: a figure whispering to a watchman (or to a gang's thug) in an alley.
 */
export function informersWeek(c: WeekCtx): void {
  const { realm, store, s, day, pl } = c;
  delete pl.whisper;
  delete pl.unmasked;
  const st = justicePart(realm);
  const gang = gangsAtPlace(store, s.id)[0];
  const guards = c.adults.filter((r) => r.job === "guard").sort(byIdOrder);
  const mine = Object.entries(st.informers)
    .filter(([id, x]) => x.site === s.id && c.byId.has(id))
    .sort((a, b) => (a[0] < b[0] ? -1 : 1));
  for (const [id, x] of Object.entries(st.informers)) if (x.site === s.id && !c.byId.has(id)) delete st.informers[id];
  if (!gang || guards.length === 0) {
    for (const [id] of mine) delete st.informers[id];
    return;
  }
  const rng = jusDice(realm, "inform", s.id, day);
  const has = (side: "watch" | "gang") => mine.some(([, x]) => x.side === side);
  // The watch turns one of the gang.
  if (!has("watch") && rng() < JUS.inform()) {
    const turn = gang.data.members
      .filter((m) => m !== gang.data.leader)
      .map((m) => c.byId.get(m))
      .filter((r): r is NonNullable<typeof r> => !!r)
      .sort((a, b) => honesty(b) - honesty(a) || byIdOrder(a, b))[0];
    if (turn) {
      st.informers[turn.id] = { side: "watch", site: s.id, since: day, told: 0 };
      c.evt("informer", turn.id, `informer:${turn.id}`, `${turn.name} of ${gang.data.name} began to whisper to the watch of ${s.name}`, 2, { target: guards[0]!.id, why: "fear of the rope" });
      count(realm, "informers-watch");
    }
  }
  // The gang buys a guard.
  if (!has("gang") && rng() < JUS.inform()) {
    const bought = guards.filter((g) => honesty(g) < 0.5).sort((a, b) => greed(b) - greed(a) || byIdOrder(a, b))[0];
    if (bought) {
      st.informers[bought.id] = { side: "gang", site: s.id, since: day, told: 0 };
      c.evt("informer", bought.id, `informer:${bought.id}`, `${bought.name} of the watch of ${s.name} began to warn ${gang.data.name}`, 2, { target: gang.data.leader, why: "coin" });
      count(realm, "informers-gang");
    }
  }
  let heat = 0;
  for (const [id, x] of Object.entries(st.informers).sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (x.site !== s.id || x.since >= day) continue;
    const r = c.byId.get(id);
    if (!r) continue;
    x.told++;
    heat += x.side === "watch" ? 0.08 : -0.05;
    pl.whisper ??= x.side;
    if (rng() >= JUS.unmask()) continue;
    // Unmasked.
    delete st.informers[id];
    pl.unmasked = r.name;
    count(realm, "informers-unmasked");
    if (x.side === "watch") {
      const leader = c.byId.get(gang.data.leader);
      const killed = !!leader && rng() < JUS.informKill() && killPerson(realm, store, r.id, { cause: "murder", day, killer: leader.id, note: `killed by ${gang.data.name} as an informer` });
      c.evt("informer-unmasked", leader?.id ?? r.id, `unmasked:${r.id}`, `${gang.data.name} found out ${r.name} was whispering to the watch, and ${killed ? "killed them" : "beat them in an alley"}`, killed ? 5 : 3, { target: r.id });
      if (!killed && leader) addGrievance(store, { who: r.id, against: leader.id, cause: `unmasked:${day}`, weight: 0.5, day });
      if (killed) realmNews(realm, day, s.id, "crime", `${r.name}, who informed on ${gang.data.name}, was found dead in an alley in ${s.name}.`, 3, [s.name, r.name]);
    } else {
      store.people.update(r.id, { job: "labourer" });
      store.records.put({ id: `case:informer:${r.id}:${day}`, kind: "case", site: s.id, a: null, b: r.id, since: day, status: "open", ended: null, data: { crime: "bribery", accused: r.id, text: `warning ${gang.data.name}` } });
      c.evt("informer-unmasked", r.id, `unmasked:${r.id}`, `${r.name} was found to be warning ${gang.data.name}, and turned out of the watch of ${s.name}`, 3, {});
    }
  }
  if (heat !== 0) for (const g of gangsAtPlace(store, s.id)) store.records.patch<GangData>(g.id, { data: { heat: round2(Math.max(0, Math.min(1, g.data.heat + heat))) } });
}
