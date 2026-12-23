import type { CrowdDay, CrowdSim } from "@garden-of-eden/shared";
import type { PersonRow } from "../../store/peopleStore.js";
import { siteMap } from "../../web/sites.js";
import { doDeeds, makeUpMind } from "../choice/day.js";
import type { Deed } from "../choice/types.js";
import { streamFor, unitFor } from "../dice.js";
import { dryness, fireToll } from "../disaster/day.js";
import { BUCKET_JOBS, burnHour, fightersOf, neighboursOf, resultOf, whereItStarts } from "../disaster/fire.js";
import { disastersOf } from "../disaster/model.js";
import type { LifeCtx } from "../people/step.js";
import { handsFrom } from "../realm/crowd.js";
import type { Realm, Settlement } from "../realm/types.js";
import { heldToday, livePlace, peekLive, type LiveFire, type LivePlace, type LiveScene } from "./model.js";
import { battleNext, battleTick } from "./battle.js";
import type { SavedWorld } from "../save.js";
import { callBeside, callDue, callTick, sendCaller, type Beside } from "./callers.js";
import { minuteFor } from "../hours.js";
import { LIVE_HOURS } from "./hold.js";
import { gather, setOut } from "./stage.js";
import { wordsOf } from "./words.js";

/**
 * The clock's part of what goes on live (N108): called each minute the player lives, and once after any longer wait. Whatever has come due
 * happens now, in the order of the day. Only the place the player is in has a map to stage it on; everywhere else in the world the same things
 * happen at the same hours with nobody watching (N121).
 */
export interface LiveEyes {
  /** The place the player can see, its crowd and its day without the live parts. */
  site: string;
  sim: CrowdSim | null;
  today: CrowdDay;
  /** Where the player stands on that place's own map; absent when they are not on it. */
  at?: { x: number; y: number };
  /** The world the player is in, for whoever comes up to them (N115). */
  world?: SavedWorld;
  /** The place the player's callers are counted at: where they are, or where they set out from. `site` is another when they pass it on the road (N119). */
  home?: string;
  /** Who is beside them on the road, or awake under the same roof (N119). */
  beside?: Beside;
}

/** How near the player must be to see a scene, and to step into it. */
export const SEES = 14;
export const REACHES = 5;

const near = (eyes: LiveEyes | null, sc: LiveScene, d: number): boolean => !!eyes?.at && !!sc.spot && Math.abs(eyes.at.x - sc.spot.x) <= d && Math.abs(eyes.at.y - sc.spot.y) <= d;

/** What a scene looks like from outside: by what they mean to do, not by what drove them to it. */
function kindOf(action: string, deeds: readonly Deed[]): string {
  const k = deeds[0]?.kind;
  if (k === "attacked") return "attack";
  if (k === "rumour") return "spread_rumour";
  if (k === "theft" || k === "theft-caught") return "steal";
  return action;
}

/** What someone waiting for dark had made up their mind to do, if they and whoever it is about are still here. */
function waited(ctx: LifeCtx, site: string, sc: LiveScene): { action: string; deeds: Deed[]; settled?: boolean } | null {
  const here = (id: string | undefined) => {
    const r = id ? ctx.store.people.get(id) : null;
    return !!r && r.death === null && r.site === site && !r.away;
  };
  return sc.deeds && here(sc.who) && (!sc.target || here(sc.target)) ? { action: sc.action ?? "steal", deeds: sc.deeds, ...(sc.settled !== undefined ? { settled: sc.settled } : {}) } : null;
}

