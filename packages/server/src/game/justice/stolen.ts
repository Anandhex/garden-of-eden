import type { PersonRow } from "../../store/peopleStore.js";
import { denOf } from "../thieves/guilds.js";
import { itemName, moveItem, recognise } from "../items/notable.js";
import { realmNews } from "../realm/log.js";
import type { Settlement } from "../realm/types.js";
import type { WeekCtx } from "./ctx.js";
import { byIdOrder, kinRows } from "./ctx.js";
import { count, JUS, jusDice, justicePart, note } from "./state.js";

const MARKET_KINDS = new Set(["town", "city", "capital"]);

/**
 * C4 stolen goods that travel (N100). Where a thieves' den (N47) works, now and then one of its members lifts a named item (N43) from a
 * townsperson of the place: it goes to the fence and turns up on a stall in another town down the road (a market town, the farther from
 * home the better), its history marked stolen then sold. Each week on that stall someone of the place may know it (N43 `recognise`: they
 * held it, or are kin of who did), and a trader from the owner's own place, at market there, may see it: either way it goes back to its
 * owner and the stallholder is before the law for handling stolen goods. Unseen after some weeks, it is sold to someone of that town.
 * Shown: the heirloom laid out on a stall far from home.
 */
export function stolenWeek(c: WeekCtx): void {
  liftOne(c);
  stallsHere(c);
}

/** A den member lifts a named item from someone of the place, and the fence sends it down the road. */
function liftOne(c: WeekCtx): void {
  const { realm, store, s, day } = c;
  const den = denOf(store, s.id);
  if (!den || den.ended !== null) return;
  const rng = jusDice(realm, "lift", s.id, day);
  if (rng() >= JUS.steal()) return;
  const thieves = c.adults.filter((r) => r.faction === den.data.guild).sort(byIdOrder);
  if (thieves.length === 0) return;
  const owners = new Set(c.adults.filter((r) => r.faction !== den.data.guild).map((r) => r.id));
  const items = store.notables.list((n) => !!n.holder && owners.has(n.holder) && !n.lost).sort((a, b) => (a.id < b.id ? -1 : 1));
  if (items.length === 0) return;
  const item = items[Math.floor(rng() * items.length)]!;
  const owner = c.byId.get(item.holder!)!;
  const thief = thieves[Math.floor(rng() * thieves.length)]!;
  const to = farMarket(c, rng);
  if (!to) return;
  const name = itemName(item);
  moveItem(store, item.id, thief.id, "stolen", day, { name: thief.name, site: s.id, from: owner.name });
  moveItem(store, item.id, `site:${to.id}`, "sold", day, { site: to.id, how: "on a stall" });
  justicePart(realm).stalls[item.id] = { item: item.id, name, from: s.id, owner: owner.id, ownerName: owner.name, at: to.id, since: day };
  c.evt("theft", thief.id, `lift:${item.id}:${day}`, `${name} was stolen from ${owner.name} of ${s.name}`, 3, { target: owner.id, why: "for the fence" });
  count(realm, "goods-stolen");
  note(realm, day, s.id, `${name} stolen from ${owner.name}, fenced to ${to.name}`);
}

/** A market town down the road, two roads off if there is one. */
function farMarket(c: WeekCtx, rng: () => number): Settlement | null {
  const { realm, s } = c;
  const one = new Set(s.roads);
  const two = new Set<string>();
  for (const a of s.roads) for (const b of realm.settlements[a]?.roads ?? []) if (b !== s.id && !one.has(b)) two.add(b);
  const ok = (id: string) => {
    const x = realm.settlements[id];
    return !!x && !x.abandoned && !x.fallen && !x.way && MARKET_KINDS.has(x.kind) ? x : null;
  };
  const far = [...two].sort().map(ok).filter((x): x is Settlement => !!x);
  const near = [...one].sort().map(ok).filter((x): x is Settlement => !!x);
  const pool = far.length > 0 ? far : near;
  return pool.length > 0 ? pool[Math.floor(rng() * pool.length)]! : null;
}

/** The stalls of this place: known again and given back, or sold on. */
function stallsHere(c: WeekCtx): void {
  const { realm, store, s, day } = c;
  const st = justicePart(realm);
  for (const stall of Object.values(st.stalls).sort((a, b) => (a.item < b.item ? -1 : 1))) {
    if (stall.at !== s.id || stall.seen !== undefined || stall.sold !== undefined || stall.since >= day) continue;
    const rng = jusDice(realm, "stall", stall.item, day);
    // Someone here who knows it, or a trader from the owner's place at market.
    let knower: PersonRow | undefined;
    for (const r of c.adults.slice(0, 400)) {
      if (recognise({ realm, store }, stall.item, r.id, day).stolenFrom) {
        knower = r;
        break;
      }
    }
    const owner = store.people.get(stall.owner);
    const fromNear = s.roads.includes(stall.from) || (realm.settlements[stall.from]?.roads ?? []).some((x) => s.roads.includes(x));
    if (!knower && owner && owner.death === null && fromNear && rng() < JUS.spot()) knower = kinRows(store, owner).find((k) => k.site === stall.from) ?? owner;
    if (knower) {
      stall.seen = day;
      if (owner && owner.death === null) moveItem(store, stall.item, owner.id, "found", day, { name: owner.name, site: s.id, how: "known again on a stall" });
      c.evt("stolen-seen", knower.id, `seen:${stall.item}`, `${knower.name} knew ${stall.name}, stolen from ${stall.ownerName}, on a stall in ${s.name}`, 3, { ...(owner ? { target: owner.id } : {}) });
      // The stallholder (the den's fence here, else whoever keeps the stall) answers for it.
      const den = denOf(store, s.id);
      const fence = den && den.ended === null ? c.adults.find((r) => r.faction === den.data.guild) : undefined;
      if (fence) store.records.put({ id: `case:stolen:${stall.item}:${day}`, kind: "case", site: s.id, a: knower.id, b: fence.id, since: day, status: "open", ended: null, data: { crime: "theft", accused: fence.id, accuser: knower.id, witnesses: [knower.id], text: "handling stolen goods" } });
      realmNews(realm, day, s.id, "crime", `${stall.name}, stolen from ${stall.ownerName} of ${realm.settlements[stall.from]?.name ?? "a far place"}, was found on a stall in ${s.name}.`, 2, [s.name]);
      count(realm, "stolen-seen");
      continue;
    }
    if (day - stall.since >= JUS.stallWeeks() * 7 && c.adults.length > 0) {
      const buyer = c.adults[Math.floor(rng() * c.adults.length)]!;
      moveItem(store, stall.item, buyer.id, "sold", day, { name: buyer.name, site: s.id });
      stall.sold = day;
      count(realm, "stolen-sold");
    }
  }
}
