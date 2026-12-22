import type { SocietyAction, SocietyRow } from "@garden-of-eden/shared";
import { playerPractice, playerTrial } from "../../npc/growth.js";
import { skillLevel, type Skill } from "../../npc/skills.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { SavedWorld } from "../save.js";
import { knob } from "../../catalog/tuning.js";
import { config } from "../../config.js";
import { adjustRel, viewOf, warmth as warmthOf } from "../chatter/rel.js";
import { unitFor } from "../dice.js";
import { purseOfRow } from "../estates/state.js";
import { recordEvent } from "../events.js";
import { formatMoney } from "../money.js";
import { ageFrom } from "../people/rules.js";
import type { LifeCtx } from "../people/step.js";
import { fill } from "../road/needs.js";
import type { Good } from "../trade/goods.js";
import { addStock, wageAt } from "../trade/model.js";

/**
 * Steady work (N120). A player could dig a ditch for a day, but not have a job. Now a smith, a baker, an innkeeper or a farmer who can
 * carry a hand takes one on: a real person of the place, who pays out of their own household's purse and owes it when the purse is empty.
 * They go in when they like, by the morning. Days worked make them better at the trade and dearer to the one they work for, and the wage
 * goes up; what they made is on the market's stalls. Stay away a week and somebody else has the place.
 */
export const JOB = {
  away: knob("job.away_days", 7, [1, 60], "Days a player may stay away from steady work before the place is given to somebody else.", { int: true }),
  useful: knob("job.hand_days", 10, [1, 200], "Days worked before a new hand counts as a hand, with a better wage.", { int: true }),
  right: knob("job.right_days", 30, [2, 400], "Days worked before a hand is the one they rely on, with the best wage.", { int: true }),
};

export interface SteadyJob {
  site: string;
  /** Who they work for. */
  who: string;
  name: string;
  trade: string;
  since: number;
  /** The last day worked (or the day they were taken on). */
  last: number;
  days: number;
  /** Copper not yet paid. */
  owed: number;
}

interface Trade {
  /** "in the smithy" */
  at: string;
  skill?: Skill;
  makes?: [Good, number];
  day: readonly string[];
}

const TRADES: Record<string, Trade> = {
  smith: { at: "at the forge", skill: "smithing", makes: ["tools", 0.3], day: ["You work the bellows until your arms are somebody else's. In the afternoon you're let to strike.", "Nails, all day. Four blows and a turn. By evening some of them are straight."] },
  baker: { at: "in the bakehouse", skill: "haggling", makes: ["bread", 2], day: ["Flour in your eyes by dawn. When you come out the street smells of what you did.", "You burn one tray, and are told about it by three people."] },
  innkeeper: { at: "at the inn", skill: "speechcraft", makes: ["ale", 0.6], day: ["Barrels up, slops down, and everybody's troubles told to you over the counter.", "You carry eleven bowls at once, and would like somebody to have seen."] },
  farmer: { at: "in the fields", skill: "animal_handling", makes: ["grain", 1], day: ["The row goes to the hedge, and then there's the next row.", "The ox knows the work and you don't. By noon you've agreed to follow it."] },
  weaver: { at: "at the loom", makes: ["cloth", 0.15], day: ["Over, under, beat. You find your lips are moving.", "You wind wool until your thumbs are slick with it."] },
  carpenter: { at: "in the woodyard", makes: ["timber", 0.6], day: ["You hold the other end of things. It turns out there's a right way to do it.", "Shavings to the ankle. The joint fits at the third try."] },
  potter: { at: "at the wheel", day: ["You wedge clay all morning. In the afternoon you make something that might be a bowl.", "The kiln wants feeding every hour, like a child."] },
  tailor: { at: "at the cutting table", day: ["You sew one long seam and unpick it, and sew it.", "Pins in your mouth, so for once you listen."] },
  cobbler: { at: "at the last", makes: ["leather", 0.1], day: ["Awl, thread, wax. Your palm has a hole in it by evening, but so does the shoe, in the right places.", "Every shoe that comes in has a person's whole walk in it."] },
  merchant: { at: "at the stall", skill: "haggling", day: ["You learn what a thing costs, and then what it's sold for.", "Three people pick up the same pot, and put it down. The fourth buys it."] },
  stallholder: { at: "at the stall", skill: "haggling", day: ["You call the prices until your voice goes.", "It rains on the awning, and you watch the street go by under it."] },
  herbalist: { at: "among the herbs", skill: "herbalism", makes: ["herbs", 0.3], day: ["You strip leaves from stalks. Your hands smell of it, bitter and green, all night.", "You're told what each one is for, and what too much of it is for."] },
  fisher: { at: "on the water", skill: "fishing", makes: ["meat", 0.3], day: ["Nets out, nets in, and your hands too cold to feel the knots.", "Nothing until noon, and then everything at once."] },
  hunter: { at: "in the woods", skill: "hunting", makes: ["meat", 0.3], day: ["You walk behind, and put your feet where theirs were.", "A whole day of being quiet. You didn't know you talked to yourself."] },
};

