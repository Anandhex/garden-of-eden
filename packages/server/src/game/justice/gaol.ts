import type { PersonRow } from "../../store/peopleStore.js";
import type { Rec } from "../../store/recordStore.js";
import { realmNews } from "../realm/log.js";
import type { WeekCtx } from "./ctx.js";
import { kinRows, purseToHolder } from "./ctx.js";
import { count, JUS, jusDice, note } from "./state.js";

/** A place's prisoners now: the open N48 jail records at it, with their rows. */
export function prisonersAt(c: Pick<WeekCtx, "store" | "s" | "day">): Array<{ rec: Rec<{ until: number; why: string }>; row: PersonRow }> {
  return c.store.records
    .open<{ until: number; why: string }>("jail", (j) => j.site === c.s.id && j.data.until > c.day)
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((rec) => ({ rec, row: c.store.people.get(rec.a ?? "") }))
    .filter((x): x is { rec: Rec<{ until: number; why: string }>; row: PersonRow } => !!x.row && x.row.death === null);
}

/**
 * C3 gaols and escapes (N100). The place's cell holds those locked up (N48 `jail` records, and those waiting for the judge, G3). Each week
 * a prisoner's family brings food to the grate and pays the gaoler for it (the household's purse into the treasury); one with no kin
 * here, or whose kin have nothing, is left hungry, and the family of one inside goes short (a grievance against whoever accused them).
 * A prisoner may break out (likelier where the watch is thin, or with a gang outside): the jail record ends as escaped and they run to
 * the woods as an outlaw (G8). Shown: the gaol with barred windows (one lit per prisoner) and families at the grate.
 */
export function gaolWeek(c: WeekCtx, outlaw: (row: PersonRow, why: string) => void): void {
  const { realm, store, s, day, pl } = c;
  pl.grate = [];
  pl.hungry = 0;
  delete pl.escaped;
  const held = prisonersAt(c);
  if (held.length === 0) return;
  const rng = jusDice(realm, "gaol", s.id, day);
  const guards = c.adults.filter((r) => r.job === "guard").length;
  for (const { rec, row } of held) {
    const kin = kinRows(store, row).filter((k) => k.site === s.id && !k.away);
    const fed = kin.find((k) => (c.purseOf(k)?.coin ?? 0) >= JUS.feed());
    if (fed) {
      purseToHolder(realm, c.purseOf(fed), `s:${s.id}`, JUS.feed(), `food for ${row.name} in the cell`, day);
      if (fed.home !== null && !pl.grate.includes(fed.home)) pl.grate.push(fed.home);
    } else {
      pl.hungry++;
      c.evt("gaol-hunger", row.id, `gaol-hunger:${row.id}:${Math.floor(day / 28)}`, `${row.name} went hungry in the cell at ${s.name}, with nobody to bring food`, 2, { why: kin.length === 0 ? "no kin here" : "the family had nothing" });
      count(realm, "gaol-hungry");
    }
    // A break-out: thin watch, a gang that wants its own back.
    const gangHelp = row.faction && c.rows.some((r) => r.faction === row.faction && r.id !== row.id) ? 2 : 1;
    const p = JUS.breakout() * (guards < 2 ? 2 : 1) * gangHelp;
    if (rng() < p) {
      store.records.end(rec.id, day, "escaped");
      pl.escaped = row.name;
      c.evt("jailbreak", row.id, `gaol-break:${row.id}:${day}`, `${row.name} broke out of the cell at ${s.name}`, 4, { why: gangHelp > 1 ? "friends outside" : "a thin watch" });
      realmNews(realm, day, s.id, "crime", `${row.name} has broken out of the cell at ${s.name}.`, 2, [s.name, row.name], { people: [row.id] });
      count(realm, "escapes");
      note(realm, day, s.id, `${row.name} broke out of the cell`);
      outlaw(row, `broke out of the cell at ${s.name}`);
    }
  }
  pl.grate = pl.grate.slice(0, 4);
  count(realm, "prisoner-weeks", held.length);
}
