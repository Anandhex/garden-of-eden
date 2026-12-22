import type { CrowdCast, CrowdDay, CrowdSim, LiveLines, SocietyAction } from "@garden-of-eden/shared";
import { CHAT_MINUTES } from "@garden-of-eden/shared";
import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import { addGrievance, easeGrievances } from "../chatter/grievance.js";
import { adjustRel, viewOf, warmth } from "../chatter/rel.js";
import { placeLines } from "../chatter/street.js";
import { check, unitFor, type Rng } from "../dice.js";
import { purseOfRow } from "../estates/state.js";
import { recordEvent } from "../events.js";
import { eventRef } from "../gossip/refs.js";
import { mourningOf } from "../lifecourse/state.js";
import type { LifeCtx } from "../people/step.js";
import { ageFrom } from "../people/rules.js";
import { playerKnows, playerLearns } from "../playerKnowledge.js";
import type { SavedWorld } from "../save.js";
import { jobOf, lostJob } from "../society/steadyJob.js";
import { heldToday, peekLive, type LiveCaller, type LivePlace } from "./model.js";

/**
 * People who come up to the player (N115). Until now nobody in the street ever spoke first. A few times a day, where the player is, someone
 * near by with something to say to them walks over and says it: thanks for a kindness, a word about a wrong, a question about a deed they
 * have heard of, a piece of news, a plea for a coin, a child wanting a story. The reason is always a true one (how they stand with the
 * player, what is in their purse, what they know). They stand a few minutes with their eyes on the player; an answer changes the same
 * feelings, purses and knowledge everything else reads, and being walked away from is an answer too.
 */
export type CallKind = "thanks" | "wrong" | "tale" | "news" | "beg" | "child" | "grief" | "hello";

/** How far away someone is noticed and walked over to, how near they must get, and how long they wait. */
const NOTICES = 16;
const NEAR = 5;
const WAITS = 9;
/** Callers a day, and the hours they come. */
const PER_DAY = 4;
const HOURS = [8 * 60, 20 * 60] as const;

const first = (name: string): string => name.split(" ")[0]!;
const pick = (seed: number, id: string, day: number, ways: readonly string[]): string => ways[Math.floor(unitFor(seed, "caller-words", id, day) * ways.length)]!;

/** When the first one of the day may come. */
export const firstCall = (seed: number, site: string, day: number): number => HOURS[0] + Math.floor(unitFor(seed, "caller-first", site, day) * 180);

interface Reason {
  kind: CallKind;
  line: string;
  weight: number;
  ref?: string;
}

/** What somebody has to say to the player, if anything: the thing that presses most. */
export function reasonOf(ctx: LifeCtx, world: SavedWorld, r: PersonRow): Reason | null {
  const { realm, store } = ctx;
  const p = world.player;
  const day = world.day;
  const age = ageFrom(r.born_day, day);
  const say = (kind: CallKind, weight: number, ways: readonly string[], ref?: string): Reason => ({ kind, weight, line: pick(realm.seed, r.id, day, ways), ...(ref ? { ref } : {}) });
  if (age >= 5 && age < 12) return say("child", 1, ["Are you a real traveller? Have you seen a wolf? Tell me!", "My mother says not to talk to you. Where do you come from?", "Is that yours? Did you kill anybody with it?"]);
  if (age < 12) return null;
  const v = viewOf(store, r.id, "player", day);
  const feel = warmth(v);
  // Whoever they work for, and haven't been to work for (N120).
  const job = jobOf(world);
  if (job?.who === r.id && day - job.last >= 3 && !lostJob(ctx, world, job)) return say("hello", 6, ["I had to do it all myself yesterday. And the day before. Are you coming in or aren't you?", "There you are. I'd begun to think you were dead. I'd nearly begun to hope so."]);
  if (feel <= -8) return say("wrong", 4, ["You've a nerve, showing your face in this street.", "I haven't forgotten. I want you to know that.", "You. I've been hoping to run into you."]);
  if (feel >= 9) return say("thanks", 3, ["There you are. I never thanked you properly.", "I hoped I'd see you. You were good to me, and I've not said so.", "Wait. Take this, will you? After what you did."]);
  const deed = (world.events ?? []).filter((e) => e.actor === "player" && e.importance >= 4 && day - e.day <= 14 && !(e.witnesses ?? []).includes(r.id)).at(-1);
  if (deed && (p.renown ?? 0) >= 2) return say("tale", 2.5, ["You're the one they're all talking about, aren't you? Is it true?", "Beg pardon. My brother says you did it, and I say nobody would. Which is it?"], eventRef(deed.id));
  const m = config.society.lifecourse ? mourningOf(realm, r.id, day) : null;
  if (m) return say("grief", 1.6, [`You'll not have known ${first(m.for)}. I find I want everyone to have known ${first(m.for)}.`, `Did you ever pass ${first(m.for)} on the road? No. No, how would you.`]);
  const purse = purseOfRow(realm, r);
  if (purse && purse.coin < 3 && (purse.debt > 0 || r.cls === "commoner")) return say("beg", 1.8, ["I've never asked a stranger before. Could you spare a few coppers?", "It's not for me. The little ones haven't eaten. Anything at all?", "You look like someone who eats every day. We don't."]);
  if (config.gossip) {
    const news = realm.news.filter((n) => n.importance >= 4 && day - n.day <= 12 && !playerKnows(p, `n:${n.id}`) && store.knowledge.has(r.id, `n:${n.id}`)).sort((a, b) => b.importance - a.importance || b.day - a.day)[0];
    if (news) return { kind: "news", weight: 2, line: `You're from the road. Have you heard? ${news.text}`, ref: news.id };
  }
  // The sociable sort, with nothing to say but that they saw you.
  if (unitFor(realm.seed, "caller-sociable", r.id) < 0.35) return say("hello", 0.5, ["You're not from here, are you? Passing through, or stopping?", "Fine boots, those. Come far in them?", "I've seen you about. I said to myself, I'll say good day to that one."]);
  return null;
}

