import { cultureAt, cultureById, tongueDistance } from "../culture/model.js";
import { tonguesOf } from "../people/traits.js";
import { byIdOrder, addTongue, neighbours, type LeCtx } from "./ctx.js";
import { clamp, count, LEARN, leUnit, note } from "./state.js";

const LEARNERS: ReadonlySet<string> = new Set(["merchant", "trader", "pedlar", "priest", "clerk", "scholar", "courtier", "envoy", "innkeeper"]);

/**
 * K11 learning tongues (N103). A place that borders a people of another tongue (N53: a different culture, the farther the family the worse)
 * has its traders, priests, clerks and courtiers learn that tongue now and then (on their row); those who have it are the place's
 * interpreters, hired when a foreign merchant comes. A place with a neighbour of another tongue and no one to speak it trades less (its
 * living slips a little each week). Shown: an interpreter beside a foreign merchant in the market.
 */
export function tonguesWeek(c: LeCtx): void {
  const { realm, s, day, pl } = c;
  const mine = cultureAt(realm, s.id);
  const foreign = [...new Map(neighbours(realm, s).map((n) => [cultureAt(realm, n.id), n] as const).filter(([cu]) => !!cu && cu.id !== mine?.id && tongueDistance(mine, cu) > 0).map(([cu, n]) => [cu!.id, n])).entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (foreign.length === 0) {
    pl.tongues = [];
    pl.interpreters = 0;
    delete pl.foreign;
    return;
  }
  const learners = c.adults.filter((r) => LEARNERS.has(r.job)).sort(byIdOrder);
  for (const r of learners.slice(0, 20)) {
    if (leUnit(realm, "tongue", r.id, day) >= LEARN.learnTongue()) continue;
    const have = new Set(tonguesOf(r));
    const want = foreign.find(([id]) => !have.has(id));
    if (!want) continue;
    addTongue(c, r, want[0]);
    const cu = cultureById(realm, want[0]);
    count(realm, "tongues-learned");
    c.evt("tongue-learned", r.id, `tongue:${r.id}:${want[0]}`, `${r.name} of ${s.name} has learned the tongue of the ${cu?.name ?? "neighbours"} from the traders of ${want[1].name}`, 2);
  }
  const speakers = new Map<string, number>();
  for (const r of c.adults) for (const t of tonguesOf(r)) speakers.set(t, (speakers.get(t) ?? 0) + 1);
  pl.tongues = foreign.map(([id]) => id).filter((id) => (speakers.get(id) ?? 0) > 0);
  pl.interpreters = foreign.reduce((n, [id]) => n + (speakers.get(id) ?? 0), 0);
  const unspoken = foreign.filter(([id]) => !speakers.get(id));
  if (unspoken.length > 0) {
    pl.foreign = unspoken[0]![1].id;
    const far = unspoken.reduce((n, [id]) => n + tongueDistance(mine, cultureById(realm, id)), 0);
    s.prosperity = clamp(s.prosperity - LEARN.noTongue() * far, 0, 100);
    if (leUnit(realm, "notongue", s.id, day) < 0.05) note(realm, day, s.id, `no one speaks the tongue of ${unspoken[0]![1].name}; the trade goes slowly`);
  } else delete pl.foreign;
}
