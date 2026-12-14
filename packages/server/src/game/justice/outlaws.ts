import type { PersonRow } from "../../store/peopleStore.js";
import { sentencePerson } from "../law/justice.js";
import { SENTENCE_WORDS } from "../law/sentence.js";
import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { streamFor } from "../dice.js";
import type { WeekCtx } from "./ctx.js";
import { byIdOrder } from "./ctx.js";
import { count, JUS, jusDice, justicePart, note, roadId, type Outlaw } from "./state.js";

const RICH = new Set(["merchant", "gentry", "noble", "royal"]);

/** The busiest road out of a place (by the people at its two ends): where outlaws wait, and where the traffic is. */
export function busiestRoad(realm: Realm, site: string): string | null {
  const s = realm.settlements[site];
  if (!s) return null;
  const best = s.roads
    .map((id) => realm.settlements[id])
    .filter((t): t is NonNullable<typeof t> => !!t && !t.abandoned && !t.way)
    .sort((a, b) => b.population - a.population || (a.id < b.id ? -1 : 1))[0];
  return best ? roadId(site, best.id) : null;
}

/** Someone takes to the woods (G8): away from home in a camp by the busiest road, with a price on their head (the wanted notice). */
export function makeOutlaw(c: Pick<WeekCtx, "realm" | "store" | "s" | "day" | "evt">, row: PersonRow, why: string): Outlaw | null {
  const { realm, store, s, day } = c;
  const st = justicePart(realm);
  if (st.outlaws[row.id] && !st.outlaws[row.id]!.fate) return st.outlaws[row.id]!;
  const road = busiestRoad(realm, s.id);
  if (!road || row.away) return null;
  const o: Outlaw = { id: row.id, name: row.name, home: s.id, road, near: s.id, since: day, arrived: day, price: 20 + 10 * Math.floor(Math.max(0, row.renown ?? 0) / 10), robbed: 0, coin: 0, gave: 0 };
  st.outlaws[row.id] = o;
  store.people.update(row.id, { away: JSON.stringify({ journey: `outlaw:${row.id}`, since: day, purpose: "outlaw", returns: false }) });
  c.evt("outlawed", row.id, `outlawed:${row.id}:${day}`, `${row.name} took to the woods by ${s.name} as an outlaw, ${why}`, 4, { why });
  realmNews(realm, day, s.id, "crime", `${row.name} of ${s.name} is an outlaw in the woods, with ${o.price} copper on their head.`, 2, [s.name, row.name], { people: [row.id] });
  count(realm, "outlaws");
  note(realm, day, s.id, `${row.name} outlawed: ${why}`);
  return o;
}

/**
 * G8 outlaws in the woods (N100). Who was put a price on, or banished and still here, or broke out of the cell (C3), may take to the woods:
 * away from home in a camp by the busiest road near (R7), a wanted notice (R9) up in the place. Each week the camp robs a traveller of the
 * place (their purse to the outlaws' hoard); one who robs the rich and gives to the poor (some of it to a poor household) becomes a folk
 * hero. Camps drift to where the traffic is. A patrolled road may take them (before the law for banditry: a hanging leaves a gibbet at the
 * crossroads); the crown may pardon them (a hero sooner) and they come home. Shown: a hidden camp in the woods, and the wanted notice.
 */