/** Look round for someone with something to say, and send them over. Called when the place's next call is due. */
export function sendCaller(ctx: LifeCtx, world: SavedWorld, site: string, minute: number, place: LivePlace, sim: CrowdSim, today: CrowdDay, at: { x: number; y: number }): void {
  const { realm, store } = ctx;
  const day = world.day;
  const calls = place.calls!;
  const seed = realm.seed;
  // Nobody near with anything to say: look again soon.
  calls.next = minute + 12;
  if (calls.n >= PER_DAY || minute < HOURS[0] || minute > HOURS[1] || calls.now || !heldToday(realm, site, day)) return;
  const busy = new Set([...place.scenes.filter((s) => s.until !== undefined && s.until > minute).flatMap((s) => [s.who, s.target ?? "", ...(s.watching ?? []).map((l) => l.id)]), ...calls.done, ...(today.cast ?? []).filter((c) => c.from <= minute && c.to > minute).map((c) => c.id)]);
  const spot = [
    [0, 1],
    [1, 0],
    [-1, 0],
    [0, -1],
    [1, 1],
    [-1, 1],
  ].map(([dx, dy]) => ({ x: at.x + dx!, y: at.y + dy! })).find((t) => sim.stands(t.x, t.y));
  if (!spot) return;
  const near = sim.roster.people
    .filter((p) => !busy.has(p.id))
    .map((p) => ({ p, at: sim.at(p, day, minute, today) }))
    .filter((x) => x.at.visible && Math.abs(x.at.x - at.x) <= NOTICES && Math.abs(x.at.y - at.y) <= NOTICES)
    .sort((x, y) => (x.p.id < y.p.id ? -1 : 1))
    .slice(0, 40);
  const best = whoSpeaks(ctx, world, near.map((x) => x.p.id));
  if (!best) return;
  const walk: CrowdDay = { ...today, cast: [{ id: best.row.id, x: spot.x, y: spot.y, via: [spot.x, spot.y], from: minute, to: 9999, doing: "" }] };
  const who = sim.person(best.row.id)!;
  let m = minute + 1;
  while (m <= minute + 12 && sim.at(who, day, m, walk).moving) m++;
  if (m > minute + 12) return;
  calls.n++;
  calls.next = m + 60 + Math.floor(unitFor(seed, "caller-next", site, day, minute) * 120);
  calls.now = { who: best.row.id, kind: best.why!.kind, line: best.why!.line, from: minute, at: m, until: m + WAITS, x: spot.x, y: spot.y, ...(best.why!.ref ? { ref: best.why!.ref } : {}) };
}

