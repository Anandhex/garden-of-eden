import type { PlayerState } from "../../npc/types.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { addGrievance } from "../chatter/grievance.js";
import type { Rng } from "../dice.js";
import { streamFor } from "../dice.js";
import { sentencePerson } from "../law/justice.js";
import { killPerson } from "../people/index.js";
import { recordLifeEvent } from "../people/events.js";
import type { LifeCtx } from "../people/step.js";
import { figurePower } from "../realm/figures.js";
import { transfer } from "../realm/ledger.js";
import { realmNews } from "../realm/log.js";
import { policyAt } from "../realm/policy.js";
import type { Realm } from "../realm/types.js";
import { playerPower } from "../realm/wilds.js";
import { brokenDensOf, denOf, guildAt, RANKS, type DenData, type Rank } from "./guilds.js";
import { knob } from "../../catalog/tuning.js";
export { BROKEN_DAYS, denBrokenRecently } from "./guilds.js";

/**
 * The player fights a thieves' guild (N47 "the player can … fight them"): they go down into the den with whoever will come, and the members
 * who are there fight back. Every fighter on both sides is someone tracked: the den's members are people rows with ranks, the player's
 * side is the player, their companions and, in a crackdown, the place's own guards (rows too). Nobody nameless is added or killed.
 *
 * Won: the den is broken (its record ends), its coin taken, its members killed, taken by the watch or scattered (they leave the guild), and
 * everyone left holds it against the player; the place's head pays a bounty. A guild whose every den is broken is dissolved, and no new
 * guild is founded there for a year. Lost: the player is beaten and robbed, and the guild remembers.
 */
export const RANK_POWER: Record<Rank, number> = { footpad: 3, cutpurse: 4, fence: 4, "master thief": 7, guildmaster: 9 };
/** What the place's head pays for a den broken (at most what the treasury holds). */
export const DEN_BOUNTY = knob("thieves.den_bounty", 60, [0, 240], "What the place's head pays for a den broken (at most what the treasury holds).", { int: true });

export interface DenFight {
  ok: boolean;
  won?: boolean;
  lines: string[];
  /** Who fought on each side (ids), who died, who was taken. */
  members: string[];
  guards: string[];
  dead: string[];
  taken: string[];
  scattered: string[];
}

/** The den's fighters here today: its members in the place, strongest first. */
export function denFighters(ctx: LifeCtx, site: string): Array<{ row: PersonRow; rank: Rank; power: number }> {
  const den = denOf(ctx.store, site);
  const g = guildAt(ctx.realm, site);
  if (!den || den.ended !== null || !g) return [];
  return (ctx.store.people.loadSite(site, "full") as PersonRow[])
    .filter((r) => r.death === null && !r.away && !r.captive && r.faction === g.id)
    .map((row) => {
      const rank = den.data.ranks[row.id] ?? "footpad";
      return { row, rank, power: RANK_POWER[rank] };
    })
    .sort((a, b) => b.power - a.power || a.row.id.localeCompare(b.row.id));
}

/** The guards who come with the player: in a crackdown, the place's guards who aren't the guild's. */
function guardsWith(ctx: LifeCtx, site: string, day: number, guild: string): PersonRow[] {
  if (policyAt(ctx.realm, site, "crackdown", day) !== "on") return [];
  return (ctx.store.people.loadSite(site, "full") as PersonRow[])
    .filter((r) => r.death === null && !r.away && r.job === "guard" && r.faction !== guild)
    .sort((a, b) => a.id.localeCompare(b.id))
    .slice(0, 4);
}

/** The player's odds against a den (for the offer): their power and the den's. */
export function denOdds(ctx: LifeCtx, p: PlayerState, site: string, day: number, companions = 0): { ours: number; theirs: number; members: number; guards: number } {
  const g = guildAt(ctx.realm, site);
  const fighters = denFighters(ctx, site);
  const guards = g ? guardsWith(ctx, site, day, g.id) : [];
  const leader = g?.leader ? ctx.realm.figures[g.leader] : undefined;
  const boss = leader?.alive && leader.home === site && g?.seat === site ? figurePower(leader) : 0;
  return { ours: playerPower(p, ctx.realm) + companions + guards.length * 4, theirs: fighters.reduce((a, f) => a + f.power, 0) + boss, members: fighters.length, guards: guards.length };
}

