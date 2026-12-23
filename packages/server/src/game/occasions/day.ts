import type { CrowdDay, CrowdTask } from "@garden-of-eden/shared";
import type { Stage } from "@garden-of-eden/shared/view";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import type { Realm } from "../realm/types.js";
import { after } from "./after.js";
import { ahead } from "./ahead.js";
import { daily } from "./daily.js";
import { larderWeighed } from "../table/larder.js";
import { peekTable } from "../table/state.js";
import { standing, type Occasions, type StructureKind } from "./model.js";

const NONE: Occasions = { tasks: [], structures: [], say: [], shut: [] };
const memo = new WeakMap<Realm, Map<string, { key: string; occ: Occasions }>>();

/**
 * What a place's day asks of its people (N122), the most pressing first: what has happened to them, then what they are getting ready for or
 * gathered at, then the ordinary round. Worked out once for a day, and again when something new has happened. Changes nothing.
 */
export function occasionsAt(realm: Realm, store: WorldStore | undefined, site: string, day: number): Occasions {
  const s = realm.settlements[site];
  if (!s || s.abandoned || s.fallen || s.way) return NONE;
  const soc = realm.society as { disasters?: { list: unknown[] } } | undefined;
  const key = `${day}|${store?.people.revOf(site) ?? 0}|${realm.journeys.length}|${soc?.disasters?.list.length ?? 0}|${store?.records.open("jail").length ?? 0}|${peekTable(realm, site)?.week ?? ""}|${larderWeighed(realm, site) ?? ""}`;
  const per = memo.get(realm) ?? memo.set(realm, new Map()).get(realm)!;
  const hit = per.get(site);
  if (hit?.key === key) return hit.occ;
  const rows = store && store.people.count(site) > 0 ? (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && !r.captive) : [];
  const occ: Occasions = { tasks: [], structures: [], say: [], shut: [] };
  const c = { realm, store, s, day, rows, out: occ };
  after(c);
  ahead(c);
  daily(c);
  // Whoever is in a cell is nowhere else, whatever is on.
  occ.tasks.sort((a, b) => Number(b.at === "gaol") - Number(a.at === "gaol"));
  if (per.size > 12) per.clear();
  per.set(site, { key, occ });
  return occ;
}

/** What stands in a place at a minute of its day, put up or half way there, in quarters (the least of it shows as soon as anyone starts). */
export function raisedAt(realm: Realm, store: WorldStore, site: string, day: number, minute: number): Array<{ kind: StructureKind; what?: string; spot?: string; building?: number; up: number }> {
  return occasionsAt(realm, store, site, day).structures.flatMap((t) => {
    const up = Math.ceil(standing(t, day, minute) * 4 - 0.02) / 4;
    if (up <= 0) return [];
    return [{ kind: t.kind, ...(t.what ? { what: t.what } : {}), ...(t.spot.startsWith("b:") ? { building: Number(t.spot.slice(2)) } : { spot: t.spot }), up }];
  });
}

const grounded = new WeakMap<Occasions, { stage: Stage; tasks: CrowdTask[] }>();

/** A place's day with what it asks of people, each thing on its own ground where the stage has some for it. */
export function withOccasions(day: CrowdDay, occ: Occasions, stage: Stage | null): CrowdDay {
  if (occ === NONE) return day;
  let had = grounded.get(occ);
  if (stage && had?.stage !== stage) {
    const tasks = occ.tasks.map((t): CrowdTask => {
      const id = t.at.startsWith("stage:") ? t.at.slice(6) : t.at === "gaol" ? "gaol" : null;
      const spot = id ? stage.spots[id] : undefined;
      return spot ? { ...t, spot: { ...spot } } : t;
    });
    grounded.set(occ, (had = { stage, tasks }));
  }
  const tasks = had?.tasks ?? occ.tasks;
  return { ...day, ...(tasks.length > 0 ? { tasks } : {}), ...(occ.farm ? { farm: occ.farm } : {}), ...(occ.shut.length > 0 ? { shut: [...new Set(occ.shut)] } : {}), ...(occ.say.length > 0 ? { say: occ.say } : {}), ...(occ.tables ? { tables: occ.tables } : {}), ...(occ.homes ? { homes: occ.homes } : {}) };
}
