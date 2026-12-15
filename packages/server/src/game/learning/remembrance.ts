import { config } from "../../config.js";
import { peekLegends } from "../legends/model.js";
import { realmNews } from "../realm/log.js";
import { dayOfYear } from "../weather.js";
import { byIdOrder, type LeCtx } from "./ctx.js";
import { count, LEARN, leUnit, note } from "./state.js";

const GREAT: ReadonlySet<string> = new Set(["war", "disaster", "plague", "revolt", "hero", "dragon", "fall", "crown"]);

/**
 * K6 days of remembrance (N103). A place remembers its great days each year: the day of its founding, and the biggest legends of the place
 * (N68: the battle, the flood, the plague, the dragon). On the day the people gather at the memorial stone by the graveyard (B11) with
 * candles and the tale is retold by the eldest; the day is kept like a small feast (N87). Shown: a gathering with candles at the memorial
 * stone on the day.
 */
export function remembranceWeek(c: LeCtx): void {
  const { realm, s, day, pl } = c;
  const Y = config.daysPerYear;
  // The great days, worked out afresh from the legends of the place (the founding always first).
  const founded = s.founded?.day ?? Math.floor(leUnit(realm, "founding", s.id) * Y);
  const legends = (peekLegends(realm)?.legends ?? [])
    .filter((l) => l.facts.place === s.id && GREAT.has(l.kind) && l.day < day - 7)
    .sort((a, b) => b.weight - a.weight || (a.id < b.id ? -1 : 1))
    .slice(0, Math.max(0, LEARN.greatDays() - 1));
  pl.days = [{ title: `the founding of ${s.name}`, yd: dayOfYear(founded), kind: "founding" }, ...legends.map((l) => ({ title: l.title, yd: dayOfYear(l.day), kind: l.kind }))];
  if (pl.remembering && day - pl.remembering.day >= 7) delete pl.remembering;
  // This week (today and the six days after): is one of them a great day?
  const week = new Set(Array.from({ length: 7 }, (_, k) => dayOfYear(day + k)));
  const kept = pl.days.find((d) => week.has(d.yd));
  if (!kept || c.adults.length === 0) return;
  pl.remembering = { title: kept.title, day };
  const eldest = c.adults.slice().sort((a, b) => a.born_day - b.born_day || byIdOrder(a, b))[0]!;
  const gathered = c.adults.filter((r) => leUnit(realm, "gather", r.id, day) < 0.5).sort(byIdOrder).slice(0, 12).map((r) => r.id);
  c.evt("remembrance", eldest.id, `remember:${s.id}:${kept.yd}:${Math.floor(day / Y)}`, `${s.name} gathered at the memorial stone with candles for ${kept.title}; ${eldest.name} told the tale again`, 2, { witnesses: gathered });
  if (kept.kind !== "founding") realmNews(realm, day, s.id, "life", `${s.name} keeps the day of ${kept.title}, with candles at the memorial stone.`, 1, [s.name]);
  count(realm, "days-remembered");
  note(realm, day, s.id, `kept the day of ${kept.title}`);
}