/** They make up their mind. Set out on the map when it can be seen; else it is simply done. */
function begin(ctx: LifeCtx, site: string, day: number, minute: number, place: LivePlace, sc: LiveScene, eyes: LiveEyes | null): void {
  // Up since they made up their mind, and now it is dark: unless whoever it was about is no longer there.
  const mind = sc.dark ? waited(ctx, site, sc) : makeUpMind(ctx, site, sc.who, day, place.fights);
  if (!mind || mind.deeds.length === 0) {
    sc.state = "on";
    sc.until = sc.at;
    sc.deeds = [];
    return;
  }
  sc.action = kindOf(mind.action, mind.deeds);
  sc.deeds = mind.deeds;
  sc.settled = mind.settled;
  const other = mind.deeds[0]!.rumour?.hearers[0] ?? mind.deeds[0]!.target;
  if (other) sc.target = other;
  // A theft waits for the dark, three times in four (N122).
  const [dark, late] = LIVE_HOURS.dark;
  if (sc.action === "steal" && !sc.dark && minute < dark && unitFor(ctx.realm.seed, "waits-for-dark", sc.id) < 0.75) {
    sc.dark = true;
    sc.at = minuteFor(ctx.realm.seed, dark, late, "theft", sc.id);
    return;
  }
  // Someone already in the middle of something, or at it, is not staged twice.
  const busy = place.scenes.some((x) => x !== sc && x.state !== "waiting" && x.until !== undefined && x.until > minute && [x.who, x.target].some((id) => id === sc.who || (id && id === sc.target)));
  if (eyes?.site === site && eyes.sim && !busy && minute - sc.at < 30 && setOut(eyes.sim, eyes.today, day, minute, sc)) return;
  sc.state = "on";
  sc.until = sc.at;
  delete sc.spot;
}

/** It is over: what they meant to do has happened, at this hour. */
function finish(ctx: LifeCtx, day: number, place: LivePlace, sc: LiveScene): void {
  if (sc.deeds && sc.deeds.length > 0) {
    ctx.store.social.transaction(() => doDeeds(ctx, sc.who, day, Math.min(23, Math.floor((sc.until ?? sc.at) / 60)), sc.deeds!, sc.settled));
    place.fights += sc.deeds.length;
  }
  delete sc.deeds;
}

const over = (sc: LiveScene): boolean => sc.state === "on" && sc.deeds === undefined;

function scenes(ctx: LifeCtx, site: string, day: number, minute: number, place: LivePlace, eyes: LiveEyes | null): string[] {
  const lines: string[] = [];
  const name = (id: string | undefined) => (id ? (ctx.store.people.get(id)?.name ?? "someone") : "someone");
  for (;;) {
    // The next thing due, by the clock: a mind made up, a meeting, an end.
    const due = place.scenes
      .filter((s) => !over(s))
      .map((s) => ({ s, t: s.state === "on" ? s.until! : s.at }))
      .filter((x) => x.t <= minute)
      .sort((a, b) => a.t - b.t || (a.s.id < b.s.id ? -1 : 1))[0]?.s;
    if (!due) break;
    if (due.state === "waiting") begin(ctx, site, day, minute, place, due, eyes);
    else if (due.state === "coming") {
      due.state = "on";
      if (eyes?.site === site && eyes.sim && due.until! > minute) {
        const busy = new Set(place.scenes.filter((x) => x.until !== undefined && x.until > minute).flatMap((x) => [x.who, x.target ?? "", ...(x.watching ?? []).map((l) => l.id)]));
        gather(eyes.sim, eyes.today, day, minute, due, busy);
      }
      if (near(eyes, due, SEES)) {
        due.told = true;
        lines.push(`${wordsOf(due).begins(name(due.who), name(due.target))}.`);
      }
    } else {
      const deeds = due.deeds ?? [];
      finish(ctx, day, place, due);
      // Nobody saw it, and nobody will ask where they stood: it is not kept for the save.
      if (!due.spot && eyes?.site !== site) place.scenes.splice(place.scenes.indexOf(due), 1);
      if (deeds.length > 0 && (due.told || near(eyes, due, SEES)) && due.spot && !due.stepped) lines.push(`${deeds[0]!.details}.`);
    }
  }
  return lines;
}

