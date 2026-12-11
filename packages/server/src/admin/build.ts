import type { AdminSection } from "@garden-of-eden/shared";
import type { AdminContext } from "./context.js";
import type { Settlement } from "../game/realm/types.js";
import { castleOf, peekBuild, peekBuilt, ROAD_WORDS, type Site } from "../game/works/built.js";
import { siteLabel } from "../game/works/sites.js";

/**
 * Everything is built by someone (N95) on the admin page: on the Society card, every open building site (what, for whom, how far, its
 * hands by name, why stopped), what places have built, charters, beacons, the roads at their best and worst, and the realm's building
 * log; on a place's card, its sites and works. Read-only.
 */
type Row = [string, string, string?];

function siteLine(ctx: AdminContext, x: Site): string {
  const names = ctx.store ? x.crew.map((id) => ctx.store!.people.get(id)?.name ?? id) : [];
  return `${siteLabel(x)} for ${x.by.name} (${x.by.kind}) ${x.why}, since day ${x.start}: ${Math.round(x.done)}/${x.need} man-days, ${x.paid}/${x.cost} copper paid, ${names.length > 0 ? `${names.length} hands (${names.slice(0, 5).join(", ")}${names.length > 5 ? "…" : ""})` : `${x.count} hands`}${x.stopped ? `; stopped: ${x.stopped}` : ""}${x.dead > 0 ? `; ${x.dead} dead` : ""}${x.corvee ? "; forced labour" : ""}`;
}

export function buildSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  if (!realm) return [];
  const st = peekBuild(realm);
  const places = Object.values(realm.settlements).filter((s) => !s.abandoned).sort((a, b) => (a.id < b.id ? -1 : 1));
  const sites = st?.sites ?? [];
  const placeName = (id: string) => realm.settlements[id]?.name ?? id;
  const roads = Object.entries(st?.roads ?? {});
  const things = places.flatMap((s) => Object.keys(peekBuilt(s)?.things ?? {}).map((t) => [s, t] as const));
  const charters = places.filter((s) => peekBuilt(s)?.charter);
  const shacks = places.filter((s) => (peekBuilt(s)?.houses?.shacks ?? 0) > 0);
  const broken = Object.entries(st?.crossings ?? {}).filter(([, c]) => c.broken !== undefined);
  return [
    {
      title: `Building (N95): ${sites.length} sites open, ${things.length} works standing, ${charters.length} charters, ${roads.length} roads kept, ${broken.length} bridges down`,
      rows: [
        ...sites.map((x): Row => [`Site at ${placeName(x.site)}`, siteLine(ctx, x), `place:${x.site}`]),
        ...places.filter((s) => castleOf(s) > 0).map((s): Row => [`${s.name}'s castle`, castleOf(s) === 2 ? "a stone keep" : "a manor house", `place:${s.id}`]),
        ...charters.map((s): Row => [`${s.name}'s charter`, `granted day ${peekBuilt(s)!.charter!.day} by ${placeName(peekBuilt(s)!.charter!.from)}${peekBuilt(s)!.charter!.fair !== undefined ? "; a yearly fair" : ""}`, `place:${s.id}`]),
        ...shacks.map((s): Row => [`${s.name}'s shacks`, `${peekBuilt(s)!.houses!.shacks} outside the gate; ${peekBuilt(s)!.houses!.ruins} ruins; ${peekBuilt(s)!.houses!.fallen} fallen in`, `place:${s.id}`]),
        ...broken.map(([id]): Row => ["Bridge down", id]),
        ...roads
          .sort((a, b) => b[1].use - a[1].use)
          .slice(0, 8)
          .map(([id, r]): Row => [`Road ${id.split("~").map(placeName).join(" to ")}`, `${ROAD_WORDS[r.q]}, condition ${Math.round(r.cond)}, ${r.use} a week${r.toll ? `, toll x${r.toll}` : ""}`]),
        ...[...(st?.log ?? [])].reverse().slice(0, 12).map((l): Row => [`Day ${l.day}`, l.text]),
      ],
    },
  ];
}

/** A place's own rows: its sites, works, charter, houses, drill, inn and log. */
export function buildPlaceRows(ctx: AdminContext, s: Settlement): Row[] {
  const realm = ctx.world().realm;
  if (!realm) return [];
  const rows: Row[] = [];
  for (const x of (peekBuild(realm)?.sites ?? []).filter((y) => y.site === s.id)) rows.push(["Building (N95)", siteLine(ctx, x)]);
  const b = peekBuilt(s);
  if (!b) return rows;
  const things = Object.keys(b.things ?? {});
  if (things.length > 0) rows.push(["Works (N95)", `${things.join(", ")}${b.fouled !== undefined ? `; the well fouled since day ${b.fouled}` : ""}`]);
  if (b.charter) rows.push(["Market charter (N95)", `since day ${b.charter.day}${b.charter.fair !== undefined ? ", with a yearly fair" : ""}`]);
  if (b.houses) rows.push(["Houses (N95)", `${b.houses.built} built by families, ${b.houses.ruins} ruins, ${b.houses.shacks} shacks, ${b.houses.fallen} fallen in`]);
  if (b.drill) rows.push(["Militia drill (N95)", b.drill.toFixed(2)]);
  if (b.inn) rows.push(["Inn (N95)", `trade ${b.inn.busy.toFixed(2)}${b.inn.shut !== undefined ? `; closed since day ${b.inn.shut}` : ""}`]);
  if (b.corvee !== undefined) rows.push(["Forced labour (N95)", `last called day ${b.corvee}`]);
  for (const l of [...(b.log ?? [])].reverse()) rows.push([`Building, day ${l.day}`, l.text]);
  return rows;
}
