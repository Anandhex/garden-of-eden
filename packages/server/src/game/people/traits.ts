import { hashStr, seeded } from "@garden-of-eden/shared";
import { CLASS_RANK } from "@garden-of-eden/shared";
import type { PersonRow } from "../../store/peopleStore.js";
import { ITEM_TIERS } from "../items.js";
import { parseRowTraits, type RowTraits } from "./rules.js";

/**
 * The traits of a townsperson (N25). A row keeps them as a small JSON once they matter (a child is born
 * with the blend of their parents'); the first people of a place have none stored, and get theirs worked
 * out from their id and class, the same every time, until they pass them on.
 */
/** Traits worked out before, by the row's id, class and traits text: a copy is handed out, the same numbers. */
const known = new Map<string, { cls: string; traits: string | null; t: RowTraits }>();

export function traitsOfRow(row: Pick<PersonRow, "id" | "cls" | "traits">): RowTraits {
  // Kept by id, with the class and traits text they were worked out from (a long key string built for every call cost more than the work).
  const hit = known.get(row.id);
  if (hit && hit.cls === row.cls && hit.traits === (row.traits ?? null)) return { ...hit.t };
  const t = workOut(row);
  if (!hit && known.size > 200_000) known.clear();
  known.set(row.id, { cls: row.cls, traits: row.traits ?? null, t });
  return { ...t };
}

function workOut(row: Pick<PersonRow, "id" | "cls" | "traits">): RowTraits {
  const stored = parseRowTraits(row.traits);
  if (stored) return stored;
  const rng = seeded(hashStr(`${row.id}:traits`));
  const unit = () => Math.round(rng() * 100) / 100;
  const rank = CLASS_RANK[row.cls as keyof typeof CLASS_RANK] ?? 2;
  // Station gives a head start; luck gives the rest: most are ordinary, a few have it in them.
  const base = rank >= 6 ? 2 : rank >= 4 ? 1 : 0;
  const luck = rng();
  const bump = luck > 0.97 ? 3 : luck > 0.88 ? 2 : luck > 0.7 ? 1 : 0;
  return { ambition: unit(), loyalty: unit(), greed: unit(), bravery: unit(), potential: ITEM_TIERS[Math.min(ITEM_TIERS.length - 1, base + bump)]! };
}

/**
 * N103 K1 reading, a skill of its own: 0 (cannot read), 1 (reads a little: a notice, a name), 2 (reads and writes). Stored on the row once
 * schooling sets it; before then worked out from the id and class, the same every time: most of the high-born and clergy read, a merchant
 * often, a craftsman now and then, a labourer seldom.
 */
export const LETTERS_BY_CLASS: Record<string, number> = { royal: 0.8, noble: 0.7, clergy: 0.9, gentry: 0.5, merchant: 0.45, artisan: 0.15, commoner: 0.05, serf: 0.02, slave: 0.01 };
export function lettersOf(row: Pick<PersonRow, "id" | "cls" | "traits">): number {
  if (row.traits && row.traits.includes('"letters"')) {
    const t = traitsOfRow(row);
    if (t.letters !== undefined) return t.letters;
  }
  const share = LETTERS_BY_CLASS[row.cls] ?? 0.03;
  const u = seeded(hashStr(`${row.id}:letters`))();
  return u < share * 0.7 ? 2 : u < share ? 1 : 0;
}

/** N103 K11: the tongues a person has learned beyond their own (culture ids). */
export function tonguesOf(row: Pick<PersonRow, "id" | "cls" | "traits">): string[] {
  if (!row.traits || !row.traits.includes('"tongues"')) return [];
  return traitsOfRow(row).tongues ?? [];
}
