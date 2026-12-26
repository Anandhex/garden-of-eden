import { mageBonus } from "../magic/model.js";
import { earthworksBonus, moatBonus } from "../works/model.js";
import { builtDefence, drillMod } from "../works/built.js";
import type { Rng } from "../dice.js";
import { tierIndex, type Tier } from "../life.js";
import { guardMod } from "../office/posts.js";
import { addDeed, addRenown, FIGHTERS, figureOvercomes, figurePower, killFigure } from "./figures.js";
import { epithet } from "./names.js";
import { realmNews, tally } from "./log.js";
import { fromCrowd } from "./crowd.js";
import { beastFromPack } from "./beasts.js";
import type { Figure, Realm, Settlement } from "./types.js";
import { peopleOf } from "../../world/species.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Fighting in the realm (N13.5), in code: a side is its militia (a share of the
 * people), its walls and barracks, and its named fighters. A fight is one roll
 * weighted by strength; both sides lose people, figures can die, the winners earn
 * XP and renown, and now and then someone from the crowd does something worth a
 * name and becomes a figure (N13.7).
 */

/** Share of a settlement's people who fight for it. */
export const MILITIA_SHARE = knob("realm.militia_share", 0.08, [0, 1], "Fighting in the realm (N13.5), in code: a side is its militia (a share of the people), its walls and barracks, and its named fighters. A fight is one roll weighted by strength; both sides lose people, figures can die, the winners earn...");
/** Chance per fight that a nameless fighter on the winning side earns a name. */
export const HERO_CHANCE = knob("realm.hero_chance", 0.25, [0, 1], "Chance per fight that a nameless fighter on the winning side earns a name.");

export interface Side {
  name: string;
  /** Raw strength. */
  strength: number;
  /** Named fighters on this side. */
  fighters: Figure[];
  /** Nameless fighters (militia, a pack's beasts): casualties come from these first. */
  men: number;
  /** The settlement whose crowd heroes come from (null: a gang or pack). */
  home: Settlement | null;
  /** Species for heroes from the crowd ("human", "wolf"). */
  species: string;
  /** Rank of the nameless. */
  rank: Tier;
  /** A pack's side: the pack (its beasts are rows where the realm has the database). */
  pack?: string;
  /** Guild mages hired to fight with it (N51 hiring, game/magic/hire.ts): they count as battle mages, inside the same cap. */
  hiredMages?: number;
}

/** Named fighters living in a settlement (or a faction's, out in the wild). */
export function fightersOf(realm: Realm, s: Settlement): Figure[] {
  return Object.values(realm.figures).filter((f) => f.alive && !f.talks && f.home === s.id && FIGHTERS.has(f.role));
}

/** How strong a settlement is in defence: men, walls, barracks and its fighters. */
export function settlementSide(realm: Realm, s: Settlement, { defending = true } = {}): Side {
  // A militia that practised at the butts fights better (N96 W9).
  const men = Math.round(s.population * MILITIA_SHARE() * (1 + 0.25 * (s.buildings.barracks ?? 0)) * drillMod(s));
  const fighters = fightersOf(realm, s);
  // Stone walls, and a ditch and palisade dug by need (N91), by their state and how far they reach round the place.
  // A manor or keep, a watchtower, a beacon's warning (N96 B7, W7).
  const walls = defending ? 1 + 0.3 * (s.buildings.walls ?? 0) + earthworksBonus(s) + builtDefence(s, realm.day) + moatBonus(s) : 1;
  // Its captain of the watch (in defence) or its marshal (going out) makes the most of them (N69).
  // Another people's folk fight with their own bodies (a centaur, a giant), as they do when they go raiding (peoples/intent): a herd
  // fought like as many farmhands and fell to a gang of a dozen (N54's peoples-survive).
  const body = s.species ? 1 + (peopleOf(s.species)?.body.strength ?? 0) / 20 : 1;
  const strength = (men * 1.5 * body + fighters.reduce((a, f) => a + figurePower(f), 0)) * walls * guardMod(realm, s, defending);
  return { name: s.name, strength, fighters, men, home: s, species: "human", rank: "G" };
}

/**
 * A gang's strength: its members, every one of them by name (plans README section 21). It has no nameless men: whoever fights for
 * it is one of its member figures, and whoever it loses is one of them. Each counts as a body in the fight besides their skill.
 */
export function gangSide(realm: Realm, factionId: string): Side {
  const f = realm.factions[factionId]!;
  const fighters = f.members.map((m) => realm.figures[m]!).filter((x) => x && x.alive && !x.talks);
  return { name: f.name, strength: fighters.reduce((a, x) => a + GANG_BODY() + figurePower(x), 0), fighters, men: 0, home: null, species: "human", rank: "F" };
}

/** What a gang member's body adds to the fight, besides their skill (as one of a place's militia does). */
export const GANG_BODY = knob("realm.gang_body", 1.6, [0, 6.4], "What a gang member's body adds to the fight, besides their skill (as one of a place's militia does).");

export interface FightResult {
  attackerWon: boolean;
  /** Nameless lost on each side. */
  lost: { attackers: number; defenders: number };
  /** Named figures who died. */
  dead: Figure[];
  /** A figure who rose from the crowd. */
  hero: Figure | null;
  lines: string[];
}

/**
 * One fight between two sides. The odds are the strengths' share; both sides lose
 * nameless fighters (the losers more), each named fighter on the losing side may
 * die (more likely the lower their rank against the winners'), the winners overcome
 * a challenge at the losers' best rank. `what`: "the raid on Ashby".
 */
