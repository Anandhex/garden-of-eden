import type { PlayerState } from "../../npc/types.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { Rng } from "../dice.js";
import { outbreakAt } from "../epidemic/model.js";
import type { LifeCtx } from "../people/step.js";
import { transfer } from "../realm/ledger.js";
import { seasonDays } from "../weather.js";
import { cast } from "./cast.js";
import { bestRank, guildTeacher, mageGuildAt, mageRank } from "./guild.js";
import { healersAt } from "./hire.js";
import { forbiddenHere, giftOf, schoolById, spellById, type Spell } from "./model.js";
import { magicOfPlayer, teacherAt } from "./player.js";
import { knob } from "../../catalog/tuning.js";

/**
 * The player and the mages' guild, and mages for hire (N51). The gifted player may **join** a city's guild (a fee), be taught by its
 * masters, sit its **trial** once a season for the next rank in a school they know, and take the guild's **work**: a day hired out
 * (tending the sick where there's a sickness, which nurses it; warding, lamps and copying otherwise), paid by their rank. Anyone may
 * **hire** a mage of the place (its hedge witch or a guild master) to work a healing spell on them.
 */
export const JOIN_FEE = knob("magic.join_fee", 100, [0, 400], "The player and the mages' guild, and mages for hire (N51). The gifted player may **join** a city's guild (a fee), be taught by its masters, sit its **trial** once a season for the next rank in a school they know, and take the guild's...", { int: true });
export const TRIAL_FEE = knob("magic.trial_fee", 50, [0, 200], "TRIAL_FEE in game/magic/guildPlayer.ts", { int: true });
/** What the guild pays a member for a day's work, a rank. */
export const WORK_PAY = knob("magic.work_pay", 12, [0, 48], "What the guild pays a member for a day's work, a rank.", { int: true });
/** What a mage charges to work a spell for someone, a rank of the spell. */
export const HIRE_FEE = knob("magic.hire_fee", 15, [0, 60], "What a mage charges to work a spell for someone, a rank of the spell.", { int: true });

export interface PlayerGuild {
  guild?: string;
  joined?: number;
  lastTrial?: number;
  lastWork?: number;
}
const guildOfPlayer = (seed: number, p: PlayerState) => magicOfPlayer(seed, p) as ReturnType<typeof magicOfPlayer> & PlayerGuild;

const rowsOf = (ctx: LifeCtx, site: string) => (ctx.store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && !r.away);

/** Is the player a member of the guild that works this place? */
export function memberHere(ctx: LifeCtx, p: PlayerState, site: string): boolean {
  const g = mageGuildAt(ctx.realm, site);
  return !!g && (p.society?.magic as PlayerGuild | undefined)?.guild === g.id;
}

export function joinGuild(ctx: LifeCtx, p: PlayerState, site: string, day: number): string[] {
  const g = mageGuildAt(ctx.realm, site);
  if (!g) return ["There's no mages' guild here."];
  const m = guildOfPlayer(ctx.realm.seed, p);
  if (m.guild === g.id) return [`You're already of ${g.name}.`];
  if (m.gift <= 0) return [`${g.name}'s examiner holds your hands a long while. "Nothing. I'm sorry."`];
  if (forbiddenHere(ctx.realm, site, "healing", day) && forbiddenHere(ctx.realm, site, "fire", day)) return [`${g.name} keeps its doors shut to strangers while the law is what it is.`];
  if (p.money < JOIN_FEE()) return [`${g.name} asks ${JOIN_FEE()} copper of those who join.`];
  transfer(ctx.realm, "player", `f:${g.id}`, JOIN_FEE(), `the player joined ${g.name}`, p, day);
  m.guild = g.id;
  m.joined = day;
  return [`You put your name in ${g.name}'s book. Its masters will teach you now, and it will find you work.`];
}

/** The rank the guild can test the player to in a school: one above theirs, as far as their gift and the examiner go. */
export function trialOffer(ctx: LifeCtx, p: PlayerState, site: string, school: string): { examiner: PersonRow; rank: number } | null {
  const g = mageGuildAt(ctx.realm, site);
  const m = p.society?.magic as (PlayerGuild & { gift: number; schools: Record<string, number> }) | undefined;
  if (!g || !m || m.guild !== g.id) return null;
  const rank = m.schools[school] ?? 0;
  const examiner = guildTeacher(rowsOf(ctx, site), g);
  if (!examiner || rank < 1 || rank >= Math.min(4, m.gift + 1) || bestRank(giftOf(examiner)) <= rank) return null;
  return { examiner, rank: rank + 1 };
}

