import { config } from "../../config.js";
import type { PlayerState } from "../../npc/types.js";
import type { WorldStore } from "../db.js";
import { note } from "../journal.js";
import { travelDays } from "../realm/generate.js";
import { transfer } from "../realm/ledger.js";
import type { Realm } from "../realm/types.js";
import { post } from "../market/jobs.js";
import { bountiesDay, countDeeds, hunterFor, otherSenders, setWalking, walkDay } from "./abroad.js";
import { axesWords, DAYS_PER_ROAD, ECHO, REACH, reputeOf, roadsBetween, TRAIL_MAX, ZERO, type Axes, type Deed, type ReputeState, type Seeker } from "./model.js";
import { knob } from "../../catalog/tuning.js";

/**
 * The player's name abroad, a day at a time (N67 steps 1–4):
 *
 * - **The trail:** where the player is today is added to where they have been.
 * - **Each place's view** is worked out: its own deeds (`at`) and word of deeds elsewhere, half as strong a road away, out to three roads,
 *   once the days for word to travel have passed. A place no word has reached has no view (strangers there know nothing of the player).
 * - **Seekers** set out for a new deed that gives someone a reason (a parent or spouse of someone the player freed or broke out of a cell
 *   comes with thanks; a gang's man comes after the one who killed their own), travel for the days the road takes to where they believe
 *   the player is, ask around and follow the trail up to `SEEK.tries` times, and give up. At most `SEEK.active` at once
 *   (`visitors-bounded`).
 * - **The gate:** a place the player wronged badly enough turns them away (`gateRefusal`), as a banishment does.
 */
export const SEEK = { active: 3, perWeek: 2, tries: 3, reward: 25 } as const;
/** A place whose own view of the player's honesty is this low turns them away at the gate. */
export const GATE_TRUST = knob("repute.gate_trust", -25, [-100, 0], "A place whose own view of the player's honesty is this low turns them away at the gate.", { int: true });

export interface ReputeHost {
  realm: Realm;
  store?: WorldStore | undefined;
  player: PlayerState;
  /** The day's rules of a place (spawn rules for an ambush), when the host has its world at hand. */
  rulesAt?: (site: string) => Array<Record<string, unknown>> | null;
  /** A talker by id (a lender, the player's kin): their name, the place they belong to, and whether they live. */
  talker?: (id: string) => { name: string; site: string | null; alive: boolean } | null;
}

/** Add today's place to the trail. */
export function walkTrail(r: ReputeState, site: string | null, day: number): void {
  if (!site) return;
  const last = r.trail.at(-1);
  if (last?.site === site) return;
  r.trail.push({ site, day });
  if (r.trail.length > TRAIL_MAX()) r.trail.splice(0, r.trail.length - TRAIL_MAX());
}

const add = (a: Axes, b: Axes, k: number): Axes => ({ trust: a.trust + b.trust * k, fear: a.fear + b.fear * k, respect: a.respect + b.respect * k, affection: a.affection + b.affection * k });
const round = (a: Axes): Axes => ({ trust: Math.round(a.trust * 10) / 10, fear: Math.round(a.fear * 10) / 10, respect: Math.round(a.respect * 10) / 10, affection: Math.round(a.affection * 10) / 10 });

/** The share of a place's deeds that word of them has had time to carry `roads` roads away. */
function arrived(deeds: Deed[], site: string, roads: number, day: number): number {
  const here = deeds.filter((d) => d.site === site);
  if (here.length === 0) return 1;
  return here.filter((d) => day - d.day >= roads * DAYS_PER_ROAD).length / here.length;
}

/** Each place's view: its own, and word from elsewhere. Places no word has reached are left out. */
export function workViews(realm: Realm, p: PlayerState, day: number): void {
  const r = reputeOf(p);
  const sources = Object.keys(r.at).filter((s) => realm.settlements[s]);
  const view: ReputeState["view"] = {};
  for (const site of Object.keys(realm.settlements)) {
    let v: Axes | null = r.at[site] ? { ...r.at[site]! } : null;
    for (const o of sources) {
      if (o === site) continue;
      const roads = roadsBetween(realm, o, site, REACH());
      if (!Number.isFinite(roads)) continue;
      const share = arrived(r.deeds, o, roads, day);
      if (share <= 0) continue;
      v = add(v ?? { ...ZERO }, r.at[o]!, Math.pow(ECHO(), roads) * share);
    }
    if (v) view[site] = { ...round(v), day };
  }
  r.view = view;
}

