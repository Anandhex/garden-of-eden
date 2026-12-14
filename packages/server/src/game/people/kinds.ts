import { emotionDef, traitDef } from "../../catalog/kinds.js";
import type { PeopleStore, PersonRow } from "../../store/peopleStore.js";
import { fullTraitsOf } from "./drift.js";
import type { RowFeeling } from "./rules.js";
import { traitsOfRow } from "./traits.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Open traits and feelings on townsfolk (N95 step 3). A townsperson's row can carry traits beyond the core ones (`more`) and lasting
 * feelings (`feel`), each a kind of the world's catalog (catalog/kinds.ts), so a kind the world makes while it runs can be carried by
 * anyone. Feelings are faded on read, from the day they were set at the kind's nightly rate, so no daily pass touches every row. A row
 * without any keeps its traits JSON exactly as before.
 */

/** Below this a feeling is gone; from FELT it colours choices and shows over a head. The same bars as a talker's (npc/emotions.ts). */
export const ROW_FADED = knob("people.row_faded", 0.1, [0, 1], "Open traits and feelings on townsfolk (N95 step 3). A townsperson's row can carry traits beyond the core ones (`more`) and lasting feelings (`feel`), each a kind of the world's catalog (catalog/kinds.ts), so a kind the world makes while...");
export const ROW_FELT = knob("people.row_felt", 0.3, [0, 1], "ROW_FELT in game/people/kinds.ts");
/** Most feelings a row keeps (the weakest go first). */
export const ROW_FEELINGS_MAX = knob("people.row_feelings_max", 6, [0, 24], "Most feelings a row keeps (the weakest go first).", { int: true });
/** Most traits beyond the core ones a person carries. */
export const MORE_TRAITS_MAX = knob("people.more_traits_max", 4, [0, 16], "Most traits beyond the core ones a person carries.", { int: true });

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** A stored feeling's strength on `day`: faded each night since it was set, by its kind and the person's forgiveness. */
export function strengthOn(f: RowFeeling, day: number, forgiveness: number): number {
  const d = emotionDef(f.k);
  const share = d ? d.fade.base + d.fade.forgiveness * forgiveness : 0.3;
  return f.s * (1 - share) ** Math.max(0, day - f.since);
}

/** A row's feelings as they stand on `day`, strongest first, the faded ones gone. Cheap for a row with none. */
export function feelingsOfRow(row: Pick<PersonRow, "id" | "cls" | "traits">, day: number): Array<RowFeeling & { now: number }> {
  if (!row.traits || !row.traits.includes('"feel"')) return [];
  const t = traitsOfRow(row);
  if (!t.feel?.length) return [];
  const forgiveness = fullTraitsOf(row).forgiveness;
  return t.feel
    .map((f) => ({ ...f, now: strengthOn(f, day, forgiveness) }))
    // A kind the world has retired is let go (N95 step 4).
    .filter((f) => f.now >= ROW_FADED() && emotionDef(f.k) !== undefined)
    .sort((a, b) => b.now - a.now || (a.k < b.k ? -1 : 1));
}

/** A row's traits beyond the core ones, the kinds the world still knows. */
export function moreTraitsOf(row: Pick<PersonRow, "id" | "cls" | "traits">): Record<string, number> {
  if (!row.traits || !row.traits.includes('"more"')) return {};
  const more = traitsOfRow(row).more ?? {};
  return Object.fromEntries(Object.entries(more).filter(([k]) => traitDef(k) !== undefined));
}

/**
 * A feeling for a townsperson: the same kind about the same thing adds to what is left of it (up to 1), else it is a new one; the
 * weakest beyond ROW_FEELINGS_MAX are let go. Returns false when the kind is unknown or the person is gone.
 */
export function feel(people: Pick<PeopleStore, "get" | "update">, id: string, kind: string, strength: number, about: string, day: number): boolean {
  if (!emotionDef(kind)) return false;
  const row = people.get(id);
  if (!row || row.death !== null) return false;
  const t = fullTraitsOf(row);
  const text = about.slice(0, 100);
  const now = (f: RowFeeling) => strengthOn(f, day, t.forgiveness);
  const kept = (t.feel ?? []).filter((f) => now(f) >= ROW_FADED()).map((f) => ({ ...f }));
  const same = kept.find((f) => f.k === kind && f.about === text);
  if (same) {
    same.s = round3(Math.min(1, now(same) + strength));
    same.since = day;
  } else kept.push({ k: kind, s: round3(Math.min(1, strength)), about: text, since: day });
  kept.sort((a, b) => now(b) - now(a) || (a.k < b.k ? -1 : 1));
  t.feel = kept.slice(0, ROW_FEELINGS_MAX());
  people.update(id, { traits: JSON.stringify(t) });
  return true;
}

/** Give a townsperson a trait beyond the core ones (or set its value). False when the kind is unknown or core, or they carry too many. */
export function giveTrait(people: Pick<PeopleStore, "get" | "update">, id: string, trait: string, value: number): boolean {
  const def = traitDef(trait);
  if (!def || def.core) return false;
  const row = people.get(id);
  if (!row || row.death !== null) return false;
  const t = fullTraitsOf(row);
  const more = { ...(t.more ?? {}) };
  if (!(trait in more) && Object.keys(more).length >= MORE_TRAITS_MAX()) return false;
  more[trait] = round3(Math.max(0, Math.min(1, value)));
  t.more = more;
  people.update(id, { traits: JSON.stringify(t) });
  return true;
}

/** What the open kinds a person carries add to the choice menu (game/choice/registry.ts): each with its strength and its parts. */
export interface KindPull {
  label: string;
  amount: number;
  parts: Record<string, number>;
}

/** The pulls of a townsperson's extra traits and felt feelings on `day`. Empty (and cheap) for a row with neither. */
export function rowPulls(row: Pick<PersonRow, "id" | "cls" | "traits">, day: number): KindPull[] {
  const out: KindPull[] = [];
  for (const [k, v] of Object.entries(moreTraitsOf(row))) {
    const def = traitDef(k)!;
    if (Object.keys(def.parts).length > 0) out.push({ label: `trait: ${def.name}`, amount: v, parts: def.parts });
  }
  for (const f of feelingsOfRow(row, day)) {
    // Only what was felt before today: a place's day reads nothing another place's day wrote today (N25.9, lazy vs daily).
    if (f.now < ROW_FELT() || f.since >= day) continue;
    const def = emotionDef(f.k);
    if (def && Object.keys(def.parts).length > 0) out.push({ label: `feeling: ${def.name}`, amount: f.now, parts: def.parts });
  }
  return out;
}
