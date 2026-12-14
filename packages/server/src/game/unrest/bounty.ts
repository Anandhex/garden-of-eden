import type { PlayerState } from "../../npc/types.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { config } from "../../config.js";
import { addGrievance } from "../chatter/grievance.js";
import { adjustRel } from "../chatter/rel.js";
import { unitFor } from "../dice.js";
import { complete, post, reopen } from "../market/jobs.js";
import { recordLifeEvent } from "../people/events.js";
import type { LifeCtx } from "../people/step.js";
import { treatiesBetween } from "../realm/diplomacy.js";
import { transfer } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import { policyOf, rulerLean, setPolicy } from "../realm/policy.js";
import type { Kingdom, Realm, Treaty } from "../realm/types.js";
import type { RunawayData } from "./runaways.js";
import { payForTier, runawayTier } from "../boardjobs/rank.js";
import { knob } from "../../catalog/tuning.js";

/**
 * N59's last parts: the bounty on a runaway as a job anyone can take, the player hunting or helping runaways, and the treaty clause.
 *
 * - **Bounties.** Each runaway on the run has the master's bounty posted on the board of the place they ran from (a job of kind
 *   "runaway", the runaway's row as its target, paid from that place's coffers). The player can take it or leave it; taken, they catch the
 *   runaway at the place they're making for before they arrive (`catchRunaway`), and are paid. The board lets it go when the run ends.
 * - **Helping.** The player at the place a runaway makes for can meet them and see them through (`helpRunaway`): catchers and patrols
 *   no longer find them on the road, and a border that would hand them back is crossed by night instead (they hide in the wilds). The
 *   runaway remembers it; it is a crime where slavery is law, if anyone saw.
 * - **The treaty clause.** A slave kingdom with a treaty with a free neighbour that won't send its runaways back asks for a clause, "runaways
 *   to be returned"; a greedy or timid ruler agrees for coin, and the neighbour's law turns to `return` for as long as the treaty holds
 *   (`clauses` on the treaty). Sheltering a runaway after that breaks the treaty. Every change is news.
 */

/** Every so many days a slave kingdom looks to its treaties. */
export const CLAUSE_EVERY = knob("unrest.clause_every", 12, [0, 48], "N59's last parts: the bounty on a runaway as a job anyone can take, the player hunting or helping runaways, and the treaty clause. - **Bounties.** Each runaway on the run has the master's bounty posted on the board of the place they ran...", { int: true });
/** What a slave kingdom pays for the clause. */
export const CLAUSE_PRICE = knob("unrest.clause_price", 60, [0, 240], "What a slave kingdom pays for the clause.", { int: true });

export const RUNAWAY_JOB = "runaway";

/** Post each running runaway's bounty on the board of the place they ran from (once). */
export function postRunawayBounties(ctx: LifeCtx, day: number): string[] {
  const { realm, store } = ctx;
  const out: string[] = [];
  for (const run of store.records.open<RunawayData>("runaway", (x) => x.status === "running")) {
    const id = `bounty:${run.id}`;
    if (store.jobs.job(id) || !run.a) continue;
    const r = store.people.get(run.a);
    const from = realm.settlements[run.data.from];
    if (!r || !from) continue;
    const to = run.data.refuge ? realm.settlements[run.data.refuge] : undefined;
    // Its rank from the road, the refuge's law and the runaway's own fight (boardjobs/rank.ts); the master's bounty, topped up by the
    // place to the rank's least where its coffers allow.
    const tier = runawayTier(realm, { from, to, kingdom: run.data.kingdom, runaway: r, day });
    post(store, { id, site: from.id, kind: RUNAWAY_JOB, giver: `s:${from.id}`, title: `Bring back ${r.name}, a runaway slave${to ? ` making for ${to.name}` : ""}`, target: r.id, tier, reward: payForTier(tier, run.data.bounty, from.treasury), day, deadline: Math.max(2, (run.data.arrives ?? day + 4) - day), ref: null });
    out.push(id);
  }
  // A run that has ended takes its bounty down.
  for (const j of store.jobs.list((x) => x.kind === RUNAWAY_JOB && (x.status === "open" || x.status === "held"))) {
    const run = store.records.get<RunawayData>(j.id.slice("bounty:".length));
    if (!run || run.ended !== null) reopen(store, j.id, day, "expired", run?.status ?? "gone", false);
  }
  return out;
}

