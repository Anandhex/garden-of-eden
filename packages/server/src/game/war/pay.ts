import type { PersonRow } from "../../store/peopleStore.js";
import type { Rec } from "../../store/recordStore.js";
import { config } from "../../config.js";
import { siteMap } from "../../web/sites.js";
import { addGrievance } from "../chatter/grievance.js";
import { unitFor } from "../dice.js";
import { recordLifeEvent } from "../people/events.js";
import { ageFrom } from "../people/rules.js";
import type { LifeCtx } from "../people/step.js";
import { traitsOfRow } from "../people/traits.js";
import { transfer } from "../realm/ledger.js";
import { realmNews } from "../realm/log.js";
import { policyAt } from "../realm/policy.js";
import type { Party, Realm, War } from "../realm/types.js";
import { speciesOf } from "../../world/species.js";
import type { Army, SoldierData, WarDeadData } from "./armies.js";
import { knob } from "../../catalog/tuning.js";

/**
 * What a war costs and pays (N55, the parts the first cut left out). Every soldier is a real row of the people table, with an id, a home
 * and a record: nobody here is a nameless number.
 *
 * - **Mercenaries.** A crown with coin hires sellswords when its army is raised: a contract laid on the nearest places outside the war
 *   (`army.hire`), and each such place's own day picks the bold of fighting age there who take it (a soldier record, `how: "mercenary"`),
 *   with ten copper down to their household's place.
 * - **Wages.** Every few days the crown sends each soldier's pay home (the soldier's place's treasury: the family spends it there), through
 *   the ledger, so coin is moved, never made. A levy serves for nothing (the law's due); volunteers are paid a little, sellswords more. A
 *   crown that can't pay owes it: a sellsword owed two pay days walks off home, a volunteer holds it against the crown.
 * - **Loot.** A won battle on the enemy's ground: each soldier carries off a little of that place's coin, home to their own.
 * - **Pensions.** Where the law grants them (`war_pensions`), the widow or nearest kin of the fallen gets a little each season for two years;
 *   where it doesn't, they remember that.
 * - **Disease in camp.** An army that sits in camp, hungry, cold or before walls, grows sick (`camp.sick`, war/campaign.ts); its soldiers
 *   may die of camp fever: a war death (the war and side on the record), on the roll as `camp_disease`, never counted with plague.
 * - **Memorials.** After the peace, each place that lost people raises a stone in its square naming them (a `memorial` mark), and it's news.
 */

/** Copper a day by how they came. */
export const WAGE: Record<SoldierData["how"], number> = { levy: 0, knight: 0, volunteer: 1, mercenary: 3 };
export const PAY_EVERY = knob("war.pay_every", 4, [0, 16], "PAY_EVERY in game/war/pay.ts", { int: true });
/** Copper down to a sellsword's household when they sign. */
export const SIGNING = knob("war.signing", 10, [0, 40], "Copper down to a sellsword's household when they sign.", { int: true });
/** A crown hires sellswords only with this much in its capital's coffers; one for every so much of it. */
export const HIRE_FROM = knob("war.hire_from", 300, [0, 1200], "A crown hires sellswords only with this much in its capital's coffers; one for every so much of it.", { int: true });
export const HIRE_PER = knob("war.hire_per", 150, [0, 600], "HIRE_PER in game/war/pay.ts", { int: true });
export const HIRE_MAX = knob("war.hire_max", 8, [0, 32], "HIRE_MAX in game/war/pay.ts", { int: true });
/** What one soldier carries off a won field, at most. */
export const LOOT_EACH = knob("war.loot_each", 2, [0, 8], "What one soldier carries off a won field, at most.", { int: true });
/** A pension: copper a season, for so many years. */
export const PENSION = knob("war.pension", 4, [0, 16], "A pension: copper a season, for so many years.", { int: true });
export const PENSION_YEARS = knob("war.pension_years", 2, [0, 8], "PENSION_YEARS in game/war/pay.ts", { int: true });
/** Camp fever: each soldier's daily chance is the camp's sickness times this. */
export const FEVER = knob("war.fever", 0.01, [0, 1], "Camp fever: each soldier's daily chance is the camp's sickness times this.");

const season = () => Math.max(4, Math.round(config.daysPerYear / 4));

