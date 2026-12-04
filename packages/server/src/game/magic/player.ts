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
export const PEOPLE_TEACH_TRUST = 10;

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
    if (trust < PEOPLE_TEACH_TRUST) return `${t.name} won't teach ${sc.words} to someone their people don't yet trust.`;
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

/** What a hedge witch charges to bless something (N51 magical things). */
export const BLESS_FEE = 80;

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
  if (p.money < BLESS_FEE) return [`${o.teacher.name} wants ${BLESS_FEE} copper for it.`];
  const power = o.rank - 1 + (magicAt(ctx.realm, site, o.school) >= 1.3 ? 1 : 0);
  const k = enchantItem(ctx.realm, ctx.store, o.key, { holder: "player", holderName: p.name, school: o.school, power, by: o.teacher.id, byName: o.teacher.name, day, site });
  if (!k) return ["The working won't take."];
  transfer(ctx.realm, "player", `s:${site}`, BLESS_FEE, `${o.teacher.name} enchanted the player's gear`, p, day);
  const n = p.inventory[o.key] ?? 0;
  if (n > 0 && k !== o.key) {
    p.inventory[o.key] = n - 1;
    if (p.inventory[o.key] === 0) delete p.inventory[o.key];
    p.inventory[k] = (p.inventory[k] ?? 0) + 1;
  }
  (p.equipment ??= {})[o.slot] = k;
  return [`${o.teacher.name} works ${schoolById(o.school)?.words ?? o.school} into it, half the night, muttering. It's ${ENCHANT_WORDS[kindForSchool(o.school)!]} now.`];
}
