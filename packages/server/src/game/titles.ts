import type { Attributes } from "../npc/stats.js";
import type { PlayerState } from "../npc/types.js";
import type { ItemTier } from "./items.js";
import { QUEST_TIERS, rankForLevel } from "./levels.js";
import { knob } from "../catalog/tuning.js";

/**
 * Titles: names earned by deeds, never given by the model. Code awards them
 * when a being overcomes a challenge (game/life.ts) or reaches a high rank.
 * The player earns them from the same table (awardPlayer... below).
 * Some carry a small, permanent bonus. The NPC hears its titles in its
 * situation line, so it can be proud of them.
 */
export interface TitleDef {
  name: string;
  /** "repute": a name earned by how someone leads (N69, game/office/epithets.ts), heard after their name; "deed"/"rank" otherwise. */
  kind?: "repute";
  /** For a repute epithet: kept for life once earned (a deed), else lost when the facts stop holding for a year. */
  forLife?: boolean;
  /** For a repute epithet: a good name or a bad one. */
  good?: boolean;
  /** What it was earned for, in words. */
  description: string;
  /** Added to attributes for as long as they hold it. */
  bonus?: Partial<Attributes>;
}

export const TITLES = {
  // Deeds
  giant_slayer: { name: "Giant-slayer", description: "beat a foe two or more ranks above them", bonus: { willpower: 1 } },
  death_cheater: { name: "Death-cheater", description: "won a fight on the brink of death", bonus: { endurance: 1 } },
  veteran: { name: "Veteran", description: "won five fights", bonus: { strength: 1 } },
  master_artisan: { name: "Master Artisan", description: "made an A-tier piece or better", bonus: { intelligence: 1 } },
  reliable: { name: "the Reliable", description: "finished five quests", bonus: { charisma: 1 } },
  // Ranks
  rank_A: { name: "the Renowned", description: "reached rank A" },
  rank_S: { name: "the Hero", description: "reached rank S" },
  rank_SS: { name: "the Legend", description: "reached rank SS" },
  rank_SSS: { name: "the Myth", description: "reached rank SSS" },
  // Repute (N69): how someone leads, awarded from facts by game/office/epithets.ts, never by the model.
  the_good: { name: "the Good", description: "loved by their people for a year", kind: "repute", good: true },
  the_just: { name: "the Just", description: "found and punished a thief in their service, and their people bear them little grudge", kind: "repute", good: true },
  the_generous: { name: "the Generous", description: "paid every wage when the coffers were low", kind: "repute", good: true },
  the_bold: { name: "the Bold", description: "won two ventures of their own calling", kind: "repute", good: true },
  conqueror: { name: "the Conqueror", description: "took a place by force", kind: "repute", good: true, forLife: true },
  the_builder: { name: "the Builder", description: "saw six buildings raised under them in two years", kind: "repute", good: true },
  the_bad: { name: "the Bad", description: "hated by their people for a year", kind: "repute", good: false },
  the_cruel: { name: "the Cruel", description: "sacked a place that had given in, or preyed on the weak", kind: "repute", good: false },
  the_coward: { name: "the Coward", description: "lost two ventures of their own calling and left their people to die", kind: "repute", good: false },
  the_greedy: { name: "the Greedy", description: "taxed their people hard for a year while they grew poorer", kind: "repute", good: false },
  the_thief: { name: "the Thief", description: "caught stealing from the coffers they kept", kind: "repute", good: false, forLife: true },
  oathbreaker: { name: "Oathbreaker", description: "broke two treaties", kind: "repute", good: false, forLife: true },
  the_unready: { name: "the Unready", description: "lost three ventures in two years", kind: "repute", good: false },
} as const satisfies Record<string, TitleDef>;
export type TitleId = keyof typeof TITLES;

/** Fights won before a being is a Veteran. */
export const VETERAN_WINS = knob("titles.veteran_wins", 5, [0, 20], "Fights won before a being is a Veteran.", { int: true });
/** Quests finished before someone is Reliable. */
export const RELIABLE_QUESTS = knob("titles.reliable_quests", 5, [0, 20], "Quests finished before someone is Reliable.", { int: true });
/** Share of max HP at or below which a win counts as cheating death. */
export const NEAR_DEATH_SHARE = knob("titles.near_death_share", 0.15, [0, 1], "Share of max HP at or below which a win counts as cheating death.");

/** The title for reaching a rank, if it has one. */
export function rankTitle(tier: ItemTier): TitleId | null {
  const id = `rank_${tier}`;
  return id in TITLES ? (id as TitleId) : null;
}

/** "Giant-slayer, the Hero" */
export function titleNames(titles: Array<{ id: TitleId }>): string {
  return titles.map((t) => TITLES[t.id].name).join(", ");
}

// ---- The player ----

/**
 * Give the player a title once. Its bonus goes straight onto their attributes
 * (titles are never lost). Returns a line for them, or null if they had it.
 */
export function awardPlayerTitle(player: PlayerState, id: TitleId, day: number): string | null {
  player.titles ??= [];
  if (player.titles.some((t) => t.id === id)) return null;
  player.titles.push({ id, day });
  const def: TitleDef = TITLES[id];
  for (const [attr, n] of Object.entries(def.bonus ?? {}) as Array<[keyof Attributes, number]>) {
    player.attributes[attr] = Math.min(20, player.attributes[attr] + n);
  }
  const bonus = Object.entries(def.bonus ?? {}).map(([a, n]) => `+${n} ${a}`);
  return `You earned the title "${def.name}" (${def.description})${bonus.length > 0 ? `: ${bonus.join(", ")}` : ""}.`;
}

/**
 * The player won a fight (the opponent died, ran or begged). `opponentRank` is
 * the NPC's or creature's rank; the player's comes from their level.
 */
export function playerWonFight(player: PlayerState, opponentRank: ItemTier, day: number): string[] {
  player.fightsWon = (player.fightsWon ?? 0) + 1;
  const gap = QUEST_TIERS.indexOf(opponentRank) - QUEST_TIERS.indexOf(rankForLevel(player.level));
  const earned = [
    player.fightsWon >= VETERAN_WINS() ? awardPlayerTitle(player, "veteran", day) : null,
    gap >= 2 ? awardPlayerTitle(player, "giant_slayer", day) : null,
    player.hp > 0 && player.hp <= player.maxHp * NEAR_DEATH_SHARE() ? awardPlayerTitle(player, "death_cheater", day) : null,
  ];
  return earned.filter((l): l is string => l !== null);
}

/** After quests are handed in or levels gained: Reliable, and the high-rank titles. */
export function playerProgressTitles(player: PlayerState, day: number): string[] {
  const earned = [player.quests.completed.length >= RELIABLE_QUESTS() ? awardPlayerTitle(player, "reliable", day) : null];
  const rank = QUEST_TIERS.indexOf(rankForLevel(player.level));
  for (const tier of QUEST_TIERS.slice(0, rank + 1)) {
    const id = rankTitle(tier);
    if (id) earned.push(awardPlayerTitle(player, id, day));
  }
  return earned.filter((l): l is string => l !== null);
}
