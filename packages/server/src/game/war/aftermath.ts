import { journeysOf } from "../road/journeys.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { Rec } from "../../store/recordStore.js";
import { siteMap } from "../../web/sites.js";
import { recordLifeEvent } from "../people/events.js";
import type { LifeCtx } from "../people/step.js";
import { transfer } from "../realm/ledger.js";
import type { Party, Realm, War } from "../realm/types.js";
import type { Rank, SoldierData } from "./armies.js";
import { payerOf } from "./pay.js";
import { knob } from "../../catalog/tuning.js";

/**
 * What a battle leaves behind (N55, the parts PR #15 left out):
 *
 * - **War graves at the field.** The dead of a battle are buried where they fell: a `war_grave` mark at the edge of the place it was fought
 *   at, raised in that place's own day after the battle, from the realm's battle record (its day and losses), so a place worked out later
 *   digs the same graves on the same day.
 * - **Ransoms.** A soldier taken prisoner has a price on them by rank (a knight's is doubled). Every few days their side tries to buy them
 *   back: the crown for its knights and officers, their home place for the rest, when the coffers can bear it. The coin goes to the captor's
 *   crown through the ledger (moved, never made), and the prisoner comes home before the peace. Those nobody buys wait for the exchange at
 *   the peace (war/armies.ts).
 */

/** Copper asked for a prisoner, by rank. A knight's ransom is twice this. */
export const RANSOM: Record<Rank, number> = { levy: 6, soldier: 8, sergeant: 15, lieutenant: 25, captain: 40 };
/** Days between tries at buying a prisoner back. */
export const RANSOM_EVERY = knob("war.ransom_every", 6, [0, 24], "Days between tries at buying a prisoner back.", { int: true });
/** A home place pays a commoner's ransom only with this many times it in its coffers; a crown keeps this much back. */
export const PLACE_RESERVE = knob("war.place_reserve", 3, [0, 12], "A home place pays a commoner's ransom only with this many times it in its coffers; a crown keeps this much back.", { int: true });
export const CROWN_RESERVE = knob("war.crown_reserve", 60, [0, 240], "CROWN_RESERVE in game/war/aftermath.ts", { int: true });
/** Ranks whose ransom the crown pays (with knights). */
const CROWN_PAYS: readonly Rank[] = ["lieutenant", "captain"];

export interface PrisonerData {
  war: string;
  side: string;
  rank: Rank | string;
  /** The ransom asked, and the party that holds them (N55 ransoms). Absent on prisoners taken before ransoms. */
  ransom?: number;
  captor?: Party;
  knight?: boolean;
}

/** The ransom and the captor for a soldier just taken: the enemy kingdom of their side. */
export function ransomTerms(w: War, side: string, sol: Pick<SoldierData, "rank" | "how">): Pick<PrisonerData, "ransom" | "captor" | "knight"> {
  const enemy = (side === "attackers" ? w.defenders : w.attackers).find((p) => p.startsWith("k:") || p.startsWith("s:"));
  const knight = sol.how === "knight";
  return { ransom: (RANSOM[sol.rank] ?? RANSOM.levy) * (knight ? 2 : 1), ...(enemy ? { captor: enemy } : {}), ...(knight ? { knight } : {}) };
}

/** Who buys a prisoner back: the crown for knights and officers, the home place for the rest. */
function ransomPayer(realm: Realm, w: War, pr: Rec<PrisonerData>): string | null {
  const own = (pr.data.side === "attackers" ? w.attackers : w.defenders).find((p) => p.startsWith("k:"));
  if ((pr.data.knight || CROWN_PAYS.includes(pr.data.rank as Rank)) && own) return payerOf(realm, own);
  return pr.site ? `s:${pr.site}` : null;
}

/** Someone who quits the army on the road is no longer one of the band walking on; a band nobody is left in stops. */
export function leavesBand(realm: Realm, id: string): void {
  for (const j of journeysOf(realm)) {
    if (j.kind !== "army" || j.closed || !j.party.some((t) => t.person === id)) continue;
    j.party = j.party.filter((t) => t.person !== id);
    if (j.party.length === 0) j.closed = true;
  }
}

/**
 * A prisoner's side tries to buy them back (every RANSOM_EVERY days from their capture, while the war lasts). Returns true when the ransom
 * was paid: the caller sends them home.
 */
