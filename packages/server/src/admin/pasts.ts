import type { AdminSection } from "@garden-of-eden/shared";
import { pastsOf, relicsAt, type PlacePast } from "../game/items/pasts.js";
import { retinueOf, type LeisureState } from "../game/leisure/events.js";
import { pinnedRefs, pinnedSites } from "../game/people/pins.js";
import type { AdminContext } from "./context.js";

/**
 * Pasts of dungeons and ruins (N43 rest) and heralds and squires (N41 rest) on the Society card. Read-only: reads what is kept.
 */
type Row = [string, string, string?];

export function pastsCardSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  if (!realm) return [];
  const rows: Row[] = Object.entries(pastsOf(realm))
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, 40)
    .map(([key, p]: [string, PlacePast]): Row => {
      const id = key.slice(key.indexOf(":") + 1);
      const dungeon = key.startsWith("dungeon:");
      const name = dungeon ? realm.dungeons[id]?.name ?? id : realm.settlements[id]?.name ?? id;
      const relics = ctx.store ? relicsAt(ctx.store, id).length : 0;
      return [`${dungeon ? "Dungeon" : "Ruin"}: ${name}`, `${p.was}, built by ${p.builtBy} (day ${p.builtAt}); ${p.fell} (day ${p.fellAt})${p.war ? `; war ${p.war}` : ""}${p.hoard ? `; hoard: ${p.hoard.what}, ${p.hoard.worth}c` : ""}${relics > 0 ? `; ${relics} lost item(s) lie there` : ""}`, ...(dungeon ? [] : [`place:${id}`])] as Row;
    });
  const out: AdminSection[] = [{ title: `Pasts of dungeons and ruins (N43 rest): ${rows.length}`, rows: rows.length > 0 ? rows : [["None yet", "pasts are made weekly"]] }];
  const l = realm.leisure as LeisureState | undefined;
  const ret = l ? retinueOf(l) : null;
  const hrows: Row[] = [
    ...Object.entries<{ id: string; name: string; since: number }>(ret?.heralds ?? {}).sort().map(([site, h]): Row => [`Herald of ${realm.settlements[site]?.name ?? site}`, `${h.name} since day ${h.since}`, `town:${h.id}`]),
    ...Object.entries<{ id: string; name: string; since: number }>(ret?.squires ?? {}).sort().slice(0, 30).map(([k, s]): Row => [`Squire to ${ctx.store?.people.get(k)?.name ?? k}`, `${s.name} since day ${s.since}`, `town:${s.id}`]),
  ];
  out.push({ title: `Heralds and squires (N41 rest): ${hrows.length}`, rows: hrows.length > 0 ? hrows : [["Nobody", "no herald has cried a tournament and no knight has taken a squire"]] });
  const sites = [...pinnedSites(realm, ctx.store ?? undefined)].sort();
  out.push({ title: `Pinned, worked out in full (N17 rest): ${pinnedRefs().length}`, rows: sites.length > 0 ? sites.map((s): Row => [realm.settlements[s]?.name ?? s, "worked out every day, first, even if lazy", `place:${s}`]) : [["Nobody", "nothing is pinned"]] });
  return out;
}