/** The player's own view of how a place sees them, in words. */
export const viewWords = (p: PlayerState, site: string): string | null => axesWords(p.repute?.view[site]);

/** Why the guards of a place turn the player away at its gate, or null: banishment (N26J), or a place that thinks them a criminal. */
export function gateRefusal(realm: Realm, store: WorldStore | undefined, p: PlayerState, site: string, day: number): string | null {
  const name = realm.settlements[site]?.name ?? "the place";
  const until = p.banished?.[site];
  if (until !== undefined && day < until) return `The guards at the gate of ${name} turn you away: you're banished until day ${until}.`;
  if (!config.society.repute) return null;
  const own = p.repute?.at[site];
  if (own && own.trust <= GATE_TRUST()) return `The guards at the gate of ${name} know your face, and after what you did here they won't let you in.`;
  // Wanted in this crown's lands (N67 decision 4): the bounty is on this place's board.
  const wanted = Object.entries(p.repute?.bounties ?? {}).find(([, b]) => b.cleared === undefined && b.jobs.some((j) => j.endsWith(`:${site}`)));
  if (wanted) return `The guards at the gate of ${name} have your likeness from ${realm.settlements[wanted[0]]?.name ?? "elsewhere"}: there's a price on your head here, and they won't let you in.`;
  // An open case is left to the court (N48/N70): the player must be able to come and answer it, so it doesn't shut the gate.
  void store;
  return null;
}

/** A person, as the seeker's record names them: a row or a figure, alive. */
function personOf(h: ReputeHost, id: string): { name: string; site: string | null; alive: boolean } | null {
  const row = h.store?.people.get(id);
  if (row) return { name: row.name, site: row.site, alive: row.death === null };
  const f = h.realm.figures[id];
  if (f) return { name: f.name, site: f.home ?? null, alive: f.alive };
  return h.talker?.(id) ?? null;
}

/** Who has a reason to come after a deed: a parent or spouse of someone freed (thanks), a fellow of a gang member killed (revenge). */
export function seekerFor(h: ReputeHost, d: Deed): Pick<Seeker, "who" | "name" | "why" | "from"> | null {
  if (!d.target || !d.site) return null;
  if ((d.kind === "freed" || d.kind === "jailbreak") && h.store) {
    const t = h.store.people.get(d.target);
    if (!t) return null;
    const kin = [t.mother, t.father, t.spouse].map((id) => (id ? h.store!.people.get(id) : undefined)).filter((k) => !!k && k.death === null && !k.away && k.job !== "child");
    const k = kin.sort((a, b) => a!.id.localeCompare(b!.id))[0];
    return k ? { who: k.id, name: k.name, why: "reward", from: k.site } : null;
  }
  if (d.kind === "killed") {
    const victim = h.realm.figures[d.target];
    const gang = victim?.faction ? h.realm.factions[victim.faction] : undefined;
    if (!gang || gang.dissolved || gang.kind !== "gang") return null;
    const avenger = gang.members
      .map((id) => h.realm.figures[id])
      .filter((f) => !!f && f.alive && f.id !== victim!.id && !f.away)
      .sort((a, b) => b!.renown - a!.renown || a!.id.localeCompare(b!.id))[0];
    return avenger ? { who: avenger.id, name: avenger.name, why: "threaten", from: avenger.home ?? gang.seat ?? d.site } : null;
  }
  return null;
}

/** Where someone setting out believes the player is: where the deed was done, or the last place on the trail. */
const believed = (r: ReputeState, d?: Deed): string | null => d?.site ?? r.trail.at(-1)?.site ?? null;

