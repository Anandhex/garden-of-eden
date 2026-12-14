import type { PersonRow } from "../../store/peopleStore.js";
import { addGrievance } from "../chatter/grievance.js";
import { TRADE_JOBS } from "../office/recruit.js";
import { realmNews } from "../realm/log.js";
import type { RealmFaction } from "../realm/types.js";
import { peekTrade } from "../trade/model.js";
import { unitFor } from "../dice.js";
import type { WeekCtx } from "./ctx.js";
import { byIdOrder, purseToHolder } from "./ctx.js";
import { count, JUS, jusDice, note } from "./state.js";

/** The trade guilds (N73) with a hall at a place: seated there or with a branch. */
export function guildsAt(c: Pick<WeekCtx, "realm" | "s">): RealmFaction[] {
  return Object.values(c.realm.factions)
    .filter((f) => f.kind === "guild" && f.dissolved === undefined && !!f.trade && f.trade !== "thieves" && (f.seat === c.s.id || f.branches.includes(c.s.id)))
    .sort((a, b) => (a.id < b.id ? -1 : 1));
}

/**
 * E11 strikes and guild fights (N100). A craft guild with a hall in the place (N73) holds its trade: a keeper of that trade outside the
 * guild is fined (their purse into the guild's coffer) or, with nothing to pay, beaten by its men. When the guild has a grievance (a heavy
 * tax on the place, a rival hall of the same trade, its members' shops losing money, an angry place) it may strike: its members' workshops
 * shut for a week or two, their shops' books lose the custom, and its men gather at the hall with banners. A strike against the tax may
 * win: the lord eases the place's tax a little. Shown: closed workshops (shutters up), and guildsmen at their hall with banners.
 */
export function strikesWeek(c: WeekCtx): void {
  const { realm, store, s, day, pl } = c;
  pl.fined = 0;
  if (pl.strike && pl.strike.until <= day) endStrike(c);
  const guilds = guildsAt(c);
  if (guilds.length === 0) return;
  const rng = jusDice(realm, "strike", s.id, day);
  for (const g of guilds) {
    const jobs = new Set(TRADE_JOBS[g.trade!] ?? []);
    const members = c.adults.filter((r) => r.faction === g.id);
    if (members.length === 0) continue;
    // Outsiders of the trade with a shop: fined, or beaten.
    const outsiders = c.adults.filter((r) => jobs.has(r.job) && r.shop !== null && r.shop !== undefined && r.faction !== g.id).sort(byIdOrder).slice(0, 2);
    const enforcer = [...members].sort(byIdOrder)[0]!;
    for (const o of outsiders) {
      if (rng() >= 0.3) continue;
      const got = purseToHolder(realm, c.purseOf(o), `f:${g.id}`, JUS.guildFine(), `${o.name} fined for working outside ${g.name}`, day);
      pl.fined++;
      if (got > 0) c.evt("guild-fine", enforcer.id, `guild-fine:${o.id}:${day}`, `${g.name} fined ${o.name} ${got} copper for working the trade outside the guild in ${s.name}`, 2, { target: o.id });
      else {
        c.evt("guild-fine", enforcer.id, `guild-beat:${o.id}:${day}`, `Men of ${g.name} beat ${o.name}, who works the trade outside the guild in ${s.name} and could not pay its fine`, 3, { target: o.id });
        addGrievance(store, { who: o.id, against: enforcer.id, cause: `guild:${day}`, weight: 0.4, day });
      }
      count(realm, got > 0 ? "guild-fines" : "guild-beatings");
    }
    if (pl.strike) continue;
    const why = grievanceOf(c, g, members);
    if (!why || rng() >= JUS.strike()) continue;
    const lots = members.map((r) => r.shop).filter((x): x is number => x !== null && x !== undefined).slice(0, 8);
    pl.strike = { guild: g.id, name: g.name, until: day + JUS.strikeWeeks() * 7, lots, why, colour: Math.floor(unitFor(0, "guild-colour", g.id) * 6) };
    const tr = peekTrade(realm);
    for (const r of members) {
      const b = tr?.shops[r.id];
      if (b) b.book -= 10;
    }
    c.evt("strike", enforcer.id, `strike:${g.id}:${s.id}:${day}`, `${g.name} shut its workshops in ${s.name} over ${why}`, 3, { witnesses: members.slice(0, 6).map((r) => r.id), why });
    realmNews(realm, day, s.id, "unrest", `${g.name} has shut its workshops in ${s.name} over ${why}.`, 2, [s.name, g.name]);
    count(realm, "strikes");
    note(realm, day, s.id, `${g.name} on strike over ${why}`);
  }
}

function grievanceOf(c: WeekCtx, g: RealmFaction, members: PersonRow[]): string | null {
  const { realm, s, sd } = c;
  if (s.taxRate > 0.3) return "the tax";
  const rival = Object.values(realm.factions).some((f) => f.id !== g.id && f.kind === "guild" && f.dissolved === undefined && f.trade === g.trade && (f.seat === s.id || f.branches.includes(s.id)));
  if (rival) return "a rival hall's trade";
  const tr = peekTrade(realm);
  const books = members.map((r) => tr?.shops[r.id]?.book).filter((x): x is number => x !== undefined);
  if (books.length >= 2 && books.reduce((a, b) => a + b, 0) / books.length < 0) return "a lean year";
  if ((sd.mood?.anger ?? 0) >= 60) return "the place's wrongs";
  return null;
}

function endStrike(c: WeekCtx): void {
  const { realm, s, day, pl } = c;
  const k = pl.strike!;
  delete pl.strike;
  if (k.why === "the tax" && jusDice(realm, "strike-end", s.id, day)() < 0.5) {
    s.taxRate = Math.max(0, Math.round((s.taxRate - 0.02) * 100) / 100);
    realmNews(realm, day, s.id, "unrest", `${k.name} has won its strike in ${s.name}: the tax is eased.`, 2, [s.name, k.name]);
    count(realm, "strikes-won");
  }
}