export function outlawsWeek(c: WeekCtx): void {
  const { realm, store, s, day } = c;
  const st = justicePart(realm);
  const rng = jusDice(realm, "outlaws", s.id, day);
  // The sentenced of the past week who take to the woods.
  for (let d = day - 7; d < day; d++) {
    for (const e of store.eventsAt(s.id, d, ["sentence"])) {
      if (!e.details.includes(SENTENCE_WORDS.bounty) && !e.details.includes(SENTENCE_WORDS.banished)) continue;
      const row = c.byId.get(e.actor);
      if (!row || rng() >= JUS.outlaw()) continue;
      makeOutlaw(c, row, e.details.includes(SENTENCE_WORDS.bounty) ? "with a price on their head" : "banished");
    }
  }
  for (const o of Object.values(st.outlaws).sort(byIdOrder)) {
    if (o.fate || o.near !== s.id || o.arrived >= day) continue;
    const row = store.people.get(o.id);
    if (!row || row.death !== null) {
      o.fate = "died";
      o.ended = day;
      continue;
    }
    const r = jusDice(realm, "outlaw", o.id, day);
    // Robbing a traveller.
    if (r() < JUS.rob() && c.adults.length > 0) {
      const v = c.adults[Math.floor(r() * c.adults.length)]!;
      const p = c.purseOf(v);
      const took = p ? Math.min(Math.floor(p.coin), 3 + Math.floor(r() * 8)) : 0;
      if (p && took > 0) {
        p.coin -= took;
        o.coin += took;
        o.robbed++;
        let gave = "";
        if (RICH.has(v.cls) && r() < 0.5) {
          const poor = c.adults.filter((x) => x.cls === "serf" || x.cls === "slave" || x.cls === "commoner").sort(byIdOrder);
          const to = poor[Math.floor(r() * Math.max(1, poor.length))];
          const tp = to ? c.purseOf(to) : undefined;
          if (to && tp) {
            const half = Math.floor(took / 2);
            tp.coin += half;
            o.coin -= half;
            o.gave++;
            gave = `, and gave half to ${to.name}`;
          }
        }
        c.evt("outlaw-robbery", o.id, `rob:${o.id}:${day}`, `${o.name}, an outlaw of the woods, robbed ${v.name} on the road by ${s.name}${gave}`, 2, { target: v.id });
        count(realm, "outlaw-robberies");
        if (!o.hero && o.gave >= 5) {
          o.hero = true;
          store.people.update(o.id, { renown: Math.min(100, (row.renown ?? 0) + 15) });
          realmNews(realm, day, s.id, "legend", `They sing of ${o.name}, the outlaw by ${s.name} who robs the rich and gives to the poor.`, 3, [s.name, o.name]);
          count(realm, "folk-heroes");
        }
      }
    }
    // Taken on a patrolled road.
    const rd = st.roads[o.road];
    if (rd?.patrol !== undefined && rd.patrol >= day && r() < 0.15) {
      o.fate = "taken";
      o.ended = day;
      store.people.update(o.id, { away: null });
      const again = store.people.get(o.id)!;
      const sent = sentencePerson(realm, store, again, "banditry", s.id, day, streamFor(realm.seed, "justice100", "outlaw-taken", o.id, day));
      if (sent.kind === "hanging" && rd) rd.gibbet = day + 90;
      count(realm, "outlaws-taken");
      continue;
    }
    // Pardoned.
    if (r() < JUS.pardon() * (o.hero ? 5 : 1)) {
      o.fate = "pardoned";
      o.ended = day;
      store.people.update(o.id, { away: null });
      c.evt("outlaw-pardoned", o.id, `pardon:${o.id}`, `${o.name} was pardoned and came home out of the woods to ${realm.settlements[o.home]?.name ?? s.name}`, 4, {});
      realmNews(realm, day, s.id, "justice", `The outlaw ${o.name} has been pardoned${o.hero ? ", to the joy of the poor" : ""}.`, o.hero ? 3 : 2, [o.name]);
      count(realm, "outlaws-pardoned");
      continue;
    }
    // The camp drifts to where the traffic is (every so often).
    if (r() < 0.1) {
      const best = busiestRoad(realm, s.id);
      if (best && best !== o.road) {
        o.road = best;
        const [a, b] = best.split("~") as [string, string];
        const next = a === s.id ? b : a;
        if (realm.settlements[next] && !realm.settlements[next]!.abandoned) {
          o.near = next;
          o.arrived = day;
        }
      }
    }
  }
}

/** Outlaws whose camp is by a place (the view's camp and notice). */
export const outlawsNear = (st: { outlaws: Record<string, Outlaw> }, site: string): Outlaw[] => Object.values(st.outlaws).filter((o) => !o.fate && o.near === site).sort(byIdOrder);
