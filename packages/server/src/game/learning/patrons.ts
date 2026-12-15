import { config } from "../../config.js";
import { addRenown } from "../realm/figures.js";
import { sink } from "../realm/ledger.js";
import { realmNews } from "../realm/log.js";
import { addRowRenown } from "../office/repute.js";
import { startRivalry } from "../rivals/day.js";
import { byIdOrder, type LeCtx } from "./ctx.js";
import { count, LEARN, leUnit, note, type ArtKind } from "./state.js";

const WORK: Record<ArtKind, string> = { statue: "a statue in the square", wall: "a painted wall in the church", song: "a song in their praise", book: "a book of their deeds" };
const MAKER: Record<ArtKind, readonly string[]> = { statue: ["mason", "carver", "carpenter"], wall: ["painter", "mason", "carpenter"], song: ["bard", "minstrel", "musician"], book: ["clerk", "scholar", "priest"] };

/**
 * K7 patrons and their art (N103). The rich pay for statues, painted walls, songs and books in their honour, and their renown grows with
 * it (N69). The place's lord pays from their purse (sunk: the work is the realm's); a rich household pays its makers (purse to the maker's
 * household purse). A second patron in the same year makes the two rivals (N90: a contest). Shown: a statue of the patron in the square, a
 * painted wall, and a bard singing their praise.
 */
export function patronsWeek(c: LeCtx): void {
  const { realm, s, day, pl } = c;
  pl.works = pl.works.filter((w) => day - w.day < 20 * config.daysPerYear).slice(-6);
  if (leUnit(realm, "patron", s.id, day) >= LEARN.patron()) return;
  const cost = LEARN.patronCost();
  const kinds: ArtKind[] = ["statue", "wall", "song", "book"];
  const kind = kinds[Math.floor(leUnit(realm, "art", s.id, day) * kinds.length)]!;
  const lord = s.leader ? realm.figures[s.leader] : undefined;
  const maker = c.adults.filter((r) => MAKER[kind].includes(r.job)).sort((a, b) => (b.skill ?? 0) - (a.skill ?? 0) || byIdOrder(a, b))[0];
  let patron: { id: string; name: string; row?: string } | null = null;
  if (lord?.alive && lord.wealth >= cost * 3 && leUnit(realm, "lordpays", s.id, day) < 0.5) {
    if (sink(realm, `p:${lord.id}`, cost, `${WORK[kind]} at ${s.name}`, undefined, day) <= 0) return;
    addRenown(lord, LEARN.patronRenown());
    patron = { id: lord.id, name: lord.name };
  } else {
    const h = c.households
      .filter((x) => ["noble", "gentry", "merchant", "royal"].includes(x.head.cls) && (c.purseOf(x.key)?.coin ?? 0) >= cost * 4)
      .sort((a, b) => leUnit(realm, "pat", a.key, day) - leUnit(realm, "pat", b.key, day))[0];
    if (!h) return;
    const mp = maker && maker.home !== null ? c.purseOf(`hh:${s.id}:${maker.home}`) : undefined;
    if (!mp || mp === c.purseOf(h.key)) return;
    c.purseOf(h.key)!.coin -= cost;
    mp.coin += cost;
    addRowRenown(realm, c.store, h.head.id, LEARN.patronRenown());
    patron = { id: h.head.id, name: h.head.name, row: h.head.id };
  }
  pl.works.push({ kind, by: patron.id, byName: patron.name, day });
  count(realm, "works-paid");
  c.evt("patron-work", patron.row ?? maker?.id ?? c.adults[0]?.id ?? s.id, `art:${s.id}:${day}`, `${patron.name} paid for ${WORK[kind]} at ${s.name}${maker ? `, made by ${maker.name}` : ""}`, 2, { ...(maker ? { target: maker.id } : {}), why: "to be remembered" });
  realmNews(realm, day, s.id, "life", `${patron.name} has paid for ${WORK[kind]} at ${s.name}.`, kind === "statue" ? 2 : 1, [patron.name, s.name]);
  note(realm, day, s.id, `${patron.name} paid for ${WORK[kind]}`);
  // A rival patron in the same year: a contest of who is honoured more.
  const rival = pl.works.find((w) => w.by !== patron!.id && day - w.day < config.daysPerYear);
  if (rival && patron.row && c.byId.has(rival.by)) {
    startRivalry(realm, c.store, s.id, patron.row, rival.by, "contest", `each paying for finer works than the other at ${s.name}`, day);
    count(realm, "patron-rivals");
  }
}