/** The holder that pays a party's soldiers: a kingdom's capital, a free place itself. */
export function payerOf(realm: Realm, p: Party): string | null {
  if (p.startsWith("k:")) {
    const cap = realm.kingdoms[p.slice(2)]?.capital;
    return cap && realm.settlements[cap] ? `s:${cap}` : null;
  }
  if (p.startsWith("s:")) return realm.settlements[p.slice(2)] ? p : null;
  return null;
}

/** A newly raised kingdom's army: if its capital has the coin, sellswords are hired from the nearest places outside the war. */
export function hireMercenaries(realm: Realm, a: Army, w: War, day: number): void {
  void day;
  if (!a.party.startsWith("k:")) return;
  const k = realm.kingdoms[a.party.slice(2)];
  const cap = k ? realm.settlements[k.capital] : undefined;
  if (!k || !cap || cap.treasury < HIRE_FROM()) return;
  const n = Math.min(HIRE_MAX(), Math.floor(cap.treasury / HIRE_PER()));
  const parties = new Set([...w.attackers, ...w.defenders]);
  const inWar = (sid: string) => {
    const s = realm.settlements[sid]!;
    return parties.has(`s:${sid}`) || (s.kingdom !== null && s.kingdom !== undefined && parties.has(`k:${s.kingdom}`));
  };
  const from = Object.values(realm.settlements)
    .filter((s) => !s.way && !s.abandoned && !s.fallen && s.population >= 30 && !inWar(s.id))
    .sort((x, y) => Math.hypot(x.pos.x - cap.pos.x, x.pos.y - cap.pos.y) - Math.hypot(y.pos.x - cap.pos.x, y.pos.y - cap.pos.y) || x.id.localeCompare(y.id))
    .slice(0, 2);
  if (from.length === 0) return;
  a.hire = {};
  from.forEach((s, i) => (a.hire![s.id] = Math.ceil(n / from.length) - (i === from.length - 1 && n % from.length ? 1 : 0)));
}

const fightingAge = (r: PersonRow, day: number) => {
  const sp = speciesOf(r.species);
  const age = ageFrom(r.born_day, day);
  return age >= sp.adultAge && age < Math.min(sp.elderAge, sp.adultAge + 30);
};

/** A place's day: the sellswords who take a foreign crown's contract go (each a real row, with a soldier record). */
export function mercenariesSiteDay(ctx: LifeCtx, site: string, armies: Army[], day: number): string[] {
  const { realm, store } = ctx;
  const out: string[] = [];
  // Judged as of this place's own day, so a place worked out later hires the same people as one lived day by day: an army raised after
  // the day hires nobody yet, and one disbanded since still hired on the days before it went home.
  const inField = (x: Army) => x.since <= day && (x.status !== "disbanded" || (x.ended ?? -1) > day);
  for (const a of armies.filter((x) => inField(x) && (x.hire?.[site] ?? 0) > (x.hired?.[site] ?? 0))) {
    const want = a.hire![site]! - (a.hired?.[site] ?? 0);
    const rows = (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && !r.captive);
    const homes = new Map<number | null, number>();
    for (const r of rows) if (r.job !== "child") homes.set(r.home, (homes.get(r.home) ?? 0) + 1);
    const pool = rows
      .filter((r) => fightingAge(r, day) && (homes.get(r.home) ?? 0) > 1 && !["noble", "royal", "clergy", "slave", "gentry"].includes(r.cls) && r.job !== "guard" && traitsOfRow(r).bravery > 0.55)
      .sort((x, y) => unitFor(realm.seed, "sellsword", a.id, x.id) - unitFor(realm.seed, "sellsword", a.id, y.id))
      .slice(0, want);
    const payer = payerOf(realm, a.party);
    for (const r of pool) {
      store.people.update(r.id, { away: JSON.stringify({ journey: a.id, since: (day - 1) * 1440 + 8 * 60, purpose: "war", returns: true }) });
      store.careers.startJob(r.id, "soldier:soldier", site, day);
      const signed = payer ? transfer(realm, payer, `s:${site}`, SIGNING(), "a sellsword's signing money", undefined, day) : 0;
      store.records.put<SoldierData>({ id: `soldier:${r.id}:${a.war}`, kind: "soldier", site, a: r.id, b: a.id, since: day, status: "serving", ended: null, data: { army: a.id, war: a.war, home: site, rank: "soldier", joined: day, how: "mercenary", battles: 0, status: "serving", wage: WAGE.mercenary, paid: signed, owed: 0 } });
      const who = a.party.startsWith("k:") ? (realm.kingdoms[a.party.slice(2)]?.name ?? "a foreign crown") : "a foreign crown";
      recordLifeEvent(realm, store, { kind: "levied", actor: r.id, site, day, details: `${r.name} took ${who}'s coin and went to its war as a sellsword`, importance: 3, witnesses: rows.filter((x) => x.home === r.home && x.id !== r.id).map((x) => x.id).slice(0, 4) });
      out.push(r.id);
    }
    (a.hired ??= {})[site] = (a.hired[site] ?? 0) + pool.length;
    if (pool.length < want) a.hire![site] = a.hired[site]!;
  }
  return out;
}

