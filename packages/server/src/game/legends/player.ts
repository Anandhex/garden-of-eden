import type { PlayerState } from "../../npc/types.js";
import { note } from "../journal.js";
import type { Realm } from "../realm/types.js";
import { peekLegends, songsAt } from "./model.js";

/**
 * The player hears songs (N68 step 3): an evening at a place with an inn where a song is sung, they hear it in the version sung there,
 * kept with where and when (`player.songs`) and a journal line the first time. The player's chronicle is made from these.
 */
export function hearSongs(realm: Realm, p: PlayerState, site: string, day: number): string[] {
  const s = realm.settlements[site];
  if (!s || (s.buildings.inn ?? 0) === 0 || p.road) return [];
  const st = peekLegends(realm);
  if (!st) return [];
  const out: string[] = [];
  for (const song of songsAt(realm, site)) {
    const heard = (p.songs ??= {});
    if (heard[song.id]) continue;
    // Only one version of a legend: the first heard stands (a later variant is the same song to the listener's ear).
    if (Object.keys(heard).some((id) => st.songs.find((x) => x.id === id)?.legend === song.legend)) continue;
    heard[song.id] = { day, site, variant: song.variant };
    const l = st.legends.find((x) => x.id === song.legend);
    const line = `At the inn in ${s.name} they ${song.form === "tale" ? "tell the tale" : "sing"} of ${l?.title ?? "old days"}: "${song.text}"`;
    note(p, { id: `song:${song.id}`, day, kind: "rumour", text: line });
    out.push(line);
  }
  return out.slice(0, 2);
}
