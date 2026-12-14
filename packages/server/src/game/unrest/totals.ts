import type { PersonRow } from "../../store/peopleStore.js";
import { weightOn } from "../chatter/grievance.js";
import { rankOf } from "../chatter/person.js";
import type { LifeCtx } from "../people/step.js";
import type { Figure, Realm } from "../realm/types.js";
import type { SiteDay } from "../people/conditions.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Oppression is counted, not declared (N56 decision 1). For each person with open grievances held by people of a place, the sum of the
 * weights and how many distinct people hold them, counting only wrongs done by someone with **power over** the wronged: a class two
 * steps above them, their own master, or a figure who rules the place (its head, a lord, noble or captain who lives there). A quarrel
 * between equals is a feud (N45), never an uprising.
 */
export interface Oppression {
  against: string;
  /** A person of the place (a row) or a figure who rules it. */
  as: "row" | "figure";
  name: string;
  sum: number;
  aggrieved: string[];
}

/** Figures with power over a place's people: its head, and the lords, nobles and captains who live there. */
const RULING_ROLES = new Set(["ruler", "lord", "mayor", "village head", "elder", "noble", "captain"]);

export function rulesOver(realm: Realm, f: Figure | undefined, site: string): boolean {
  if (!f?.alive) return false;
  const s = realm.settlements[site];
  if (s?.leader === f.id) return true;
  return f.home === site && RULING_ROLES.has(f.role);
}

/** Is `against` an oppressor of this wronged person (power over them), rather than an equal they quarrel with? */
export function oppresses(ctx: LifeCtx, wronged: Pick<PersonRow, "cls" | "master_id" | "site">, against: string): { as: "row" | "figure"; name: string } | null {
  const { realm, store } = ctx;
  const f = realm.figures[against];
  if (f) return rulesOver(realm, f, wronged.site) ? { as: "figure", name: f.name } : null;
  const them = store.people.get(against);
  if (!them || them.death !== null) return null;
  if (wronged.master_id === against || rankOf(them) >= rankOf(wronged) + 2) return { as: "row", name: them.name };
  return null;
}

/** Every oppressor of a place's people, with the weight and the aggrieved, heaviest first (one grouped read of the place's grievances). */
export function grievanceTotals(ctx: LifeCtx, site: string, day: number): Oppression[] {
  const { store } = ctx;
  const by = new Map<string, Oppression>();
  const holders = new Map<string, PersonRow | null>();
  const verdict = new Map<string, { as: "row" | "figure"; name: string } | null>();
  for (const g of store.social.openAt(site)) {
    let who = holders.get(g.who);
    if (who === undefined) {
      const r = store.people.get(g.who);
      who = r && r.death === null && r.site === site && !r.away ? r : null;
      holders.set(g.who, who);
    }
    if (!who) continue;
    const key = `${who.cls}|${who.master_id ?? ""}|${g.against}`;
    let v = verdict.get(key);
    if (v === undefined) verdict.set(key, (v = oppresses(ctx, who, g.against)));
    if (!v) continue;
    const w = weightOn(g, day);
    if (w <= 0) continue;
    let o = by.get(g.against);
    if (!o) by.set(g.against, (o = { against: g.against, as: v.as, name: v.name, sum: 0, aggrieved: [] }));
    o.sum += w;
    if (!o.aggrieved.includes(who.id)) o.aggrieved.push(who.id);
  }
  return [...by.values()].map((o) => ({ ...o, sum: Math.round(o.sum * 100) / 100, aggrieved: o.aggrieved.sort() })).sort((a, b) => b.sum - a.sum || a.against.localeCompare(b.against));
}

/** How heavy a grievance's weight must be on average among the aggrieved (decision 2's `k × 0.5`). */
export const WEIGHT_PER_AGGRIEVED = knob("unrest.weight_per_aggrieved", 0.4, [0, 1], "How heavy a grievance's weight must be on average among the aggrieved (decision 2's `k × 0.5`).");

/**
 * The threshold for a band (decision 2): `aggrieved ≥ max(4, 3% of the place)` and the weight at least `0.4 × aggrieved`. The place's
 * anger lowers it a little, its fear raises it (people too scared), and news of a rising elsewhere lowers it (contagion, step 5).
 */
export function threshold(population: number, cond: Pick<SiteDay, "mood"> | null, heardOfRevolt: boolean): { aggrieved: number; sum: (n: number) => number } {
  const anger = (cond?.mood?.anger ?? 0) / 100;
  const fear = (cond?.mood?.fear ?? 0) / 100;
  const scale = (1 - 0.25 * anger + 0.4 * fear) * (heardOfRevolt ? 0.8 : 1);
  const aggrieved = Math.max(3, Math.round(Math.max(4, 0.03 * population) * scale));
  return { aggrieved, sum: (n: number) => n * WEIGHT_PER_AGGRIEVED() * scale };
}

export function overThreshold(o: Oppression, population: number, cond: Pick<SiteDay, "mood"> | null, heardOfRevolt = false): boolean {
  const t = threshold(population, cond, heardOfRevolt);
  return o.aggrieved.length >= t.aggrieved && o.sum >= t.sum(o.aggrieved.length);
}
