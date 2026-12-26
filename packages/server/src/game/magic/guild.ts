import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import { seededRng, unitFor } from "../dice.js";
import { learn } from "../gossip/knowledge.js";
import { eventRef } from "../gossip/refs.js";
import { charterFailedLately } from "../office/charter.js";
import { minMembers } from "../office/members.js";
import { recordLifeEvent } from "../people/events.js";
import { ageFrom, isGrown } from "../people/rules.js";
import type { LifeCtx } from "../people/step.js";
import { crowdStore, fromCrowd, rowsAt } from "../realm/crowd.js";
import { foundFaction } from "../realm/factions.js";
import type { Figure, Realm, RealmFaction, Settlement } from "../realm/types.js";
import { seasonDays } from "../weather.js";
import { giftLevel } from "./day.js";
import { giftCell, giftOf, lawOfSchool, magicOf, rollGift, type Gift } from "./model.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Mages' guilds (N51 decision 4, "mage guilds as factions"). A city or capital of people (not another people's hold) gets a guild of
 * kind `guild`, trade `mages`: an N13 faction, chartered like any guild (N69), founded by one of the place's own gifted, a figure already
 * or a townsperson raised for it (`fromCrowd`, only someone with a real gift: nobody is made up). Its members are the place's gifted
 * townsfolk (`people.faction`): once a season the guild tests the grown for the gift, and those found join. It teaches the gifted
 * children of the city (their teacher, where a village has its hedge witch) and grants ranks by **trial**: once a year each member may
 * try for the next rank in their best school, as far as their gift goes. Ranks are the guild's words for the best school's rank.
 */
export const MAGE_RANKS = ["novice", "adept", "magister", "archmage"] as const;
/** Schools a guild teaches and tests: the open ones (never the forbidden, never another people's own). */
export const GUILD_SCHOOLS = ["healing", "fire", "water", "earth", "air", "illusion", "divination", "warding"] as const;
/** A member's rank in words, from their best school's rank (1..4). */
export const mageRank = (best: number): string => MAGE_RANKS[Math.max(0, Math.min(3, best - 1))]!;
export const bestRank = (g: Pick<Gift, "schools"> | null | undefined): number => Math.max(0, ...Object.values(g?.schools ?? {}));

/** The mages' guild that works a place (its seat or a branch), if any. */
export const mageGuildAt = (realm: Realm, site: string): RealmFaction | undefined =>
  Object.values(realm.factions).find((f) => f.trade === "mages" && f.dissolved === undefined && (f.seat === site || f.branches.includes(site)));

/** A place that would have a guild: a city or capital of people, where the open schools aren't banned. */
export function wantsMageGuild(realm: Realm, s: Settlement, day: number): boolean {
  if (s.abandoned || s.fallen || (s.kind !== "city" && s.kind !== "capital" && s.calling !== "arcane")) return false;
  if (s.species && s.species !== "human") return false;
  const shut = (sc: string) => ["banned", "burned"].includes(lawOfSchool(realm, s.id, sc, day));
  return !(shut("healing") && shut("fire"));
}

/** A school for a new mage: one of the guild's, picked from their id. */
export const firstSchool = (seed: number, id: string): string => GUILD_SCHOOLS[Math.floor(unitFor(seed, "mage-school", id) * GUILD_SCHOOLS.length)]!;

/** How often the realm looks for places that want a guild (days). */
const FOUND_EVERY = knob("magic.found_every", 6, [0, 24], "How often the realm looks for places that want a guild (days).", { int: true });

/**
 * The realm's day: a city with no mages' guild gets one, founded by its most gifted figure, or else one of its gifted townsfolk raised
 * for it. Where neither is at hand (a place whose people are a number has no townsfolk to raise), nobody founds one.
 */
