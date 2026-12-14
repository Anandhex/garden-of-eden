import type { PersonRow } from "../../store/peopleStore.js";
import { peekFaith } from "../faith/model.js";
import { mint, sink } from "../realm/ledger.js";
import { realmNews } from "../realm/log.js";
import { mourningOf } from "../lifecourse/state.js";
import { addStock } from "../trade/model.js";
import { ageOf } from "../liveness/common.js";
import type { WeekCtx } from "./ctx.js";
import { count, DEV, devotionPart, devUnit, note, saintsAt, type House } from "./state.js";

/**
 * H2 monasteries and convents (N99). A place with a temple whose church has the coin may found a religious house outside it (the church
 * pays for the building: sunk). It takes in younger children of big families, orphans whose parents are both dead (F1), widows in their
 * mourning, and the very devout; it brews and works its land (sold out of the books: minted into its church, its own share kept as the
 * house's coin) and puts ale on the market (N94), keeps books (K2), teaches the place's children and tends the sick. In a hungry week it
 * gives alms to the poorest (sunk from the church into their purses). Rich in a hungry place it is envied; a raid may plunder it.
 */
export function housesWeek(c: WeekCtx): void {
  const { realm, store, s, day } = c;
  const d = devotionPart(realm);
  let h = d.houses[s.id];
  const church = c.faith ? realm.factions[c.faith] : undefined;
  // ---- Founding ----
  if (!h) {
    if (!church || !c.faith || (s.buildings.temple ?? 0) <= 0 || c.rows.length < DEV.minPeople() || church.wealth < DEV.foundCoin()) return;
    if (devUnit(realm, "found-house", s.id, day) >= DEV.found()) return;
    const kind = devUnit(realm, "house-kind", s.id) < 0.6 ? "monastery" : "convent";
    const saint = saintsAt(realm, s.id)[0];
    const deity = peekFaith(realm)?.faiths[c.faith]?.deity ?? "the gods";
    const word = kind === "monastery" ? "Abbey" : "Priory";
    const name = `${saint ? `${saint.name}'s ${word}` : `the ${word} of ${deity}`} by ${s.name}`;
    sink(realm, `f:${church.id}`, Math.round(DEV.foundCoin() / 2), `building ${name}`, undefined, day);
    h = d.houses[s.id] = { site: s.id, name, faith: c.faith, kind, founded: day, members: [], took: [], coin: 0, land: 2, books: 0, pupils: 0, sick: 0 };
    const founder = c.adults.find((r) => r.job === "priest") ?? c.adults.filter((r) => c.devotionOf(r) >= 0.8)[0];
    if (founder) {
      h.members.push(founder.id);
      c.evt("house-founded", founder.id, `house:${s.id}`, `${founder.name} founded ${name}, with ${church.name}'s coin`, 4);
    }
    realmNews(realm, day, s.id, "faith", `${church.name} founds ${name}.`, 3, [s.name, church.name]);
    count(realm, "houses-founded");
    note(realm, day, s.id, `${name} founded`);
  }
  if (h.faith !== c.faith && !realm.factions[h.faith]) return;
  // The dead and the gone are struck off.
  h.members = h.members.filter((id) => c.byId.has(id) || (store.people.get(id)?.site === s.id && store.people.get(id)?.death === null));

  // ---- Taking in ----
  const taken = new Set(Object.values(d.houses).flatMap((x) => x.members));
  let n = 0;
  const want = (r: PersonRow): House["took"][number]["why"] | null => {
    if (taken.has(r.id) || r.spouse || r.figure || r.cls === "noble" || r.cls === "royal" || r.cls === "slave") return null;
    const age = ageOf(r, day);
    if (age < 14) {
      const m = r.mother ? store.people.get(r.mother) : null;
      const f = r.father ? store.people.get(r.father) : null;
      if ((!m || m.death !== null) && (!f || f.death !== null) && (m || f)) return "orphan";
      return null;
    }
    if (age <= 17) {
      const parent = r.father ?? r.mother;
      if (!parent) return null;
      const older = store.people.childrenOf(parent).filter((x) => x.born_day < r.born_day && x.gender === r.gender).length;
      return older >= 2 ? "younger child" : null;
    }
    if (r.gender === "female" && (mourningOf(realm, r.id, day)?.widowUntil ?? 0) > day) return "widow";
    return c.devotionOf(r) >= 0.92 && age < 40 ? "vocation" : null;
  };
  for (const r of c.rows) {
    if (n >= DEV.takeIn() || h.members.length >= DEV.maxMembers()) break;
    if ((h.kind === "convent") !== (r.gender === "female") && ageOf(r, day) >= 14) continue;
    const why = want(r);
    if (!why) continue;
    const u = devUnit(realm, "vows", r.id, day);
    if (u >= (why === "orphan" ? 0.5 : why === "widow" ? 0.2 : 0.1)) continue;
    h.members.push(r.id);
    h.took.push({ id: r.id, why, day });
    if (h.took.length > 12) h.took.splice(0, h.took.length - 12);
    taken.add(r.id);
    n++;
    const words: Record<string, string> = { orphan: "was taken in by", "younger child": "was given to", widow: "took the veil at", vocation: "took vows at" };
    c.evt("took-vows", r.id, `vows:${r.id}`, `${r.name} ${words[why]} ${h.name}${why === "younger child" ? ", a younger child with nothing to inherit" : why === "orphan" ? ", with no one else to take them" : ""}`, 2);
    count(realm, `took-${why.replace(" ", "-")}`);
  }

  // ---- Its work: brewing and the land, books, teaching, the sick ----
  const hands = h.members.length;
  if (hands > 0 && realm.factions[h.faith]) {
    const made = mint(realm, `f:${h.faith}`, Math.round(hands * DEV.brew() + h.land * 0.3), `the ale and fields of ${h.name}`, undefined, day);
    h.coin += made;
    addStock(realm, s.id, "ale", DEV.ale() * Math.min(3, Math.ceil(hands / 4)));
  }
  if (hands >= 4 && day % 28 < 7) h.books++;
  h.pupils = Math.min(hands * 2, c.rows.filter((r) => ageOf(r, day) >= 7 && ageOf(r, day) < 13).length >> 2);
  h.sick = Math.round(c.sd.plague * c.rows.length * 0.2);

  // ---- Alms in a hungry week: to the poorest households ----
  if (c.sd.famine > 0.3 && h.coin > 10 && realm.factions[h.faith]) {
    const poor = c.adults.filter((r) => (c.purseOf(r)?.coin ?? 99) < 5).slice(0, 4);
    for (const r of poor) {
      const given = sink(realm, `f:${h.faith}`, Math.min(3, h.coin), `alms from ${h.name}`, undefined, day);
      h.coin -= given;
      const p = c.purseOf(r);
      if (p) p.coin += given;
    }
    if (poor.length) count(realm, "house-alms");
  }
  // ---- Envied: rich while the place goes hungry ----
  if (h.coin > 200 && c.sd.famine > 0.3 && (h.envied ?? 0) < day - 90) {
    h.envied = day;
    realmNews(realm, day, s.id, "faith", `In hungry ${s.name} they mutter at ${h.name}'s full barns.`, 2, [s.name]);
    count(realm, "house-envied");
  }
  // ---- Plundered in a raid ----
  if (c.sd.raided && (h.plundered ?? 0) < day - 60 && devUnit(realm, "plunder", s.id, day) < DEV.plunder()) {
    const took = sink(realm, `f:${h.faith}`, Math.round(h.coin / 2), `${h.name} plundered by raiders`, undefined, day);
    h.coin -= took;
    h.books = Math.max(0, h.books - 2);
    h.plundered = day;
    c.evt("house-plundered", h.members[0] ?? c.adults[0]?.id ?? s.id, `plunder:${s.id}:${day}`, `Raiders plundered ${h.name}, carried off ${took} copper and burned books`, 4);
    realmNews(realm, day, s.id, "faith", `Raiders plundered ${h.name}.`, 4, [s.name]);
    count(realm, "house-plundered");
  }
}

/** Is this person one of a religious house (for the view: robed)? */
export function houseOf(d: { houses: Record<string, House> } | undefined, id: string): House | undefined {
  if (!d) return undefined;
  for (const h of Object.values(d.houses)) if (h.members.includes(id)) return h;
  return undefined;
}