export function tryRansom(ctx: LifeCtx, pr: Rec<PrisonerData>, r: PersonRow, w: War, day: number): boolean {
  const { realm, store } = ctx;
  const ransom = pr.data.ransom ?? 0;
  if (ransom <= 0 || !pr.data.captor || day <= pr.since || (day - pr.since) % RANSOM_EVERY() !== 0) return false;
  const payer = ransomPayer(realm, w, pr);
  const to = payerOf(realm, pr.data.captor);
  if (!payer || !to || payer === to) return false;
  const s = realm.settlements[payer.slice(2)];
  const reserve = payer === `s:${pr.site}` ? ransom * PLACE_RESERVE() : ransom + CROWN_RESERVE();
  if (!s || s.treasury < reserve) return false;
  const paid = transfer(realm, payer, to, ransom, `the ransom of ${r.name}, a prisoner of war`, undefined, day);
  if (paid < ransom) return false;
  store.records.end(pr.id, day, "ransomed", { data: { ...pr.data, paid } });
  store.people.update(r.id, { away: null });
  leavesBand(realm, r.id);
  store.careers.endJob(r.id, `soldier:${pr.data.rank}`, day);
  const by = payer === `s:${pr.site}` ? `${realm.settlements[pr.site!]?.name ?? "home"}` : `the crown of ${realm.kingdoms[realm.settlements[payer.slice(2)]?.kingdom ?? ""]?.name ?? "their kingdom"}`;
  recordLifeEvent(realm, store, { kind: "migration", actor: r.id, site: pr.site!, day, key: `${r.id}:ransomed:${pr.data.war}`, details: `${r.name} came home from the enemy's hands: ${by} paid ${ransom} copper in ransom`, importance: 4, witnesses: [r.spouse, r.mother, r.father].filter((x): x is string => !!x) });
  return true;
}

/** Graves dug at a battlefield: how many the place's map holds side by side before a new row. */
const GRAVE_ROW = knob("war.grave_row", 4, [0, 16], "Graves dug at a battlefield: how many the place's map holds side by side before a new row.", { int: true });

/**
 * A battlefield's own day: for each battle fought at this place before today, the dead are buried where they fell (a `war_grave` mark at
 * the edge of its map, dated the day after the battle). Read from the realm's battle record only, so the same graves whether the place was
 * lived or caught up. Returns the marks raised.
 */
export function warGravesSiteDay(ctx: LifeCtx, site: string, day: number): string[] {
  const { realm, store } = ctx;
  const s = realm.settlements[site];
  if (!s || s.way) return [];
  const out: string[] = [];
  let marks: ReturnType<typeof store.marks.of> | undefined;
  let m: ReturnType<typeof siteMap> | undefined;
  for (const w of realm.wars) {
    if (w.start >= day) continue;
    for (const b of w.battles) {
      if (b.at !== site || b.day >= day || b.losses <= 0) continue;
      const id = `wargrave:${w.id}:${b.day}`;
      marks ??= store.marks.of(site);
      if (marks.has(id)) continue;
      m ??= siteMap(s, "village", realm);
      const n = [...marks.values()].filter((x) => x.kind === "war_grave").length;
      const names = (side: "attackers" | "defenders") => (side === "attackers" ? w.attackers : w.defenders).map((p) => partyName(realm, p)).join(" and ");
      const label = `the war graves of the battle at ${s.name}, day ${b.day}: ${b.losses} dead of ${names("attackers")} and ${names("defenders")}, buried where they fell`;
      store.marks.add({ id, site, kind: "war_grave", x: Math.max(1, m.core.x + m.core.w - 4 - (n % GRAVE_ROW()) * 2), y: Math.max(1, m.core.y + m.core.h - 4 - Math.floor(n / GRAVE_ROW()) * 2), w: 2, h: 1, building: null, ref: `battle:${b.day}:${site}`, label, since: b.day + 1, ends: null, data: JSON.stringify({ war: w.id, battle: `battle:${b.day}:${site}`, dead: b.losses }) });
      out.push(id);
    }
  }
  return out;
}

function partyName(realm: Realm, p: Party): string {
  if (p.startsWith("k:")) return realm.kingdoms[p.slice(2)]?.name ?? p;
  if (p.startsWith("s:")) return realm.settlements[p.slice(2)]?.name ?? p;
  return realm.factions[p.slice(2)]?.name ?? p;
}
