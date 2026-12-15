import type { PeopleStore, PersonRow } from "../../store/peopleStore.js";
import { bornTemper } from "../chatter/person.js";
import type { RowTraits } from "./rules.js";
import { traitsOfRow } from "./traits.js";

/**
 * Traits that live (N80 part A): what happens to a townsperson moves who they are, a little at a time. A brother murdered makes a man
 * quicker to anger and slower to forgive; a theft makes a woman tighter with her coin; a fight won makes a lad bolder. The moves are
 * code's, small and capped: at most PER_EVENT a time and LIFETIME from where they started, never outside 0..1. The first move stores the
 * whole temperament on the row (until then temper, pride, forgiveness and honesty are worked out from the id), with how far each has moved.
 * The monthly review (N80 part 3) moves them by the same function.
 */
export const DRIFT = {
  /** Most one thing can move a trait. */
  perEvent: 0.05,
  /** Most a trait can move over a life, either way. */
  lifetime: 0.25,
} as const;

export const ROW_TRAITS = ["ambition", "loyalty", "greed", "bravery", "temper", "pride", "forgiveness", "honesty"] as const;
export type RowTrait = (typeof ROW_TRAITS)[number];

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** A row's whole temperament, as it stands: stored where it has been moved, else worked out. */
export function fullTraitsOf(row: Pick<PersonRow, "id" | "cls" | "traits">): Required<Omit<RowTraits, "drift" | "more" | "feel" | "letters" | "tongues">> & Pick<RowTraits, "more" | "feel" | "letters" | "tongues"> & { drift: Record<string, number> } {
  const t = traitsOfRow(row);
  const born = bornTemper(row);
  return {
    ambition: t.ambition,
    loyalty: t.loyalty,
    greed: t.greed,
    bravery: t.bravery,
    potential: t.potential,
    temper: t.temper ?? born.temper,
    pride: t.pride ?? born.pride,
    forgiveness: t.forgiveness ?? born.forgiveness,
    honesty: t.honesty ?? born.honesty,
    drift: { ...(t.drift ?? {}) },
    // N95: kept as they are (written back whole when a trait moves).
    ...(t.more ? { more: { ...t.more } } : {}),
    ...(t.feel ? { feel: t.feel.map((f) => ({ ...f })) } : {}),
    // N103: reading and tongues, kept as they are.
    ...(t.letters !== undefined ? { letters: t.letters } : {}),
    ...(t.tongues ? { tongues: [...t.tongues] } : {}),
  };
}

/**
 * Move some of a person's traits. Each move is clipped to PER_EVENT, to what is left of LIFETIME, and to 0..1. Returns what actually moved
 * (empty when the caps stopped all of it). Writes the row only if something moved.
 */
export function nudgeTraits(people: Pick<PeopleStore, "get" | "update">, id: string, moves: Partial<Record<RowTrait, number>>): Partial<Record<RowTrait, number>> {
  const row = people.get(id);
  if (!row || row.death !== null) return {};
  const t = fullTraitsOf(row);
  const moved: Partial<Record<RowTrait, number>> = {};
  for (const k of ROW_TRAITS) {
    const want = moves[k];
    if (!want) continue;
    const so = t.drift[k] ?? 0;
    let step = clamp(want, -DRIFT.perEvent, DRIFT.perEvent);
    step = clamp(so + step, -DRIFT.lifetime, DRIFT.lifetime) - so;
    const now = t[k];
    step = clamp(now + step, 0, 1) - now;
    step = round3(step);
    if (step === 0) continue;
    t[k] = round3(now + step);
    t.drift[k] = round3(so + step);
    moved[k] = step;
  }
  if (Object.keys(moved).length === 0) return moved;
  people.update(id, { traits: JSON.stringify(t) });
  return moved;
}
