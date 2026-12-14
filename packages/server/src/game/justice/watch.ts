import type { GangData } from "../gangs/day.js";
import { gangsAtPlace } from "../gangs/day.js";
import { guildAt } from "../thieves/guilds.js";
import { recordBribe } from "../law/justice.js";
import { realmNews } from "../realm/log.js";
import { policyAt } from "../realm/policy.js";
import { round2 } from "../liveness/common.js";
import type { WeekCtx } from "./ctx.js";
import { byIdOrder, greed, holderToPurse, honesty } from "./ctx.js";
import { count, JUS, jusDice, jusUnit, note } from "./state.js";

/**
 * C5 a watch that can be bought (N100). The place's watch (its guards, N73) has a captain: the longest-serving guard, kept on the place.
 * Where a gang works (N88), a greedy guard of little honesty takes its coin each week (from the thieves' guild's coffer, N47, into the
 * guard's household: N26J's `bribe`, unseen) and looks away: the gang's heat cools. A crooked captain protects the den outright: the gangs'
 * heat falls each week. Now and then a crooked captain is found out (likelier in a crackdown, N58): a bribery case before the law, and an
 * honest guard is made captain in their place. Shown: a watchman at the corner pocketing coin, his back to the den's door.
 */
export function watchWeek(c: WeekCtx): void {
  const { realm, store, s, day, pl } = c;
  pl.pocketed = 0;
  const guards = c.adults.filter((r) => r.job === "guard").sort(byIdOrder);
  // The captain: kept while they serve; else the eldest guard.
  if (pl.captain && !guards.some((g) => g.id === pl.captain!.id)) delete pl.captain;
  if (!pl.captain && guards.length > 0) {
    const cap = [...guards].sort((a, b) => a.born_day - b.born_day || byIdOrder(a, b))[0]!;
    pl.captain = { id: cap.id, name: cap.name, crooked: honesty(cap) < JUS.crookedAt(), since: day };
  }
  const gangs = gangsAtPlace(store, s.id);
  if (gangs.length === 0 || guards.length === 0) return;
  const guild = guildAt(realm, s.id);
  const rng = jusDice(realm, "watch", s.id, day);
  const gang = gangs[0]!;
  let cool = 0;
  for (const g of guards) {
    if (honesty(g) >= JUS.crookedAt() || rng() >= 0.3 + greed(g) * 0.5) continue;
    const got = guild ? holderToPurse(realm, `f:${guild.id}`, c.purseOf(g), JUS.bribe(), `the watch paid to look away from ${gang.data.name}`, day) : 0;
    if (got <= 0) continue;
    pl.pocketed += got;
    cool += 0.02;
    recordBribe(realm, store, { guard: g.id, briber: gang.data.leader, site: s.id, day, amount: got, witnesses: [], what: `look away from ${gang.data.name}` });
    c.evt("watch-bought", g.id, `watch-bought:${g.id}:${Math.floor(day / 28)}`, `${g.name} of the watch of ${s.name} takes ${gang.data.name}'s coin`, 2, { target: gang.data.leader, why: "greed" });
    // One paid man a week is enough to look away (and keeps N22's bribe count modest).
    break;
  }
  if (pl.pocketed > 0) count(realm, "watch-bribes");
  // A crooked captain keeps the den safe.
  if (pl.captain?.crooked) cool += 0.05;
  if (cool > 0) for (const g of gangs) store.records.patch<GangData>(g.id, { data: { heat: round2(Math.max(0, g.data.heat - cool)) } });
  // Found out: the captain is replaced by an honest one.
  const crack = policyAt(realm, s.id, "crackdown", day) === "on" ? 3 : 1;
  if (pl.captain?.crooked && jusUnit(realm, "captain-found", s.id, day) < JUS.foundOut() * crack) {
    const old = pl.captain;
    const honest = guards.filter((g) => g.id !== old.id && honesty(g) >= 0.6).sort((a, b) => honesty(b) - honesty(a) || byIdOrder(a, b))[0];
    store.records.put({ id: `case:captain:${old.id}:${day}`, kind: "case", site: s.id, a: honest?.id ?? null, b: old.id, since: day, status: "open", ended: null, data: { crime: "bribery", accused: old.id, ...(honest ? { accuser: honest.id, witnesses: [honest.id] } : {}), text: `protecting ${gang.data.name}` } });
    if (honest) pl.captain = { id: honest.id, name: honest.name, crooked: false, since: day };
    else delete pl.captain;
    realmNews(realm, day, s.id, "justice", `The captain of the watch of ${s.name}, ${old.name}, was found to be in the pay of ${gang.data.name}${honest ? `; ${honest.name} has the watch now` : ""}.`, 3, [s.name, old.name]);
    count(realm, "captains-found-out");
    note(realm, day, s.id, `crooked captain ${old.name} found out`);
  }
}