export function foundMageGuilds(realm: Realm, day: number): RealmFaction[] {
  if (!config.society.magic) return [];
  const looks = day % FOUND_EVERY() === 0;
  const st = magicOf(realm);
  const made: RealmFaction[] = [];
  for (const s of Object.values(realm.settlements).sort((a, b) => a.id.localeCompare(b.id))) {
    // A place known for its mages does not wait to be asked (N135).
    if ((!looks && s.calling !== "arcane") || !wantsMageGuild(realm, s, day) || mageGuildAt(realm, s.id) || charterFailedLately(realm, s.id, "mages", day)) continue;
    const ruler = s.kingdom ? realm.kingdoms[s.kingdom]?.ruler : undefined;
    let founder: Figure | null =
      Object.values(realm.figures)
        .filter((f) => f.alive && f.home === s.id && !f.talks && !f.away && f.id !== s.leader && f.id !== ruler && !st.mages[f.id] && ["elder", "priest", "merchant", "noble", "commoner", "apprentice", "smith"].includes(f.role) && !Object.values(realm.factions).some((x) => x.leader === f.id) && rollGift(realm.seed, f.id) >= 2)
        .sort((a, b) => a.id.localeCompare(b.id))[0] ?? null;
    if (!founder && rowsAt(s.id)) {
      const store = crowdStore()!;
      founder = fromCrowd(realm, seededRng(Math.floor(unitFor(realm.seed, "mage-founder", s.id, day) * 2 ** 31)), { role: "guildmaster", home: s.id, tier: "E", age: 40 }, day, {
        site: s.id,
        jobs: ["scribe", "priest", "acolyte", "herbalist"],
        why: `the gifted of ${s.name} wanted a guild of their own`,
        ref: `mage-guild:${s.id}`,
        only: (r) => r.cls !== "slave" && !r.captive && !r.faction && giftLevel({ realm, store }, r) >= 2,
      });
    }
    if (!founder) continue;
    const fac = foundFaction(realm, seededRng(Math.floor(unitFor(realm.seed, "mage-guild-name", s.id) * 2 ** 31)), { kind: "guild", trade: "mages", founder, seat: s.id, creed: "the art taught, tested and kept", why: `the gifted of ${s.name} want teaching, and a name for their art` }, day);
    const school = firstSchool(realm.seed, founder.id);
    const schools = { [school]: 3, warding: 1, ...(st.mages[founder.id]?.schools ?? {}) };
    st.mages[founder.id] = { schools, role: "guild", ...(s.kingdom ? { kingdom: s.kingdom } : {}) };
    // A founder raised from the townsfolk keeps their row: its gift is the guild master's.
    const store = crowdStore();
    const row = founder.id.startsWith("fig-b-") && store ? store.people.get(founder.id.slice(6)) : undefined;
    if (row && store) store.people.update(row.id, { faction: fac.id, gift: giftCell({ ...(giftOf(row) ?? { gift: giftLevel({ realm, store }, row), schools: {} }), schools: { ...(giftOf(row)?.schools ?? {}), ...schools }, role: "guild", shown: giftOf(row)?.shown ?? day }) });
    made.push(fac);
  }
  return made;
}

/** The guild's best teacher in a place: a member with the highest rank (the guild master's row first). */
export function guildTeacher(rows: readonly PersonRow[], guild: RealmFaction): PersonRow | null {
  return (
    rows
      .filter((r) => r.death === null && !r.away && r.faction === guild.id && giftOf(r)?.role === "guild" && bestRank(giftOf(r)) >= 1)
      .sort((a, b) => bestRank(giftOf(b)) - bestRank(giftOf(a)) || a.id.localeCompare(b.id))[0] ?? null
  );
}

/** Members a guild wants among a place's people: its charter's minimum and a few, more in a big place. */
export const guildSize = (realm: Realm, guild: RealmFaction, people: number): number => Math.max(minMembers(realm, guild) + 2, Math.round(people / 80));

export interface Trial {
  guild: string;
  row: string;
  name: string;
  school: string;
  rank: number;
  passed: boolean;
  day: number;
}
export const trialsOf = (realm: Realm): Trial[] => ((magicOf(realm) as { trials?: Trial[] }).trials ??= []);
export const peekTrials = (realm: Realm): Trial[] => (realm.society?.magic as { trials?: Trial[] } | undefined)?.trials ?? [];

/**
 * A guild's place day (its seat): a season's testing of the grown for the gift, the gifted joining, and each member's yearly trial. Run
 * from magicSiteDay, the same lived or caught up.
 */