export function fight(realm: Realm, a: Side, d: Side, day: number, rng: Rng, what: string): FightResult {
  // Battle mages tip a fight, a little (N51: never more than +15%).
  const sa = a.strength * mageBonus(realm, a.fighters, a.hiredMages ?? 0);
  const sd = d.strength * mageBonus(realm, d.fighters, d.hiredMages ?? 0);
  const pA = sa / Math.max(1, sa + sd);
  const attackerWon = rng() < pA;
  const [win, lose] = attackerWon ? [a, d] : [d, a];
  const loseShare = 0.15 + rng() * 0.15;
  const winShare = 0.04 + rng() * 0.06;
  const lostLose = Math.min(lose.men, Math.round(lose.men * loseShare));
  const lostWin = Math.min(win.men, Math.round(win.men * winShare));
  const dead: Figure[] = [];
  const lines: string[] = [];
  const bestRank = (s: Side) => s.fighters.reduce<Tier>((best, f) => (tierIndex(f.life.tier as Tier) > tierIndex(best) ? (f.life.tier as Tier) : best), s.rank);
  const winRank = bestRank(win);
  for (const f of lose.fighters) {
    const gap = tierIndex(winRank) - tierIndex(f.life.tier as Tier);
    if (rng() < Math.max(0.03, Math.min(0.5, 0.12 + gap * 0.08))) {
      if (killFigure(realm, f, day, `killed in ${what}`)) {
        dead.push(f);
        lines.push(`${f.name} fell in ${what}.`);
      }
    } else addDeed(f, `survived ${what}`);
  }
  for (const f of win.fighters) {
    if (rng() < 0.04) {
      if (killFigure(realm, f, day, `killed in ${what}`)) {
        dead.push(f);
        lines.push(`${f.name} fell in ${what}, though their side won.`);
      }
      continue;
    }
    lines.push(...figureOvercomes(f, 30, { kind: "fight", rank: bestRank(lose), what: `winning ${what}` }, day));
    addRenown(f, 3);
    addDeed(f, `won ${what}`);
  }
  for (const f of lose.fighters) if (f.alive) figureOvercomes(f, 10, { kind: "survival", rank: "G", what: `surviving ${what}` }, day);
  // Somebody of the rank and file did something worth a name (N13.7): one of the place's people (or the pack's beasts), by row
  // where they are rows (realm/crowd.ts). Nobody is made up for it.
  let hero: Figure | null = null;
  if (win.men > 0 && rng() < HERO_CHANCE()) {
    const tier = win.rank === "G" ? "F" : win.rank;
    if (win.species === "human") {
      const home = win.home;
      const role = home ? (home.kind === "hamlet" || home.kind === "village" ? "hunter" : "captain") : "bandit";
      const age = 18 + Math.floor(rng() * 15);
      hero = home
        ? fromCrowd(realm, rng, { role, home: home.id, tier, age, renown: 15, superior: home.leader ?? win.fighters[0]?.id ?? null }, day, { site: home.id, jobs: ["guard", "soldier", "hunter", "sellsword", "smith", "miner", "labourer"], why: `rose from the ranks in ${what}`, ref: `hero:${home.id}:${what}` })
        : null;
      if (hero && hero.rose === "crowd") {
        hero.name = `${hero.name} ${epithet(rng)}`;
        addDeed(hero, `rose from the ranks in ${what}`);
      }
    } else {
      hero = beastFromPack(realm, rng, win, tier, day, what);
    }
    if (hero) {
      tally(realm, "risen");
      realmNews(realm, day, win.home?.id ?? null, "risen", `${hero.name} made a name in ${what}.`, 4, [hero.name]);
      lines.push(`${hero.name} made a name for themselves.`);
    }
  }
  tally(realm, "fights");
  return { attackerWon, lost: attackerWon ? { attackers: lostWin, defenders: lostLose } : { attackers: lostLose, defenders: lostWin }, dead, hero, lines };
}

/** Losses come off a settlement's people, as a number. (Where people are rows, a fight orders casualties instead: `casualty`.) */
export function bury(s: Settlement | null, n: number): void {
  if (s) s.population = Math.max(0, s.population - n);
}

/** The places whose people are rows, for the realm day being run (set by `realmDay`). */
let livePlaces: ReadonlySet<string> = new Set();
export function withLivePlaces<T>(live: ReadonlySet<string>, fn: () => T): T {
  const was = livePlaces;
  livePlaces = live;
  try {
    return fn();
  } finally {
    livePlaces = was;
  }
}

/**
 * A fight killed `n` of a settlement's people (N25). Where the people are rows, an order is left for the
 * day's life step to pick who dies and write real deaths with this event on them; elsewhere it is a
 * number, as before. `event`: a ref for the fight ("raid:34:ashby>ferndale"), unique per place and day.
 */
export function casualty(realm: Realm, s: Settlement | null, cause: "battle" | "siege" | "raid" | "beast", n: number, event: string, day: number, killer?: string, war?: { war: string; side: "attackers" | "defenders" }): void {
  if (!s || n <= 0) return;
  if (livePlaces.has(s.id)) realm.casualties.push({ site: s.id, cause, count: n, event, day, ...(killer ? { killer } : {}), ...(war ? { war: war.war, side: war.side } : {}) });
  else bury(s, n);
}
