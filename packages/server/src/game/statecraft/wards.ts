import { config } from "../../config.js";
import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { ageOf } from "../liveness/common.js";
import { awayNote, byIdOrder, highBorn, type ScCtx } from "./ctx.js";
import { addTie, colourOf, count, note, peekStatecraft, SC, scUnit, statecraftPart, type Ward } from "./state.js";

/** Are two crowns at war with each other now? */
export function atWarWith(realm: Realm, a: string, b: string): boolean {
  const pa = `k:${a}`;
  const pb = `k:${b}`;
  return realm.wars.some((w) => w.end === undefined && ((w.attackers.includes(pa) && w.defenders.includes(pb)) || (w.attackers.includes(pb) && w.defenders.includes(pa))));
}

/** The crowns a kingdom is bound to by a standing treaty (peace, defence, tribute or marriage), by id. */
export function boundTo(realm: Realm, k: string, day: number): string[] {
  const me = `k:${k}`;
  const out = new Set<string>();
  for (const t of realm.treaties) {
    if (t.broken || t.until <= day || !["non_aggression", "mutual_defense", "tribute", "marriage_alliance"].includes(t.kind)) continue;
    const other = t.a === me ? t.b : t.b === me ? t.a : null;
    if (other?.startsWith("k:") && realm.kingdoms[other.slice(2)] && !realm.kingdoms[other.slice(2)]!.fallen) out.add(other.slice(2));
  }
  return [...out].sort();
}

/**
 * G5 hostages and wards (N101). A crown bound to another by a treaty sends a noble child of its capital to the other's court as a pledge:
 * the child lives there (away, purpose "ward"), in their home colours, until they come of age. If the two crowns fall to war, the ward
 * is a hostage in danger (held, not harmed: N22); at the peace or when grown they come home. A ward at a court warms the two crowns a
 * little (N78 ties). Run in the home place's week: the capital sends, and the home place brings its own back.
 */
export function wardsWeek(c: ScCtx): void {
  const { realm, s, day } = c;
  const st = statecraftPart(realm);
  // ---- Those of this place away as wards: hostage in a war, home when grown or at the peace ----
  for (const w of Object.values(st.wards).filter((x) => x.home === s.id && x.status !== "home").sort(byIdOrder)) {
    const row = c.store.people.get(w.id);
    if (!row || row.death !== null) {
      w.status = "home";
      w.ended = day;
      continue;
    }
    const war = atWarWith(realm, w.kingdom, w.hostKingdom);
    if (war && w.status === "ward") {
      w.status = "hostage";
      const host = realm.settlements[w.host];
      c.evt("ward-hostage", w.id, `hostage:${w.id}:${day}`, `${w.name}, a ward at ${host?.name ?? "a foreign court"}, is held a hostage now that the crowns are at war`, 4, { why: "a broken peace" });
      realmNews(realm, day, s.id, "politics", `With ${realm.kingdoms[w.kingdom]?.name ?? "their crown"} at war, ${w.name} is held a hostage at ${host?.name ?? "a foreign court"}.`, 3, [w.name], { people: [w.id] });
      count(realm, "wards-hostage");
      continue;
    }
    if ((w.status === "hostage" && !war) || ageOf(row, day) >= SC.wardHome()) {
      const was = w.status;
      w.status = "home";
      w.ended = day;
      c.store.people.update(w.id, { away: null });
      c.evt("ward-home", w.id, `ward-home:${w.id}`, was === "hostage" ? `${w.name} came home from captivity at the peace` : `${w.name} came home, grown, from fostering at ${realm.settlements[w.host]?.name ?? "a foreign court"}`, 3);
      count(realm, "wards-home");
      note(realm, day, s.id, `${w.name} home from ${realm.settlements[w.host]?.name ?? w.host}`);
    }
  }
  // ---- The capital sends a ward to a crown it is bound to ----
  const k = c.k;
  if (!k || k.capital !== s.id || k.fallen) return;
  if (scUnit(realm, "ward", s.id, day) >= SC.ward()) return;
  const sent = new Set(Object.values(st.wards).filter((w) => w.kingdom === k.id && w.status !== "home").map((w) => w.hostKingdom));
  const to = boundTo(realm, k.id, day).find((x) => !sent.has(x) && !atWarWith(realm, k.id, x));
  const host = to ? realm.kingdoms[to] : undefined;
  const hostSite = host ? realm.settlements[host.capital] : undefined;
  if (!host || !hostSite) return;
  const child = c.rows
    .filter((r) => highBorn(r) && !r.away && ageOf(r, day) >= 7 && ageOf(r, day) <= 13 && !st.wards[r.id])
    .sort((a, b) => (a.cls === "royal" ? 0 : 1) - (b.cls === "royal" ? 0 : 1) || byIdOrder(a, b))[0];
  if (!child) return;
  const w: Ward = { id: child.id, name: child.name, home: s.id, host: hostSite.id, kingdom: k.id, hostKingdom: host.id, since: day, colour: colourOf(realm, k.name), status: "ward" };
  st.wards[child.id] = w;
  c.store.people.update(child.id, { away: awayNote(child.id, "ward", day) });
  c.evt("ward-sent", child.id, `ward:${child.id}`, `${child.name} was sent to be fostered at the court of ${host.name}, a pledge of the peace`, 3, { why: `the treaty with ${host.name}` });
  realmNews(realm, day, s.id, "politics", `${child.name} of ${s.name} goes to the court of ${host.name} as a ward, a pledge between the crowns.`, 2, [child.name, host.name], { people: [child.id] });
  const until = day + 2 * config.daysPerYear;
  addTie(realm, k.id, host.id, SC.wardTie(), `a ward of ours at their court`, until);
  addTie(realm, host.id, k.id, SC.wardTie(), `a ward of theirs at our court`, until);
  count(realm, "wards");
  note(realm, day, s.id, `${child.name} sent as a ward to ${host.name}`);
}

/** The wards living at a court (a place's view): live, of another crown. */
export const wardsAt = (realm: Realm, site: string): Ward[] => Object.values(peekStatecraft(realm)?.wards ?? {}).filter((w) => w.host === site && w.status !== "home");