/** Of these people, the one with most to say to the player today, and what it is. One in a street of beggars is not always the one who comes. */
function whoSpeaks(ctx: LifeCtx, world: SavedWorld, ids: string[]): { row: PersonRow; why: Reason } | null {
  const { store, realm } = ctx;
  const day = world.day;
  const told = (world.player.society ??= {}).called as Record<string, number> | undefined;
  const weigh = (x: { row: PersonRow; why: Reason }) => x.why.weight * (0.6 + unitFor(realm.seed, "caller", x.row.id, day));
  return (
    ids
      .map((id) => store.people.get(id))
      .filter((row): row is PersonRow => !!row && row.death === null && day - (told?.[row.id] ?? -99) >= 10)
      .map((row) => ({ row, why: reasonOf(ctx, world, row) }))
      .filter((x): x is { row: PersonRow; why: Reason } => !!x.why)
      .sort((a, b) => weigh(b) - weigh(a) || (a.row.id < b.row.id ? -1 : 1))[0] ?? null
  );
}

/** Those beside the player with no street to cross (N119): travellers who have stopped with them, or whoever is awake in the room. */
export interface Beside {
  on: "road" | "inside";
  ids: string[];
  building?: number;
}

/** Someone on the road or in the same room has something to say to the player, and says it. */
export function callBeside(ctx: LifeCtx, world: SavedWorld, site: string, minute: number, place: LivePlace, beside: Beside): void {
  const calls = place.calls!;
  // Company comes and goes quickly here: look again soon.
  calls.next = minute + 6;
  if (beside.ids.length === 0 || calls.n >= PER_DAY || minute < HOURS[0] || minute > HOURS[1] + 120 || calls.now || !heldToday(ctx.realm, site, world.day)) return;
  const best = whoSpeaks(ctx, world, beside.ids.filter((id) => !calls.done.includes(id)));
  if (!best) return;
  calls.n++;
  calls.next = minute + 40 + Math.floor(unitFor(ctx.realm.seed, "caller-next", site, world.day, minute) * 120);
  calls.now = { who: best.row.id, kind: best.why.kind, line: best.why.line, from: minute, at: minute + 1, until: minute + 1 + WAITS, x: 0, y: 0, on: beside.on, ...(beside.building !== undefined ? { building: beside.building } : {}), ...(best.why.ref ? { ref: best.why.ref } : {}) };
}

/** The minute this place's calls next need looking at. */
export const callDue = (place: LivePlace): number => (!place.calls ? Infinity : place.calls.now ? (place.calls.now.told ? place.calls.now.until : place.calls.now.at) : place.calls.next);

const isNear = (c: LiveCaller, at: { x: number; y: number } | undefined, d = NEAR): boolean => !!at && Math.abs(at.x - c.x) <= d && Math.abs(at.y - c.y) <= d;

/** The caller has got there, or has waited long enough. Lines for the player. */
export function callTick(ctx: LifeCtx, world: SavedWorld | undefined, day: number, minute: number, place: LivePlace, at: { x: number; y: number } | undefined, beside?: Beside): string[] {
  const calls = place.calls!;
  const c = calls.now;
  if (!c) return [];
  const row = ctx.store.people.get(c.who);
  const here = c.on ? beside?.on === c.on && beside.building === c.building && beside.ids.includes(c.who) : isNear(c, at);
  const done = () => {
    calls.done = [...calls.done, c.who].slice(-12);
    delete calls.now;
    if (world) {
      const told = ((world.player.society ??= {}).called ??= {}) as Record<string, number>;
      for (const k of Object.keys(told)) if (day - told[k]! > 20) delete told[k];
      told[c.who] = day;
    }
  };
  if (!row || !world || (!at && !beside)) {
    if (minute >= c.at) done();
    return [];
  }
  if (!c.told && minute >= c.until) {
    done();
    return [];
  }
  if (!c.told && minute >= c.at) {
    if (!here) {
      done();
      return c.on ? [] : [`${row.name} was coming over to speak to you, but you had moved on.`];
    }
    c.told = true;
    return [`${row.name} ${c.on === "road" ? "falls in beside you" : c.on ? "turns to you" : "comes up to you"}. “${c.line}”`];
  }
  if (c.told && minute >= c.until) {
    done();
    if (c.kind === "news" || c.kind === "child" || c.kind === "hello") return [`${first(row.name)} shrugs and wanders off.`];
    adjustRel(ctx.store, c.who, "player", { affection: -2, respect: -1 }, day);
    return [`${first(row.name)} waits a little longer for an answer, and goes.`];
  }
  return [];
}

