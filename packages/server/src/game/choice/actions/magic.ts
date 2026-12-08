import { mayFight } from "../guards.js";
import { scored } from "../score.js";
import type { ActionDef, ChoiceCtx, MagicCtx, Option, Other } from "../types.js";
import { W } from "../weights.js";
import { nerve } from "./social.js";

/**
 * Casting (N51 decision 7, through N38): a mage among the townsfolk works a spell they know when it's worth more than the day as it would
 * go. Three kinds of reason: **tend the sick** (a healing spell where a sickness is in the place: the sick are nursed a day, N61), **curse
 * a rival** (a harming spell at someone they hold a grudge against, if their nature lets them: a dishonest temper, or an art that has them;
 * counted with the place's fights), and **ward or bless** (a warding or growing spell for the neighbours, for a little coin). Only a rogue
 * (game/magic/rogue.ts) works an art that is a crime here, and it costs them nerve: seen, it is a sorcery case. The cast itself (cost,
 * risk, misfire, corruption, the case) is the host's, through game/magic/cast.ts `npcCast`.
 */
type Spell = MagicCtx["spells"][number];
const spellOf = (ctx: ChoiceCtx, o: Option): Spell | undefined => ctx.magic?.spells.find((s) => s.id === o.item);
const them = (ctx: ChoiceCtx, o: Option): Other | undefined => ctx.present.find((p) => p.id === o.target);
const HARM = new Set(["curse", "damage"]);
const HEAL = new Set(["heal", "cure"]);
const BLESS = new Set(["ward_place", "grow"]);

/** The spell they'd reach for, of a kind: a crime only for a rogue (who prefers their own art), else the highest-ranked open one. */
function pick(m: MagicCtx, kinds: ReadonlySet<string>): Spell | undefined {
  const fit = m.spells.filter((s) => kinds.has(s.kind) && (m.rogue || !s.crime));
  return fit.sort((a, b) => Number(m.rogue && b.crime) - Number(m.rogue && a.crime) || a.id.localeCompare(b.id))[0];
}

export const castSpell: ActionDef = {
  id: "cast",
  grain: "day",
  who: "townsfolk",
  available: (ctx) => {
    const m = ctx.magic;
    if (!m || m.spells.length === 0) return [];
    const out: Option[] = [];
    const heal = pick(m, HEAL);
    if (heal && m.sickHere) out.push({ action: "cast", item: heal.id });
    const harm = pick(m, HARM);
    if (harm && mayFight(ctx)) for (const p of ctx.present.filter((x) => x.hate >= 0.3 && !x.protected).slice(0, 2)) out.push({ action: "cast", item: harm.id, target: p.id, place: p.place });
    const bless = pick(m, BLESS);
    if (bless) out.push({ action: "cast", item: bless.id });
    return out;
  },
  score: (ctx, o) => {
    const sp = spellOf(ctx, o)!;
    const m = ctx.magic!;
    const t = ctx.traits;
    const crime = sp.crime ? ([["if it's seen, it's sorcery", -0.15 - 0.1 * Math.min(3, ctx.present.length)]] as Array<[string, number]>) : [];
    if (HEAL.has(sp.kind))
      return scored(["the sick need tending", 0.45], m.hedge && ["the place looks to its healer", 0.25], ["kind-hearted", (t.forgiveness - 0.5) * 0.4], ["paid for it", ctx.broke ? 0.25 : 0.1], ...crime);
    if (HARM.has(sp.kind)) {
      const p = them(ctx, o)!;
      return scored(
        [`grudge vs ${p.name}`, W.grudge * 0.8 * Math.min(1.5, p.hate)],
        ["dishonest", (0.5 - t.honesty) * 0.8],
        ["hot temper", (t.temper - 0.5) * 0.4],
        m.corruption > 0 && ["the art has them", m.corruption * 0.6],
        ...nerve(ctx, p, 0.6),
        ["dark work", -0.45],
        ...crime,
      );
    }
    return scored(["neighbours pay for a warding", 0.25], ["ambition", 0.2 * t.ambition], ctx.broke && ["broke", W.broke], ...crime);
  },
  apply: (ctx, o, why, host) => {
    const sp = spellOf(ctx, o)!;
    const p = them(ctx, o);
    const seen = ctx.present.filter((x) => x.id !== p?.id).map((x) => x.id);
    if (HARM.has(sp.kind) && p) {
      host.deed({ kind: "spell", actor: ctx.who, target: p.id, details: `${ctx.name} worked ${sp.name} on ${p.name}`, importance: 4, why, cast: { spell: sp.id }, onTarget: { fear: 15, trust: -15, affection: -10 }, grievance: 0.4, settles: 0.4, harm: 2, witnesses: seen });
      return { intent: { kind: "cast", target: p.id } };
    }
    const what = HEAL.has(sp.kind) ? `tended the sick with ${sp.name}` : sp.kind === "grow" ? `worked ${sp.name} over the fields` : `worked ${sp.name} on a neighbour's door`;
    host.deed({ kind: "spell", actor: ctx.who, details: `${ctx.name} ${what}`, importance: HEAL.has(sp.kind) ? 3 : 2, why, cast: { spell: sp.id }, coin: HEAL.has(sp.kind) ? 6 : 4, witnesses: seen });
    return { intent: { kind: "cast" } };
  },
};
