import type { PlayerState } from "../../npc/types.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { post, reopen } from "../market/jobs.js";
import { travelDays } from "../realm/generate.js";
import type { Realm } from "../realm/types.js";
import { IMPACT } from "../reputation.js";
import { shortest } from "../road/paths.js";
import { roadDataOf } from "../road/generateRoads.js";
import { axesWords, reputeOf, ZERO, type Axes, type Deed, type ReputeState, type Seeker } from "./model.js";
import { knob } from "../../catalog/tuning.js";

/**
 * N67's rest: how factions and crowns see the player (decision 3), bounties that travel as N42 jobs (decision 4), the road a seeker walks
 * (decision 2), and the other reasons someone comes looking: a warning, an offer, a debt, a job (decision 1). Code over the realm and the
 * people's rows; every seeker is a real person by id; no dice.
 */

/** A deed against a faction's own: the faction sees it this much more strongly than the place (it was one of theirs). */
export const FACTION_WEIGHT = knob("repute.faction_weight", 1.5, [0, 6], "N67's rest: how factions and crowns see the player (decision 3), bounties that travel as N42 jobs (decision 4), the road a seeker walks (decision 2), and the other reasons someone comes looking: a warning, an offer, a debt, a job...");
/** A crown sees what was done in its lands at this share of the place's own view. */
export const CROWN_SHARE = knob("repute.crown_share", 0.4, [0, 1], "A crown sees what was done in its lands at this share of the place's own view.");
/** A bounty is set where the player's name for honesty has sunk this low (at or past the gate's line). */
export const BOUNTY_TRUST = knob("repute.bounty_trust", -25, [-100, 0], "A bounty is set where the player's name for honesty has sunk this low (at or past the gate's line).", { int: true });
export const BOUNTY_DAYS = knob("repute.bounty_days", 30, [0, 120], "BOUNTY_DAYS in game/repute/abroad.ts", { int: true });

const add = (a: Axes, b: Partial<Axes>, k: number): Axes => ({ trust: a.trust + (b.trust ?? 0) * k, fear: a.fear + (b.fear ?? 0) * k, respect: a.respect + (b.respect ?? 0) * k, affection: a.affection + (b.affection ?? 0) * k });
const round = (a: Axes): Axes => ({ trust: Math.round(a.trust * 10) / 10, fear: Math.round(a.fear * 10) / 10, respect: Math.round(a.respect * 10) / 10, affection: Math.round(a.affection * 10) / 10 });

/** The faction a deed's target belongs to: a figure's, or a townsperson's. */
function factionOfTarget(realm: Realm, store: WorldStore | undefined, target: string | undefined): string | null {
  if (!target) return null;
  const f = realm.figures[target]?.faction ?? store?.people.get(target)?.faction ?? null;
  return f && realm.factions[f] && !realm.factions[f]!.dissolved ? f : null;
}

/** Count new deeds to the factions whose people they touched and to the crowns whose lands they were done in. */
export function countDeeds(realm: Realm, store: WorldStore | undefined, p: PlayerState): void {
  const r = reputeOf(p);
  const counted = new Set(r.counted ?? []);
  for (const d of r.deeds) {
    if (counted.has(d.id)) continue;
    counted.add(d.id);
    const impact = IMPACT[d.kind as keyof typeof IMPACT];
    if (!impact) continue;
    const f = factionOfTarget(realm, store, d.target);
    if (f) (r.factions ??= {})[f] = round(add(r.factions?.[f] ?? { ...ZERO }, impact, FACTION_WEIGHT()));
    const k = d.site ? realm.settlements[d.site]?.kingdom : null;
    if (k) (r.kingdoms ??= {})[k] = round(add(r.kingdoms?.[k] ?? { ...ZERO }, impact, CROWN_SHARE()));
  }
  r.counted = [...counted].slice(-200);
}

/** How a faction or crown sees the player, in words. */
export const scopeWords = (r: ReputeState | undefined, scope: "factions" | "kingdoms", id: string): string | null => axesWords(r?.[scope]?.[id]);

/**
 * Bounties (decision 4): a place whose view of the player's honesty has sunk to `BOUNTY_TRUST` sets a price on them, and the job goes up
 * on its board and on the board of every place of the same crown that word of it has reached (a place has a view of the player once word
 * arrives). In another crown's land the bounty holds only for the place that set it. Cleared when the place's own view mends.
 */
