import type { PlayerState } from "../../npc/types.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { streamFor, unitFor, type Rng } from "../dice.js";
import { recordLifeEvent } from "../people/events.js";
import type { LifeCtx } from "../people/step.js";
import { transfer } from "../realm/ledger.js";
import { openPlayerCase } from "../law/player.js";
import { cast, type Cast } from "./cast.js";
import { forbiddenHere, giftOf, magicAt, rollGift, schoolById, spellById, spells } from "./model.js";
import { ENCHANT_WORDS, enchantItem, enchantmentOf, kindForSchool } from "./enchant.js";
import { guildTeacher, mageGuildAt } from "./guild.js";
import { seasonDays as seasonDaysOf } from "../weather.js";
import { knob } from "../../catalog/tuning.js";

/**
 * The player's magic (N51 step 7): a gift rolled at the start (low odds; or never), learned from a teacher (a hedge witch, for coin),
 * cast with MP and reagents, and hidden where it's banned: casting a forbidden school in sight of people is a case of sorcery, and
 * carrying a grimoire of it across a border where it's banned is contraband the toll finds.
 */
export interface PlayerMagic {
  gift: number;
  schools: Record<string, number>;
  corruption?: number;
}

export function magicOfPlayer(seed: number, p: PlayerState): PlayerMagic {
  p.society ??= {};
  return (p.society.magic ??= { gift: rollGift(seed, "player"), schools: {} }) as PlayerMagic;
}

/** A teacher here: the place's hedge witch (another people's wise one), else the master of its mages' guild, who teaches only members. */
export function teacherAt(ctx: LifeCtx, site: string): PersonRow | null {
  const rows = (ctx.store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null);
  const witch = rows.find((r) => giftOf(r)?.role === "hedge");
  if (witch) return witch;
  const g = mageGuildAt(ctx.realm, site);
  return g ? guildTeacher(rows.filter((r) => !r.away), g) : null;
}

/** Repute with a people (N54 D3) they want before one of their wise ones teaches an outsider their own magic. */
export const PEOPLE_TEACH_TRUST = knob("magic.people_teach_trust", 10, [0, 40], "Repute with a people (N54 D3) they want before one of their wise ones teaches an outsider their own magic.", { int: true });

/** Why a teacher won't teach the player a school, or null: a guild teaches its own; a people's magic is taught by them, to friends. */
export function wontTeach(ctx: LifeCtx, p: PlayerState, t: PersonRow, school: string): string | null {
  const g = giftOf(t);
  if (g?.role === "guild") {
    const fac = t.faction ? ctx.realm.factions[t.faction] : undefined;
    if ((p.society?.magic as { guild?: string } | undefined)?.guild !== t.faction) return `${fac?.name ?? "The guild"} teaches only its own. Join it first.`;
  }
  const sc = schoolById(school);
  if (sc?.people) {
    if (t.species !== sc.people) return `Only their own people teach ${sc.words}.`;
    const trust = ((p.society?.peoples ?? {}) as Record<string, number>)[sc.people] ?? 0;
    if (trust < PEOPLE_TEACH_TRUST()) return `${t.name} won't teach ${sc.words} to someone their people don't yet trust.`;
  }
  return null;
}

/** Learn a spell from a teacher: the gift to hold it, the teacher's rank in its school, and coin. */
export function learnSpell(ctx: LifeCtx, p: PlayerState, site: string, spellId: string, day: number): string[] {
  const m = magicOfPlayer(ctx.realm.seed, p);
  const sp = spellById(spellId);
  const t = teacherAt(ctx, site);
  if (!sp) return ["No such spell."];
  if (!t) return ["There's nobody here to teach you."];
  if (m.gift <= 0) return [`${t.name} looks at you a long while. "There's nothing in you to teach, I'm afraid."`];
  if ((giftOf(t)?.schools[sp.school] ?? 0) < sp.rank) return [`${t.name} doesn't know ${sp.name}.`];
  const no = wontTeach(ctx, p, t, sp.school);
  if (no) return [no];
  if (sp.rank > m.gift + 1) return [`${sp.name} is beyond your gift.`];
  const fee = 20 * sp.rank;
  if (p.money < fee) return [`${t.name} wants ${fee} copper for the teaching.`];
  transfer(ctx.realm, "player", `s:${site}`, fee, `taught ${sp.name} by ${t.name}`, p, day);
  m.schools[sp.school] = Math.max(m.schools[sp.school] ?? 0, sp.rank);
  return [`${t.name} teaches you ${sp.name}. It takes the better part of a day.`];
}

