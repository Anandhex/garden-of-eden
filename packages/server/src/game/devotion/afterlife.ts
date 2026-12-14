import { config } from "../../config.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { parseDeath } from "../people/death.js";
import { beliefOf } from "../faith/model.js";
import { crownOf as faithCrown, RICH } from "../faith/crown.js";
import { mint } from "../realm/ledger.js";
import { realmNews } from "../realm/log.js";
import { addGrievance } from "../chatter/grievance.js";
import { temperOf } from "../chatter/person.js";
import { addStock, takeStock } from "../trade/model.js";
import { GOOD_DEFS } from "../trade/goods.js";
import { peekMind } from "../mind/state.js";
import type { WeekCtx } from "./ctx.js";
import { firstName } from "./ctx.js";
import { count, creedOf, DEV, devotionPart, devUnit, fastOn, note, strictFaith } from "./state.js";

/**
 * H6 fear of the afterlife (N99). What a faith teaches of what comes after changes choices:
 * - the devout dying a natural death have a priest at the bed (shown) and leave a deathbed gift to the church from the household's purse
 *   (a strict faith's more), which a religious house turns into land;
 * - on the holy day the devout of a strict faith who have wronged someone line up to confess;
 * - a church that teaches prosperity or holy order, or one grown rich, sells pardons to those with something to be pardoned for (townsfolk
 *   coin minted into its coffer); too many in a week and it is resented, which feeds the church's scandal (N76 step 5);
 * - and on the choice menu the devout of a strict faith steal and strike less (`devotionPulls`, state.ts).
 */
export function afterlifeWeek(c: WeekCtx): void {
  const { realm, store, s, day } = c;
  c.pl.deathbeds = [];
  c.pl.confessed = 0;
  c.pl.pardons = 0;
  const d = devotionPart(realm);
  // ---- Deathbeds and gifts ----
  for (const r of store.people.diedAt(s.id, day - 7)) {
    const rec = parseDeath(r.death);
    if (!rec || rec.day >= day || (rec.cause !== "old-age" && rec.cause !== "illness")) continue;
    const b = beliefOf(r);
    if (!b || b.devotion < 0.6 || !realm.factions[b.faith]) continue;
    if (r.home !== null && c.pl.deathbeds.length < 3) c.pl.deathbeds.push(r.home);
    const p = c.purseOf(r);
    if (!p || p.coin < 6) continue;
    const share = DEV.deathbed() * (strictFaith(realm, b.faith) ? 1.5 : 1) * b.devotion;
    const gift = Math.min(p.coin, Math.round(p.coin * share));
    if (gift <= 0) continue;
    p.coin -= gift;
    const got = mint(realm, `f:${b.faith}`, gift, `a deathbed gift from ${r.name} of ${s.name}`, undefined, day);
    const h = d.houses[s.id];
    if (h && h.faith === b.faith) {
      if (got >= 20) h.land++;
      else h.coin += got;
    }
    c.evt("deathbed-gift", r.id, `deathbed:${r.id}`, `${r.name} left ${got} copper to ${realm.factions[b.faith]?.name ?? "the church"} on the deathbed, for the good of the soul`, 2);
    count(realm, "deathbed-gifts");
  }

  // ---- Confession and pardons ----
  const church = c.faith ? realm.factions[c.faith] : undefined;
  const sells = !!church && (creedOf(realm, c.faith).some((t) => t === "prosperity" || t === "obedience") || church.wealth >= RICH());
  for (const r of c.adults) {
    const f = c.faithOf(r);
    if (!f) continue;
    const dev = c.devotionOf(r);
    const guilty = store.social.openAgainst(r.id).some((g) => g.since < day && g.weight >= 0.2);
    if (!guilty) continue;
    if (strictFaith(realm, f) && dev >= 0.5) c.pl.confessed++;
    if (sells && f === c.faith && dev >= 0.4 && c.pl.pardons < 8) {
      const p = c.purseOf(r);
      if (!p || p.coin < DEV.pardon() * 3 || devUnit(realm, "pardon", r.id, day) >= 0.25 + 0.3 * dev) continue;
      p.coin -= DEV.pardon();
      mint(realm, `f:${church!.id}`, DEV.pardon(), `pardons sold in ${s.name}`, undefined, day);
      c.pl.pardons++;
      count(realm, "pardons");
      if (c.pl.pardons === 1) c.evt("indulgence", r.id, `pardon:${r.id}:${day}`, `${r.name} bought a pardon from ${church!.name} for ${DEV.pardon()} copper`, 1);
    }
  }
  if (c.pl.confessed > 0) count(realm, "confessions", c.pl.confessed);
  if (church && c.pl.pardons >= DEV.resentAt()) {
    const cs = faithCrown(realm);
    cs.scandal[church.id] = (cs.scandal[church.id] ?? 0) + 0.25;
    count(realm, "pardons-resented");
    if (devUnit(realm, "pardon-news", s.id, Math.floor(day / 91)) < 0.25) realmNews(realm, day, s.id, "faith", `In ${s.name} they grumble that ${church.name} sells heaven by the copper.`, 2, [s.name, church.name], { why: "pardons sold" });
  }
}