export function bountiesDay(realm: Realm, store: WorldStore | undefined, p: PlayerState, day: number): string[] {
  const r = reputeOf(p);
  const out: string[] = [];
  const all = (r.bounties ??= {});
  for (const [site, own] of Object.entries(r.at)) {
    const s = realm.settlements[site];
    if (!s) continue;
    const b = all[site];
    if (b && b.cleared === undefined && own.trust > BOUNTY_TRUST()) {
      b.cleared = day;
      if (store) for (const id of b.jobs) if (store.jobs.job(id)?.status === "open") reopen(store, id, day, "expired", "the bounty was lifted", false);
      continue;
    }
    if (own.trust > BOUNTY_TRUST() || (b && b.cleared === undefined)) continue;
    const reward = Math.max(20, Math.min(200, Math.floor(s.treasury * 0.03)));
    all[site] = { day, reward, jobs: [] };
    out.push(`${s.name} has set a price on your head: ${reward} copper.`);
  }
  if (!store) return out;
  for (const [site, b] of Object.entries(all)) {
    if (b.cleared !== undefined) continue;
    const s = realm.settlements[site];
    if (!s) continue;
    const boards = Object.values(realm.settlements).filter((x) => x.id === site || (s.kingdom && x.kingdom === s.kingdom && r.view[x.id] !== undefined && !x.abandoned));
    for (const x of boards.sort((a, z) => a.id.localeCompare(z.id))) {
      const id = `bounty:player:${site}:${x.id}`;
      if (b.jobs.includes(id)) continue;
      post(store, { id, site: x.id, kind: "bounty", giver: `s:${site}`, title: `Wanted by ${s.name}: ${p.name}`, target: "player", tier: "D", reward: b.reward, day, deadline: BOUNTY_DAYS() });
      b.jobs.push(id);
    }
  }
  return out;
}

/** The road from one place to another, place by place (N26's roads), or straight there when no road joins them. */
export function routeOf(realm: Realm, from: string, to: string): string[] {
  if (from === to) return [from];
  const way = shortest(roadDataOf(realm), from, to);
  return way && way.length >= 2 ? way : [from, to];
}

/** Set a seeker walking from where they are to `to`. */
export function setWalking(realm: Realm, s: Seeker, from: string, to: string, day: number): void {
  s.route = routeOf(realm, from, to);
  s.at = from;
  s.to = to;
  s.legDue = day + Math.max(1, travelDays(realm, from, s.route[1] ?? to));
  s.due = day + Math.max(1, s.route.slice(1).reduce((a, x, i) => a + Math.max(1, travelDays(realm, s.route![i]!, x)), 0));
}

/**
 * A day of a seeker's walk: place by place along their road. Returns "met" when they come to a place the player is in (or the player is
 * on the road they are walking), "arrived" at the end of their road, or null.
 */
export function walkDay(realm: Realm, s: Seeker, p: PlayerState, day: number): "met" | "arrived" | null {
  if (!s.route || s.at === undefined) return s.due <= day ? "arrived" : null;
  while (s.legDue !== undefined && s.legDue <= day && s.at !== s.to) {
    const i = s.route.indexOf(s.at);
    const next = s.route[i + 1];
    if (!next) break;
    s.at = next;
    s.legDue = s.at === s.to ? undefined : day + Math.max(1, travelDays(realm, s.at, s.route[i + 2] ?? s.to));
    if (!p.road && p.site === s.at && s.at !== s.to) return "met";
  }
  // On the same stretch of road as the player.
  if (p.road && s.at !== s.to) {
    const i = s.route.indexOf(s.at);
    const next = s.route[i + 1];
    if ((p.road.from === s.at && p.road.dest === next) || (p.road.from === next && p.road.dest === s.at)) return "met";
  }
  return s.at === s.to && s.due <= day ? "arrived" : s.at === s.to ? "arrived" : null;
}

/** The innkeeper (or else the eldest grown person) of a place: someone real to send with word. */
export function messengerAt(store: WorldStore | undefined, site: string, not: ReadonlySet<string> = new Set()): PersonRow | null {
  if (!store) return null;
  const rows = (store.people.loadSite(site, "full") as PersonRow[]).filter((x) => x.death === null && !x.away && x.job !== "child" && !not.has(x.id));
  return rows.filter((x) => x.job === "innkeeper").sort((a, b) => a.id.localeCompare(b.id))[0] ?? rows.sort((a, b) => a.born_day - b.born_day || a.id.localeCompare(b.id))[0] ?? null;
}

/** Someone to send: a seeker's who/name/why/from and what it's about. */
export type Sender = Pick<Seeker, "who" | "name" | "why" | "from"> & { about?: string; deed?: string };