/** The player casts. Where the school is forbidden and people see it, a sorcery case opens against them. */
export function playerCast(ctx: LifeCtx, p: PlayerState, spellId: string, site: string, day: number, hour: number, onlookers: string[], target: Parameters<typeof cast>[3] = null, rng: Rng = streamFor(ctx.realm.seed, "player-cast", day, hour)): Cast & { caseId?: string } {
  const m = magicOfPlayer(ctx.realm.seed, p);
  const sp = spellById(spellId);
  const caster = { mp: p.mp ?? 0, hp: p.hp, maxHp: p.maxHp, inventory: p.inventory, illness: p.illness ?? null, injuries: p.injuries ?? [], schools: m.schools, corruption: m.corruption ?? 0 };
  const r = cast(ctx, caster, spellId, target ?? caster, site, rng);
  p.mp = caster.mp;
  p.hp = caster.hp;
  m.corruption = caster.corruption;
  if (target === null && r.healed) p.hp = caster.hp;
  if (!sp || !r.ok && !r.misfire) return r;
  if (forbiddenHere(ctx.realm, site, sp.school, day) && onlookers.length > 0) {
    recordLifeEvent(ctx.realm, ctx.store, { kind: "spell", actor: "player", site, day, hour, key: `player:${spellId}:${day}:${hour}`, details: `${p.name} was seen working ${schoolById(sp.school)?.words ?? "magic"}`, importance: 5, witnesses: onlookers });
    const caseId = openPlayerCase(ctx, p, "sorcery", site, day, onlookers);
    return { ...r, lines: [...r.lines, "People saw. Here, that's sorcery."], caseId };
  }
  return r;
}

/**
 * Crossing into another kingdom (N51 step 7, N47's checkpoints): a grimoire of a school banned there is contraband. The toll looks through
 * the player's pack (more carefully under a crackdown): found, it's taken and there's a case.
 */
export function borderCheck(ctx: LifeCtx, p: PlayerState, from: string, to: string, day: number): string[] {
  const a = ctx.realm.settlements[from]?.kingdom;
  const b = ctx.realm.settlements[to]?.kingdom;
  if (!a || !b || a === b) return [];
  const books = Object.keys(p.inventory ?? {}).filter((k) => k.startsWith("grimoire") && (p.inventory![k] ?? 0) > 0);
  const m = p.society?.magic as PlayerMagic | undefined;
  const lines: string[] = [];
  const banned = Object.keys(m?.schools ?? {}).filter((sc) => forbiddenHere(ctx.realm, to, sc, day));
  if (banned.length > 0) lines.push(`In ${ctx.realm.kingdoms[b]!.name}, ${banned.map((sc) => schoolById(sc)?.words ?? sc).join(" and ")} is forbidden. Best keep what you know to yourself here.`);
  for (const k of books) {
    if (unitFor(ctx.realm.seed, "toll-search", day, k) >= 0.6) continue;
    p.inventory![k] = 0;
    openPlayerCase(ctx, p, "sorcery", to, day, []);
    lines.push(`The toll men go through your pack and find the ${k}. They take it, and take your name.`);
  }
  return lines;
}

export { spells };

/** Forbidden books the player could read (N51 rogues): a grimoire of each forbidden school they carry. */
export const BOOKS: Record<string, string> = { grimoire_necromancy: "necromancy", grimoire_blood: "blood" };
/** What reading one does: a rank a season at most, and a mark on whoever reads it. */
export const BOOK_CORRUPTION = knob("magic.book_corruption", 0.1, [0, 1], "What reading one does: a rank a season at most, and a mark on whoever reads it.");
export const BOOK_STRIKES = knob("magic.book_strikes", 0.25, [0, 1], "BOOK_STRIKES in game/magic/player.ts");

/** The forbidden books in the player's pack. */
export const booksOf = (p: PlayerState): string[] => Object.keys(BOOKS).filter((k) => (p.inventory?.[k] ?? 0) > 0);

/**
 * The player reads a forbidden book (N51 decision 4, "a forbidden book"): with the gift, its art to the next rank (as far as the gift
 * goes, a rank a season), a mark that stays (corruption), and a chance the reading turns on them. Without the gift, the words are only
 * words. Read where the art is a crime with people looking, it is a sorcery case.
 */
