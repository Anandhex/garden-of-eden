import { config } from "../../config.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { addGrievance } from "../chatter/grievance.js";
import type { WorldStore } from "../db.js";
import { streamFor, unitFor } from "../dice.js";
import { timberCost } from "../ecology/model.js";
import { outbreakAt } from "../epidemic/model.js";
import { worksMod } from "../office/posts.js";
import { homeRows } from "../liveness/common.js";
import { recordLifeEvent } from "../people/events.js";
import { crowdHands } from "../realm/crowd.js";
import { atWar, BUILDING_WORDS } from "../realm/economy.js";
import { addDeed, addRenown } from "../realm/figures.js";
import { balanceOf, sink } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import type { BuildingId, Realm, Settlement } from "../realm/types.js";
import { hire } from "../roles/hire.js";
import { seasonOf } from "../weather.js";
import { digForBuilding, materialCost } from "../wild/deposits.js";
import { BUILD, buildOf, builtOf, KIND_WORK, logBuilt, logRealm, SCALE, siteWords, type Builder, type Site, type SiteKind } from "./built.js";

/**
 * Building sites (N96 B1, G9). A site is started by a builder who has a share of its cost in hand; each week (on the place's weekday) its
 * hands work as many man-days as they are alive and the season, the war, a raid or a sickness allow; the builder pays that week's share
 * of the cost as it goes (wages and stone); a hand may be killed in a fall. A lord or town with no coin for wages may call forced labour
 * (G9): the work goes on unpaid, and the hands hold it against the lord. Done, the thing stands (finish.ts in `onFinish`).
 */

export interface SiteOpts {
  store?: WorldStore;
  live?: ReadonlySet<string>;
}

const words = (s: Pick<Site, "kind" | "building">): string => siteWords(s, (b) => (b === "farms" ? "new fields" : BUILDING_WORDS[b]));
export const siteLabel = words;

/** Who is picked for a kind of work, best first. */
const JOBS: Partial<Record<SiteKind, readonly string[]>> = {
  keep: ["miner", "smith", "labourer", "carpenter", "porter"],
  bell: ["smith", "carpenter", "labourer"],
  well: ["miner", "labourer", "farmer"],
  clean_well: ["labourer", "farmer"],
  road: ["labourer", "farmer", "porter", "carter"],
  mend_road: ["labourer", "farmer", "porter"],
  bridge: ["carpenter", "miner", "labourer"],
  house: ["carpenter", "labourer", "farmer"],
  rebuild: ["carpenter", "labourer", "farmer"],
};
const DEFAULT_JOBS = ["carpenter", "labourer", "miner", "porter", "farmer"];

/** Coin a kind costs at a place: its labour and stone, by the place's steward, timber and stone at hand. */
export function kindCost(realm: Realm, s: Settlement, kind: Exclude<SiteKind, "building">): number {
  const base = KIND_WORK[kind].cost * (SCALE[s.kind] ?? 1);
  if (base <= 0) return 0;
  return Math.round(base * worksMod(realm, s) * timberCost(realm, s.id) * materialCost(realm, s.id));
}

/** Man-days a site needs. */
export function needFor(kind: SiteKind, s: Settlement, cost: number): number {
  if (kind === "building") return Math.min(BUILD.maxNeed, Math.round(6 + cost / BUILD.copperPerDay));
  return Math.round(KIND_WORK[kind].need * Math.sqrt(SCALE[s.kind] ?? 1));
}

/** The crew a builder sends: a share of the place's people, within bounds by how big the work is. */
export function crewFor(need: number, people: number): number {
  const max = need > 400 ? 16 : need > 100 ? 12 : need > 30 ? 8 : 4;
  return Math.max(Math.min(2, people), Math.min(max, Math.round(people * 0.05)));
}

const unpaid = (b: Builder): boolean => b.kind === "townsfolk" || b.kind === "family";