const runOfJob = (store: WorldStore, jobId: string) => store.records.get<RunawayData>(jobId.slice("bounty:".length));

/** The player takes a runaway's bounty off the board. */
export function takeBounty(ctx: LifeCtx, jobId: string, day: number): { ok: boolean; lines: string[] } {
  const { realm, store } = ctx;
  const j = store.jobs.job(jobId);
  const run = j ? runOfJob(store, jobId) : null;
  if (!j || j.kind !== RUNAWAY_JOB || j.status !== "open" || !run || run.ended !== null) return { ok: false, lines: ["That bounty isn't up any more."] };
  store.jobs.putJob({ ...j, holder: "player", claimed_day: day, status: "held" });
  const to = run.data.refuge ? realm.settlements[run.data.refuge] : undefined;
  return { ok: true, lines: [`You take the bounty on ${store.people.get(run.a!)?.name ?? "the runaway"}.${to ? ` They're making for ${to.name}: be there before day ${run.data.arrives}.` : ""}`] };
}

/** The runaways on their way to the place the player is in (the ones they could catch or help). */
export function runawaysBound(store: WorldStore, site: string): Array<{ run: string; who: string; name: string; arrives: number }> {
  return store.records
    .open<RunawayData>("runaway", (x) => x.status === "running" && x.data.refuge === site)
    .map((x) => ({ run: x.id, who: x.a!, name: store.people.get(x.a!)?.name ?? "a runaway", arrives: x.data.arrives ?? 0 }))
    .sort((a, b) => a.run.localeCompare(b.run));
}

/**
 * The player, holding the bounty and at the place the runaway makes for, takes them on the road in: handed back, punished at home, and
 * the bounty paid from the place they ran from.
 */
export function catchRunaway(ctx: LifeCtx, p: PlayerState, runId: string, site: string, day: number, back: (run: string, why: string) => void): { ok: boolean; lines: string[] } {
  const { realm, store } = ctx;
  const run = store.records.get<RunawayData>(runId);
  if (!run || run.ended !== null || run.status !== "running") return { ok: false, lines: ["Nobody of that name is on the road here."] };
  if (run.data.refuge !== site) return { ok: false, lines: ["They aren't making for here."] };
  const job = store.jobs.job(`bounty:${run.id}`);
  const r = store.people.get(run.a!)!;
  back(run.id, "taken on the road by a bounty hunter");
  let paid = 0;
  if (job && job.holder === "player") {
    paid = transfer(realm, `s:${run.data.from}`, "player", Math.min(job.reward, realm.settlements[run.data.from]?.treasury ?? 0), `the bounty on ${r.name}`, p, day);
    complete(store, job.id, "player", day, "caught on the road");
  }
  if (r.id) adjustRel(store, r.id, "player", { trust: -30, affection: -30 }, day);
  if (r.id && config.chatter) addGrievance(store, { who: r.id, against: "player", cause: `caught:${run.id}`, weight: 0.6, day });
  tally(realm, "runaways_caught_by_player");
  return { ok: true, lines: [`You take ${r.name} on the road into ${realm.settlements[site]?.name ?? "town"} and hand them over to be sent back.${paid > 0 ? ` The bounty: ${paid} copper.` : ""}`] };
}

/** The player helps a runaway coming here: no catcher finds them, and a border that would hand them back is crossed by night. */
export function helpRunaway(ctx: LifeCtx, runId: string, site: string, day: number, seen: string[]): { ok: boolean; lines: string[] } {
  const { realm, store } = ctx;
  const run = store.records.get<RunawayData & { helped?: number }>(runId);
  if (!run || run.ended !== null || run.status !== "running" || run.data.refuge !== site) return { ok: false, lines: ["Nobody running is coming this way."] };
  const r = store.people.get(run.a!) as PersonRow;
  store.records.patch(run.id, { data: { helped: day } });
  adjustRel(store, r.id, "player", { trust: 40, affection: 30 }, day);
  recordLifeEvent(realm, store, { kind: "freed", actor: r.id, target: "player", site, day, key: `${run.id}:helped`, details: `A stranger met ${r.name} on the road and saw them through to ${realm.settlements[site]?.name ?? "safety"}.`, importance: 4, witnesses: seen });
  const k = realm.settlements[site]?.kingdom;
  const crime = !!(k && realm.kingdoms[k]?.laws.slavery);
  return { ok: true, lines: [`You meet ${r.name} on the road and bring them in by the back ways. Nobody after the bounty will find them now.${crime && seen.length > 0 ? " Someone saw you: here that is a crime." : ""}`] };
}

/**
 * The treaty clause (realm day, every CLAUSE_EVERY days): each slave kingdom asks the free kingdoms it has a treaty with, and which don't
 * return its runaways, for a clause to send them back. Returns the treaties that gained it.
 */
export function runawayTreatiesDay(realm: Realm, day: number, store?: WorldStore): Treaty[] {
  if (day % CLAUSE_EVERY() !== 5) return [];
  // A slave kingdom asks only a neighbour that has lately sheltered its runaways (a real grievance, not a whim).
  const sheltered = new Set(
    (store?.records.list<RunawayData>("runaway", (x) => x.status === "sheltered" && day - (x.ended ?? day) <= config.daysPerYear) ?? []).map((x) => `${x.data.kingdom}>${x.data.refuge ? (realm.settlements[x.data.refuge]?.kingdom ?? "") : ""}`),
  );
  const out: Treaty[] = [];
  const kingdoms = Object.values(realm.kingdoms).filter((k) => !k.fallen).sort((a, b) => a.id.localeCompare(b.id));
  for (const sk of kingdoms.filter((k) => k.laws.slavery)) {
    for (const fk of kingdoms.filter((k) => !k.laws.slavery && k.id !== sk.id)) {
      const ts = treatiesBetween(realm, [`k:${sk.id}`], [`k:${fk.id}`], day).filter((t) => t.kind !== "tribute" && t.kind !== "service");
      const t = ts[0];
      if (!t) continue;
      const clauses = (t.clauses ??= []);
      const key = `runaways:${sk.id}`;
      if (clauses.includes("return_runaways")) {
        // Kept while the treaty holds: the law stays `return`.
        if (policyOf(realm, fk.id, key, day) !== "return") setPolicy(realm, fk.id, key, "return", day, `the treaty with ${sk.name} binds it`, undefined, { quiet: true });
        continue;
      }
      if (policyOf(realm, fk.id, key, day) === "return") continue;
      if (!sheltered.has(`${sk.id}>${fk.id}`)) continue;
      if (!agrees(realm, fk, sk, day)) continue;
      clauses.push("return_runaways");
      if (realm.factions[sk.crown] && realm.factions[fk.crown]) transfer(realm, `f:${sk.crown}`, `f:${fk.crown}`, CLAUSE_PRICE(), "for the runaways clause", undefined, day);
      setPolicy(realm, fk.id, key, "return", day, `a clause in its treaty with ${sk.name}`);
      realmNews(realm, day, fk.capital, "treaty", `${fk.name} has agreed in its treaty with ${sk.name} to send back runaway slaves.`, 5, [fk.name, sk.name], { why: `${sk.name} paid for it, and ${fk.name}'s ruler wanted the peace` });
      out.push(t);
    }
  }
  return out;
}

/** Does a free crown agree to return a slave kingdom's runaways? Greed and timidity say yes; an opinion of the slave kingdom leans it. */
function agrees(realm: Realm, fk: Kingdom, sk: Kingdom, day: number): boolean {
  const lean = rulerLean(realm, fk);
  const opinion = (fk.opinion[sk.id] ?? 0) / 100;
  const p = 0.1 + 0.35 * lean.greedy + 0.2 * (1 - lean.bold) + 0.2 * opinion;
  return unitFor(realm.seed, "runaway-clause", fk.id, sk.id, day) < p;
}

/** Sheltering a runaway against the clause breaks the treaty (runaways.ts calls this when a runaway is given shelter). */
export function clauseBroken(realm: Realm, fk: Kingdom, sk: Kingdom, day: number): Treaty | null {
  const t = treatiesBetween(realm, [`k:${sk.id}`], [`k:${fk.id}`], day).find((x) => x.clauses?.includes("return_runaways") && !x.broken);
  if (!t) return null;
  t.broken = { by: `k:${fk.id}`, day };
  sk.opinion[fk.id] = Math.max(-100, (sk.opinion[fk.id] ?? 0) - 15);
  realmNews(realm, day, fk.capital, "treaty", `${fk.name} sheltered a runaway against its treaty with ${sk.name}; the treaty is broken.`, 5, [fk.name, sk.name], { why: "the runaways clause" });
  return t;
}
