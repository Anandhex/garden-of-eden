import type { PersonRow } from "../../store/peopleStore.js";
import { outbreakAt } from "../epidemic/model.js";
import { recordLifeEvent } from "../people/events.js";
import type { LifeCtx } from "../people/step.js";
import { crowdHands } from "../realm/crowd.js";
import { balanceOf, transfer } from "../realm/ledger.js";
import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { seasonDays } from "../weather.js";
import { bestRank, mageGuildAt } from "./guild.js";
import { forbiddenHere, giftOf, magicOf, type Hire } from "./model.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Mages for hire (N51: "hired for it"). Three ways:
 *
 * - **A place hires its healer.** Where a sickness has a place and someone there works healing to rank 2 (its hedge witch, a guild
 *   mage), the head pays them to tend the sick for a few days: the outbreak is nursed (N61's `nursed`: fewer of its sick die). A guild
 *   mage's fee goes to the guild; a hedge witch is paid in kind. Never where healing is banned, and a rest between turns.
 * - **A crown hires guild mages for its war.** Once a season a kingdom at war with a mages' guild in its land pays it for two of its
 *   members (`crowdHands`: real townsfolk by id, only the guild's own). They serve the season and count as battle mages in its battles,
 *   inside the +15% cap. With no members to send, or no coin, nobody goes.
 * - **The player** hires one, joins a guild and is hired by it (game/magic/guildPlayer.ts).
 */

/** Days a hired healer tends the sick, and the days between one turn and the next. */
export const TEND_DAYS = knob("magic.tend_days", 3, [0, 12], "Mages for hire (N51: \"hired for it\"). Three ways: - **A place hires its healer.** Where a sickness has a place and someone there works healing to rank 2 (its hedge witch, a guild mage), the head pays them to tend the sick for a few...", { int: true });
const TEND_REST = knob("magic.tend_rest", 3, [0, 12], "TEND_REST in game/magic/hire.ts", { int: true });
/** What a place pays a guild healer for a turn of tending. */
export const TEND_FEE = knob("magic.tend_fee", 20, [0, 80], "What a place pays a guild healer for a turn of tending.", { int: true });
/** What a crown pays a guild for each mage for a season of its war, and how many it hires. */
export const WAR_WAGE = knob("magic.war_wage", 60, [0, 240], "What a crown pays a guild for each mage for a season of its war, and how many it hires.", { int: true });
export const WAR_MAGES = knob("magic.war_mages", 2, [0, 8], "WAR_MAGES in game/magic/hire.ts", { int: true });

/** Someone of a place who could be hired to heal: knows healing to rank 2, shows it, isn't hiding it, is about. */
export function healersAt(rows: readonly PersonRow[]): PersonRow[] {
  return rows
    .filter((r) => r.death === null && !r.away && !r.captive && r.job !== "child" && (giftOf(r)?.schools.healing ?? 0) >= 2 && !giftOf(r)?.hidden && (giftOf(r)?.role === "hedge" || giftOf(r)?.role === "guild"))
    .sort((a, b) => (giftOf(b)?.schools.healing ?? 0) - (giftOf(a)?.schools.healing ?? 0) || a.id.localeCompare(b.id));
}

/** A place's day: with a sickness here and a healer at hand, the head hires them to tend the sick. Returns who was hired. */
export function healerHiredDay(ctx: LifeCtx, site: string, rows: readonly PersonRow[], day: number): string | null {
  const { realm, store } = ctx;
  const o = outbreakAt(realm, site);
  if (!o || forbiddenHere(realm, site, "healing", day)) return null;
  if (o.nursed && o.nursed.until >= day - TEND_REST()) return null;
  const healer = healersAt(rows)[0];
  if (!healer) return null;
  const guild = healer.faction ? mageGuildAt(realm, site) : undefined;
  const isGuild = !!guild && guild.id === healer.faction;
  if (isGuild) transfer(realm, `s:${site}`, `f:${guild!.id}`, TEND_FEE(), `${healer.name} of ${guild!.name} hired to tend the sick`, undefined, day);
  o.nursed = { until: day + TEND_DAYS() - 1, herbs: false, by: healer.id };
  const name = realm.settlements[site]?.name ?? site;
  recordLifeEvent(realm, store, { kind: "mage-hired", actor: healer.id, site, day, key: `${o.id}:${day}`, details: `${name} hired ${healer.name}${isGuild ? ` of ${guild!.name}` : ", the hedge witch,"} to tend the sick`, importance: 3, why: `the sickness in ${name}` });
  return healer.id;
}

/** Hires serving a war now (newest last). */
export const hiresOf = (realm: Realm): Hire[] => (magicOf(realm).hired ??= []);

/**
 * The realm's day: on a day of each season, every kingdom at war with a chartered mages' guild in its land and the coin hires two of the
 * guild's members for the season.
 */
export function crownsHireMagesDay(realm: Realm, day: number): Hire[] {
  if (day % seasonDays() !== 5) return [];
  const made: Hire[] = [];
  const list = hiresOf(realm);
  for (const w of realm.wars.filter((x) => x.end === undefined).sort((a, b) => a.id.localeCompare(b.id))) {
    for (const party of [...w.attackers, ...w.defenders]) {
      if (!party.startsWith("k:")) continue;
      const k = realm.kingdoms[party.slice(2)];
      if (!k || k.fallen || list.some((h) => h.party === party && h.war === w.id && h.until >= day)) continue;
      const guild = Object.values(realm.factions)
        .filter((f) => f.trade === "mages" && f.dissolved === undefined && !f.charter && f.seat && realm.settlements[f.seat]?.kingdom === k.id)
        .sort((a, b) => b.wealth - a.wealth || a.id.localeCompare(b.id))[0];
      if (!guild?.seat || forbiddenHere(realm, guild.seat, "fire", day)) continue;
      const purse = `s:${k.capital}`;
      if (balanceOf(realm, purse) < WAR_WAGE() * WAR_MAGES() * 2) continue;
      const taken = new Set(list.filter((h) => h.until >= day).flatMap((h) => h.rows));
      const hands = crowdHands(realm, day, { site: guild.seat, n: WAR_MAGES(), exclude: taken, ref: `war-mages:${w.id}:${party}`, only: (r) => r.faction === guild.id && giftOf(r)?.role === "guild" && bestRank(giftOf(r)) >= 1 && !giftOf(r)?.hidden });
      if (!hands || hands.length === 0) continue;
      const wage = WAR_WAGE() * hands.length;
      transfer(realm, purse, `f:${guild.id}`, wage, `${k.name} hired ${hands.length} of ${guild.name} for the war`, undefined, day);
      const h: Hire = { party, war: w.id, guild: guild.id, rows: hands.map((r) => r.id), names: hands.map((r) => r.name), wage, day, until: day + seasonDays() - 1 };
      list.push(h);
      made.push(h);
      realmNews(realm, day, guild.seat, "faction", `${k.name} hired ${hands.map((r) => r.name).join(" and ")} of ${guild.name} to go with its army.`, 4, [k.name, guild.name, ...h.names], { why: w.cause });
    }
  }
  // Old hires are let go a year after they ended.
  const keep = list.filter((h) => day - h.until < 4 * seasonDays());
  if (keep.length !== list.length) magicOf(realm).hired = keep;
  return made;
}