/**
 * Pay day for one serving soldier (every PAY_EVERY days): their wage for the days since goes home through the ledger. Returns "walked" when
 * an unpaid sellsword leaves the army.
 */
export function payDay(ctx: LifeCtx, sol: Rec<SoldierData>, r: PersonRow, a: Army | undefined, day: number): "walked" | null {
  if (day % PAY_EVERY() !== 0) return null;
  const { realm, store } = ctx;
  const wage = sol.data.wage ?? WAGE[sol.data.how];
  if (wage <= 0 || !a) return null;
  const due = wage * PAY_EVERY() + (sol.data.owed ?? 0);
  const payer = payerOf(realm, a.party);
  const paid = payer ? transfer(realm, payer, `s:${sol.site}`, due, "soldiers' wages sent home", undefined, day) : 0;
  const owed = due - paid;
  store.records.patch<SoldierData>(sol.id, { data: { paid: (sol.data.paid ?? 0) + paid, owed } });
  sol.data.owed = owed;
  if (owed <= 0) return null;
  if (sol.data.how === "mercenary" && owed >= 2 * wage * PAY_EVERY()) return "walked";
  // A volunteer unpaid for the first time holds it against the crown that promised.
  if (sol.data.how === "volunteer" && owed === due && a.party.startsWith("k:")) {
    const ruler = realm.kingdoms[a.party.slice(2)]?.ruler;
    if (ruler && config.chatter) addGrievance(store, { who: r.id, against: ruler, cause: `unpaid:${sol.data.war}`, weight: 0.2, day });
  }
  return null;
}

/** A won battle on the enemy's ground: the soldier carries off a little of that place's coin, home to their own. Returns what they took. */
export function lootField(ctx: LifeCtx, sol: Rec<SoldierData>, a: Army | undefined, at: string, day: number): number {
  const { realm } = ctx;
  const field = realm.settlements[at];
  if (!field || !a || !sol.site) return 0;
  const own = a.party.startsWith("k:") ? field.kingdom === a.party.slice(2) : `s:${at}` === a.party;
  if (own || at === sol.site) return 0;
  return transfer(realm, `s:${at}`, `s:${sol.site}`, LOOT_EACH(), "loot from the field", undefined, day);
}

/** Has this soldier's camp made them sick today (camp fever)? */
export function campFever(realm: Realm, sol: Rec<SoldierData>, a: Army | undefined, day: number): boolean {
  const sick = a?.camp?.sick ?? 0;
  if (sick <= 0 || !sol.a) return false;
  return unitFor(realm.seed, "camp-fever", sol.a, day) < sick * FEVER();
}

/** A soldier dead of camp fever: their row marked dead (with the war and side), the record ended, and their name on the roll. */
export function dieOfFever(ctx: LifeCtx, sol: Rec<SoldierData>, r: PersonRow, a: Army | undefined, day: number): void {
  const { realm, store } = ctx;
  const site = sol.site!;
  store.people.update(r.id, { death: JSON.stringify({ cause: "illness", day, site: null, note: "camp fever", war: sol.data.war, ...(a ? { side: a.side } : {}) }), expecting: null, away: null });
  const spouse = r.spouse ? store.people.get(r.spouse) : null;
  if (spouse && spouse.death === null) store.people.update(spouse.id, { spouse: null });
  store.records.end(sol.id, day, "dead", { status: "dead" });
  store.careers.endJob(r.id, `soldier:${sol.data.rank}`, day);
  store.records.put<WarDeadData>({ id: `wardead:${r.id}`, kind: "war_dead", site, a: r.id, b: sol.data.war, since: day, status: "fallen", ended: null, data: { war: sol.data.war, battle: "", side: a?.side ?? "", rank: sol.data.rank, day, cause: "camp_disease", home: site, name: r.name } });
  recordLifeEvent(realm, store, { kind: "war-dead", actor: r.id, site, day, key: `${r.id}:fever`, details: `${r.name} died of the camp fever, away at the war`, importance: 4, witnesses: [r.spouse, r.mother, r.father].filter((x): x is string => !!x) });
}

