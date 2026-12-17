import { config } from "../../config.js";
import { plotsOf } from "../farm/fields.js";
import { animalsAt } from "../husbandry/animals.js";
import { peekHusbandry } from "../husbandry/state.js";
import { peekLearning } from "../learning/state.js";
import { sink } from "../realm/ledger.js";
import type { Realm } from "../realm/types.js";
import { priceOf, stockOf, takeStock, tradeOn } from "../trade/model.js";
import { muckSoil } from "../wild/deposits.js";
import { count, NE, note, peekNeeds, r1 } from "./state.js";
import { wetDays, woodiness, type NeedsCtx } from "./week.js";

/**
 * N105 third cut: the watch's arms, a place's books, and its beasts' muck.
 *
 * - **Arms**: the watch's blades and mail wear with drill and rust, more in wet weeks. Under 40, the town buys new blades from the market
 *   (N94 weapons). A watch with rusty arms catches fewer black-market runners (N100 C11).
 * - **Books** (N103 K2): damp spoils some of a place's books in wet weeks, twice as many under leaking roofs. The copyists' work is to
 *   keep up.
 * - **Muck**: horses, oxen and cattle give dung. It is carted onto the fields, giving soil back (N79), or dried for fuel where the woods
 *   are thin.
 */

/** The watch's arms, 0..1 for use (1 where nothing is counted yet). */
export function armsOf(realm: Realm, site: string): number {
  if (!config.society.supply) return 1;
  const a = peekNeeds(realm)?.places[site]?.arms;
  return a === undefined ? 1 : a / 100;
}

/** A catch made by the watch, scaled by its arms: full at sound arms, half with rusty ones. */
export const watchArmed = (realm: Realm, site: string): number => 0.5 + 0.5 * Math.min(1, armsOf(realm, site) / 0.6);

export function armsWeek(c: NeedsCtx): void {
  const { realm, s, day, pl } = c;
  const watch = c.adults.filter((r) => r.job === "guard" || r.job === "watchman" || r.job === "soldier").length;
  if (watch === 0 && pl.arms === undefined) return;
  const a = pl.arms ?? 70;
  const wet = wetDays(realm, s, day);
  let now = Math.max(0, a - NE.armsWear() * (watch > 0 ? 1 : 0.4) - wet * 0.15);
  if (now < 40 && tradeOn()) {
    const blades = Math.max(1, Math.ceil(watch / 3));
    const price = priceOf(realm, s.id, "weapons");
    if (stockOf(realm, s.id, "weapons") >= blades && s.treasury >= price * blades * 2 && sink(realm, `s:${s.id}`, Math.ceil(price * blades), "new blades for the watch", undefined, day) > 0) {
      takeStock(realm, s.id, "weapons", blades);
      now = 90;
      count(realm, "arms-bought");
      note(realm, day, s.id, `new blades for the watch (${blades})`);
    }
  }
  pl.arms = r1(now);
}

export function booksWeek(c: NeedsCtx, leaking: Set<number>): void {
  const { realm, s, day } = c;
  const le = peekLearning(realm)?.places[s.id];
  if (!le || le.books <= 0) return;
  const wet = wetDays(realm, s, day);
  if (wet === 0) return;
  const leaky = c.households.length > 0 ? leaking.size / c.households.length : 0;
  const lost = le.books * NE.damp() * wet * (1 + leaky);
  // Whole books only: the damp's share builds until a book is gone.
  const before = Math.floor(le.books);
  le.books = Math.max(0, Math.round((le.books - lost) * 1000) / 1000);
  if (Math.floor(le.books) < before) count(realm, "books-spoiled", before - Math.floor(le.books));
}

export function muckWeek(c: NeedsCtx): void {
  const { realm, s, day, pl } = c;
  const beasts = config.society.husbandry ? animalsAt(realm, s.id).filter((a) => (a.kind === "horse" || a.kind === "ox") && a.died === undefined).length : 0;
  const cattle = Math.max(0, peekHusbandry(realm)?.places[s.id]?.cattle ?? 0);
  const muck = (beasts + cattle / 3) * NE.dung();
  if (muck <= 0) return;
  if (woodiness(realm, s.id) < 0.4) {
    // Thin woods: the dung is dried into cakes and burned (a load of wood for each 0.01 of muck).
    pl.wood = r1(pl.wood + muck * 100);
    count(realm, "dung-burned");
    return;
  }
  const plots = plotsOf(realm, s, day);
  if (plots.length === 0) return;
  for (const p of plots) muckSoil(realm, s, p.id, muck / plots.length);
  count(realm, "dung-spread");
}
