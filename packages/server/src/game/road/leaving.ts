import type { CrowdMap, RoadData, RoadPoint } from "@garden-of-eden/shared";
import type { SiteMap } from "../../web/sites.js";
import type { PlacedMap, Way } from "./placed.js";

/**
 * How the townsfolk who work outside go out (N106). A place's own map is made before anyone knows where its roads run, and has miners and
 * hunters leave by one gate on its west side. On the open land a village has no such gate: they go out where the road to their mine or
 * their woods crosses its edge, along the lane there, and are met on that road (road/commute.ts).
 */
const plain = new WeakMap<SiteMap, CrowdMap>();
const onLand = new WeakMap<PlacedMap, CrowdMap>();

const asCrowd = (m: SiteMap): CrowdMap => ({ id: m.id, w: m.w, h: m.h, tiles: m.tiles, buildings: m.buildings, zones: m.zones });

/** The map a place's townsfolk walk on: the same object for the same map, so a place that grew gets its crowd made again. */
export function crowdMapOf(map: SiteMap, placed: PlacedMap | null | undefined, data: RoadData | null): CrowdMap {
  if (!placed || placed.map !== map || !data) return plain.get(map) ?? (plain.set(map, asCrowd(map)), plain.get(map)!);
  const hit = onLand.get(placed);
  if (hit) return hit;
  const { w, h } = map;
  const tiles = map.tiles.map((row) => [...row]);
  for (const [i, t] of placed.over) tiles[Math.floor(i / w)]![i % w] = t;
  const zones = map.zones.map((z) => {
    const kind = z.id === "exit_road" ? "workings:" : z.id === "exit_woods" ? "woods:" : null;
    const way = kind ? wayToWork(placed, data, `${kind}${placed.id}`) : undefined;
    if (!way) return z;
    const [x, y] = [way.at.x - placed.x0, way.at.y - placed.y0];
    return { ...z, x0: Math.max(0, x - 1), y0: Math.max(0, y - 1), x1: Math.min(w - 1, x + 1), y1: Math.min(h - 1, y + 1) };
  });
  const made = { ...asCrowd(map), tiles, zones };
  onLand.set(placed, made);
  return made;
}

/** The way out toward a work place (`workings:<site>`, `woods:<site>`): where its own road crosses the edge, else the crossing nearest it. */
export function wayToWork(p: PlacedMap, data: RoadData, work: string): Way | undefined {
  const place = data.places.find((q) => q.id === work);
  const far = (w: Way, to: RoadPoint) => Math.hypot(w.out.x - to.x, w.out.y - to.y);
  const middle = { x: p.x0, y: (p.y0 + p.y1) / 2 };
  const to = place?.at ?? middle;
  return [...p.ways].sort((a, b) => Number(b.road === place?.road) - Number(a.road === place?.road) || far(a, to) - far(b, to))[0];
}