/** Open sites at a place (or all). */
export const sitesAt = (realm: Realm, site?: string): Site[] => buildOf(realm).sites.filter((x) => site === undefined || x.site === site);

/**
 * Start a site, if the builder has the share of the cost it wants in hand and the place has hands. Its stone or clay is dug from the
 * place's deposits (N79) at the start. Returns the site, or null.
 */
export function startSite(realm: Realm, s: Settlement, day: number, o: { kind: SiteKind; building?: BuildingId; road?: string; crossing?: string; by: Builder; why: string; cost: number }, opts: SiteOpts): Site | null {
  const need = needFor(o.kind, s, o.cost);
  if (o.cost > 0 && balanceOf(realm, o.by.ref) < o.cost * (BUILD.startShare[o.by.kind] ?? 0.5)) return null;
  const want = crewFor(need, s.population);
  const st = buildOf(realm);
  const id = `bs${st.next}`;
  const rows = crowdHands(realm, day, { site: s.id, n: want, jobs: JOBS[o.kind] ?? DEFAULT_JOBS, ref: `build:${id}` });
  const count = rows ? rows.length : Math.min(want, Math.max(0, Math.floor(s.population * 0.3)));
  if (count <= 0) return null;
  st.next++;
  const crew: PersonRow[] = rows ?? [];
  if (rows && rows.length > 0 && opts.store) {
    // Their hire is written (N73) with no coffer: the builder pays the wages week by week out of its share of the cost.
    const employer = { id: o.by.ref.slice(2), name: o.by.name } as PersonRow;
    hire(realm, opts.store, { employer, inst: null, role: o.kind === "road" || o.kind === "mend_road" ? "road mender" : o.kind === "bridge" ? "bridge builder" : "builder's hand", pool: rows, n: rows.length, days: Math.ceil(need / rows.length) + 1, day, why: `${words(o)} at ${s.name}`, rng: streamFor(realm.seed, "build-hire", id, day), site: s.id, now: true });
  }
  if (o.cost > 0) digForBuilding(realm, s, Math.round(o.cost * (1 - BUILD.wageShare)), words(o), day);
  const x: Site = { id, site: s.id, kind: o.kind, ...(o.building ? { building: o.building } : {}), ...(o.road ? { road: o.road } : {}), ...(o.crossing ? { crossing: o.crossing } : {}), by: o.by, why: o.why, start: day, need, done: 0, crew: crew.map((r) => r.id), count, cost: o.cost, paid: 0, dead: 0 };
  st.sites.push(x);
  tally(realm, "sites_started");
  logBuilt(builtOf(s), day, `${o.by.name} began ${words(x)} (${need} man-days, ${count} hands${o.cost > 0 ? `, ${o.cost} copper` : ""})`);
  const named = crew.slice(0, 3).map((r) => r.name);
  const big = need >= 100;
  realmNews(realm, day, s.id, "building", `${cap(o.by.name)} ${o.by.kind === "townsfolk" ? "have" : "has"} begun ${words(x)} at ${s.name} ${o.why}${named.length > 0 ? `: ${named.join(", ")}${crew.length > 3 ? ` and ${crew.length - 3} more` : ""} at the work` : ""}.`, big ? 3 : 1, [s.name], { why: o.why, people: crew.slice(0, 3).map((r) => r.id) });
  return x;
}

/** Why no work can be done this week, or null; and the pace. */
function paceOf(realm: Realm, s: Settlement, day: number): { pace: number; why?: string } {
  if (s.lastRaided !== undefined && day - s.lastRaided <= 7) return { pace: 0, why: "raided" };
  if (outbreakAt(realm, s.id)) return { pace: 0, why: "sickness in the place" };
  if (seasonOf(day) === "winter") return { pace: BUILD.winterPace, why: "winter" };
  if (atWar(realm, s)) return { pace: BUILD.warPace, why: "the war" };
  return { pace: 1 };
}