/** New deeds that give someone a reason, and the other reasons (abroad.ts), set seekers walking (a few at a time). */
export function sendSeekers(h: ReputeHost, day: number): Seeker[] {
  const r = reputeOf(h.player);
  const out: Seeker[] = [];
  const active = () => r.seekers.filter((s) => s.status === "travelling").length;
  const thisWeek = () => r.seekers.filter((s) => day - s.day < 7).length;
  const start = (who: Pick<Seeker, "who" | "name" | "why" | "from"> & { about?: string }, deedId: string, to: string) => {
    const s: Seeker = { id: `sk${r.next++}`, who: who.who, name: who.name, why: who.why, from: who.from, deed: deedId, to, due: day, tries: 0, status: "travelling", day, ...(who.about ? { about: who.about } : {}) };
    setWalking(h.realm, s, who.from, to, day);
    r.seekers.push(s);
    out.push(s);
  };
  for (const d of r.deeds) {
    if (active() >= SEEK.active || thisWeek() >= SEEK.perWeek) break;
    if (r.seekers.some((s) => s.deed === d.id) || day - d.day > 12) continue;
    const who = seekerFor(h, d);
    if (!who || r.seekers.some((s) => s.who === who.who && s.status === "travelling")) continue;
    start(who, d.id, d.site!);
  }
  // A bounty hunter; then a warning, an offer, a debt, a job (each real people, each bounded by the same caps).
  const more = [hunterFor(h.realm, h.player), ...otherSenders(h.realm, h.store, h.player, day, (id) => {
    const t = h.talker?.(id);
    return t && t.alive ? { name: t.name, site: t.site } : null;
  })].filter((x): x is NonNullable<typeof x> => !!x);
  for (const who of more) {
    if (active() >= SEEK.active || thisWeek() >= SEEK.perWeek) break;
    if (r.seekers.some((s) => s.who === who.who && s.status === "travelling")) continue;
    const to = believed(r);
    if (!to || !h.realm.settlements[to]) continue;
    start(who, `${who.why}:${who.about ?? who.who}:${day}`, to);
  }
  return out;
}

/** Where the trail says the player went after a place: the next place after their last stay there, or the last place anyone saw them. */
export function nextOnTrail(r: ReputeState, site: string): string | null {
  for (let i = r.trail.length - 1; i >= 0; i--) if (r.trail[i]!.site === site) return r.trail[i + 1]?.site ?? null;
  return r.trail.at(-1)?.site ?? null;
}

const nameOfPlace = (realm: Realm, id: string | null | undefined) => (id ? (realm.settlements[id]?.name ?? "somewhere") : "somewhere");

