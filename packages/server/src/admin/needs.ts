import type { AdminSection } from "@garden-of-eden/shared";
import type { AdminContext } from "./context.js";
import { config } from "../config.js";
import { band, homeWords, storesWords } from "../game/supply/model.js";
import { kitShares } from "../game/supply/kit.js";
import { peekNeeds, type Thing } from "../game/supply/state.js";
import { thingWords } from "../game/supply/things.js";

/** How many things of each kind, and how many out of use. */
function thingsLine(ts: Thing[]): string {
  const by: Record<string, [number, number]> = {};
  for (const t of ts) {
    const x = (by[t.kind] ??= [0, 0]);
    x[0]++;
    if (t.broken !== undefined) x[1]++;
  }
  return Object.entries(by).map(([k, [n, b]]) => `${k}s ${n} (${b} out of use)`).join(", ") || "none";
}

/**
 * Everything needs something (N105) on the admin page: the Society card's section (counts, places short of wood, light, fodder or charcoal,
 * homes by soundness, the last happenings) and a place's rows (its stores, last week, its worst homes).
 */
type Row = [string, string, string?];

const counts = (m: Record<string, number>): string =>
  Object.entries(m)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([k, n]) => `${k} ${n}`)
    .join(", ") || "none";

export function needsSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  const title = "Everything needs something (N105)";
  if (!realm) return [{ title, unavailable: "no realm" }];
  if (!config.society.supply) return [{ title, unavailable: "SUPPLY=off" }];
  const d = peekNeeds(realm);
  if (!d) return [{ title, unavailable: "no week of needs has run yet" }];
  const place = (id: string) => realm.settlements[id]?.name ?? id;
  const places = Object.entries(d.places);
  const homes = places.flatMap(([, p]) => Object.values(p.homes));
  const bands = [0, 0, 0, 0];
  for (const h of homes) bands[h.fell !== undefined ? 3 : Math.max(...h.c.map((c) => band(c)))]!++;
  const mean = homes.length ? homes.reduce((a, h) => a + (h.c[0]! + h.c[1]! + h.c[2]!) / 3, 0) / homes.length : 0;
  const short = (pick: (p: (typeof places)[number][1]) => boolean) => places.filter(([, p]) => pick(p)).map(([id]) => place(id)).slice(0, 12).join(", ") || "none";
  const rows: Row[] = [
    ["Counts", counts(d.counts)],
    ["Homes", `${homes.length} counted, mean soundness ${Math.round(mean)}; sound ${bands[0]}, worn ${bands[1]}, failing ${bands[2]}, fallen in ${bands[3]}`],
    ["Cold (under 60% warm)", short((p) => p.warm < 0.6)],
    ["Dark (lamps under half lit)", short((p) => p.lit < 0.5)],
    ["Hungry beasts (under 60% fed)", short((p) => p.fed < 0.6)],
    ["Cold forges", short((p) => !p.forge)],
    ["Things (piers, boats, carts)", thingsLine(places.flatMap(([, p]) => Object.values(p.things ?? {})))],
    ["Piers down", short((p) => p.things?.pier?.broken !== undefined)],
    ["In rags (over a fifth of households)", short((p) => kitShares(p.homes).ragged > 20)],
    ["Watch with rusty arms (under 40)", short((p) => p.arms !== undefined && p.arms < 40)],
    ["Leather (fourth cut)", `hides waiting ${Math.round(places.reduce((a, [, p]) => a + (p.hides ?? 0), 0))}, in the pits ${places.reduce((a, [, p]) => a + (p.pits ?? []).reduce((b, x) => b + x.n, 0), 0)}, leather ${Math.round(places.reduce((a, [, p]) => a + (p.leather ?? 0), 0))}`],
    ["Barefoot (under 60% shod)", short((p) => p.shod !== undefined && p.shod < 0.6)],
    ["Unwashed (under 40% can wash)", short((p) => p.washed !== undefined && p.washed < 0.4)],
    ["Mice in the stores (over half)", short((p) => (p.mice ?? 0) > 0.5)],
    ["Woodworm", `${homes.filter((h) => h.worm).length} homes wormy, ${homes.filter((h) => h.tarred !== undefined).length} tarred`],
    ["Quality of kit", (() => { const q = [0, 0, 0]; for (const h of homes) if (h.q) { q[h.q[0]!]!++; q[h.q[1]!]!++; } return `poor ${q[0]}, middling ${q[1]}, good ${q[2]} (tools and clothes bought)`; })()],
    ["Cheats at work", places.flatMap(([id, p]) => Object.values(p.cheats ?? {}).map((x) => `${x.name} (${x.how}, ${place(id)}, took ${x.took})`)).slice(0, 10).join("; ") || "none"],
    ["Empty houses stripped", `${places.reduce((a, [, p]) => a + (p.stripped?.length ?? 0), 0)}`],
    ...d.last.slice(-12).reverse().map((x): Row => [`day ${x.day}, ${place(x.site)}`, x.text]),
  ];
  return [{ title: `${title}: ${homes.length} homes, ${bands[3]} fallen in`, rows }];
}

export function needsPlaceRows(ctx: AdminContext, site: string): Row[] {
  const realm = ctx.world().realm;
  const pl = peekNeeds(realm)?.places[site];
  if (!realm || !pl) return [];
  const worst = Object.entries(pl.homes)
    .sort((a, b) => Math.min(...a[1].c) - Math.min(...b[1].c))
    .slice(0, 5)
    .map(([lot, h]) => `lot ${lot}: ${homeWords(h) ?? "sound"}`);
  const k = kitShares(pl.homes);
  return [
    ["Needs (N105)", storesWords(pl)],
    ["Worst homes (N105)", worst.join("; ") || "none counted"],
    ["Things (N105)", Object.entries(pl.things ?? {}).map(([id, t]) => `${id}: ${thingWords(t)}`).join("; ") || "none"],
    ["Kit (N105)", `${k.ragged}% in rags, ${k.worn}% with worn-out tools`],
    ["By-products (N105)", `hides ${Math.round(pl.hides ?? 0)}, in the pits ${(pl.pits ?? []).reduce((a, x) => a + x.n, 0)}, leather ${Math.round(pl.leather ?? 0)}, ash ${Math.round(pl.ash ?? 0)}, soap ${Math.round(pl.soap ?? 0)}, tar ${Math.round(pl.tar ?? 0)}; washed ${Math.round((pl.washed ?? 1) * 100)}%, shod ${Math.round((pl.shod ?? 1) * 100)}%`],
    ["Pests (N105)", `mice ${Math.round((pl.mice ?? 0) * 100)}%, ${Object.values(pl.homes).filter((h) => h.worm).length} homes with woodworm, ${Object.values(pl.homes).filter((h) => h.tarred !== undefined).length} tarred`],
    ["Cheats (N105)", [...Object.values(pl.cheats ?? {}).map((x) => `${x.name}: ${x.how} since day ${x.since}, took ${x.took}`), ...(pl.caught ?? []).map((x) => `${x.name} caught (${x.how}) day ${x.day}`)].join("; ") || "none"],
    ["The watch's arms (N105)", pl.arms === undefined ? "no watch counted" : `${Math.round(pl.arms)} of 100`],
  ];
}
