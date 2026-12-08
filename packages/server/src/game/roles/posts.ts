import type { District, DistrictKind } from "@garden-of-eden/shared";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { unitFor } from "../dice.js";
import type { Realm } from "../realm/types.js";
import { beatOf, placeDistricts } from "./watch.js";

/**
 * Posts in a place's districts (N73 step 6), for the trades that work its streets as the watch does (game/roles/watch.ts): healers on
 * their rounds, cutpurses in the crowds, footpads in the dark lanes, lookouts watching the watch. Each is given one district, written on
 * the row as their work (`zone:d:<district>`, the same as a guard's beat), so the crowd walks them there day after day. Posts are set once
 * a week on the place's own day (or the day someone has none): one to each district with any need while they last, the rest where the
 * need is most; most keep the street they know.
 */

/** Is today the week's day for setting posts of this kind here? */
export const postDay = (realm: Realm, site: string, kind: string, day: number): boolean => (day + Math.floor(unitFor(realm.seed, "post-day", kind, site) * 7)) % 7 === 0;

/** Each district's need, by its kind (0 or missing: none), with what adds to it. */
export function needsBy(realm: Realm, site: string, need: Partial<Record<DistrictKind, number>>, extra: (d: District) => number = () => 0): Array<{ d: District; need: number }> {
  return placeDistricts(realm, site)
    .map((d) => ({ d, need: (need[d.kind] ?? 0) > 0 ? need[d.kind]! + extra(d) : 0 }))
    .filter((x) => x.need > 0)
    .sort((a, b) => b.need - a.need || a.d.id.localeCompare(b.d.id));
}

/** Set the posts of these people across these districts. Deterministic from the rows and the day. Returns those whose post changed. */
export function setPosts(realm: Realm, store: Pick<WorldStore, "people">, site: string, day: number, kind: string, people: readonly PersonRow[], needs: ReadonlyArray<{ d: District; need: number }>): string[] {
  if (people.length === 0 || needs.length === 0) return [];
  const known = new Set(needs.map((n) => n.d.id));
  const weekly = postDay(realm, site, kind, day);
  if (!weekly && people.every((p) => known.has(beatOf(p) ?? ""))) return [];
  const count = new Map<string, number>(needs.map((n) => [n.d.id, 0]));
  let left = people.length;
  for (const n of needs) {
    if (left === 0) break;
    count.set(n.d.id, 1);
    left--;
  }
  const total = needs.reduce((t, n) => t + n.need, 0);
  while (left > 0) {
    const pick = needs.map((n) => ({ id: n.d.id, gap: (n.need / total) * people.length - count.get(n.d.id)! })).sort((a, b) => b.gap - a.gap || a.id.localeCompare(b.id))[0]!;
    count.set(pick.id, count.get(pick.id)! + 1);
    left--;
  }
  const room = new Map(count);
  const unplaced: PersonRow[] = [];
  for (const p of [...people].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const b = beatOf(p);
    if (b && (room.get(b) ?? 0) > 0 && (!weekly || unitFor(realm.seed, "post-move", kind, p.id, Math.floor(day / 7)) >= 0.2)) room.set(b, room.get(b)! - 1);
    else unplaced.push(p);
  }
  const changed: string[] = [];
  for (const p of unplaced) {
    const to = [...room].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
    if (!to) break;
    room.set(to, room.get(to)! - 1);
    if (beatOf(p) !== to) {
      store.people.update(p.id, { work: `zone:${to}` });
      p.work = `zone:${to}`;
      changed.push(p.id);
    }
  }
  return changed;
}

/** A row's post by its district's name, or null. */
export function postName(realm: Realm, row: Pick<PersonRow, "work" | "site">): string | null {
  const b = beatOf(row);
  return b ? (placeDistricts(realm, row.site).find((d) => d.id === b)?.name ?? b) : null;
}