/** A seeker finds the player: thanks and coin, or an ambush laid by the gate road. Returns lines for the player. */
function found(h: ReputeHost, s: Seeker, day: number): string[] {
  const p = h.player;
  s.status = "found";
  s.ended = day;
  if (s.why === "reward") {
    const freed = reputeOf(p).deeds.find((d) => d.id === s.deed)?.target;
    const child = freed ? h.store?.people.get(freed) : undefined;
    const kinWord = child ? (child.mother === s.who || child.father === s.who ? (child.gender === "female" ? "daughter" : "son") : child.spouse === s.who ? (child.gender === "female" ? "wife" : "husband") : "kin") : "kin";
    const amount = transfer(h.realm, `s:${s.from}`, "player", Math.min(SEEK.reward, Math.floor((h.realm.settlements[s.from]?.treasury ?? 0) * 0.05)), "a family's thanks", p, day);
    s.reward = amount;
    const line = `${s.name} has come all the way from ${nameOfPlace(h.realm, s.from)} to find you: "You freed my ${kinWord}${child ? `, ${child.name.split(" ")[0]}` : ""}. I'll not forget it."${amount > 0 ? ` They press ${amount} copper on you.` : ""}`;
    note(p, { id: `seeker:${s.id}`, day, kind: "favour", text: line });
    return [line];
  }
  if (s.why === "warn") {
    const of = reputeOf(p).seekers.find((x) => x.id === s.about);
    const line = `${s.name} has come from ${nameOfPlace(h.realm, s.from)} to warn you: ${of ? `${of.name} is on the road looking for you${of.why === "bounty" ? ", for the price on your head" : ", and means you harm"}` : "someone is looking for you"}.`;
    note(p, { id: `seeker:${s.id}`, day, kind: "favour", text: line });
    return [line];
  }
  if (s.why === "offer") {
    const band = s.about ? h.realm.factions[s.about] : undefined;
    const line = `${s.name} of ${band?.name ?? "a band"} has found you in ${nameOfPlace(h.realm, p.site)}: "We've heard what you can do. There's a place for you with us, in ${nameOfPlace(h.realm, band?.seat)}." (Go there and join the band, if you will.)`;
    note(p, { id: `seeker:${s.id}`, day, kind: "favour", text: line });
    return [line];
  }
  if (s.why === "collect") {
    const loan = (p.commitments ?? []).find((c) => c.id === s.about);
    const owed = loan?.amount ?? 0;
    const paid = loan && loan.status === "open" && owed > 0 && p.money >= owed;
    if (paid) {
      p.money -= owed;
      loan!.status = "kept";
      loan!.late = true;
    }
    const line = paid ? `${s.name} has come all the way from ${nameOfPlace(h.realm, s.from)} for the ${owed} copper you owed. You pay it, late.` : `${s.name} has come all the way from ${nameOfPlace(h.realm, s.from)} for the ${owed} copper you owe them, and you can't pay. They go home with nothing but a grudge, and ${nameOfPlace(h.realm, s.from)} will hear of it.`;
    if (!paid) {
      const at = reputeOf(p).at;
      const v = (at[s.from] ??= { ...ZERO });
      v.trust = Math.max(-100, v.trust - 4);
    }
    note(p, { id: `seeker:${s.id}`, day, kind: paid ? "favour" : "consequence", text: line });
    return [line];
  }
  if (s.why === "request") {
    const pk = s.about ? h.realm.packs[s.about] : undefined;
    const site = pk?.near ?? s.from;
    const reward = Math.max(10, Math.min(150, Math.floor((h.realm.settlements[site]?.treasury ?? 0) * 0.05)));
    if (h.store && pk && pk.count > 0 && !h.store.jobs.list((j) => (j.status === "open" || j.status === "held") && j.target === pk.id).length)
      post(h.store, { id: `cull:${pk.id}:${day}:asked`, site, kind: "cull", giver: s.who, title: `Cull the ${pk.species === "wolf" ? "wolves" : `${pk.species.replace(/_/g, " ")}s`} near ${nameOfPlace(h.realm, site)} (${s.name} asked you)`, target: pk.id, tier: pk.tier, reward, day });
    const line = `${s.name} has come from ${nameOfPlace(h.realm, s.from)} to ask your help: ${pk ? `the ${pk.species.replace(/_/g, " ")}s at our door. The job is on ${nameOfPlace(h.realm, site)}'s board, ${reward} copper.` : "trouble at home."}`;
    note(p, { id: `seeker:${s.id}`, day, kind: "favour", text: line });
    return [line];
  }
  const rules = h.rulesAt?.(p.site ?? "");
  if (rules) rules.push({ id: `seeker_${s.id}_${day}`, creature: s.why === "bounty" ? "guard" : "bandit", count: 1, place: "gate_road", who: [{ name: s.name, figure: s.who }], ambush: true, untilDay: day + 2 });
  const line = s.why === "bounty" ? `${s.name} of ${nameOfPlace(h.realm, s.from)} has come to ${nameOfPlace(h.realm, p.site)} for the price on your head.` : `${s.name} has come to ${nameOfPlace(h.realm, p.site)} looking for you: they haven't forgotten who killed one of their own.`;
  note(p, { id: `seeker:${s.id}`, day, kind: "consequence", text: line });
  return [line];
}

/** Seekers who have reached where they thought the player was: found, or follow the trail, or give up. */
export function seekersArrive(h: ReputeHost, day: number): string[] {
  const p = h.player;
  const r = reputeOf(p);
  const out: string[] = [];
  for (const s of r.seekers) {
    if (s.status !== "travelling") continue;
    const step = walkDay(h.realm, s, p, day);
    if (step === "met") {
      out.push(...found(h, s, day));
      continue;
    }
    if (step !== "arrived") continue;
    const who = personOf(h, s.who);
    if (!who?.alive) {
      s.status = "dead";
      s.ended = day;
      continue;
    }
    if (!p.road && p.site === s.to) {
      out.push(...found(h, s, day));
      continue;
    }
    const next = nextOnTrail(r, s.to);
    s.tries++;
    if (s.tries > SEEK.tries || !next || next === s.to) {
      s.status = "gave_up";
      s.ended = day;
      note(p, { id: `seeker:${s.id}`, day, kind: "rumour", text: `${s.name} of ${nameOfPlace(h.realm, s.from)} came looking for you at ${nameOfPlace(h.realm, s.to)}, asked after you, and went home.` });
      continue;
    }
    setWalking(h.realm, s, s.to, next, day);
  }
  return out;
}

/** The player's day for N67. */
export function reputePlayerDay(h: ReputeHost, day: number): string[] {
  const p = h.player;
  const r = reputeOf(p);
  walkTrail(r, p.road ? null : (p.site ?? null), day);
  workViews(h.realm, p, day);
  countDeeds(h.realm, h.store, p);
  const lines = bountiesDay(h.realm, h.store, p, day);
  sendSeekers(h, day);
  return [...lines, ...seekersArrive(h, day)];
}