/** A site's week: hands counted, coin paid, the work done; a fall; done, it stands. Returns true when finished or given up. */
export function siteWeek(realm: Realm, x: Site, day: number, opts: SiteOpts, onFinish: (x: Site, day: number) => void): boolean {
  const s = realm.settlements[x.site];
  if (!s || s.abandoned || s.fallen) return true;
  // The economy's building: the economy dropped its project (the place was given up), so the site goes too.
  if (x.kind === "building" && s.project?.building !== x.building) return true;
  let hands = x.count;
  if (opts.store && x.crew.length > 0) {
    // The place brought up to yesterday first (a lazy place as a daily one), so the same hands are counted either way (N25.9).
    const home = homeRows(realm, opts.store, x.site, day);
    const at = new Set(home.map((r) => r.id));
    const alive = home.length === 0 ? [...x.crew] : x.crew.filter((id) => at.has(id));
    // Short of hands (dead, moved away): more are taken on where the place has them.
    if (alive.length < Math.max(1, Math.ceil(x.count / 2))) {
      const more = crowdHands(realm, day, { site: x.site, n: x.count - alive.length, jobs: JOBS[x.kind] ?? DEFAULT_JOBS, ref: `build:${x.id}:${day}` });
      if (more) for (const r of more) if (!alive.includes(r.id)) alive.push(r.id);
    }
    x.crew = alive;
    hands = alive.length;
  }
  if (hands <= 0) {
    x.stopped = "no hands";
    return giveUp(realm, x, day);
  }
  const { pace, why } = paceOf(realm, s, day);
  if (pace <= 0) {
    x.stopped = why!;
    return false;
  }
  const work = Math.min(x.need - x.done, hands * pace * 7);
  // The week's share of the cost, wages and stone.
  const owe = x.cost > 0 ? Math.min(x.cost - x.paid, Math.ceil((x.cost * work) / Math.max(1, x.need))) : 0;
  let forced = false;
  if (owe > 0) {
    const have = balanceOf(realm, x.by.ref);
    if (have < owe) {
      // Forced labour (G9): a lord or a town short of wages calls its people to give their days; the stone must still be paid for.
      const stone = Math.ceil(owe * (1 - BUILD.wageShare));
      if (config.society.projects && (x.by.kind === "lord" || x.by.kind === "town") && have >= stone) {
        x.paid += sink(realm, x.by.ref, stone, `stone for ${words(x)}`, undefined, day);
        x.paid += Math.floor(owe * BUILD.wageShare);
        forced = true;
      } else {
        x.stopped = "no coin";
        x.broke ??= day;
        return giveUp(realm, x, day);
      }
    } else x.paid += sink(realm, x.by.ref, owe, unpaid(x.by) ? `stone for ${words(x)}` : `building ${words(x)}`, undefined, day);
  }
  delete x.broke;
  if (forced) corvee(realm, s, x, day, opts);
  x.done = Math.round((x.done + work) * 100) / 100;
  if (why) x.stopped = why;
  else delete x.stopped;
  // A fall from the scaffold, a stone dropped, a trench fallen in.
  const risk = BUILD.deathWeek * hands * (KIND_WORK[x.kind as Exclude<SiteKind, "building">]?.heavy || x.kind === "building" ? 1.5 : 1) * pace;
  if (unitFor(realm.seed, "site-death", x.id, day) < risk) siteDeath(realm, s, x, day, opts);
  if (x.done + 1e-6 < x.need) return false;
  tally(realm, "sites_done");
  const lead = x.by.ref.startsWith("p:") ? realm.figures[x.by.ref.slice(2)] : x.by.kind === "town" || x.by.kind === "lord" ? (s.leader ? realm.figures[s.leader] : undefined) : undefined;
  if (lead && x.need >= 100) {
    addRenown(lead, x.need >= 400 ? 3 : 1);
    addDeed(lead, `built ${words(x)} at ${s.name}`);
  }
  if (opts.store) for (const id of x.crew.slice(0, 3)) {
    const r = opts.store.people.get(id);
    if (r) recordLifeEvent(realm, opts.store, { kind: "built", actor: id, target: x.by.ref, site: s.id, day, key: `${x.id}:${id}`, details: `${r.name} helped build ${words(x)} at ${s.name} for ${x.by.name}`, importance: x.need >= 100 ? 3 : 2, why: x.why });
  }
  logBuilt(builtOf(s), day, `${x.by.name} finished ${words(x)}${x.dead > 0 ? `; ${x.dead} died at the work` : ""}`);
  logRealm(buildOf(realm), day, `${s.name}: ${x.by.name} finished ${words(x)}`);
  onFinish(x, day);
  return true;
}