/** Whoever stands in front of the player now, waiting to be answered. */
export function callerHere(ctx: LifeCtx, world: SavedWorld, site: string): LiveCaller | null {
  const lv = peekLive(ctx.realm);
  const c = lv?.day === world.day ? lv.places[site]?.calls?.now : undefined;
  const now = world.hour * 60 + (world.minute ?? 0);
  if (!c?.told || c.until <= now) return null;
  const { road, inside } = world.player;
  if (c.on === "road") {
    const h = road?.held?.[c.who];
    return h && !h.freed && Math.hypot(h.x - road!.x, h.y - road!.y) <= BESIDE ? c : null;
  }
  if (c.on === "inside") return inside?.building === c.building ? c : null;
  return !road && !inside && isNear(c, world.position) ? c : null;
}

/** How near travellers on the road are when they are beside the player (tiles). */
export const BESIDE = 7;

const BEG = 5;
const ANSWERS: Record<CallKind, Array<[op: string, label: string, why: string]>> = {
  thanks: [["gladly", "“It was nothing.”", "They will think the more of you"]],
  wrong: [["sorry", "Say you're sorry", "If they believe it, it is a start"], ["stare", "Stare them down", "They may fear you. They won't forgive you"]],
  tale: [["tell", "Tell them how it was", "Your name goes round faster"], ["modest", "“Others did more.”", "They will respect it"]],
  news: [["listen", "“Tell me more.”", "You'll know what they know"]],
  beg: [["give", `Give them ${BEG} coppers`, "It is a day's bread"], ["refuse", "“I've nothing to spare.”", "They have heard it before"]],
  child: [["story", "Tell them a story (10 minutes)", "Their mother is watching from the door"], ["shoo", "“Run along.”", "They will, for now"]],
  hello: [["chat", "Pass the time of day", "They'll tell you how things are here"], ["nod", "Nod, and go on", "Nobody minds a nod"]],
  grief: [["hear", "Hear about them (10 minutes)", "It costs nothing but time"]],
};

export function callOffers(ctx: LifeCtx, world: SavedWorld, site: string): { text: string; actions: SocietyAction[] } | null {
  const c = callerHere(ctx, world, site);
  const row = c && ctx.store.people.get(c.who);
  if (!c || !row) return null;
  return {
    text: `${row.name}: “${c.line}”`,
    actions: ANSWERS[c.kind as CallKind].map(([how, label, why]) => {
      const poor = how === "give" && world.player.money < BEG;
      return { id: `live:answer:${how}`, label, op: "liveanswer", args: { how }, enabled: !poor, why: poor ? "You haven't got it" : why, ...(how === "stare" ? { danger: true } : {}) };
    }),
  };
}

