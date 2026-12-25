import { config } from "../../config.js";
import { unitFor } from "../dice.js";
import { churchOfKingdom } from "../faith/model.js";
import { outbreakAt } from "../epidemic/model.js";
import { atWar } from "../realm/economy.js";
import { realmNews, tally } from "../realm/log.js";
import type { BuildingId, Realm, Settlement } from "../realm/types.js";
import { peekTrade } from "../trade/model.js";
import { squalorOf } from "../upkeep/model.js";
import { builtOf, castleOf, has, logBuilt, peekBuilt, type Builder, type Site, type Thing } from "./built.js";
import { kindCost, sitesAt, startSite, type SiteOpts } from "./sites.js";

/**
 * Many builders, not one head (N96 B2, B5, B7, W7, W9). The economy's buildings go to whoever would build them: a guild its hall, the
 * church its temple, a rich family the inn or the smithy, a council its works, else the town. Besides, each place on its weekday weighs
 * the works it lacks: a lord's manor or keep, a well (the townsfolk club together), drains, a bathhouse, a cistern, a mill, a watchtower
 * on the border, archery butts; at most one of these at a time, each only when someone can pay for it.
 */

const name = (s: Settlement): string => `the town of ${s.name}`;
export const townBuilder = (s: Settlement): Builder => ({ ref: `s:${s.id}`, name: s.kind === "hamlet" || s.kind === "village" ? `the village of ${s.name}` : name(s), kind: "town" });
export const townsfolk = (s: Settlement): Builder => ({ ref: `s:${s.id}`, name: `the townsfolk of ${s.name}`, kind: "townsfolk" });

/** The richest figure living at a place with at least `want` in their purse, as a family builder. */
function richFamily(realm: Realm, s: Settlement, want: number): Builder | null {
  const f = Object.values(realm.figures)
    .filter((x) => x.alive && x.home === s.id && x.wealth >= want)
    .sort((a, b) => b.wealth - a.wealth || (a.id < b.id ? -1 : 1))[0];
  if (!f) return null;
  return { ref: `p:${f.id}`, name: `the ${f.name.split(" ").at(-1)} family`, kind: "family" };
}

/** The place's lord (its head), as a builder who pays from their own purse, if they can. */
function lordOf(realm: Realm, s: Settlement, want: number): Builder | null {
  const f = s.leader ? realm.figures[s.leader] : undefined;
  if (!f?.alive || f.wealth < want) return null;
  return { ref: `p:${f.id}`, name: f.name, kind: "lord" };
}

/** Who builds one of the economy's buildings (B2). */
export function builderFor(realm: Realm, s: Settlement, b: BuildingId, cost: number, council: boolean): Builder {
  const half = cost * 0.5;
  if (b === "guildhall") {
    const g = Object.values(realm.factions).find((f) => !f.dissolved && f.kind === "guild" && f.branches.includes(s.id) && f.wealth >= half);
    if (g) return { ref: `f:${g.id}`, name: g.name, kind: "guild" };
  }
  if (b === "temple" && s.kingdom && realm.kingdoms[s.kingdom]) {
    const c = churchOfKingdom(realm, realm.kingdoms[s.kingdom]!);
    if (c && !c.dissolved && c.wealth >= half) return { ref: `f:${c.id}`, name: c.name, kind: "church" };
  }
  if (b === "inn" || b === "smithy" || b === "market") {
    const fam = richFamily(realm, s, half);
    if (fam) return fam;
  }
  if (b === "barracks" || b === "walls") {
    const lord = lordOf(realm, s, half);
    if (lord) return lord;
  }
  if (council) return { ref: `s:${s.id}`, name: `the council of ${s.name}`, kind: "council" };
  return townBuilder(s);
}

/**
 * The economy wants a building (B1): it becomes a site. The economy's project is kept as the marker that the place is building (the
 * scaffolding mark, the admin), its day pushed on each week until the hands are done. Returns whether it started.
 */
export function beginBuilding(realm: Realm, s: Settlement, b: BuildingId, why: string, cost: number, day: number, council: boolean, opts: SiteOpts): boolean {
  const by = builderFor(realm, s, b, cost, council);
  const x = startSite(realm, s, day, { kind: "building", building: b, by, why, cost }, opts);
  if (!x) return false;
  s.project = { building: b, done: day + 8, cost };
  tally(realm, "projects");
  return true;
}

/** Keep the economy's project waiting while the site is open; let it finish (tomorrow) once done. */
export function holdProject(realm: Realm, x: Site, day: number, finished: boolean): void {
  const s = realm.settlements[x.site];
  if (!s?.project || s.project.building !== x.building) return;
  s.project.done = finished ? day + 1 : Math.max(s.project.done, day + 8);
}

/** Is a place on a border: a road to a place of another kingdom (or none), or afraid (N91). */
function border(realm: Realm, s: Settlement): boolean {
  if ((s.works?.fear ?? 0) >= 0.3) return true;
  return s.roads.some((id) => {
    const n = realm.settlements[id];
    return n && !n.abandoned && n.kingdom !== s.kingdom;
  });
}

const OWN_KINDS = new Set(["manor", "keep", "well", "clean_well", "drain", "bath", "cistern", "mill", "tower", "butts"]);