/**
 * H7 fasts and the sacred calendar (N99). In a fasting week of the place's faith (`fastOn`: the last three weeks of winter, and for an
 * ascetic or pure faith the first of autumn) those who keep it eat no meat and drink less ale: what was not eaten goes back to the market
 * (N94 stock, so meat and ale fall in price) and salt fish is bought instead (salt taken). A known drinker or a greedy undevout soul caught
 * eating meat is a scandal for the devout: an event, a grievance from the most devout neighbour.
 */
export function fastsWeek(c: WeekCtx): void {
  const { realm, store, s, day } = c;
  delete c.pl.fastBroken;
  c.pl.fast = fastOn(realm, c.faith, day);
  if (!c.pl.fast) return;
  const keepers = c.rows.filter((r) => fastOn(realm, c.faithOf(r), day));
  const share = keepers.length / Math.max(1, c.rows.length);
  const week = (g: "meat" | "ale") => GOOD_DEFS[g].need * 7 * c.rows.length;
  if (config.society.trade) {
    addStock(realm, s.id, "meat", Math.round(week("meat") * DEV.meatCut() * share * 100) / 100);
    addStock(realm, s.id, "ale", Math.round(week("ale") * 0.5 * share * 100) / 100);
    takeStock(realm, s.id, "salt", Math.round(week("meat") * DEV.fish() * share * 100) / 100);
  }
  count(realm, "fast-weeks");
  const drink = peekMind(realm)?.people ?? {};
  const sinners = keepers
    .filter((r) => r.job !== "child" && c.devotionOf(r) < 0.4 && (temperOf(r).greed > 0.65 || (drink[r.id]?.habits?.drink ?? 0) >= 0.4))
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  const who = sinners.find((r) => devUnit(realm, "fast-broken", r.id, day) < DEV.broken());
  if (!who) return;
  const devout = c.adults.filter((r: PersonRow) => r.id !== who.id && c.devotionOf(r) >= 0.75 && r.home !== null && who.home !== null && Math.abs(r.home - who.home) <= 3)[0];
  c.pl.fastBroken = firstName(who.name);
  c.evt("fast-broken", who.id, `fast:${who.id}:${day}`, `${who.name} was caught eating meat in the fast${devout ? `, and ${devout.name} spread it about` : ""}`, 2, devout ? { witnesses: [devout.id] } : {});
  if (devout) addGrievance(store, { who: devout.id, against: who.id, cause: "fast-broken", weight: 0.15, day });
  count(realm, "fasts-broken");
  note(realm, day, s.id, `${who.name} broke the fast`);
}