/** The player answers. */
export function callAct(ctx: LifeCtx, world: SavedWorld, site: string, how: string, rng: Rng): { ok: boolean; lines: string[]; minutes?: number } {
  const c = callerHere(ctx, world, site);
  const row = c && ctx.store.people.get(c.who);
  if (!c || !row || !ANSWERS[c.kind as CallKind].some(([h]) => h === how)) return { ok: false, lines: ["They've gone."] };
  const { store, realm } = ctx;
  const p = world.player;
  const day = world.day;
  const name = first(row.name);
  const like = (id: string, x: { trust?: number; affection?: number; respect?: number; fear?: number }) => adjustRel(store, id, "player", x, day);
  const end = (lines: string[], minutes = 1) => {
    const calls = peekLive(realm)!.places[site]!.calls!;
    calls.done = [...calls.done, c.who].slice(-12);
    delete calls.now;
    (((p.society ??= {}).called ??= {}) as Record<string, number>)[c.who] = day;
    return { ok: true, lines, minutes };
  };
  const bonus = Math.floor((p.renown ?? 0) / 25);
  switch (how) {
    case "gladly": {
      like(row.id, { affection: 4, respect: 3 });
      p.inventory["bread loaf"] = (p.inventory["bread loaf"] ?? 0) + 1;
      return end([`${name} pushes a loaf into your hands, still warm, and is gone before you can give it back.`]);
    }
    case "sorry": {
      if (check(rng, p.attributes.charisma, 11, bonus).success) {
        easeGrievances(store, row.id, "player", 0.5, day);
        like(row.id, { affection: 10, trust: 5 });
        return end([`${name} looks at you for a long moment. “Well. That's more than I expected.”`], 3);
      }
      like(row.id, { affection: 1 });
      return end([`“Sorry,” says ${name}. “They're always sorry.” But some of the heat has gone out of it.`], 2);
    }
    case "stare": {
      const won = check(rng, Math.max(p.attributes.strength, p.attributes.charisma), 11, bonus).success;
      like(row.id, won ? { fear: 15, affection: -5 } : { affection: -8, respect: -5 });
      const e = recordEvent(world, { kind: "threatened", actor: "player", target: row.id, details: `You stared ${row.name} down in the street`, importance: 2, witnesses: [row.id] });
      addGrievance(store, { who: row.id, against: "player", cause: eventRef(e.id), weight: 0.2, day });
      return end([won ? `You say nothing. ${name} finds somewhere else to look, and then somewhere else to be.` : `${name} laughs in your face, not loudly. “That's all you've got?”`]);
    }
    case "tell":
    case "modest": {
      const tell = how === "tell";
      if (tell) p.renown = Math.min(100, (p.renown ?? 0) + 1);
      like(row.id, tell ? { respect: 4, affection: 2 } : { respect: 7, trust: 4 });
      return end([tell ? `You tell it, and it is a little better than it was. By tonight ${name} will have made it better still.` : `${name} nods slowly. “That's what someone says who did it.”`], 5);
    }
    case "listen": {
      playerLearns(p, `n:${c.ref}`, "told", day, { from: row.name });
      like(row.id, { affection: 2, trust: 1 });
      return end([`${name} tells you all of it, and who said so, and what their cousin thinks.`], 5);
    }
    case "give": {
      if (p.money < BEG) return { ok: false, lines: ["You haven't got it."] };
      p.money -= BEG;
      const purse = purseOfRow(realm, row);
      if (purse) {
        purse.coin += BEG;
        purse.inc += BEG;
      }
      like(row.id, { affection: 8, trust: 5, respect: 3 });
      return end([`${name} closes a hand over the coins, and can't look at you. “God keep you.”`]);
    }
    case "refuse":
      like(row.id, { affection: -2 });
      return end([`“No,” says ${name}. “No, of course.”`]);
    case "story": {
      like(row.id, { affection: 9, respect: 5 });
      for (const id of [row.mother, row.father]) if (id && store.people.get(id)?.death === null) like(id, { affection: 3, trust: 2 });
      return end([`You give them the one about the wolf, and do the voices. ${name} doesn't breathe until the end. “Again!”`], 10);
    }
    case "chat": {
      like(row.id, { affection: 3, trust: 2 });
      const how = placeLines(realm, site, day);
      const said = how[Math.floor(unitFor(realm.seed, "caller-place", row.id, day) * how.length)];
      return end([said ? `You talk about nothing much, and then about how things are here. “${said}”` : `You talk about the weather, and ${name}'s knee, and which inn waters its ale.`], 5);
    }
    case "nod":
      return end([`You nod. ${name} nods. That's that done.`]);
    case "shoo":
      return end([`${name} runs to the corner, turns round, and stares at you from there.`]);
    default: {
      like(row.id, { affection: 7, trust: 5 });
      return end([`${name} talks, and you listen, and it takes the time it takes. “Thank you. Nobody asks, after the first week.”`], 10);
    }
  }
}

/** The caller's part in the crowd: walking over, and standing before the player. */
export function callCast(place: LivePlace, sim: CrowdSim): CrowdCast[] {
  const c = place.calls?.now;
  if (!c || c.on || !sim.person(c.who)) return [];
  return [{ id: c.who, x: c.x, y: c.y, via: [c.x, c.y], from: c.from, to: c.until, doing: c.told ? "waiting for your answer" : "coming over to you" }];
}

/** What they say, over their head. */
export function callLines(place: LivePlace, now: number): LiveLines[] {
  const c = place.calls?.now;
  if (!c?.told || c.on || c.until <= now || now - c.at >= CHAT_MINUTES * 2) return [];
  return [{ a: c.who, b: "player", lines: [c.line.length > 90 ? `${c.line.slice(0, 88)}…` : c.line, "…"], hot: c.kind === "wrong" }];
}
