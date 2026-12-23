import type { AdminSection } from "@garden-of-eden/shared";
import type { AdminContext } from "./context.js";
import { config } from "../config.js";
import { herdName, livingHerd } from "../game/husbandry/herd.js";
import { peekHusbandry } from "../game/husbandry/state.js";
import { coldDecade, warmDecade } from "../game/husbandry/climate.js";

/**
 * Land and animals (N102) on the admin page: the Society card's section (counts, the decade's climate, plagues and pests now, household
 * beasts by kind, plantings, beasts grown wary or bold, mines, the last happenings) and a place's rows (cattle, pest, course, mine, night).
 */
type Row = [string, string, string?];

const counts = (m: Record<string, number>): string =>
  Object.entries(m)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([k, n]) => `${k} ${n}`)
    .join(", ") || "none";

export function husbandrySections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  const title = "Land and animals (N102)";
  if (!realm) return [{ title, unavailable: "no realm" }];
  if (!config.society.husbandry) return [{ title, unavailable: "HUSBANDRY=off" }];
  const d = peekHusbandry(realm);
  if (!d) return [{ title, unavailable: "no week of land and animals has run yet" }];
  const place = (id: string) => realm.settlements[id]?.name ?? id;
  const day = realm.day;
  const places = Object.entries(d.places);
  const pests = places.filter(([, p]) => p.pest && p.pest.until > day);
  const live = Object.values(d.animals).filter((a) => a.died === undefined);
  const byKind: Record<string, number> = {};
  for (const a of live) byKind[a.kind] = (byKind[a.kind] ?? 0) + 1;
  const plants = Object.values(d.plantings);
  const minds = Object.entries(d.beasts);
  const lean = d.climate.lean;
  const rows: Row[] = [
    ["Counts", counts(d.counts)],
    ["Climate (X6)", `decade ${d.climate.decade}, lean ${lean.toFixed(2)} (${coldDecade(lean) ? "cold" : warmDecade(lean) ? "warm" : "ordinary"})`],
    ["Plagues and pests (X1)", pests.map(([id, p]) => `${place(id)}: ${p.pest!.kind} since day ${p.pest!.since}${p.pest!.dead ? `, ${p.pest!.dead} head dead` : ""}${p.pest!.from ? ` (from ${place(p.pest!.from)})` : ""}`).join("; ") || "none"],
    ["Household beasts (X2)", `${counts(byKind)}; away at war ${live.filter((a) => a.away === "war").length}`],
    ["Clearing and regrowth (X3)", places.filter(([, p]) => p.cleared > 0 || p.regrown > 0 || p.scrub > 0).slice(0, 10).map(([id, p]) => `${place(id)}: ${p.cleared} cleared, scrub ${p.scrub.toFixed(2)}, ${p.regrown} regrown`).join("; ") || "none"],
    ["Fallow (X4)", places.filter(([, p]) => p.course?.forced || (p.poorUntil ?? 0) > day).slice(0, 10).map(([id, p]) => `${place(id)}: ${p.course?.forced ? "forced" : "rested"}, ${p.forcedYears} years running${(p.poorUntil ?? 0) > day ? ", poor decade" : ""}`).join("; ") || "all kept in the course"],
    ["Beasts that learn (X7)", minds.filter(([, m]) => (m.wary ?? 0) > day || m.bold !== undefined || m.grudge.length > 0).slice(0, 10).map(([id, m]) => `${id}: ${(m.wary ?? 0) > day ? "wary" : m.bold !== undefined ? "bold" : ""}${m.grudge.length ? `, grudges ${m.grudge.length}` : ""}, ${m.hurt.length} hurt this season`).join("; ") || "none"],
    ["Mines (X8)", places.filter(([, p]) => p.mine).slice(0, 10).map(([id, p]) => `${place(id)}: ${p.mine}${(p.boom ?? 0) > day ? ", booming" : ""}`).join("; ") || "none"],
    ["Plantings (X12)", `${plants.filter((p) => p.burned === undefined).length} standing (${plants.filter((p) => p.burned === undefined && day >= p.bears).length} bearing), ${plants.filter((p) => p.burned !== undefined).length} burned`],
    ...d.last.slice(-12).reverse().map((x): Row => [`day ${x.day}, ${place(x.site)}`, x.text]),
  ];
  return [{ title: `${title}: ${pests.length} pests, ${live.length} beasts, ${plants.filter((p) => p.burned === undefined).length} plantings`, rows }];
}

export function husbandryPlaceRows(ctx: AdminContext, site: string): Row[] {
  const realm = ctx.world().realm;
  const d = peekHusbandry(realm);
  if (!realm || !d) return [];
  const pl = d.places[site];
  if (!pl) return [];
  const day = realm.day;
  const bits: string[] = [`cattle ${pl.cattle}`];
  if (pl.pest && pl.pest.until > day) bits.push(`${pl.pest.kind} (${pl.pest.dead} dead)`);
  if (pl.course) bits.push(`${pl.course.forced ? "land forced" : `fallow ${Math.round(pl.course.rest * 100)}%`}`);
  if ((pl.poorUntil ?? 0) > day) bits.push("poor decade");
  if (pl.cleared > 0) bits.push(`${pl.cleared} cleared`);
  if (pl.scrub > 0) bits.push(`scrub ${pl.scrub.toFixed(2)}`);
  if (pl.mine) bits.push(`mine ${pl.mine}${(pl.boom ?? 0) > day ? ", boom" : ""}`);
  bits.push(`night danger ${pl.danger.toFixed(2)}${pl.gates ? ", gates shut at dusk" : ""}`);
  if (pl.wary.length > 0) bits.push(`${pl.wary.length} wary beasts`);
  if (pl.bold.length > 0) bits.push(`${pl.bold.length} bold beasts`);
  if (pl.weather) bits.push(`last week rain ${pl.weather.rain}, snow ${pl.weather.snow}, heat ${pl.weather.hot}`);
  const beasts = Object.values(d.animals).filter((a) => a.site === site && a.died === undefined);
  if (beasts.length > 0) bits.push(`${beasts.length} household beasts`);
  const nameOf = (lot: number) => {
    const id = pl.owners?.[lot];
    return (id && ctx.store?.people.get(id)?.name) || (lot < 0 ? "in common" : `lot ${lot}`);
  };
  const herd = (kind: "cow" | "sheep") => livingHerd(pl, kind).map((b) => `${herdName(b)} (${b.id}, ${nameOf(b.lot)})`).join("; ") || "none";
  return [
    ["Land and animals (N102)", bits.join(", ")],
    ["Cattle", herd("cow")],
    ["Sheep", herd("sheep")],
    ["Household beasts", beasts.map((a) => `${a.name} the ${a.kind} (${a.id}, ${nameOf(a.lot)})`).join("; ") || "none"],
  ];
}