export function guildTrial(ctx: LifeCtx, p: PlayerState, site: string, school: string, day: number, rng: Rng): { ok: boolean; lines: string[] } {
  const m = guildOfPlayer(ctx.realm.seed, p);
  const g = mageGuildAt(ctx.realm, site);
  if (!g || m.guild !== g.id) return { ok: false, lines: ["Only the guild's own sit its trials."] };
  if (m.lastTrial !== undefined && day - m.lastTrial < seasonDays()) return { ok: false, lines: ["One trial a season: come back when the season turns."] };
  const o = trialOffer(ctx, p, site, school);
  if (!o) return { ok: false, lines: [`Nobody here can test you higher in ${schoolById(school)?.words ?? school}.`] };
  if (p.money < TRIAL_FEE()) return { ok: false, lines: [`The trial costs ${TRIAL_FEE()} copper.`] };
  transfer(ctx.realm, "player", `f:${g.id}`, TRIAL_FEE(), `the player's trial at ${g.name}`, p, day);
  m.lastTrial = day;
  const passed = rng() < 0.35 + 0.1 * m.gift - 0.05 * (o.rank - 1);
  if (!passed) return { ok: true, lines: [`${o.examiner.name} watches you work ${schoolById(school)?.words ?? school} until you falter. "Not yet. Next season."`] };
  m.schools[school] = o.rank;
  return { ok: true, lines: [`${o.examiner.name} nods at last. You are a ${mageRank(o.rank)} of ${g.name} in ${schoolById(school)?.words ?? school}.`] };
}

/** A day of the guild's work for a member: tending the sick if there's a sickness (and they heal), else lesser work. Paid by rank. */
export function guildWork(ctx: LifeCtx, p: PlayerState, site: string, day: number): { ok: boolean; lines: string[] } {
  const m = guildOfPlayer(ctx.realm.seed, p);
  const g = mageGuildAt(ctx.realm, site);
  if (!g || m.guild !== g.id) return { ok: false, lines: ["The guild hires out its own."] };
  if (m.lastWork === day) return { ok: false, lines: ["You've done the guild's work for today."] };
  const rank = Math.max(1, bestRank(m));
  const o = outbreakAt(ctx.realm, site);
  const heals = (m.schools.healing ?? 0) >= 1 && !forbiddenHere(ctx.realm, site, "healing", day);
  let what: string;
  if (o && heals) {
    o.nursed = { until: Math.max(o.nursed?.until ?? 0, day + 1), herbs: o.nursed?.herbs ?? false, by: "player" };
    what = "The guild sends you to tend the sick: a long day of fevers and bad air";
  } else what = ["The guild sends you to renew the wards on a merchant's strongroom", "The guild has you copying a grimoire in a cold room", "The guild sends you to light the lamps that never go out"][day % 3]!;
  m.lastWork = day;
  const pay = WORK_PAY() * rank;
  const got = transfer(ctx.realm, `f:${g.id}`, "player", pay, `the player's work for ${g.name}`, p, day);
  return { ok: true, lines: [`${what}. ${got > 0 ? `${g.name} pays you ${got} copper.` : `${g.name} has no coin for you this time.`}`] };
}

/** The healing spells a mage here could be hired to work on the player, and who. */
export function hireOffers(ctx: LifeCtx, site: string): Array<{ mage: PersonRow; spell: Spell; fee: number }> {
  const rows = rowsOf(ctx, site);
  const mages = [...new Set([teacherAt(ctx, site), ...healersAt(rows)].filter((x): x is PersonRow => !!x))];
  const out: Array<{ mage: PersonRow; spell: Spell; fee: number }> = [];
  for (const id of ["mend", "cure_fever"]) {
    const sp = spellById(id);
    const mage = sp ? mages.find((r) => (giftOf(r)?.schools[sp.school] ?? 0) >= sp.rank) : undefined;
    if (sp && mage) out.push({ mage, spell: sp, fee: HIRE_FEE() * sp.rank });
  }
  return out;
}

/** Hire a mage of the place to work a healing spell on the player (the mage's own strength; their own risk). */
export function hireMage(ctx: LifeCtx, p: PlayerState, site: string, spellId: string, day: number, rng: Rng): { ok: boolean; lines: string[] } {
  const o = hireOffers(ctx, site).find((x) => x.spell.id === spellId);
  if (!o) return { ok: false, lines: ["Nobody here can work that for you."] };
  if (forbiddenHere(ctx.realm, site, o.spell.school, day)) return { ok: false, lines: [`${o.mage.name} shakes their head: "Not here. Not with the law as it is."`] };
  if (o.spell.effect.kind === "cure" && !p.illness) return { ok: false, lines: ["There's nothing in you to drive out."] };
  if (p.money < o.fee) return { ok: false, lines: [`${o.mage.name} wants ${o.fee} copper.`] };
  const g = giftOf(o.mage)!;
  const target = { hp: p.hp, maxHp: p.maxHp, illness: p.illness ?? null, injuries: p.injuries ?? [] };
  // The mage brings what the spell needs (their herbs are in the fee).
  const caster = { mp: 99, hp: 20, maxHp: 20, schools: g.schools, inventory: Object.fromEntries((o.spell.cost.reagents ?? []).map((x) => [x.item, x.qty])) };
  const r = cast(ctx, caster, o.spell.id, target, site, rng);
  const guild = o.mage.faction ? mageGuildAt(ctx.realm, site) : undefined;
  transfer(ctx.realm, "player", guild && guild.id === o.mage.faction ? `f:${guild.id}` : `s:${site}`, o.fee, `the player hired ${o.mage.name}`, p, day);
  p.hp = target.hp;
  p.illness = target.illness;
  return { ok: true, lines: [`You pay ${o.mage.name} ${o.fee} copper. ${r.ok ? r.lines[0] : `${o.spell.name} slips away from them; they shrug and keep the fee.`}`] };
}