export interface PensionData {
  war: string;
  dead: string;
  name: string;
  payer: string;
  until: number;
  paid: number;
}

/**
 * The fallen's nearest kin: a pension where the kingdom's law grants them (a record, paid each season), or, where it doesn't, the memory of
 * that. Returns whether a pension was granted.
 */
export function grantPension(ctx: LifeCtx, kin: PersonRow, deadId: string, deadName: string, side: string, w: War | undefined, site: string, day: number): boolean {
  const { realm, store } = ctx;
  if (!w) return false;
  const own = (side === "attackers" ? w.attackers : w.defenders).find((p) => p.startsWith("k:"));
  if (!own) return false;
  const k = realm.kingdoms[own.slice(2)];
  const payer = payerOf(realm, own);
  if (!k || !payer) return false;
  if (policyAt(realm, k.capital, "war_pensions", day) !== "widows") {
    if (k.ruler && config.chatter && unitFor(realm.seed, "no-pension", deadId) < 0.5) addGrievance(store, { who: kin.id, against: k.ruler, cause: `no-pension:${deadId}`, weight: 0.1, day });
    return false;
  }
  const id = `pension:${deadId}`;
  if (store.records.has(id)) return false;
  store.records.put<PensionData>({ id, kind: "pension", site, a: kin.id, b: deadId, since: day, status: "open", ended: null, data: { war: w.id, dead: deadId, name: deadName, payer, until: day + PENSION_YEARS() * config.daysPerYear, paid: 0 } });
  return true;
}

/** A place's pensions, paid each season until they run out or the kin dies. */
export function pensionsSiteDay(ctx: LifeCtx, site: string, day: number): number {
  const { realm, store } = ctx;
  if (day % season() !== 0) return 0;
  let total = 0;
  for (const p of store.records.openAt<PensionData>("pension", site)) {
    const kin = p.a ? store.people.get(p.a) : null;
    if (!kin || kin.death !== null || day >= p.data.until) {
      store.records.end(p.id, day, kin && kin.death === null ? "ran out" : "kin died");
      continue;
    }
    const n = transfer(realm, p.data.payer, `s:${site}`, PENSION(), `a war pension for ${p.data.name}'s family`, undefined, day);
    total += n;
    store.records.patch<PensionData>(p.id, { data: { paid: p.data.paid + n } });
  }
  return total;
}

/** After the peace (from two days on), each place that lost people to a war raises a memorial naming them in its square. */
export function memorialsSiteDay(ctx: LifeCtx, site: string, day: number): string[] {
  const { realm, store } = ctx;
  const s = realm.settlements[site];
  if (!s || s.way || s.abandoned) return [];
  const out: string[] = [];
  for (const w of realm.wars) {
    if (w.end === undefined || day < w.end + 2 || day > w.end + 2 * config.daysPerYear || (day - w.end - 2) % season() !== 0) continue;
    const id = `memorial:${w.id}:${site}`;
    if (store.marks.of(site).has(id)) continue;
    const fallen = store.records.list<WarDeadData>("war_dead", (x) => x.data.war === w.id && x.data.home === site && x.status === "fallen").sort((a, b) => a.data.day - b.data.day || a.id.localeCompare(b.id));
    if (fallen.length === 0) continue;
    const m = siteMap(s, "village", realm);
    const z = m.zones.find((x) => x.id === "square") ?? m.zones[0];
    if (!z) continue;
    const names = fallen.map((f) => f.data.name);
    const label = `a memorial to the ${names.length} of ${s.name} who died in the war: ${names.slice(0, 6).join(", ")}${names.length > 6 ? `, and ${names.length - 6} more` : ""}`;
    store.marks.add({ id, site, kind: "memorial", x: z.x0, y: z.y0, w: 1, h: 1, building: null, ref: w.id, label, since: day, ends: null, data: JSON.stringify({ war: w.id, names: fallen.map((f) => f.a) }) });
    realmNews(realm, day, site, "war", `${s.name} raised a stone in its square to its ${names.length} dead of the war.`, 3, [s.name], { why: w.cause });
    out.push(id);
  }
  return out;
}
