import { peekFaith } from "../faith/model.js";
import { handsFrom } from "../realm/crowd.js";
import { mint, sink } from "../realm/ledger.js";
import { realmNews } from "../realm/log.js";
import { seedFrom } from "../dice.js";
import type { WeekCtx } from "./ctx.js";
import { count, DEV, devotionPart, devUnit, note, saintsWeek, type KnightOrder } from "./state.js";

const ORDER_NAMES = ["Knights of the Shrine", "Brothers of the Sword", "Order of the Pilgrim Road", "Knights of the Holy Well", "Order of the White Hart", "Poor Knights of the Temple"];

/**
 * H11 holy orders of knights (N99). A church grown rich, at its holy seat (N50 `holy`), may found an order of knights: it endows it
 * (sunk from the church's coffer into the order's own coin), and the devout fighting men of the place take its vows (townsfolk rows, by
 * id: `handsFrom`; they become knights). Each week at its castle (the holy seat) the order keeps its numbers up while it can pay, takes
 * gifts from the devout there, pays its knights, rides out against raiders, and guards the pilgrims on the roads in a week when a saint of
 * its faith is kept (shown: knights in its colours on those roads). Grown richer than a crown likes, it is feared; a crown that fears it may
 * put it down and take its coin into the treasury.
 * Only the castle's own week writes an order (its key is `ko:<church>`, and its castle never moves), so the order of places does not matter.
 */