export function fightDen(ctx: LifeCtx, p: PlayerState, site: string, day: number, o: { companions?: number; rng?: Rng } = {}): DenFight {
  const { realm, store } = ctx;
  const g = guildAt(realm, site);
  const den = denOf(store, site);
  const none = (line: string): DenFight => ({ ok: false, lines: [line], members: [], guards: [], dead: [], taken: [], scattered: [] });
  if (!g || !den || den.ended !== null) return none("There's no den here to go after.");
  const fighters = denFighters(ctx, site);
  if (fighters.length === 0) return none("The cellar is empty: nobody of the guild is here today.");
  const rng = o.rng ?? streamFor(realm.seed, "den-fight", site, day);
  const guards = guardsWith(ctx, site, day, g.id);
  const odds = denOdds(ctx, p, site, day, o.companions ?? 0);
  const name = realm.settlements[site]?.name ?? site;
  const lines = [`You go down into ${g.name}'s den under ${name}${guards.length > 0 ? ` with ${guards.map((x) => x.name).join(", ")} of the watch` : ""}. ${fighters.length} of them are there: ${fighters.slice(0, 4).map((f) => `${f.row.name} (${f.rank})`).join(", ")}${fighters.length > 4 ? " and the rest" : ""}.`];
  const won = rng() < Math.max(0.05, Math.min(0.95, odds.ours / (odds.ours + odds.theirs)));
  const out: DenFight = { ok: true, won, lines, members: fighters.map((f) => f.row.id), guards: guards.map((x) => x.id), dead: [], taken: [], scattered: [] };
  if (won) {
    // The strongest fight hardest: one or two of the best fall; the watch takes those who stand (there's a case on each); the rest scatter.
    const fall = fighters.slice(0, Math.min(fighters.length, 1 + (rng() < 0.4 ? 1 : 0)));
    for (const f of fall) if (killPerson(realm, store, f.row.id, { cause: "raid", day, killer: "player", note: `killed when ${p.name} broke ${g.name}'s den` })) out.dead.push(f.row.id);
    for (const f of fighters) {
      if (out.dead.includes(f.row.id)) continue;
      store.people.update(f.row.id, { faction: null });
      if (guards.length > 0 || rng() < 0.4) {
        sentencePerson(realm, store, f.row, "petty_theft", site, day, streamFor(realm.seed, "den-taken", f.row.id, day), guards.map((x) => x.id));
        out.taken.push(f.row.id);
      } else out.scattered.push(f.row.id);
      addGrievance(store, { who: f.row.id, against: "player", cause: `den:${g.id}`, weight: 0.9, day });
    }
    // The den is broken: what was in it is the player's, and the place's head pays for it.
    // The den's coin is the guild's (fenced coin is minted to it): what's in the strongbox moves on the books.
    const coin = transfer(realm, `f:${g.id}`, "player", den.data.coin, `${g.name}'s strongbox, taken`, p, day);
    store.records.patch<DenData>(den.id, { ended: day, status: "broken", data: { coin: 0, stash: 0, ranks: {}, arrests: den.data.arrests + out.taken.length } });
    brokenDensOf(realm)[site] = day;
    g.branches = g.branches.filter((b) => b !== site);
    if (g.seat === site) {
      if (g.branches.length > 0) g.seat = [...g.branches].sort()[0]!;
      else g.dissolved = day;
    }
    const bounty = transfer(realm, `s:${site}`, "player", DEN_BOUNTY(), `a bounty for breaking ${g.name}'s den`, p, day);
    p.standing = { ...(p.standing ?? {}), [g.id]: -100 };
    p.factions = (p.factions ?? []).filter((f) => f !== g.id);
    if (p.society?.guild && (p.society.guild as { id: string }).id === g.id) delete p.society.guild;
    p.renown = Math.min(100, (p.renown ?? 0) + 3);
    lines.push(
      `You break them. ${out.dead.length > 0 ? `${out.dead.map((id) => store.people.get(id)?.name ?? "one").join(" and ")} won't get up again; ` : ""}${out.taken.length > 0 ? `the watch takes ${out.taken.length}` : ""}${out.taken.length > 0 && out.scattered.length > 0 ? ", and " : ""}${out.scattered.length > 0 ? `${out.scattered.length} run for it` : ""}.`,
      `${coin > 0 ? `The den's strongbox holds ${coin} copper; it's yours now. ` : ""}${bounty > 0 ? `${name} pays you ${bounty} copper for it.` : ""}`.trim() || "There's nothing in the strongbox.",
      g.dissolved === day ? `${g.name} is finished.` : `${g.name} has lost ${name}; the rest of them will hear who did it.`,
    );
    recordLifeEvent(realm, store, { kind: "den-broken", actor: fighters[0]!.row.id, target: "player", site, day, key: `den:${site}`, details: `${p.name} broke ${g.name}'s den in ${name}`, importance: 6, witnesses: [...out.taken, ...out.scattered, ...out.guards], why: "the player went after the guild" });
    realmNews(realm, day, site, "den", `${p.name} broke ${g.name}'s den in ${name}.`, 5, [p.name, name], { people: out.dead });
  } else {
    const hurt = Math.ceil(p.maxHp * 0.4);
    p.hp = Math.max(1, p.hp - hurt);
    const taken = transfer(realm, "player", `f:${g.id}`, Math.floor(p.money * 0.3), `robbed in ${g.name}'s den`, p, day);
    for (const f of fighters) addGrievance(store, { who: f.row.id, against: "player", cause: `den:${g.id}`, weight: 0.6, day });
    p.standing = { ...(p.standing ?? {}), [g.id]: -100 };
    p.factions = (p.factions ?? []).filter((f) => f !== g.id);
    // Who threw them out rises in the den.
    const best = fighters.find((f) => f.rank === "footpad" || f.rank === "cutpurse");
    if (best) store.records.patch<DenData>(den.id, { data: { ranks: { ...den.data.ranks, [best.row.id]: RANKS[Math.min(RANKS.indexOf(best.rank) + 1, 3)]! } } });
    lines.push(`They're too many. You're beaten and thrown out into the lane (−${hurt} HP)${taken > 0 ? `, ${taken} copper lighter` : ""}. ${g.name} will remember you.`);
    recordLifeEvent(realm, store, { kind: "den-fight", actor: fighters[0]!.row.id, target: "player", site, day, key: `den:${site}`, details: `${g.name} beat off ${p.name} in their den in ${name}`, importance: 4, witnesses: fighters.map((f) => f.row.id) });
  }
  return out;
}