export function readBook(ctx: LifeCtx, p: PlayerState, book: string, site: string, day: number, onlookers: string[], rng: Rng): { ok: boolean; lines: string[]; caseId?: string } {
  const school = BOOKS[book];
  if (!school || (p.inventory?.[book] ?? 0) <= 0) return { ok: false, lines: ["You have no such book."] };
  const m = magicOfPlayer(ctx.realm.seed, p) as PlayerMagic & { readBook?: number };
  const words = schoolById(school)?.words ?? school;
  if (m.gift <= 0) return { ok: false, lines: [`You turn the pages of the ${words} book by candlelight. The letters crawl, and mean nothing to you.`] };
  const season = seasonDaysOf();
  if (m.readBook !== undefined && day - m.readBook < season) return { ok: false, lines: ["You've taken all you can from it for now. The rest won't come yet."] };
  const rank = m.schools[school] ?? 0;
  if (rank >= Math.min(4, m.gift + 1)) return { ok: false, lines: ["There's nothing more in it that your gift can hold."] };
  m.readBook = day;
  m.schools[school] = rank + 1;
  m.corruption = Math.min(1, Math.round(((m.corruption ?? 0) + BOOK_CORRUPTION()) * 100) / 100);
  const lines = [`You read the ${words} book through the night. By dawn you know it to rank ${rank + 1}, and something of it knows you.`];
  if (rng() < BOOK_STRIKES()) {
    const hurt = Math.max(1, Math.round(p.maxHp * 0.15));
    p.hp = Math.max(1, p.hp - hurt);
    lines.push(`A page bites back: you wake on the floor, cold to the bone (−${hurt} HP).`);
  }
  if (forbiddenHere(ctx.realm, site, school, day) && onlookers.length > 0) {
    recordLifeEvent(ctx.realm, ctx.store, { kind: "spell", actor: "player", site, day, key: `player:book:${day}`, details: `${p.name} was seen poring over a book of ${words}`, importance: 5, witnesses: onlookers });
    const caseId = openPlayerCase(ctx, p, "sorcery", site, day, onlookers);
    return { ok: true, lines: [...lines, "People saw what you were reading. Here, that's sorcery."], caseId };
  }
  return { ok: true, lines };
}

/** What a hedge witch charges to bless something (N51 magical things). */
export const BLESS_FEE = knob("magic.bless_fee", 80, [0, 320], "What a hedge witch charges to bless something (N51 magical things).", { int: true });

/** What the teacher here could enchant for the player: their best school that enchants, and the slot it goes in. */
export function witchEnchantOffer(ctx: LifeCtx, p: PlayerState, site: string): { teacher: PersonRow; school: string; rank: number; slot: "weapon" | "armor"; key: string } | null {
  const t = teacherAt(ctx, site);
  const g = t ? giftOf(t) : null;
  if (!t || !g) return null;
  const best = Object.entries(g.schools)
    .filter(([sc, r]) => r >= 2 && kindForSchool(sc))
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))[0];
  if (!best) return null;
  const slot = kindForSchool(best[0]) === "keen" ? "weapon" : "armor";
  const key = p.equipment?.[slot];
  if (!key || enchantmentOf(ctx.realm, key)) return null;
  return { teacher: t, school: best[0], rank: best[1], slot, key };
}

/** A hedge witch enchants what the player wears (a blessing on their armour): for coin, by the witch's rank and the place's strength. */
export function enchantByWitch(ctx: LifeCtx, p: PlayerState, site: string, day: number): string[] {
  const o = witchEnchantOffer(ctx, p, site);
  if (!o) return ["There's nobody here who could work anything into what you're wearing, or it's worked already."];
  if (p.money < BLESS_FEE()) return [`${o.teacher.name} wants ${BLESS_FEE()} copper for it.`];
  const power = o.rank - 1 + (magicAt(ctx.realm, site, o.school) >= 1.3 ? 1 : 0);
  const k = enchantItem(ctx.realm, ctx.store, o.key, { holder: "player", holderName: p.name, school: o.school, power, by: o.teacher.id, byName: o.teacher.name, day, site });
  if (!k) return ["The working won't take."];
  transfer(ctx.realm, "player", `s:${site}`, BLESS_FEE(), `${o.teacher.name} enchanted the player's gear`, p, day);
  const n = p.inventory[o.key] ?? 0;
  if (n > 0 && k !== o.key) {
    p.inventory[o.key] = n - 1;
    if (p.inventory[o.key] === 0) delete p.inventory[o.key];
    p.inventory[k] = (p.inventory[k] ?? 0) + 1;
  }
  (p.equipment ??= {})[o.slot] = k;
  return [`${o.teacher.name} works ${schoolById(o.school)?.words ?? o.school} into it, half the night, muttering. It's ${ENCHANT_WORDS[kindForSchool(o.school)!]} now.`];
}