export function guildSiteDay(ctx: LifeCtx, site: string, rows: PersonRow[], day: number): { tested: string[]; joined: string[]; trials: Trial[] } {
  const out = { tested: [] as string[], joined: [] as string[], trials: [] as Trial[] };
  const { realm, store } = ctx;
  const guild = mageGuildAt(realm, site);
  if (!guild || guild.seat !== site) return out;
  const grown = rows.filter((r) => r.job !== "child" && isGrown(r.species, ageFrom(r.born_day, day)));
  const set = (r: PersonRow, g: Gift) => {
    store.people.update(r.id, { gift: giftCell(g) });
    r.gift = giftCell(g);
  };

  // ---- Testing: a season's day the guild looks for the gift among the grown (each found has a half chance to be seen) ----
  if (day % seasonDays() === 7) {
    for (const r of grown) {
      if (giftOf(r)?.shown !== undefined || giftOf(r)?.hidden) continue;
      const g = giftLevel(ctx, r);
      if (g <= 0 || unitFor(realm.seed, "guild-test", r.id, day) >= 0.5) continue;
      set(r, { ...(giftOf(r) ?? { gift: g, schools: {} }), gift: g, shown: day });
      out.tested.push(r.id);
    }
    if (out.tested.length > 0) recordLifeEvent(realm, store, { kind: "guild-testing", actor: guild.leader ?? out.tested[0]!, site, day, key: `${guild.id}:test:${day}`, details: `${guild.name} tested the townsfolk for the gift and found ${out.tested.length}`, importance: 3, witnesses: out.tested.slice(0, 6) });
  }

  // ---- Joining: the gifted, shown and not hiding it, free to, join while the guild is under strength (two every three days) ----
  const members = rows.filter((r) => r.faction === guild.id);
  if (day % 3 === 0 && members.length < guildSize(realm, guild, rows.length)) {
    const pool = grown.filter((r) => {
      const g = giftOf(r);
      return g && g.gift > 0 && g.shown !== undefined && !g.hidden && g.role !== "hedge" && !r.faction && !r.captive && r.cls !== "slave" && !r.persona;
    });
    for (const r of pool.sort((a, b) => (giftOf(b)?.gift ?? 0) - (giftOf(a)?.gift ?? 0) || a.id.localeCompare(b.id)).slice(0, 2)) {
      const g = giftOf(r)!;
      const schools = Object.keys(g.schools).length > 0 ? g.schools : { [firstSchool(realm.seed, r.id)]: 1 };
      store.people.update(r.id, { faction: guild.id });
      r.faction = guild.id;
      set(r, { ...g, schools, role: "guild" });
      const e = recordLifeEvent(realm, store, { kind: "joined-guild", actor: r.id, site, day, key: `${r.id}:${guild.id}`, details: `${r.name} joined ${guild.name} as a ${mageRank(bestRank({ schools }))}`, importance: 3 });
      learn(ctx, r.id, eventRef(e.id), { day, source: "saw", accuracy: 1 });
      out.joined.push(r.id);
    }
  }

  // ---- Trials: once a year, on a day of their own, each member tries for the next rank in their best school, as far as their gift goes ----
  const year = config.daysPerYear;
  for (const r of rows.filter((x) => x.faction === guild.id && x.job !== "child")) {
    const g = giftOf(r);
    if (!g || g.role !== "guild") continue;
    if ((day + Math.floor(unitFor(realm.seed, "trial-day", r.id) * year)) % year !== 0) continue;
    const [school, rank] = Object.entries(g.schools).sort(([a, x], [b, y]) => y - x || a.localeCompare(b))[0] ?? [firstSchool(realm.seed, r.id), 0];
    if (rank >= Math.min(4, g.gift + 1)) continue;
    const passed = unitFor(realm.seed, "trial", r.id, day) < 0.35 + 0.1 * g.gift - 0.05 * rank;
    if (passed) set(r, { ...g, schools: { ...g.schools, [school]: rank + 1 } });
    const t: Trial = { guild: guild.id, row: r.id, name: r.name, school, rank: passed ? rank + 1 : rank, passed, day };
    out.trials.push(t);
    const list = trialsOf(realm);
    list.push(t);
    if (list.length > 40) list.splice(0, list.length - 40);
    if (passed) recordLifeEvent(realm, store, { kind: "guild-trial", actor: r.id, site, day, key: `${r.id}:trial:${day}`, details: `${r.name} passed ${guild.name}'s trial in ${school} and is now a ${mageRank(rank + 1)}`, importance: 3 });
  }
  return out;
}