/** A place's week: if none of its own works is under way, the first it lacks that someone will pay for (with the week's dice). */
export function placeWorks(realm: Realm, s: Settlement, day: number, opts: SiteOpts): void {
  if (!config.society.projects || s.nomadic || s.way || s.species) return;
  if (sitesAt(realm, s.id).some((x) => OWN_KINDS.has(x.kind))) return;
  if (unitFor(realm.seed, "place-works", s.id, day) > 0.5) return;
  const b = peekBuilt(s);
  const big = s.kind === "town" || s.kind === "city" || s.kind === "capital";
  const lacks = (t: Thing) => !has(s, t);
  const tryKind = (kind: "manor" | "keep" | "well" | "clean_well" | "drain" | "bath" | "cistern" | "mill" | "tower" | "butts", why: string, by: (cost: number) => Builder | null): boolean => {
    const cost = kindCost(realm, s, kind);
    const who = by(cost);
    if (!who) return false;
    return startSite(realm, s, day, { kind, by: who, why, cost }, opts) !== null;
  };
  // A fouled well is cleaned out first: the townsfolk give their days.
  if (b?.fouled !== undefined && tryKind("clean_well", "before the sickness spreads", () => townsfolk(s))) return;
  // A lord builds a manor, then (in a town, afraid or at war) a keep (B7).
  const fear = (s.works?.fear ?? 0) >= 0.3 || atWar(realm, s);
  if (s.kind !== "hamlet" && castleOf(s) === 0 && s.population >= 60 && tryKind("manor", "to hold the lord's household and stores", (c) => lordOf(realm, s, c * 0.6) ?? (s.treasury > c * 2 ? townBuilder(s) : null))) return;
  if (big && castleOf(s) === 1 && fear && tryKind("keep", "against the danger", (c) => lordOf(realm, s, c * 0.5) ?? (s.treasury > c * 1.2 ? { ...townBuilder(s), kind: "lord", name: s.leader ? (realm.figures[s.leader]?.name ?? name(s)) : name(s) } : null))) return;
  // A well: the townsfolk club together (B5).
  if (s.population >= 30 && lacks("well") && tryKind("well", squalorOf(s) > 0.2 || outbreakAt(realm, s.id) ? "for clean water against the sickness" : "for clean water", () => townsfolk(s))) return;
  // A border place raises a watchtower with a beacon (W7).
  if (s.population >= 30 && lacks("tower") && border(realm, s) && tryKind("tower", "to watch the border", () => townBuilder(s))) return;
  // Archery butts on the green (W9).
  if (s.kind !== "hamlet" && lacks("butts") && tryKind("butts", "for the militia to practise", () => townsfolk(s))) return;
  // A mill by a family or the town.
  // A mill by a family or the town, where the market (N94) has none of its own.
  if (s.kind !== "hamlet" && lacks("mill") && !peekTrade(realm)?.mills[s.id] && (s.buildings.farms ?? 0) >= 1 && s.terrain !== "marsh" && s.terrain !== "snow" && tryKind("mill", "to grind the place's grain", (c) => richFamily(realm, s, c * 0.5) ?? townBuilder(s))) return;
  if (!big) return;
  if (lacks("drain") && tryKind("drain", "to carry off the filth", () => townBuilder(s))) return;
  if (lacks("cistern") && tryKind("cistern", "against fire and drought", () => townBuilder(s))) return;
  if (lacks("bath") && s.prosperity > 55) tryKind("bath", "for the townsfolk's health", (c) => richFamily(realm, s, c * 0.5) ?? townBuilder(s));
}

/** A well fouled (B5): rarely, likelier in dirty streets; it spreads sickness until cleaned out. */
export function wellWeek(realm: Realm, s: Settlement, day: number): void {
  const b = peekBuilt(s);
  if (b?.things?.well === undefined || b.fouled !== undefined) return;
  const yearly = 0.04 + 0.2 * squalorOf(s);
  if (unitFor(realm.seed, "well-foul", s.id, day) >= yearly / 7) return;
  b.fouled = day;
  tally(realm, "wells_fouled");
  logBuilt(b, day, "the well was fouled");
  realmNews(realm, day, s.id, "building", `The well of ${s.name} has been fouled: those who drink from it fall sick.`, 3, [s.name], { why: squalorOf(s) > 0.3 ? "the filth of the streets seeped into it" : "a dead animal in the shaft" });
}

/** Done: what a place's own work does when it stands. */
export function finishOwn(realm: Realm, s: Settlement, x: Site, day: number): void {
  const b = builtOf(s);
  const things = (b.things ??= {});
  const say = (t: string, n = 2) => realmNews(realm, day, s.id, "building", t, n, [s.name], { why: x.why });
  switch (x.kind) {
    case "clean_well":
      delete b.fouled;
      say(`The well of ${s.name} has been cleaned out and the water runs sweet again.`);
      break;
    case "manor":
      things.manor = day;
      say(`${s.name} has a manor house now, built by ${x.by.name}, to hold the lord's household, guards and stores.`, 3);
      break;
    case "keep":
      things.keep = day;
      say(`A stone keep stands over ${s.name}, raised by ${x.by.name}${x.dead > 0 ? `; ${x.dead} died building it` : ""}.`, 5);
      break;
    case "well":
    case "drain":
    case "bath":
    case "cistern":
    case "mill":
    case "tower":
    case "butts":
      things[x.kind] = day;
      say(`${s.name} has ${x.kind === "drain" ? "new drains" : x.kind === "butts" ? "archery butts on the green" : `a new ${x.kind === "tower" ? "watchtower with a beacon" : x.kind === "bath" ? "bathhouse" : x.kind}`}, built by ${x.by.name}.`, x.kind === "butts" ? 1 : 2);
      break;
    default:
      break;
  }
}