export const JOB_OPS = ["takejob", "gotowork", "quitjob"] as const;
const RANKS = ["the new hand", "a hand", "the one they rely on"] as const;

interface Here {
  ctx: LifeCtx;
  world: SavedWorld;
  site: string;
}
interface Out {
  ok: boolean;
  lines: string[];
  hours?: number;
  /** Where the day is spent (`front:<building>`), so the player is seen there. */
  spot?: string;
}

const first = (name: string): string => name.split(" ")[0]!;
export const jobOf = (world: Pick<SavedWorld, "player">): SteadyJob | undefined => world.player.society?.job as SteadyJob | undefined;
export const rankOf = (j: Pick<SteadyJob, "days">): 0 | 1 | 2 => (j.days >= JOB.right() ? 2 : j.days >= JOB.useful() ? 1 : 0);
/** What a day there pays: the place's going wage, and more for a hand who knows the work. */
export const wageOf = (ctx: Pick<LifeCtx, "realm">, j: Pick<SteadyJob, "site" | "days">): number => Math.max(2, Math.round(wageAt(ctx.realm, j.site) * [1.25, 1.75, 2.5][rankOf(j)]!)) + rankOf(j);

/** Why the work is over, or null while it is still theirs. */
export function lostJob(ctx: LifeCtx, world: Pick<SavedWorld, "player" | "day">, j: SteadyJob): string | null {
  const r = ctx.store.people.get(j.who);
  if (!r || r.death !== null) return `${j.name} is dead, and the work with them.`;
  if (r.site !== j.site || r.captive) return `${j.name} is gone from here, and the work with them.`;
  if (r.job !== j.trade) return `${j.name} has given up the trade.`;
  if (world.day - j.last > JOB.away()) return `You stayed away too long: ${j.name} has given your place to somebody else.`;
  return null;
}

const act = (op: string, label: string, args: Record<string, string>, why: string, enabled = true): SocietyAction => ({ id: `deed:${op}:${Object.values(args).join(":")}`, label, op, args, enabled, why });

/** Who here would take a hand on this week: people of a trade whose household can carry a wage and who have nothing against the player. */
function masters(h: Here): PersonRow[] {
  const { store, realm } = h.ctx;
  const day = h.world.day;
  const week = Math.floor(day / 7);
  return (store.people.loadSite(h.site, "full") as PersonRow[])
    .filter((r) => r.death === null && !r.away && !r.captive && !r.master_id && r.home !== null && r.job in TRADES && ageFrom(r.born_day, day) >= 20 && (purseOfRow(realm, r)?.coin ?? Infinity) >= 8 * wageAt(realm, h.site) && (!config.chatter || warmthOf(viewOf(store, r.id, "player", day)) > -4))
    .sort((a, b) => Number(b.shop !== null) - Number(a.shop !== null) || unitFor(realm.seed, "hiring", b.id, week) - unitFor(realm.seed, "hiring", a.id, week) || (a.id < b.id ? -1 : 1))
    .filter((r, i, all) => all.findIndex((x) => x.job === r.job) === i)
    .slice(0, 2);
}

/** The player's work, or who would give them some, for the panel of what goes on here. */
export function jobRows(h: Here, work: { enabled: boolean; why?: string }): SocietyRow[] {
  const { ctx, world, site } = h;
  const j = jobOf(world);
  const lost = j ? lostJob(ctx, world, j) : null;
  const rows: SocietyRow[] = [];
  if (j && !lost) {
    if (j.site !== site) return [];
    const t = TRADES[j.trade]!;
    rows.push({
      text: `You work for ${j.name}, ${t.at}: ${RANKS[rankOf(j)]}, ${j.days} ${j.days === 1 ? "day" : "days"} in.${j.owed > 0 ? ` They owe you ${formatMoney(j.owed)}.` : ""}`,
      actions: [
        act("gotowork", "Go to work", { who: j.who }, work.why ?? `Until evening, for ${formatMoney(wageOf(ctx, j))}`, work.enabled),
        act("quitjob", "Give up the work", { who: j.who }, "You'll be paid what they can pay"),
      ],
    });
    return rows;
  }
  if (j && lost && j.site === site && world.day - j.last < 28) rows.push({ text: lost, actions: [] });
  for (const r of masters(h)) {
    if (j && r.id === j.who) continue;
    rows.push({ text: `${r.name}, the ${r.job}, could use another pair of hands ${TRADES[r.job]!.at}.`, actions: [act("takejob", `Ask ${first(r.name)} for the work`, { who: r.id }, `${formatMoney(wageOf(ctx, { site, days: 0 }))} a day to begin with. Go in when you like, but not less than once a week`)] });
  }
  return rows;
}

