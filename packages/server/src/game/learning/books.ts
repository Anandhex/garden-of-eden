import { peekDevotion } from "../devotion/state.js";
import { peekDisasters } from "../disaster/model.js";
import { peekLegends } from "../legends/model.js";
import { forbiddenHere } from "../magic/model.js";
import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { byIdOrder, type LeCtx } from "./ctx.js";
import { reads } from "./schools.js";
import { count, LEARN, leUnit, note, peekLearning } from "./state.js";

/** The history a place's library holds: the legends of the place it has copied (titles, newest first). */
export function historiesAt(realm: Realm, site: string): string[] {
  return (peekLegends(realm)?.legends ?? [])
    .filter((l) => l.facts.place === site && l.faded === undefined)
    .sort((a, b) => b.day - a.day || (a.id < b.id ? -1 : 1))
    .slice(0, 3)
    .map((l) => l.title);
}

/** Does this place keep a library (K2): books enough, chained to the desks? */
export const libraryAt = (realm: Realm, site: string): boolean => (peekLearning(realm)?.places[site]?.books ?? 0) >= 6;

/**
 * K2 books and libraries (N103). Books are copied in the religious houses (N99 H2 keeps the count it adds; here its copyists sit at their
 * desks and finish more) and sold to well-off households that read (purse to purse: the house's coin), held in a library once there are
 * enough, and carry the place's history (its legends, N68) and now and then spells (a forbidden book, N51, burned where that school is).
 * Books burn when a place is sacked or a fire takes its buildings. Shown: a library with chained books, and monks copying at desks.
 */
export function booksWeek(c: LeCtx): void {
  const { realm, s, day, pl } = c;
  const house = peekDevotion(realm)?.houses[s.id];
  // ---- The copyists: the house's members who read, at their desks ----
  const copyists = house ? house.members.map((id) => c.byId.get(id)).filter((r): r is NonNullable<typeof r> => !!r && reads(r)).sort(byIdOrder) : [];
  pl.copyists = Math.min(6, copyists.length);
  // The library holds at least what the house has kept (H2), and what its own copyists finish.
  if (house) pl.books = Math.max(pl.books, house.books);
  if (copyists.length > 0 && leUnit(realm, "copy", s.id, day) < LEARN.copy() * Math.min(3, copyists.length / 2)) {
    pl.books++;
    const forbidden = leUnit(realm, "forbidden", s.id, day) < LEARN.forbidden();
    if (forbidden) pl.forbidden++;
    count(realm, "books-copied");
    const hist = historiesAt(realm, s.id)[0];
    c.evt("book-copied", copyists[0]!.id, `book:${s.id}:${day}`, forbidden ? `${copyists[0]!.name} finished copying a strange old book at ${house!.name}; it is kept locked away` : `${copyists[0]!.name} finished copying a book at ${house!.name}${hist ? `: the history of ${hist}` : ""}`, 1);
    if (pl.books === 6) {
      realmNews(realm, day, s.id, "life", `${house!.name} at ${s.name} has books enough for a library now, chained to the desks.`, 2, [s.name]);
      note(realm, day, s.id, "a library");
    }
  }
  // ---- A book sold to a reading household with coin (purse to the house's coin) ----
  if (house && pl.books > 2 && leUnit(realm, "sell", s.id, day) < LEARN.sell()) {
    const buyer = c.households
      .filter((h) => reads(h.head) && (c.purseOf(h.key)?.coin ?? 0) >= LEARN.bookPrice() * 3)
      .sort((a, b) => leUnit(realm, "buyer", a.key, day) - leUnit(realm, "buyer", b.key, day))[0];
    if (buyer) {
      c.purseOf(buyer.key)!.coin -= LEARN.bookPrice();
      house.coin += LEARN.bookPrice();
      pl.books--;
      count(realm, "books-sold");
      c.evt("book-bought", buyer.head.id, `bookbuy:${buyer.key}:${day}`, `${buyer.head.name} bought a copied book from ${house.name} for ${LEARN.bookPrice()} copper`, 2);
    }
  }
  // ---- Forbidden books burned where their school is banned ----
  if (pl.forbidden > 0 && (forbiddenHere(realm, s.id, "fire", day) || forbiddenHere(realm, s.id, "divination", day))) {
    pl.books = Math.max(0, pl.books - pl.forbidden);
    note(realm, day, s.id, `${pl.forbidden} forbidden books burned`);
    count(realm, "forbidden-burned", pl.forbidden);
    pl.forbidden = 0;
  }
  // ---- Books burn in a sack or a fire ----
  const raided = s.lastRaided !== undefined && s.lastRaided < day && s.lastRaided >= day - 7;
  const fire = (peekDisasters(realm)?.list ?? []).some((d) => d.kind === "fire" && d.site === s.id && d.day < day && d.day >= day - 7 && (d.burned?.length ?? 0) >= 2);
  if ((raided || fire) && pl.books > 0) {
    const lost = Math.max(1, Math.round(pl.books * LEARN.burn()));
    pl.books -= lost;
    pl.forbidden = Math.min(pl.forbidden, pl.books);
    pl.burned = day;
    const who = copyists[0] ?? c.adults.slice().sort(byIdOrder)[0];
    if (who) c.evt("books-burned", who.id, `burnbooks:${s.id}:${day}`, `${lost} books burned at ${s.name} when ${raided ? "raiders sacked it" : "the fire took the buildings"}`, 3, { why: raided ? "a raid" : "a fire" });
    realmNews(realm, day, s.id, "disaster", `${lost} books were lost at ${s.name} when ${raided ? "raiders sacked it" : "fire took it"}; the copying of years gone.`, 2, [s.name]);
    count(realm, "books-burned", lost);
  }
}
