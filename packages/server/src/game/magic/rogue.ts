import type { PersonRow } from "../../store/peopleStore.js";
import { temperOf } from "../chatter/person.js";
import { unitFor } from "../dice.js";
import { beliefOf } from "../faith/model.js";
import { learn } from "../gossip/knowledge.js";
import { eventRef } from "../gossip/refs.js";
import { outlookOf } from "../people/outlook.js";
import { recordLifeEvent } from "../people/events.js";
import { ageFrom, isGrown } from "../people/rules.js";
import type { LifeCtx } from "../people/step.js";
import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { addSecret } from "../secrets/model.js";
import { guildAt } from "../thieves/guilds.js";
import { seasonDays } from "../weather.js";
import { forbiddenHere, giftCell, giftOf, isForbiddenSchool, magicOf, peekMagic, schoolById, type Coven, type Gift, type Rogue } from "./model.js";
import { magicPlacesNear } from "./places.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Rogue mages and cults (N51 decision 7, "rogue mages and cults"). A **rogue** is one of a place's own gifted townsfolk who works a
 * forbidden art (necromancy or blood magic) in secret. They come to it two ways:
 *
 * - **A forbidden book.** Where one can be had (a thieves' guild sells them, a cursed ruin lies near), a gifted, none too honest grown
 *   person who is no hedge witch and of no guild may come by one, once in a while, and read it: the art to rank 1, and a rank a year after
 *   as far as their gift goes. It is a secret (what they'd lose if it came out), and they hide it.
 * - **Corruption.** Anyone gifted who works a forbidden art enough (their corruption past ROGUE_CORRUPTION) is a rogue, whatever they were:
 *   a guild has them out.
 *
 * A rogue of rank 2 gathers a **coven** round the art: a cult of the place's restless and faithless, each sworn to it (a `cult` secret),
 * its gifted taught the art by the rogue. Once a season the coven holds a rite by night; where the art is a crime, a rite may be seen, and
 * then the rogue is denounced (a sorcery case before the law, N48: hanged, which for a witch is burning) and the coven is out. A coven
 * ends when its rogue dies, leaves or is taken. Rogues and covens are few: at most ROGUES_PER_KINGDOM and one coven a crown.
 */
export const ROGUE_CORRUPTION = knob("magic.rogue_corruption", 0.5, [0, 1], "Rogue mages and cults (N51 decision 7, \"rogue mages and cults\"). A **rogue** is one of a place's own gifted townsfolk who works a forbidden art (necromancy or blood magic) in secret. They come to it two ways: - **A forbidden book.**...");
export const ROGUES_PER_KINGDOM = knob("magic.rogues_per_kingdom", 2, [0, 8], "ROGUES_PER_KINGDOM in game/magic/rogue.ts", { int: true });
export const COVENS_PER_KINGDOM = knob("magic.covens_per_kingdom", 1, [0, 5], "COVENS_PER_KINGDOM in game/magic/rogue.ts", { int: true });
/** A season's chance a would-be rogue comes by a book, where one can be had. */
export const BOOK_CHANCE = knob("magic.book_chance", 0.12, [0, 1], "A season's chance a would-be rogue comes by a book, where one can be had.");
/** A season's chance a rogue of rank 2 founds a coven, and how many a coven swears a season (up to COVEN_MOST). */
export const COVEN_CHANCE = knob("magic.coven_chance", 0.5, [0, 1], "A season's chance a rogue of rank 2 founds a coven, and how many a coven swears a season (up to COVEN_MOST).");
export const COVEN_SWEARS = knob("magic.coven_swears", 2, [0, 8], "COVEN_SWEARS in game/magic/rogue.ts", { int: true });
export const COVEN_MOST = knob("magic.coven_most", 8, [0, 32], "COVEN_MOST in game/magic/rogue.ts", { int: true });
/** A rite seen where the art is a crime: this much, and a little more for each member. */
export const RITE_SEEN = knob("magic.rite_seen", 0.15, [0, 1], "A rite seen where the art is a crime: this much, and a little more for each member.");
export const RITE_SEEN_EACH = knob("magic.rite_seen_each", 0.04, [0, 1], "RITE_SEEN_EACH in game/magic/rogue.ts");

const COVEN_NAMES = ["the Pale Hand", "the Grey Circle", "the Hollow Lantern", "the Ninth Door", "the Red Thread", "the Quiet Barrow", "the Ashen Ring", "the Night Choir"];

export const roguesOf = (realm: Realm): Record<string, Rogue> => (magicOf(realm).rogues ??= {});
export const covensOf = (realm: Realm): Coven[] => (magicOf(realm).covens ??= []);
export const peekRogues = (realm: Realm): Record<string, Rogue> => peekMagic(realm)?.rogues ?? {};
export const peekCovens = (realm: Realm): Coven[] => peekMagic(realm)?.covens ?? [];
const live = <T extends { ended?: unknown }>(xs: T[]): T[] => xs.filter((x) => !x.ended);

const kingdomOf = (realm: Realm, site: string): string | null => realm.settlements[site]?.kingdom ?? null;
const roguesIn = (realm: Realm, k: string | null): number => live(Object.values(peekRogues(realm))).filter((r) => kingdomOf(realm, r.site) === k).length;

/** Where a forbidden book can be had: a thieves' guild here, or a cursed ruin near. */
export const bookToBeHad = (realm: Realm, site: string): boolean => !!guildAt(realm, site) || magicPlacesNear(realm, site).some((m) => m.kind === "cursed");

/** The forbidden school a person works, and their rank in it. */
export function forbiddenArt(g: Pick<Gift, "schools"> | null): { school: string; rank: number } | null {
  const e = Object.entries(g?.schools ?? {}).filter(([sc, r]) => r > 0 && isForbiddenSchool(sc)).sort(([a, x], [b, y]) => y - x || a.localeCompare(b))[0];
  return e ? { school: e[0], rank: e[1] } : null;
}

/** A sorcery case against someone (N48), unless one is open: the accuser, witnesses. Returns whether one was opened. */
export function sorceryCase(ctx: LifeCtx, accused: PersonRow, accuser: string, site: string, day: number, witnesses: string[]): boolean {
  const id = `case:sorcery:${accused.id}`;
  if (ctx.store.records.has(id)) return false;
  ctx.store.records.put({ id, kind: "case", site, a: accuser, b: accused.id, since: day, status: "open", ended: null, data: { crime: "sorcery", accused: accused.id, accuser, witnesses: [...new Set([accuser, ...witnesses])].slice(0, 5) } });
  return true;
}

/** Make someone a rogue (or note it): their gift cell, the realm's list. */
export function makeRogue(ctx: LifeCtx, r: PersonRow, g: Gift, school: string, how: Rogue["how"], day: number): void {
  const st = roguesOf(ctx.realm);
  // A guild has a rogue out (N51 guilds): whoever works a forbidden art is no member of theirs.
  const fac = r.faction ? ctx.realm.factions[r.faction] : undefined;
  if (fac?.trade === "mages") put(ctx.store, r, { faction: null });
  put(ctx.store, r, { gift: giftCell({ ...g, role: "rogue", hidden: true, shown: g.shown ?? day }) });
  if (!st[r.id] || st[r.id]!.ended) st[r.id] = { name: r.name, site: r.site, school, since: day, how };
}

/**
 * A place's season for rogues and covens: someone comes by a book, rogues learn from theirs, a rogue founds a coven, covens swear more and
 * hold their rite. Run from magicSiteDay on the first day of a season (a day of its own for each place), the same lived or caught up.
 */
export function rogueSiteDay(ctx: LifeCtx, site: string, rows: PersonRow[], day: number): { read: string[]; founded: string[]; rites: string[]; seen: string[] } {
  const out = { read: [] as string[], founded: [] as string[], rites: [] as string[], seen: [] as string[] };
  const { realm, store } = ctx;
  const s = realm.settlements[site];
  if (!s) return out;
  const year = 4 * seasonDays();
  const k = kingdomOf(realm, site);
  const grownRow = (r: PersonRow) => r.job !== "child" && r.cls !== "slave" && !r.captive && isGrown(r.species, ageFrom(r.born_day, day));

  // ---- Rogues whose art took them over: corruption past the line ----
  for (const r of rows) {
    const g = giftOf(r);
    const art = forbiddenArt(g);
    if (!g || !art || g.role === "rogue" || (g.corruption ?? 0) < ROGUE_CORRUPTION()) continue;
    makeRogue(ctx, r, g, art.school, "corruption", day);
  }

  // ---- A forbidden book comes to someone ----
  const rogueHere = rows.some((r) => giftOf(r)?.role === "rogue");
  if (!rogueHere && roguesIn(realm, k) < ROGUES_PER_KINGDOM() && bookToBeHad(realm, site) && unitFor(realm.seed, "forbidden-book", site, day) < BOOK_CHANCE()) {
    const who = rows
      .filter((r) => grownRow(r) && !r.figure && !r.persona && !r.away)
      .filter((r) => {
        const g = giftOf(r);
        return !!g && g.gift >= 1 && g.role !== "hedge" && g.role !== "guild" && !forbiddenArt(g) && temperOf(r).honesty < 0.45;
      })
      .sort((a, b) => a.id.localeCompare(b.id))[0];
    if (who) {
      const g = giftOf(who)!;
      const school = unitFor(realm.seed, "book-school", who.id) < 0.65 ? "necromancy" : "blood";
      makeRogue(ctx, who, { ...g, schools: { ...g.schools, [school]: 1 }, book: day }, school, "book", day);
      const words = schoolById(school)?.words ?? school;
      const e = recordLifeEvent(realm, store, { kind: "forbidden-book", actor: who.id, site, day, key: `${who.id}:book`, details: `${who.name} came by a forbidden book of ${words}, and read it by night`, importance: 4, why: guildAt(realm, site) ? "bought from the thieves' guild" : "found in a cursed ruin" });
      learn(ctx, who.id, eventRef(e.id), { day, source: "saw", accuracy: 1 });
      addSecret(store, { site, day, key: `${who.id}:${school}`, data: { what: "gift", about: who.id, text: `${who.name} works ${words} in secret, from a forbidden book`, weight: 8, event: e.id } });
      out.read.push(who.id);
    }
  }

  // ---- Rogues learn from their book: a rank a year, as far as their gift goes ----
  for (const r of rows) {
    const g = giftOf(r);
    const art = forbiddenArt(g);
    if (!g || !art || g.role !== "rogue" || g.book === undefined || day - g.book < year || art.rank >= Math.min(4, g.gift + 1)) continue;
    put(store, r, { gift: giftCell({ ...g, schools: { ...g.schools, [art.school]: art.rank + 1 }, book: day }) });
  }

  // ---- A rogue of rank 2 gathers a coven ----
  const covens = covensOf(realm);
  for (const r of rows.filter((x) => giftOf(x)?.role === "rogue" && !x.away && x.death === null).sort((a, b) => a.id.localeCompare(b.id))) {
    const art = forbiddenArt(giftOf(r));
    if (!art || art.rank < 2 || live(covens).some((c) => c.leader === r.id)) continue;
    if (live(covens).filter((c) => kingdomOf(realm, c.site) === k).length >= COVENS_PER_KINGDOM()) break;
    if (unitFor(realm.seed, "coven", r.id, day) >= COVEN_CHANCE()) continue;
    const name = COVEN_NAMES.filter((n) => !covens.some((c) => c.name === n))[Math.floor(unitFor(realm.seed, "coven-name", r.id) * COVEN_NAMES.length) % Math.max(1, COVEN_NAMES.length - covens.length)] ?? `the Circle of ${r.name.split(" ")[0]}`;
    const c: Coven = { id: `coven:${r.id}:${day}`, name, site, leader: r.id, leaderName: r.name, school: art.school, members: [r.id], founded: day, rites: 0 };
    covens.push(c);
    put(store, r, { gift: giftCell({ ...giftOf(r)!, coven: c.id }) });
    recordLifeEvent(realm, store, { kind: "coven", actor: r.id, site, day, key: `${c.id}:founded`, details: `${r.name} gathered a coven, ${name}, round the forbidden art of ${schoolById(art.school)?.words ?? art.school}`, importance: 4, why: "a rogue's art wants followers" });
    out.founded.push(c.id);
  }

  // ---- Covens: swear the restless and faithless, teach the gifted, hold the season's rite ----
  for (const c of live(covens).filter((x) => x.site === site)) {
    const leader = store.people.get(c.leader);
    if (!leader || leader.death !== null || leader.away || leader.captive || leader.site !== site) {
      c.ended = { day, how: !leader || leader.death !== null ? "its rogue is dead" : "its rogue is gone" };
      realmNews(realm, day, site, "faith", `${cap(c.name)} in ${s.name} has scattered: ${c.ended.how}.`, 3, [c.name, s.name], { why: c.ended.how });
      continue;
    }
    c.members = c.members.filter((id) => store.people.get(id)?.death === null);
    const sworn = new Set(c.members);
    const fit = rows
      .filter((r) => !sworn.has(r.id) && grownRow(r) && !r.figure && !r.persona && !r.away && !(r.faction && realm.factions[r.faction]?.trade === "mages"))
      .filter((r) => outlookOf(r).mood <= -1 || (beliefOf(r)?.devotion ?? 0.5) < 0.25 || (giftOf(r)?.gift ?? 0) > 0)
      .sort((a, b) => unitFor(realm.seed, "coven-swear", a.id, day) - unitFor(realm.seed, "coven-swear", b.id, day));
    for (const r of fit.slice(0, Math.max(0, Math.min(COVEN_SWEARS(), COVEN_MOST() - c.members.length)))) {
      c.members.push(r.id);
      addSecret(store, { site, day, key: `${r.id}:${c.id}`, data: { what: "cult", about: r.id, others: [c.leader], text: `${r.name} is sworn to ${c.name}, a coven of ${schoolById(c.school)?.words ?? c.school}`, weight: 6 } });
      const g = giftOf(r);
      // The gifted are taught the art by the rogue (as an apprentice by a witch: a rank a season, game/magic/day.ts).
      put(store, r, g ? { gift: giftCell({ ...g, teacher: c.leader, coven: c.id, hidden: true }) } : {});
    }
    // The rite, by night.
    c.rites++;
    out.rites.push(c.id);
    const art = forbiddenArt(giftOf(leader));
    const lg = giftOf(leader);
    if (lg) put(store, leader, { gift: giftCell({ ...lg, corruption: Math.min(1, (lg.corruption ?? 0) + 0.05) }) });
    if (art?.school === "necromancy" && art.rank >= 3) realmNews(realm, day, site, "omen", `Graves near ${s.name} were found open, and the earth turned.`, 4, [s.name], { why: `${c.name}'s rite` });
    if (!forbiddenHere(realm, site, c.school, day) || c.found !== undefined) continue;
    if (unitFor(realm.seed, "rite-seen", c.id, day) >= RITE_SEEN() + RITE_SEEN_EACH() * c.members.length) continue;
    // Seen: the one who saw it denounces the rogue; the coven is out.
    const seer = rows.filter((r) => !sworn.has(r.id) && grownRow(r) && !r.away).sort((a, b) => (beliefOf(b)?.devotion ?? 0) - (beliefOf(a)?.devotion ?? 0) || a.id.localeCompare(b.id))[0];
    if (!seer) continue;
    c.found = day;
    const rogue = roguesOf(realm)[leader.id];
    if (rogue) rogue.known = day;
    if (lg) put(store, leader, { gift: giftCell({ ...giftOf(leader)!, hidden: false }) });
    const e = recordLifeEvent(realm, store, { kind: "rite", actor: seer.id, target: leader.id, site, day, key: `${c.id}:seen`, details: `${seer.name} saw ${c.name} at its rite by night, and named ${leader.name} as its witch`, importance: 6, witnesses: c.members.slice(0, 4), why: `${schoolById(c.school)?.words ?? c.school} is a crime here` });
    for (const w of [seer.id, leader.id]) learn(ctx, w, eventRef(e.id), { day, source: "saw", accuracy: 1 });
    sorceryCase(ctx, leader, seer.id, site, day, c.members.filter((m) => m !== leader.id));
    realmNews(realm, day, site, "faith", `A coven, ${c.name}, was found at its rite in ${s.name}; ${leader.name} is named a witch.`, 5, [c.name, s.name, leader.name], { why: "a rite seen" });
    out.seen.push(c.id);
  }

  // ---- Rogues no longer living here ----
  for (const [id, rg] of Object.entries(roguesOf(realm))) {
    if (rg.ended || rg.site !== site) continue;
    const r = store.people.get(id);
    if (!r || r.death !== null) rg.ended = { day, how: store.records.get(`case:sorcery:${id}`)?.data ? "burned or dead" : "dead" };
    else if (r.site !== site) rg.site = r.site;
  }
  return out;
}

/** Write a row and the copy in hand alike (a place's rows are read once for the season). */
function put(store: LifeCtx["store"], r: PersonRow, patch: Partial<PersonRow>): void {
  store.people.update(r.id, patch);
  Object.assign(r, patch);
}

const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** Old covens and rogues dropped from the realm's lists two years after they ended (the admin page keeps the rest). */
export function pruneRogues(realm: Realm, day: number): void {
  const st = peekMagic(realm);
  if (!st) return;
  const keep = 8 * seasonDays();
  if (st.covens) st.covens = st.covens.filter((c) => !c.ended || day - c.ended.day < keep);
  if (st.rogues) for (const [id, r] of Object.entries(st.rogues)) if (r.ended && day - r.ended.day >= keep) delete st.rogues[id];
}