export function ordersWeek(c: WeekCtx): void {
  const { realm, s, day } = c;
  const d = devotionPart(realm);
  const church = c.faith ? realm.factions[c.faith] : undefined;
  const faith = c.faith ? peekFaith(realm)?.faiths[c.faith] : undefined;
  if (!church || !faith || church.kind !== "order") return;
  const key = `ko:${church.id}`;
  let o = d.orders[key];
  // ---- Founding, at the holy seat ----
  if (!o) {
    if (faith.holy !== s.id || church.wealth < DEV.orderCoin() || devUnit(realm, "order-found", church.id, day) >= DEV.orderFound()) return;
    const vowed = handsFrom(c.rows, realm.seed, day, { site: s.id, n: DEV.knights(), jobs: ["knight", "guard", "sellsword", "hunter"], ref: `order:${church.id}`, only: (r) => c.faithOf(r) === c.faith && c.devotionOf(r) >= 0.5 && r.gender === "male" });
    if (vowed.length < 3) return;
    const coin = sink(realm, `f:${church.id}`, DEV.orderGift(), `endowing an order of knights at ${s.name}`, undefined, day);
    const name = `the ${ORDER_NAMES[seedFrom(`order-name:${church.id}`) % ORDER_NAMES.length]}`;
    o = d.orders[key] = { id: key, name, church: church.id, castle: s.id, master: vowed[0]!.id, knights: vowed.map((r) => r.id), founded: day, colour: seedFrom(`order-colour:${church.id}`) % 8, escorts: 0, coin, fought: 0 };
    for (const r of vowed) if (r.job !== "knight") c.store.people.update(r.id, { job: "knight" });
    c.evt("knight-order", vowed[0]!.id, `order:${church.id}`, `${vowed[0]!.name} and ${vowed.length - 1} others took the vows of ${name}, founded by ${church.name} at ${s.name}`, 4, { witnesses: vowed.slice(1).map((r) => r.id) });
    realmNews(realm, day, s.id, "faith", `${church.name} founds ${name}, knights sworn to guard its pilgrims and fight for the faith, at ${s.name}.`, 4, [s.name, church.name]);
    count(realm, "orders-founded");
    note(realm, day, s.id, `${name} founded`);
    return;
  }
  if (o.castle !== s.id || o.suppressed) return;
  // ---- The dead and the gone struck off; a new master if need be ----
  o.knights = o.knights.filter((id) => c.byId.has(id));
  if (!o.knights.includes(o.master) && o.knights[0]) o.master = o.knights[0];
  // ---- Recruits, while it can pay ----
  if (o.knights.length < DEV.knights() && o.coin >= 10) {
    const have = new Set(o.knights);
    const more = handsFrom(c.rows, realm.seed, day, { site: s.id, n: Math.min(2, DEV.knights() - o.knights.length), jobs: ["knight", "guard", "sellsword"], exclude: have, ref: `order-join:${church.id}`, only: (r) => c.faithOf(r) === c.faith && c.devotionOf(r) >= 0.5 && r.gender === "male" });
    for (const r of more) {
      o.knights.push(r.id);
      if (r.job !== "knight") c.store.people.update(r.id, { job: "knight" });
    }
    if (!o.master && o.knights[0]) o.master = o.knights[0];
  }
  // ---- Gifts of the devout (townsfolk coin, outside the books) ----
  for (const r of c.adults) {
    const p = c.purseOf(r);
    if (!p || p.coin < 8 || c.faithOf(r) !== c.faith || c.devotionOf(r) < 0.75 || devUnit(realm, "order-gift", r.id, day) >= 0.15) continue;
    p.coin -= 1;
    o.coin += 1;
  }
  // ---- Pay: a copper a knight a week into their household's purse ----
  for (const id of o.knights) {
    const r = c.byId.get(id);
    const p = r ? c.purseOf(r) : undefined;
    if (!p || o.coin < 1) continue;
    o.coin -= 1;
    p.coin += 1;
  }
  // ---- The pilgrim roads: a saint of the faith kept this week ----
  const kept = Object.values(d.saints).filter((x) => x.faith === church.id && saintsWeek(x, day)).length;
  if (kept > 0 && o.knights.length > 0) {
    o.escorts += kept;
    count(realm, "order-escorts", kept);
  }
  // ---- Riding out against raiders ----
  if (c.sd.raided && o.knights.length > 0) {
    o.fought++;
    count(realm, "order-fought");
    if (o.fought === 1 || o.fought % 10 === 0) realmNews(realm, day, s.id, "war", `The knights of ${o.name} rode out against the raiders at ${s.name}.`, 2, [s.name]);
  }
  // ---- Feared by a crown; put down ----
  const total = o.coin;
  if (total >= DEV.fearAt() && !o.feared) {
    o.feared = day;
    realmNews(realm, day, s.id, "faith", `${o.name} has grown richer than a crown likes: at court they whisper of its gold and its swords.`, 3, [s.name, church.name], { why: "an order grown rich" });
    count(realm, "orders-feared");
  }
  const k = s.kingdom ? realm.kingdoms[s.kingdom] : undefined;
  if (o.feared && k && devUnit(realm, "order-suppress", o.id, day) < DEV.suppress()) {
    o.suppressed = day;
    const seized = mint(realm, `s:${k.capital}`, o.coin, `the goods of ${o.name}, seized by the crown`, undefined, day);
    o.coin = 0;
    c.evt("knight-order", o.master, `order-down:${o.id}`, `The crown put down ${o.name} and seized ${seized} copper of its goods; its knights were sent home`, 5);
    realmNews(realm, day, s.id, "faith", `The crown has put down ${o.name} and seized its wealth.`, 5, [s.name, church.name], { why: "a crown that feared it" });
    count(realm, "orders-suppressed");
    note(realm, day, s.id, `${o.name} put down`);
  }
}

/** The orders whose knights ride on a place's roads this week: its castle, and the shrines of its faith on a saint's week. */
export function ordersOnRoads(d: { orders: Record<string, KnightOrder>; saints: Record<string, { shrine: string; faith: string; feast: number }> } | undefined, site: string, day: number): KnightOrder[] {
  if (!d) return [];
  return Object.values(d.orders).filter((o) => !o.suppressed && o.knights.length > 0 && (o.castle === site || Object.values(d.saints).some((x) => x.shrine === site && x.faith === o.church && saintsWeek(x, day))));
}