/** Take the work, do a day of it, or give it up. The offer has been checked by `deedAct`. */
export function jobAct(h: Here, op: string, args: Record<string, unknown>, seen: string[]): Out {
  const { ctx, world, site } = h;
  const { store, realm } = ctx;
  const p = world.player;
  const day = world.day;
  const soc = (p.society ??= {});
  const r = store.people.get(String(args.who));
  if (!r) return { ok: false, lines: ["They're not here."] };
  const s = realm.settlements[site]!;
  const told = (details: string, importance: number, who: string[]) => recordEvent(world, { kind: "stepped-in", actor: "player", target: r.id, details, importance, witnesses: [...new Set([...seen, ...who])] });
  const like = (id: string, x: Parameters<typeof adjustRel>[3]) => void (config.chatter && adjustRel(store, id, "player", x, day));
  const purse = purseOfRow(realm, r);
  /** They pay what they owe, as far as the purse goes. */
  const settle = (j: SteadyJob): number => {
    const n = Math.max(0, Math.min(j.owed, Math.floor(purse ? purse.coin : j.owed)));
    if (purse) {
      purse.coin -= n;
      purse.out += n;
    }
    p.money += n;
    j.owed -= n;
    return n;
  };
  if (op === "takejob") {
    soc.job = { site, who: r.id, name: r.name, trade: r.job, since: day, last: day, days: 0, owed: 0 } satisfies SteadyJob;
    like(r.id, { trust: 2 });
    told(`You took work with ${r.name}, the ${r.job} of ${s.name}`, 3, [r.id]);
    return { ok: true, lines: [`${r.name} looks at your hands before looking at you. “In the morning, then. Early.”`] };
  }
  const j = jobOf(world)!;
  const t = TRADES[j.trade]!;
  if (op === "quitjob") {
    const n = settle(j);
    delete soc.job;
    if (j.days >= JOB.useful()) like(r.id, { affection: -2 });
    told(`You left your work with ${r.name}, the ${r.job} of ${s.name}, after ${j.days} days`, 3, [r.id]);
    return { ok: true, lines: [`${first(r.name)} nods for a while. “Well. You'll know where we are.”${n > 0 ? ` You're paid the ${formatMoney(n)} you were owed.` : ""}${j.owed > 0 ? ` The other ${formatMoney(j.owed)} you'll not see.` : ""}`] };
  }
  // ---- a day of it ----
  const late = world.hour >= 9;
  const rank = rankOf(j);
  const wage = wageOf(ctx, j);
  const lines = [t.day[Math.floor(unitFor(realm.seed, "jobday", r.id, day) * t.day.length)]!];
  j.days++;
  j.last = day;
  j.owed += wage;
  const paid = settle(j);
  // What they made is on the stalls, and its price is the household's.
  if (t.makes) addStock(realm, site, t.makes[0], t.makes[1] * (1 + rank * 0.25));
  if (purse) {
    purse.coin += wage + 1;
    purse.inc += wage + 1;
  }
  fill(p, { food: 30, water: 35 }, (day - 1) * 1440 + world.hour * 60);
  like(r.id, late ? { respect: -1 } : { trust: 1, respect: 1, affection: 0.5 });
  // Those who work beside them.
  const mates = (store.people.loadSite(site, "full") as PersonRow[]).filter((x) => x.death === null && x.id !== r.id && (x.master_id === r.id || (x.home === r.home && x.home !== null && x.job !== "child"))).slice(0, 5);
  for (const m of mates) like(m.id, { affection: 1, trust: 0.5 });
  if (late) lines.push(`“It's morning we start,” says ${first(r.name)}, “not whenever this is.”`);
  lines.push(j.owed > 0 ? `${paid > 0 ? `You're paid ${formatMoney(paid)}, and` : "There's no coin in the house tonight:"} ${first(r.name)} owes you ${formatMoney(j.owed)}.` : `You're paid ${formatMoney(paid)}.`);
  if (t.skill) {
    // Most of a hand's day is carrying; and nobody learns more from them than they know.
    const knows = Math.min(3, r.skill ?? 2);
    playerPractice(p, t.skill, 1);
    const up = playerTrial(p, t.skill, skillLevel(p.skills, t.skill) < knows);
    if (up) lines.push(up);
  }
  if (rankOf(j) > rank) {
    like(r.id, { trust: 4, respect: 4, affection: 2 });
    told(rankOf(j) === 2 ? `${r.name}, the ${r.job} of ${s.name}, leaves the place to you when they go out` : `${r.name}, the ${r.job} of ${s.name}, kept you on, on a better wage`, 4, [r.id, ...mates.map((m) => m.id)]);
    lines.push(rankOf(j) === 2 ? `${first(r.name)} puts the key in your hand. “You'll be here before me anyway.” It's ${formatMoney(wageOf(ctx, j))} a day from now on.` : `“You're not as bad as you were,” says ${first(r.name)}. It's ${formatMoney(wageOf(ctx, j))} a day from now on.`);
  }
  const spot = r.work?.startsWith("front:") ? r.work : r.work === "home" && r.home !== null ? `front:${r.home}` : undefined;
  return { ok: true, hours: 8, lines, ...(spot ? { spot } : {}) };
}