const housesOf = (ctx: LifeCtx, s: Settlement) => siteMap(s, "village", ctx.realm).buildings;
const called = (b: { kind?: string; name?: string } | undefined): string => (b?.name ? (/'s |^the /i.test(b.name) ? b.name.replace(/^The /, "the ") : `the ${b.name.charAt(0).toLowerCase()}${b.name.slice(1)}`) : b?.kind === "house" ? "a house" : b?.kind ? `the ${b.kind}` : "a building");

function fire(ctx: LifeCtx, site: string, day: number, minute: number, place: LivePlace, f: LiveFire, eyes: LiveEyes | null): string[] {
  const { realm, store } = ctx;
  const s = realm.settlements[site];
  const lines: string[] = [];
  if (!s || f.at > minute) return lines;
  const here = eyes?.site === site;
  const bs = housesOf(ctx, s);
  const rng = (k: string | number) => streamFor(realm.seed, "live-fire", site, day, k);
  if (f.hour < 0) {
    f.hour = 0;
    f.first = f.start !== undefined && bs[f.start] ? f.start : whereItStarts(bs, rng("start"));
    f.lit = { [f.first]: 0 };
    const rows = store.people.count(site) > 0 ? handsFrom(store.people.loadSite(site, "full") as PersonRow[], realm.seed, day, { site, n: fightersOf(s), jobs: BUCKET_JOBS, ref: `fire:${site}` }) : null;
    if (rows) f.line = rows.map((r) => r.id);
    if (here) lines.push(`Fire! Smoke is pouring from ${called(bs[f.first])}. Someone is beating a pan, and people are running for buckets.`);
  }
  while (Object.keys(f.lit).length > 0 && f.at + 60 * (f.hour + 1) <= minute) {
    const lit = new Map(Object.entries(f.lit).map(([i, h]) => [Number(i), h]));
    const was = new Set(lit.keys());
    const done = new Set(f.done);
    burnHour(bs, neighboursOf(bs), lit, done, f.hour, { dry: f.dry, fighters: (f.line?.length ?? fightersOf(s)) + f.hands }, rng(f.hour));
    f.hands = 0;
    f.hour++;
    f.lit = Object.fromEntries(lit);
    f.done = [...done].sort((a, b) => a - b);
    if (here) {
      const caught = [...lit.keys()].filter((i) => !was.has(i));
      const fell = [...was].filter((i) => done.has(i));
      if (caught.length > 0) lines.push(`The fire has jumped to ${caught.length === 1 ? called(bs[caught[0]!]) : `${caught.length} more buildings`}.`);
      else if (fell.length > 0 && lit.size > 0) lines.push(`${called(bs[fell[0]!]).replace(/^./, (c) => c.toUpperCase())} falls in on itself in a rush of sparks.`);
    }
  }
  if (Object.keys(f.lit).length === 0) {
    const r = resultOf(bs, new Set(f.done), f.first!);
    const line = f.line ? f.line.map((id) => ({ id })) : null;
    const d = fireToll(realm, disastersOf(realm), s, day, f.dry, r, line, { store, ...(store.people.count(site) > 0 ? { live: new Set([site]) } : {}) }, f.arson, f.saved);
    delete place.fire;
    if (here) lines.push(r.burned.length === 0 ? "The fire is out. It never took hold." : `The fire is out. ${r.burned.length === 1 ? "One building is" : `${r.burned.length} buildings are`} burned to a shell${d.dead > 0 ? `, and ${d.dead === 1 ? "someone" : `${d.dead} people`} did not get out` : ""}.${f.helped > 0 ? " People clap you on the back with black hands." : ""}`);
  }
  return lines;
}

/** A fire someone sets now, where the day is lived by the clock: it burns from this minute. False where it isn't (it is settled at once there). */
export function startFire(ctx: LifeCtx, site: string, day: number, minute: number, building: number, by: { by: string; name: string; against?: string }): boolean {
  const s = ctx.realm.settlements[site];
  if (!s || !heldToday(ctx.realm, site, day)) return false;
  const place = livePlace(ctx.realm, site);
  if (place.fire && place.fire.hour >= 0) {
    place.fire.lit[building] ??= 0;
    return true;
  }
  place.fire = { at: minute, start: building, arson: by, dry: dryness(ctx.realm, s, day), hour: -1, lit: {}, done: [], helped: 0, hands: 0, saved: 0 };
  return true;
}

/** Will someone be trapped in this building when it burns down (the same die the toll is rolled with)? */
export const trapped = (seed: number, site: string, day: number, building: number): boolean => unitFor(seed, "fire-dead", site, day, building) < 0.1;

/** The minute the next thing happens in a place, whoever is watching: a scene's next turn, a fire's next hour, a battle's. */
function nextIn(p: LivePlace): number {
  let t = Infinity;
  for (const s of p.scenes) if (!over(s)) t = Math.min(t, s.state === "on" ? s.until! : s.at);
  if (p.battle) t = Math.min(t, battleNext(p.battle));
  if (p.fire) t = Math.min(t, p.fire.hour < 0 ? p.fire.at : p.fire.at + 60 * (p.fire.hour + 1));
  return t;
}

/** Is there anything to do this minute, anywhere? Asked every step the player takes, so it looks at nothing but the clock. `home`: where the player's callers are counted. */
export function liveDue(realm: Realm, day: number, minute: number, home?: string): boolean {
  const lv = peekLive(realm);
  if (!lv || lv.day !== day) return false;
  return Object.entries(lv.places).some(([site, p]) => nextIn(p) <= minute || ((site === home || !!p.calls?.now) && callDue(p) <= minute));
}

/**
 * Everything due by this minute in the places nobody is watching, one thing after another in the order of the day (N121): the whole world on one
 * clock, so an evening theft in one town never comes before a morning quarrel in another, however long the player slept.
 */
function elsewhere(ctx: LifeCtx, places: Record<string, LivePlace>, day: number, minute: number, watched: string | undefined): void {
  const next = new Map<string, number>();
  for (const site of Object.keys(places).sort()) if (site !== watched) next.set(site, nextIn(places[site]!));
  for (;;) {
    let site: string | undefined;
    let t = Infinity;
    for (const [id, at] of next) if (at < t) [site, t] = [id, at];
    if (!site || t > minute) return;
    const place = places[site]!;
    scenes(ctx, site, day, t, place, null);
    if (place.fire) fire(ctx, site, day, t, place, place.fire, null);
    if (place.battle) battleTick(ctx, site, day, t, place.battle, false);
    next.set(site, nextIn(place));
  }
}

/** What has come due by this minute, everywhere. Lines for the player. */
export function liveTick(ctx: LifeCtx, day: number, minute: number, eyes: LiveEyes | null): string[] {
  const lv = peekLive(ctx.realm);
  if (!lv || lv.day !== day) return [];
  const out: string[] = [];
  elsewhere(ctx, lv.places, day, minute, eyes?.site);
  const seen = eyes ? lv.places[eyes.site] : undefined;
  if (seen) out.push(...scenes(ctx, eyes!.site, day, minute, seen, eyes));
  const home = eyes?.home ?? eyes?.site;
  for (const site of Object.keys(lv.places).sort()) {
    const place = lv.places[site]!;
    if (callDue(place) > minute) continue;
    const here = home === site ? eyes : null;
    if (place.calls!.now) out.push(...callTick(ctx, here?.world, day, minute, place, here?.beside ? undefined : here?.at, here?.beside));
    // The player is elsewhere: nobody comes looking until they are here.
    else if (!here) continue;
    else if (here.world && here.beside) callBeside(ctx, here.world, site, minute, place, here.beside);
    else if (here.world && here.at && here.sim) sendCaller(ctx, here.world, site, minute, place, here.sim, here.today, here.at);
    // Nobody to call on here just now: look again in an hour.
    else place.calls!.next = minute + 60;
  }
  if (seen?.fire) out.push(...fire(ctx, eyes!.site, day, minute, seen, seen.fire, eyes));
  if (seen?.battle) out.push(...battleTick(ctx, eyes!.site, day, minute, seen.battle, true));
  return out;
}

/** The day is over: whatever was still to come, or half done, has happened. Called before the next day is worked out. */
export function settleLive(ctx: LifeCtx): string[] {
  const lv = peekLive(ctx.realm);
  if (!lv) return [];
  elsewhere(ctx, lv.places, lv.day, 9999, undefined);
  lv.places = {};
  lv.hold = [];
  return [];
}