/** Two years without coin, and the builder gives up: the half-built thing is left. */
function giveUp(realm: Realm, x: Site, day: number): boolean {
  const gone = x.stopped === "no hands" || (x.broke !== undefined && day - x.broke > BUILD.brokeYears * config.daysPerYear);
  if (!gone) return false;
  const s = realm.settlements[x.site];
  if (s && x.kind === "building" && s.project?.building === x.building) s.project = null;
  tally(realm, "sites_abandoned");
  if (s) {
    logBuilt(builtOf(s), day, `${x.by.name} gave up ${words(x)} half built (${x.stopped})`);
    realmNews(realm, day, s.id, "building", `The work on ${words(x)} at ${s.name} has been given up, half built.`, 2, [s.name], { why: x.stopped === "no hands" ? "nobody was left to do the work" : `${x.by.name} ran out of coin` });
  }
  return true;
}

/** A hand killed on the site: picked by the place's own day where its people are rows (as a fire's dead are), else one fewer. */
function siteDeath(realm: Realm, s: Settlement, x: Site, day: number, opts: SiteOpts): void {
  x.dead++;
  if (opts.live?.has(s.id)) realm.casualties.push({ site: s.id, cause: "accident", count: 1, event: `site:${x.id}:${day}`, day });
  else s.population = Math.max(0, s.population - 1);
  tally(realm, "site_deaths");
  realmNews(realm, day, s.id, "building", `A hand was killed in a fall at the building of ${words(x)} in ${s.name}.`, 2, [s.name], { why: "building is dangerous work" });
}

/** Forced labour (G9): the week's work unpaid; the fields and shops short of hands; the hands hold it against the lord. */
function corvee(realm: Realm, s: Settlement, x: Site, day: number, opts: SiteOpts): void {
  const b = builtOf(s);
  b.corvee = day;
  s.prosperity = Math.max(0, s.prosperity - 1);
  tally(realm, "corvee_weeks");
  const lord = s.leader ? realm.figures[s.leader] : undefined;
  if (opts.store && lord) {
    for (const id of x.crew) addGrievance(opts.store, { who: id, against: lord.id, cause: `corvee:${x.id}`, weight: 0.05, day });
    const first = x.crew[0] ? opts.store.people.get(x.crew[0]) : undefined;
    if (first && !x.corvee) recordLifeEvent(realm, opts.store, { kind: "corvee", actor: first.id, target: lord.id, site: s.id, day, key: `${x.id}:corvee`, details: `${first.name} was called to give days of unpaid work on ${words(x)} for ${lord.name}`, importance: 2, why: "the lord had no coin for wages" });
  }
  if (!x.corvee) {
    x.corvee = true;
    logBuilt(b, day, `forced labour called for ${words(x)}`);
    realmNews(realm, day, s.id, "building", `${lord ? lord.name : `The head of ${s.name}`} has called the households of ${s.name} to give days of unpaid work on ${words(x)}: lines of villagers carry stone under an overseer, and the fields go short of hands.`, 3, [s.name], { why: "no coin for wages" });
  }
}

const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
