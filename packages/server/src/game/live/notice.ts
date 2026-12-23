import type { CrowdCast, CrowdSim, LiveLines } from "@garden-of-eden/shared";
import { isBloodied } from "../../npc/appearance.js";
import { adjustRel } from "../chatter/rel.js";
import { unitFor } from "../dice.js";
import { isBroken } from "../gear.js";
import type { LifeCtx } from "../people/step.js";
import type { SavedWorld } from "../save.js";
import type { LivePlace } from "./model.js";
import type { LiveEyes } from "./tick.js";

/**
 * What people make of the look of the player as they go by (N123): blood on them, wounds that have not been seen to, a weapon in the hand.
 * One of those near by stops, turns, and says something or says nothing; children run from blood; a guard has a word about a drawn blade.
 * It is their opinion too: a stranger with blood on them is feared a little by whoever saw it, and pitied when the blood is their own.
 */
export type NoticeKind = "bloody" | "wounded" | "armed";

export interface LiveNotice {
  who: string;
  kind: NoticeKind;
  line: string | null;
  from: number;
  until: number;
  x: number;
  y: number;
  facing: "n" | "e" | "s" | "w";
  hold?: string;
}

const SIGHT = 5;
/** Minutes someone stands and looks, and minutes before the next one does. */
const LOOKS = 4;
const NEXT = 9;
const PER_DAY = 14;

/** The most striking thing about the player now, if there is one. */
export function lookOf(world: Pick<SavedWorld, "player" | "day" | "hour" | "minute">): NoticeKind | null {
  const p = world.player;
  const weapon = p.equipment?.weapon;
  if (p.bloodiedAt !== undefined && isBloodied(p, world)) return "bloody";
  if (p.hp < p.maxHp * 0.5) return "wounded";
  return weapon && !isBroken(weapon) ? "armed" : null;
}

type Who = "guard" | "child" | "bold" | "shy";
const LINES: Record<NoticeKind, Record<Who, readonly string[]>> = {
  bloody: {
    guard: ["Whose blood is that? Speak up.", "You. Stand where I can see you. What happened?"],
    child: ["Mam! There's blood on them!"],
    bold: ["God's mercy, is that blood?", "What have you done?", "Wash that off before the watch sees you."],
    shy: [],
  },
  wounded: {
    guard: ["You're hurt. Who did it, and where are they?"],
    child: ["Does it hurt?", "You're bleeding."],
    bold: ["You're bleeding. Sit down before you fall down.", "That wants seeing to. Find the healer.", "Somebody get them some water!"],
    shy: ["Oh, you poor thing."],
  },
  armed: {
    guard: ["Keep that out of your hand while you're here.", "I'll be watching where you go with that."],
    child: ["Is it real? Is it sharp?"],
    bold: ["Expecting trouble, are you?", "We're quiet folk here. You'll not need that."],
    shy: [],
  },
};

const facing = (dx: number, dy: number): LiveNotice["facing"] => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "e" : "w") : dy > 0 ? "s" : "n");

/** A tile a few steps off, straight away from the player if the way is clear. */
function awayFrom(sim: CrowdSim, me: { x: number; y: number }, at: { x: number; y: number }): { x: number; y: number } {
  const len = Math.max(1, Math.hypot(at.x - me.x, at.y - me.y));
  for (let far = 9; far >= 3; far -= 2) {
    const t = { x: Math.round(at.x + ((at.x - me.x) / len) * far), y: Math.round(at.y + ((at.y - me.y) / len) * far) };
    if (sim.stands(t.x, t.y)) return t;
  }
  return { x: at.x, y: at.y };
}

/** Does anyone passing notice the player this minute? Lines for the player. */
export function noticeTick(ctx: LifeCtx, eyes: LiveEyes, place: LivePlace, minute: number): string[] {
  const { world, sim, at: me } = eyes;
  const seen = place.notices;
  if (!world || !sim || !me || eyes.beside || (seen && (seen.next > minute || seen.n >= PER_DAY))) return [];
  const kind = lookOf(world);
  if (!kind) return [];
  const day = world.day;
  const done = seen?.done ?? [];
  const busy = new Set([...place.scenes.flatMap((s) => [s.who, s.target ?? ""]), place.calls?.now?.who ?? ""]);
  const near = sim.roster.people
    .filter((p) => !busy.has(p.id) && p.age >= 4 && !done.includes(`${kind}:${p.id}`))
    // A weapon is an everyday thing on a traveller: guards look twice, and one in four of the rest.
    .filter((p) => kind !== "armed" || p.job === "guard" || unitFor(ctx.realm.seed, "notice", p.id, day) < 0.25)
    .map((p) => ({ p, at: sim.at(p, day, minute, eyes.today) }))
    .filter((x) => x.at.visible && !x.at.cast?.lying && Math.hypot(x.at.x - me.x, x.at.y - me.y) <= SIGHT)
    .sort((a, b) => Math.hypot(a.at.x - me.x, a.at.y - me.y) - Math.hypot(b.at.x - me.x, b.at.y - me.y) || (a.p.id < b.p.id ? -1 : 1))[0];
  if (!near) return [];
  const { p } = near;
  const who: Who = p.job === "guard" ? "guard" : p.age < 12 ? "child" : unitFor(ctx.realm.seed, "bold", p.id) < 0.6 ? "bold" : "shy";
  const says = LINES[kind][who];
  const line = says.length > 0 ? says[Math.floor(unitFor(ctx.realm.seed, "notice-words", p.id, day, kind) * says.length)]! : null;
  const flees = kind === "bloody" && (who === "child" || who === "shy");
  const spot = flees ? awayFrom(sim, me, near.at) : { x: near.at.x, y: near.at.y };
  place.notices = {
    n: (seen?.n ?? 0) + 1,
    next: minute + NEXT,
    done: [...done, `${kind}:${p.id}`].slice(-40),
    now: { who: p.id, kind, line, from: minute, until: minute + LOOKS + (flees ? 3 : 0), ...spot, facing: facing(me.x - spot.x, me.y - spot.y), ...(near.at.cast?.hold ? { hold: near.at.cast.hold } : {}) },
  };
  if (kind === "bloody") adjustRel(ctx.store, p.id, "player", { fear: who === "guard" ? 1 : 4, trust: -2 }, day);
  else if (kind === "wounded") adjustRel(ctx.store, p.id, "player", { affection: 1 }, day);
  else if (who === "shy") adjustRel(ctx.store, p.id, "player", { fear: 1 }, day);
  if (flees) return [`${p.name} sees the blood on you and hurries away.`];
  return kind === "armed" && who !== "guard" ? [] : [line ? `${p.name} stops and looks at you. “${line}”` : `${p.name} stops and looks at you, and looks away.`];
}

/** Their part in the crowd while they look. */
export function noticeCast(place: LivePlace, sim: CrowdSim): CrowdCast[] {
  const n = place.notices?.now;
  if (!n || !sim.person(n.who)) return [];
  return [{ id: n.who, x: n.x, y: n.y, via: [n.x, n.y], from: n.from, to: n.until, facing: n.facing, doing: n.kind === "bloody" ? "staring at the blood on you" : n.kind === "wounded" ? "looking at your wounds" : "eyeing your weapon", ...(n.hold ? { hold: n.hold } : {}) }];
}

export function noticeLines(place: LivePlace, now: number): LiveLines[] {
  const n = place.notices?.now;
  return n?.line && n.until > now ? [{ a: n.who, b: "player", lines: [n.line, "…"], hot: n.kind === "bloody" }] : [];
}
