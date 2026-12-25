import { isOpenGround } from "@garden-of-eden/shared";
import { layStage, type Stage } from "@garden-of-eden/shared/view";
import { config } from "../../config.js";
import type { Realm } from "../realm/types.js";
import { groundAt, landOf } from "../road/ground.js";
import { tileIn } from "../road/placed.js";
import type { SiteMap } from "../../web/sites.js";

/** Where the scenes of a village are laid out (shared view/stage.ts), worked out once per map: the view draws them there, and its people work there. */
const stages = new WeakMap<object, Stage>();
export function stageOf(realm: Realm | null, site: string, map: SiteMap): Stage {
  const land = config.openLand && realm ? landOf(realm) : null;
  const placed = land?.placed.get(site);
  // Set down on the open land (N106), its tiles are as they are walked there: lanes in from the roads, the country's own trees along its rim.
  const set = land && placed?.map === map ? placed : null;
  const hit = stages.get(set ?? map.tiles);
  if (hit) return hit;
  const tiles = set ? map.tiles.map((row, y) => row.map((t, x) => (set.wild[y * map.w + x] ? (isOpenGround(groundAt(land!, set.x0 + x, set.y0 + y)) ? "grass" : "tree") : (tileIn(set, x, y) ?? t)))) : map.tiles;
  const stage = layStage({ ...map, tiles });
  stages.set(set ?? map.tiles, stage);
  return stage;
}
