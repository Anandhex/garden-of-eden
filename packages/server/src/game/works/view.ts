import type { Frame } from "@garden-of-eden/shared/view";
import type { Realm, Settlement } from "../realm/types.js";
import { peekBuild, peekBuilt, type Thing } from "./built.js";
import { fairDay, marketDay } from "./civic.js";
import { roadsOfPlace } from "./roads.js";
import { siteLabel } from "./sites.js";
import { dueToday } from "../liveness/common.js";

type Built = NonNullable<NonNullable<Frame["map"]["locale"]>["built"]>;

const THINGS: readonly Thing[] = ["well", "drain", "bath", "cistern", "mill", "tower", "butts", "manor", "keep", "hall", "bell"];

/** What a place has built and is building (N95), for the view to draw; null when there is nothing to show. Read-only. */
export function builtView(realm: Realm, s: Settlement): Built | null {
  const b = peekBuilt(s);
  const sites = (peekBuild(realm)?.sites ?? [])
    .filter((x) => x.site === s.id)
    .slice(0, 6)
    .map((x) => {
      const share = Math.round(Math.min(1, x.done / Math.max(1, x.need)) * 100) / 100;
      return { kind: x.kind === "building" ? x.building! : x.kind, label: siteLabel(x), by: x.by.name, share, stage: Math.min(3, Math.floor(share * 4)), hands: x.crew.length || x.count, ...(x.stopped ? { stopped: x.stopped } : {}) };
    });
  const roads = roadsOfPlace(realm, s);
  if (!b && sites.length === 0 && roads.length === 0) return null;
  const day = realm.day;
  const works = THINGS.filter((t) => b?.things?.[t] !== undefined);
  const h = b?.houses;
  const market = b?.charter !== undefined || (s.buildings.market ?? 0) > 0;
  return {
    sites,
    works,
    ...(b?.fouled !== undefined ? { fouled: true } : {}),
    ...(h && (h.ruins || h.shacks || h.fallen) ? { houses: { ruins: h.ruins, shacks: h.shacks, fallen: h.fallen } } : {}),
    ...(market ? { market: { charter: b?.charter !== undefined, today: marketDay(s, day) || fairDay(realm, s, day), fair: b?.charter?.fair !== undefined } } : {}),
    ...(b?.things?.bell !== undefined && marketDay(s, day) ? { bell: true } : {}),
    ...(b?.lit !== undefined && day - b.lit <= 1 ? { beacon: true } : {}),
    ...(b?.drill ? { drill: b.drill } : {}),
    ...(b?.things?.butts !== undefined && dueToday(s.id, day) ? { practice: true } : {}),
    ...(b?.inn ? { inn: { busy: b.inn.busy, shut: b.inn.shut !== undefined } } : {}),
    roads,
  };
}
