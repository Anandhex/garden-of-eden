import { magicPlacesNear } from "../magic/places.js";
import { realmNews } from "../realm/log.js";
import type { Realm, Settlement } from "../realm/types.js";
import type { WeekCtx } from "./ctx.js";
import { count, creedOf, DEV, devotionPart, devUnit, note, saintsAt, type Sacred } from "./state.js";

/** Lands whose holy places are trees; elsewhere it is water, and most of all in the desert. */
const GROVES: ReadonlySet<string> = new Set(["forest", "hills", "jungle", "snow", "moor"]);

/**
 * H8 sacred places in the wild (N99). A place may have one old holy place in its country: the standing stones on a ley line near it
 * (N51's magical places), else (by the seed) a spring in a valley, marsh or coast, or an old grove in forest and hills. Folk of the old
 * ways and the devout leave offerings there each week (ribbons, bread, pins: counted, not coin). The place's church, the first week it
 * takes notice, blesses it (a saint's well, where a saint lies here) or bans it (a church of purity or holy order calls it heathen). Zealots
 * may desecrate a banned site: an event, news, and a dread over the place that feeds its run of bad luck (H3) for some weeks.
 */
export function sacredOf(realm: Realm, s: Pick<Settlement, "id" | "name" | "terrain">): Sacred | null {
  const d = devotionPart(realm);
  const had = d.sacred[s.id];
  if (had) return had;
  const stones = magicPlacesNear(realm, s.id).find((m) => m.kind === "ley");
  let kind: Sacred["kind"] | null = stones ? "stones" : null;
  if (!kind && devUnit(realm, "sacred-place", s.id) < 0.4) kind = GROVES.has(s.terrain) ? "grove" : "spring";
  if (!kind) return null;
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(devUnit(realm, "sacred-name", s.id) * xs.length)]!;
  const name = kind === "stones" ? pick(["the Old Stones", "the Nine Maidens", "the Giants' Ring", "the Whispering Stones"]) : kind === "grove" ? pick(["the Hollow Oak", "the Old Grove", "the Hanging Yew", "the Lady's Wood"]) : pick(["the Lady's Spring", "the Bright Well", "the Healing Spring", "the Wishing Well"]);
  return (d.sacred[s.id] = { id: stones?.id ?? `sacred:${s.id}`, site: s.id, kind, name, offerings: 0 });
}

export function sacredWeek(c: WeekCtx): void {
  const { realm, s, day } = c;
  const sp = sacredOf(realm, s);
  if (!sp) return;
  // ---- The church takes notice: a blessing or a ban ----
  if (!sp.church && c.faith && realm.factions[c.faith]) {
    const saint = saintsAt(realm, s.id).find((x) => x.faith === c.faith && x.canonised);
    const strict = creedOf(realm, c.faith).some((t) => t === "purity" || t === "obedience");
    if (saint && sp.kind === "spring") {
      sp.church = "blessed";
      sp.name = `${saint.name}'s Well`;
    } else sp.church = strict ? "banned" : devUnit(realm, "sacred-bless", s.id) < 0.5 ? "blessed" : "banned";
    count(realm, `sacred-${sp.church}`);
    note(realm, day, s.id, `${realm.factions[c.faith]!.name} ${sp.church} ${sp.name}`);
  }
  // ---- Offerings: the old ways and the devout (fewer where it is banned, none right after a desecration) ----
  const fresh = (sp.desecrated ?? -999) > day - DEV.fearWeeks() * 7;
  const givers = fresh ? 0 : c.adults.filter((r) => {
    const dev = c.devotionOf(r);
    return sp.church === "banned" ? dev < 0.4 && devUnit(realm, "offer", r.id, day) < 0.1 : devUnit(realm, "offer", r.id, day) < 0.05 + 0.1 * dev;
  }).length;
  sp.offerings += givers;
  if (givers > 0) count(realm, "sacred-offerings", givers);
  // ---- Desecrated by zealots ----
  if (sp.church === "banned" && !fresh && devUnit(realm, "desecrate", s.id, day) < DEV.desecrate()) {
    const zealot = c.adults.filter((r) => c.faithOf(r) === c.faith && c.devotionOf(r) >= 0.8).sort((a, b) => c.devotionOf(b) - c.devotionOf(a) || (a.id < b.id ? -1 : 1))[0];
    if (zealot) {
      sp.desecrated = day;
      c.pl.dread = day + DEV.fearWeeks() * 7;
      const what = sp.kind === "stones" ? "toppled the stones of" : sp.kind === "grove" ? "felled the trees of" : "filled in";
      c.evt("desecration", zealot.id, `desecrate:${s.id}:${day}`, `${zealot.name} and other zealots ${what} ${sp.name} by ${s.name}, calling it heathen; the old folk fear what will come of it`, 3);
      realmNews(realm, day, s.id, "faith", `Zealots ${what} ${sp.name} by ${s.name}; folk there fear the old powers' anger.`, 3, [s.name], { why: "the church banned it as heathen" });
      count(realm, "desecrations");
      note(realm, day, s.id, `${sp.name} desecrated`);
    }
  }
}