/**
 * Who else sets out (decision 1), at most one of each kind at a time:
 *
 * - **warn:** a place that thinks well of the player (trust and affection both 15 or more) hears that someone is coming for them (a
 *   threaten or bounty seeker set out from there or passed through); its innkeeper goes to warn them.
 * - **offer:** a rebel band whose seat thinks the player capable or feared sends one of its own with an invitation.
 * - **collect:** a lender whose loan to the player is overdue comes for it.
 * - **request:** a place that respects the player and has a pack at its door sends someone to ask them to deal with it.
 */
export function otherSenders(realm: Realm, store: WorldStore | undefined, p: PlayerState, day: number, talker: (id: string) => { name: string; site: string | null } | null): Sender[] {
  const r = reputeOf(p);
  const out: Sender[] = [];
  const going = (why: Seeker["why"]) => r.seekers.some((s) => s.why === why && s.status === "travelling");
  // A warning.
  if (!going("warn")) {
    for (const s of r.seekers.filter((x) => (x.why === "threaten" || x.why === "bounty") && x.status === "travelling" && !r.seekers.some((w) => w.why === "warn" && w.about === x.id))) {
      const places = [s.from, ...(s.route ?? []).slice(0, (s.route ?? []).indexOf(s.at ?? s.from) + 1)];
      const friendly = places.find((site) => {
        const v = r.view[site];
        return v && v.trust >= 15 && v.affection >= 15;
      });
      const m = friendly ? messengerAt(store, friendly, new Set([s.who])) : null;
      if (m) {
        out.push({ who: m.id, name: m.name, why: "warn", from: friendly!, about: s.id });
        break;
      }
    }
  }
  // An offer from a band.
  if (!going("offer") && !r.seekers.some((s) => s.why === "offer" && day - s.day < 48)) {
    const band = Object.values(realm.factions)
      .filter((f) => !f.dissolved && f.kind === "rebels" && f.seat && !f.members.includes("player"))
      .filter((f) => {
        const v = r.view[f.seat!];
        return v && (v.respect >= 20 || v.fear >= 25);
      })
      .sort((a, b) => a.id.localeCompare(b.id))[0];
    const envoy = band ? band.members.map((id) => realm.figures[id]).filter((f) => !!f && f.alive && !f.away && f.id !== band.leader).sort((a, b) => b!.renown - a!.renown || a!.id.localeCompare(b!.id))[0] : undefined;
    if (band && envoy) out.push({ who: envoy.id, name: envoy.name, why: "offer", from: envoy.home ?? band.seat!, about: band.id });
  }
  // A debt overdue.
  if (!going("collect")) {
    const minute = day * 1440;
    const loan = (p.commitments ?? []).filter((c) => c.status === "open" && c.kind === "repay_loan" && c.due < minute && !r.seekers.some((s) => s.why === "collect" && s.about === c.id)).sort((a, b) => a.due - b.due)[0];
    const lender = loan ? talker(loan.toWhom) : null;
    if (loan && lender?.site && lender.site !== p.site) out.push({ who: loan.toWhom, name: lender.name, why: "collect", from: lender.site, about: loan.id });
  }
  // A job only the player can do: a pack at the door of a place that respects them.
  if (!going("request") && !r.seekers.some((s) => s.why === "request" && day - s.day < 24)) {
    const pk = Object.values(realm.packs)
      .filter((x) => x.count >= 3 && realm.settlements[x.near] && !realm.settlements[x.near]!.abandoned && x.near !== p.site)
      .filter((x) => (r.view[x.near]?.respect ?? 0) >= 15)
      .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))[0];
    const m = pk ? messengerAt(store, pk.near) : null;
    if (pk && m) out.push({ who: m.id, name: m.name, why: "request", from: pk.near, about: pk.id });
  }
  return out;
}

/** A bounty hunter: the best fighter of a place that has posted the bounty, setting out for where the player is believed to be. */
export function hunterFor(realm: Realm, p: PlayerState): Sender | null {
  const r = reputeOf(p);
  if (r.seekers.some((s) => s.why === "bounty" && s.status === "travelling")) return null;
  for (const [site, b] of Object.entries(r.bounties ?? {}).sort(([a], [z]) => a.localeCompare(z))) {
    if (b.cleared !== undefined || r.seekers.some((s) => s.why === "bounty" && s.about === site && s.day >= b.day)) continue;
    const f = Object.values(realm.figures)
      .filter((x) => x.alive && !x.away && x.home === site && (x.role === "guard" || x.role === "captain" || x.role === "adventurer"))
      .sort((a, z) => z.renown - a.renown || a.id.localeCompare(z.id))[0];
    if (f) return { who: f.id, name: f.name, why: "bounty", from: site, about: site };
  }
  return null;
}

export type { Deed };
