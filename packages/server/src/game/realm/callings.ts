import { landOfKind, type Calling } from "@garden-of-eden/shared";
import { unitFor } from "../dice.js";
import type { Realm, Settlement } from "./types.js";

/**
 * What each great place of a new world is known for (N135, shared town/callings.ts). The crowns' seats hold court; of the cities one is a
 * fortress and one the mages', the next lives by trade or its harbour; and of the towns one keeps an academy and about half the rest have
 * a name for something their land and their road suit. On a stream of its own, after the lands are settled, so nothing else about a world
 * changes for it. A saved world is never given callings: its maps are already lived in.
 */
export function settleCallings(realm: Realm): void {
  const u = (...what: Array<string | number>) => unitFor(realm.seed, "callings", ...what);
  const all = Object.values(realm.settlements).sort((a, b) => a.id.localeCompare(b.id));
  const free = new Set(all.filter((s) => s.kind === "city" || s.kind === "town"));
  const give = (s: Settlement | undefined, c: Calling): void => {
    if (!s) return;
    s.calling = c;
    free.delete(s);
    // A fortress has its walls and its garrison from the first day.
    if (c === "fortress") {
      s.buildings.walls = Math.max(2, s.buildings.walls ?? 0);
      s.buildings.barracks = Math.max(1, s.buildings.barracks ?? 0);
    }
    if (c === "pilgrim") s.buildings.temple = Math.max(2, s.buildings.temple ?? 0);
  };
  for (const s of all) if (s.kind === "capital") give(s, "court");
  const best = (kinds: readonly string[], c: Calling) =>
    [...free].filter((s) => kinds.includes(s.kind)).map((s) => ({ s, k: misfit(c, s) + u(c, s.id) })).sort((a, b) => a.k - b.k || a.s.id.localeCompare(b.s.id))[0]?.s;
  give(best(["city"], "fortress"), "fortress");
  give(best(["city"], "arcane"), "arcane");
  for (const s of [...free].filter((x) => x.kind === "city")) give(s, landOfKind(s.terrain).watery ? "port" : "trade");
  give(best(["town"], "academy"), "academy");
  // The towns that are left: half of them, each with what suits it best, no two alike while there is a choice.
  const left = [...free].sort((a, b) => u("which", a.id) - u("which", b.id));
  const names = new Set<Calling>(["baths", "craft", "pilgrim", "fortress", "port", "trade"]);
  for (const s of left.slice(0, Math.ceil(left.length / 2))) {
    const c = [...names].map((n) => ({ n, k: misfit(n, s) + u("town", n, s.id) })).sort((a, b) => a.k - b.k)[0]?.n;
    if (!c) break;
    names.delete(c);
    give(s, c);
  }
}

/** How ill a calling suits a place, 0 best. */
function misfit(c: Calling, s: Settlement): number {
  const on = (...lands: string[]) => (lands.includes(s.terrain) ? 0 : 1);
  switch (c) {
    case "fortress": return on("hills", "mountain", "badlands", "snow", "moor");
    case "arcane": return on("volcanic", "moor", "forest", "mountain") * 0.4;
    case "baths": return on("volcanic", "lakeland", "mountain", "desert") * 1.2;
    case "craft": return on("forest", "volcanic", "hills", "plains") * 0.6;
    case "port": return landOfKind(s.terrain).watery ? 0 : 5;
    case "pilgrim": return on("valley", "mountain", "jungle", "steppe") * 0.6;
    case "academy": return on("valley", "plains", "forest") * 0.4;
    default: return 0.5;
  }
}
