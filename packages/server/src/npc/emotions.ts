import { needsMood } from "../game/needs.js";
import { emotionDef, emotionDefs } from "../catalog/kinds.js";
import type { Traits } from "./traits.js";
import type { Mood, NpcState } from "./types.js";
import { knob } from "../catalog/tuning.js";

/**
 * Lasting emotions (N5.3): feelings that outlive one conversation. Events add them
 * in code (an insult in front of others leaves resentment and embarrassment, a fine
 * piece of work leaves pride); they fade every night, bad ones at the NPC's
 * forgiveness. The strongest nudges the NPC's mood and gets one situation line.
 */
// N95 step 3: the kinds of emotion are the catalog's (`emotions`, catalog/kinds.ts): the seven of the starting pack and any a world makes.
export type EmotionKind = string;
/** Every kind of emotion the world knows now. */
export const emotionKinds = (): string[] => emotionDefs().map((d) => d.id);
/** Is this a kind of emotion the world knows? */
export const isEmotionKind = (kind: string): boolean => emotionDef(kind) !== undefined;

export interface Emotion {
  kind: EmotionKind;
  /** 0..1. Below FADED it's gone. */
  strength: number;
  /** What it's about, written to the NPC: "them insulting you in front of the regulars". */
  about: string;
  /** Day it started (or was last renewed). */
  since: number;
  /** Felt about the player (so it colours how the NPC treats them). */
  aboutPlayer?: boolean;
}

/** An emotion weaker than this is forgotten. */
export const FADED = knob("npc.faded", 0.1, [0, 1], "An emotion weaker than this is forgotten.");
/** Strong enough to colour mood and get a situation line. */
export const FELT = knob("npc.felt", 0.3, [0, 1], "Strong enough to colour mood and get a situation line.");

export const isNegative = (kind: EmotionKind) => (emotionDef(kind)?.valence ?? 0) < 0;

/**
 * Share of a feeling lost each night, from its kind (catalog/kinds.ts): a bad one 10% for the most grudge-holding, 50% for the most
 * forgiving; a good one a steady 30%. A kind the world no longer knows fades at 30%.
 */
export function dailyFade(kind: EmotionKind, t: Pick<Traits, "forgiveness">): number {
  const d = emotionDef(kind);
  return d ? d.fade.base + d.fade.forgiveness * t.forgiveness : 0.3;
}

/** Add (or strengthen) a feeling. The same kind about the same thing stacks, up to 1. */
export function addEmotion(state: NpcState, kind: EmotionKind, strength: number, about: string, day: number, aboutPlayer = false): void {
  const existing = state.emotions.find((e) => e.kind === kind && e.about === about);
  if (existing) {
    existing.strength = Math.min(1, existing.strength + strength);
    existing.since = day;
    return;
  }
  state.emotions.push({ kind, strength: Math.min(1, strength), about, since: day, ...(aboutPlayer ? { aboutPlayer } : {}) });
}

/** A night passes: every feeling fades by its daily share, and faded ones are dropped. */
export function fadeEmotions(state: NpcState, t: Pick<Traits, "forgiveness">, nights = 1): void {
  for (const e of state.emotions) e.strength *= (1 - dailyFade(e.kind, t)) ** nights;
  state.emotions = state.emotions.filter((e) => e.strength >= FADED());
}

/** The strongest feeling, if it's strong enough to show. */
export function strongestEmotion(state: Pick<NpcState, "emotions">): Emotion | null {
  const felt = state.emotions.filter((e) => e.strength >= FELT()).sort((a, b) => b.strength - a.strength);
  return felt[0] ?? null;
}

/** The situation line for the strongest feeling, e.g. "You still resent them insulting you in front of the regulars." */
export function describeEmotion(state: Pick<NpcState, "emotions">): string | null {
  const e = strongestEmotion(state);
  if (!e) return null;
  const deep = e.strength >= 0.7 ? " It weighs on you." : "";
  return `${emotionDef(e.kind)?.how ?? "You feel"} ${e.about}.${deep}`;
}

/** The mood a feeling pulls towards, or null if none is strong enough. */
export function emotionMood(state: Pick<NpcState, "emotions">): Mood | null {
  const e = strongestEmotion(state);
  if (!e) return null;
  const d = emotionDef(e.kind);
  if (!d) return null;
  return e.strength >= d.moodFrom ? d.mood : null;
}

/** Hours a mood lasts before it drifts back to the NPC's baseline. */
export const MOOD_HOURS = knob("npc.mood_hours", 3, [0, 12], "Hours a mood lasts before it drifts back to the NPC's baseline.", { int: true });

/** The mood an NPC settles into when nothing's happening: from their feelings, then their needs. */
export function baselineMood(state: Pick<NpcState, "emotions" | "needs" | "money">): Mood {
  return emotionMood(state) ?? needsMood(state.needs) ?? "neutral";
}
