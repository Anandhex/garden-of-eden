import { config } from "../../config.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { streamFor, unitFor } from "../dice.js";
import { householdsOf, departHouseholds, type Catcher } from "../people/migration.js";
import type { LifeCtx } from "../people/step.js";
import { speciesOf } from "../../world/species.js";
import { ageFrom } from "../people/rules.js";
import { FAMINE } from "../realm/economy.js";
import { neighbours } from "../realm/generate.js";
import { crowding } from "../realm/houses.js";
import { realmNews, tally } from "../realm/log.js";
import { peekDisasters } from "./model.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Migration after a fire (N62): the free households whose home burned are a few days later looked at one by one. Each, by the day's dice,
 * either stays (with neighbours, in the half-burned street, waiting for the rebuilding) or goes: to the place where their kin live if it is
 * a near one (a parent, a grown child, a brother or sister who has a home there), otherwise to the best-off near neighbour with food and
 * room. They go the way every household does (`departHouseholds`: a journey on the road, a house in a district their class puts them in),
 * and the disaster's record keeps who went and whether kin took them in. Serfs and slaves are bound and stay; captives are held.
 */
export const FIRE_LEAVE = knob("disaster.fire_leave", 0.4, [0, 1], "Migration after a fire (N62): the free households whose home burned are a few days later looked at one by one. Each, by the day's dice, either stays (with neighbours, in the half-burned street, waiting for the rebuilding) or goes: to...");
/** The households are looked at this many days after the fire (the first days they sleep where they can), and never later than the window. */
export const FIRE_LEAVE_AFTER = knob("disaster.fire_leave_after", 2, [0, 8], "The households are looked at this many days after the fire (the first days they sleep where they can), and never later than the window.", { int: true });
export const FIRE_LEAVE_WINDOW = knob("disaster.fire_leave_window", 4, [0, 16], "FIRE_LEAVE_WINDOW in game/disaster/migrate.ts", { int: true });

export function fireMigrationDay(ctx: LifeCtx, day: number, live: ReadonlySet<string>, ensureCurrent: Catcher): number {
  const { realm, store } = ctx;
  const st = peekDisasters(realm);
  if (!st || !config.society.disasters) return 0;
  let total = 0;
  for (const d of st.list) {
    if (d.kind !== "fire" || d.migrated !== undefined || !d.burned || (d.houses ?? 0) < 1) continue;
    if (day - d.day < FIRE_LEAVE_AFTER()) continue;
    if (day - d.day > FIRE_LEAVE_WINDOW() || !live.has(d.site)) {
      d.migrated = day;
      continue;
    }
    d.migrated = day;
    const s = realm.settlements[d.site];
    if (!s || s.abandoned) continue;
    const burned = new Set(d.burned);
    const rows = (store.people.loadSite(s.id, "full") as PersonRow[]).filter((r) => r.death === null && r.away === null && !r.captive && r.home !== null && burned.has(r.home));
    if (rows.length === 0) continue;
    const near = neighbours(realm, s.id).filter((n) => live.has(n.id) && !n.abandoned && n.food > FAMINE());
    if (near.length === 0) continue;
    const nearIds = new Set(near.map((n) => n.id));
    // Who goes where: per household, by the dice; to kin where some live near, else the roomiest well-off neighbour.
    const byTo = new Map<string, { kin: boolean; ids: string[] }>();
    for (const h of householdsOf(rows, day, false)) {
      if (unitFor(realm.seed, "fire-leave", d.id, h.key) >= FIRE_LEAVE()) continue;
      const kinAt = kinPlace(ctx, h.members, nearIds, day);
      const to = kinAt ?? [...near].sort((a, b) => crowding(a) - crowding(b) || b.prosperity - a.prosperity || (a.id < b.id ? -1 : 1))[0]!.id;
      const g = byTo.get(to) ?? { kin: kinAt !== null, ids: [] };
      g.ids.push(...h.members.map((m) => m.id));
      byTo.set(to, g);
    }
    for (const [toId, g] of [...byTo].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      const to = realm.settlements[toId]!;
      ensureCurrent(s.id, day - 1);
      ensureCurrent(to.id, day - 1);
      const rng = streamFor(realm.seed, "fire-leave", d.id, toId);
      const gone = departHouseholds(ctx, s, to, g.ids.length, rng, day, { only: new Set(g.ids), purpose: `burned out of ${s.name}, for ${to.name}` });
      if (gone <= 0) continue;
      // Those who set out are no longer in their old rows' place or are away on the road: the tracked list is whoever of them did.
      const went = g.ids.filter((id) => {
        const r = store.people.get(id);
        return !!r && (r.site !== s.id || r.away !== null);
      });
      (d.moved ??= []).push({ to: toId, kin: g.kin, ids: went });
      total += went.length;
      tally(realm, "fire_migrants", went.length);
      if (g.kin) tally(realm, "fire_migrants_to_kin", went.length);
      s.population = store.people.livingCount(s.id);
      to.population = store.people.livingCount(to.id);
    }
    const n = (d.moved ?? []).reduce((a, m) => a + m.ids.length, 0);
    if (n > 0) realmNews(realm, day, s.id, "refugees", `${n} burned out of ${s.name} have gone to ${[...new Set((d.moved ?? []).map((m) => realm.settlements[m.to]?.name ?? m.to))].join(" and ")}${(d.moved ?? []).some((m) => m.kin) ? ", some to their kin" : ""}.`, 3, [s.name]);
  }
  return total;
}

/** The near place where a household's kin live (a parent or a grown child of its members, living, at home there), the lowest id first; else none. */
function kinPlace(ctx: LifeCtx, members: PersonRow[], near: ReadonlySet<string>, day: number): string | null {
  const people = ctx.store.people;
  const inHousehold = new Set(members.map((m) => m.id));
  const sites = new Set<string>();
  const consider = (r: PersonRow | null | undefined) => {
    if (r && r.death === null && r.away === null && !inHousehold.has(r.id) && near.has(r.site)) sites.add(r.site);
  };
  for (const m of members) {
    if (ageFrom(m.born_day, day) < speciesOf(m.species).adultAge) continue;
    for (const p of [m.mother, m.father]) if (p) consider(people.get(p));
    for (const c of people.childrenOf(m.id)) consider(c);
  }
  return [...sites].sort()[0] ?? null;
}
