import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { tally } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { apprenticesDay } from "./apprentices.js";
import { groundOf, groundsDay } from "./grounds.js";
import { disciplineDay } from "./discipline.js";
import { harvestDay } from "./harvest.js";
import { handsDay, type HireData } from "./hire.js";
import { lookoutsDay } from "./lookouts.js";
import { postName } from "./posts.js";
import { roundsDay } from "./rounds.js";
import { isLookout, thievesDay } from "./thieves.js";
import { beatOf } from "./watch.js";

/**
 * The other trades at work (N73 step 6), a place's day after the watch's (office/day.ts): smiths swear their apprentices, healers walk
 * their rounds, the den's thieves work their streets, hunters keep their grounds, farmers take on harvest hands, gangs pay lookouts. One
 * small file each under game/roles/.
 */
export function tradesDay(realm: Realm, store: WorldStore, site: string, day: number, rows: readonly PersonRow[]): void {
  apprenticesDay(realm, store, site, rows);
  roundsDay(realm, store, site, day, rows);
  thievesDay(realm, store, site, day, rows);
  groundsDay(realm, store, site, day, rows);
  harvestDay(realm, store, site, day, rows);
  lookoutsDay(realm, store, site, day, rows);
  freePosts(realm, store, site, day, rows);
  disciplineDay(realm, store, site, day, rows);
  handsDay(realm, store, site, day);
}

/** Does this row keep a street for a trade (not the watch)? */
function postedFor(realm: Realm, r: PersonRow): boolean {
  const fac = r.faction ? realm.factions[r.faction] : undefined;
  return !!fac && fac.dissolved === undefined && (fac.trade === "healers" || fac.trade === "thieves");
}

/** One who kept a street for a guild they've left goes back to the streets at large. */
function freePosts(realm: Realm, store: WorldStore, site: string, day: number, rows: readonly PersonRow[]): void {
  const watchmen = new Set(store.records.openAt<HireData>("hire", site, (h) => h.data.role === "watchman" && h.data.until >= day).map((h) => h.a));
  let n = 0;
  for (const r of rows) {
    if (!beatOf(r) || r.job === "guard" || r.death !== null || watchmen.has(r.id) || postedFor(realm, r)) continue;
    store.people.update(r.id, { work: "streets" });
    r.work = "streets";
    n++;
  }
  if (n > 0) tally(realm, "posts_freed", n);
}

/** What a townsperson does for their trade, in words, for the cards ("rounds in the Poor End"), or null. */
export function postWords(realm: Realm, store: Pick<WorldStore, "records">, r: PersonRow): string | null {
  const fac = r.faction ? realm.factions[r.faction] : undefined;
  if (fac?.trade === "hunters") return groundOf(realm, store, r);
  const at = postName(realm, r);
  if (!at || !fac) return null;
  if (fac.trade === "healers") return `rounds in ${at}`;
  if (fac.trade === "thieves") return isLookout(realm, r) ? `watches the watch in ${at}` : `works ${at}`;
  return null;
}

/** The trades at work at a place, for the admin's settlement card. */
export function tradesRows(realm: Realm, store: WorldStore, site: string, day: number): Array<[string, string]> {
  const rows = (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null);
  const out: Array<[string, string]> = [];
  const group = (label: string, pick: (r: PersonRow) => string | null) => {
    const by = new Map<string, string[]>();
    for (const r of rows) {
      const w = pick(r);
      if (w) by.set(w, [...(by.get(w) ?? []), r.name]);
    }
    for (const [w, names] of [...by].sort((a, b) => a[0].localeCompare(b[0]))) out.push([label, `${w}: ${names.slice(0, 5).join(", ")}${names.length > 5 ? ` and ${names.length - 5} more` : ""}`]);
  };
  group("Healer", (r) => (realm.factions[r.faction ?? ""]?.trade === "healers" ? postWords(realm, store, r) : null));
  group("Thief", (r) => (realm.factions[r.faction ?? ""]?.trade === "thieves" ? postWords(realm, store, r) : null));
  group("Hunter", (r) => (realm.factions[r.faction ?? ""]?.trade === "hunters" ? postWords(realm, store, r) : null));
  const apprentices = rows.filter((r) => r.job === "apprentice" && realm.factions[r.faction ?? ""]?.trade === "smiths");
  if (apprentices.length) out.push(["Apprentices", `${apprentices.length} sworn with their masters: ${apprentices.slice(0, 5).map((r) => `${r.name} (to ${r.master ?? "?"})`).join(", ")}`]);
  const hires = store.records.openAt<HireData>("hire", site, (h) => h.data.until >= day && (h.data.role === "harvest hand" || h.data.role === "lookout"));
  for (const role of ["harvest hand", "lookout"]) {
    const hs = hires.filter((h) => h.data.role === role);
    if (hs.length) out.push([role === "lookout" ? "Gang lookouts" : "Harvest hands", `${hs.length}: ${hs.slice(0, 4).map((h) => `${store.people.get(h.a!)?.name ?? h.a} for ${h.data.employerName}`).join(", ")}`]);
  }
  return out;
}
