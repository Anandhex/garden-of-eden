import type { AdminSteerNote, AdminSteerRequest, AdminSteerResponse } from "@garden-of-eden/shared";
import { ADMIN_STEER_AXES, ADMIN_STEER_MOODS } from "@garden-of-eden/shared";
import { logDecision } from "../director/validator.js";
import { addEmotion, isEmotionKind } from "../npc/emotions.js";
import { remember } from "../npc/memory.js";
import { adjust } from "../npc/relationship.js";
import { adjustRelation } from "../npc/social.js";
import { traitsOf } from "../npc/traits.js";
import type { NpcState } from "../npc/types.js";
import type { NpcAgent } from "../npc/NpcAgent.js";
import { addGrievance } from "./chatter/grievance.js";
import { adjustRel } from "./chatter/rel.js";
import type { WorldStore } from "./db.js";
import { hearRumour } from "./rumours.js";
import { liveNotes } from "../npc/steerNotes.js";
import type { SavedWorld } from "./save.js";
import { knob } from "../catalog/tuning.js";

/**
 * The admin's hand on the NPCs (`POST /api/admin/steer`). The admin view watches; this is the one place it pushes people, other than
 * the clock. Every action works through what the game already tells an NPC each turn (their `<situation>`), so the model plays it in
 * the NPC's own voice and code still decides what is true:
 *
 * - whisper: a private thought they carry into every talk for a few days;
 * - goal: something they want from the player, raised the next time they meet (npc/initiative.ts `steer`);
 * - call: they come over to the player (web/server.ts stands them beside the player) and speak first about it;
 * - feel: a mood now and a lasting emotion with its reason (npc/emotions.ts);
 * - regard: how they see the player, on one of the four axes (npc/relationship.ts);
 * - memory: something they remember (npc/memory.ts);
 * - rumour: something they heard, true or not, which gossip then carries (game/rumours.ts);
 * - feud, bond: two NPCs turn against each other, or warm to each other. Townsfolk rows also get the feeling in the social table, and a
 *   feud is a real grievance that the drama manager and revenge (N37) follow.
 *
 * Only NPCs with an id are steered. A townsperson who has never talked becomes a talker first (`meetPerson`, their own row), never a
 * made-up figure. Each action is logged in the director's log as `admin-steer`, and the server journals it (N23) so a replay does it too.
 */

export { describeSteer, isCalled, liveNotes, markRaised, steerOpening, steerOpeningEvent } from "../npc/steerNotes.js";

/** Most characters of admin text that reach a prompt. */
export const STEER_TEXT_MAX = knob("steer.steer_text_max", 300, [0, 1200], "Most characters of admin text that reach a prompt.", { int: true });
export const STEER_DAYS = { whisper: 3, goal: 7, call: 1 } as const;
export const STEER_MAX_DAYS = knob("steer.steer_max_days", 30, [0, 120], "STEER_MAX_DAYS in game/steer.ts", { int: true });
/** Most standing notes on one NPC. */
export const STEER_MAX_NOTES = knob("steer.steer_max_notes", 8, [0, 32], "Most standing notes on one NPC.", { int: true });
/** How much a feud or a bond moves each side's feelings for the other. */
export const FEUD_SHIFT = { affection: 30, trust: 20 } as const;
/** How heavy a grievance an admin feud gives (0..1, N37). */
export const FEUD_WEIGHT = knob("steer.feud_weight", 0.4, [0, 1], "How heavy a grievance an admin feud gives (0..1, N37).");

export interface SteerHost {
  world: SavedWorld;
  agents: Record<string, NpcAgent>;
  store?: WorldStore | null;
  /** Make a living person of the table a talker (Town.meetPerson). */
  meetPerson(id: string): string | null;
}

/** Admin words for a prompt: one line, no tags, not too long. */
export function cleanSteerText(text: unknown): string {
  return String(text ?? "")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, STEER_TEXT_MAX());
}

const stripRef = (ref: string) => ref.trim().replace(/^(cast|town|townsperson):/, "");

/** The talker an admin ref names, making a townsperson a talker if they have never talked. Null for nobody (or the dead). */
export function steerTarget(host: SteerHost, ref: string): NpcAgent | null {
  const id = stripRef(ref);
  if (!id || id === "player") return null;
  let agent = host.agents[id];
  if (!agent) {
    const got = host.store?.people.get(id) ? host.meetPerson(id) : null;
    agent = got ? host.agents[got] : undefined;
  }
  return agent && !agent.isDead ? agent : null;
}

/** Drop notes whose last day has passed. */
function prune(state: NpcState, day: number): void {
  if (!state.steer) return;
  state.steer = state.steer.filter((n) => n.until >= day);
  if (state.steer.length === 0) delete state.steer;
}

const num = (v: unknown, lo: number, hi: number, fallback: number): number => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback;
};

/** Do one admin action. Changes the world only when it answers ok. */
export function steer(host: SteerHost, req: AdminSteerRequest): AdminSteerResponse {
  const world = host.world;
  const day = world.day;
  const fail = (message: string): AdminSteerResponse => ({ ok: false, message });
  const agent = steerTarget(host, String(req.who ?? ""));
  if (!agent) return fail("Nobody to steer: pick a living NPC (a talker or a townsperson).");
  const { persona, state } = agent;
  const name = persona.name;
  const text = cleanSteerText(req.text);
  const people = [`cast:${persona.id}`];
  const by = req.by === "master" ? "master" : "admin";
  const why = cleanSteerText(req.why);
  prune(state, day);
  // Ids from the clock, so a replay makes the same ones.
  const nextId = (): string => {
    const base = `st${day}-${String(world.hour).padStart(2, "0")}${String(world.minute ?? 0).padStart(2, "0")}`;
    let i = 0;
    while ((state.steer ?? []).some((n) => n.id === `${base}-${i}`)) i++;
    return `${base}-${i}`;
  };
  let message: string;

  switch (req.action) {
    case "whisper":
    case "goal":
    case "call": {
      if (!text) return fail("Say what it is.");
      if (liveNotes(state, day).length >= STEER_MAX_NOTES()) return fail(`${name} already carries ${STEER_MAX_NOTES()} notes: clear one first.`);
      const days = Math.round(num(req.days, 1, STEER_MAX_DAYS(), STEER_DAYS[req.action]));
      const note: AdminSteerNote = { id: nextId(), kind: req.action, text, day, until: day + days - 1, by, ...(why ? { why } : {}) };
      (state.steer ??= []).push(note);
      message =
        req.action === "whisper"
          ? `${name} will carry that thought for ${days} day${days > 1 ? "s" : ""}.`
          : req.action === "goal"
            ? `${name} wants that from the player for ${days} day${days > 1 ? "s" : ""}, and will bring it up when they meet.`
            : `${name} will come over to the player when they are both about, and speak first.`;
      break;
    }
    case "feel": {
      const mood = ADMIN_STEER_MOODS.includes(req.mood as never) ? req.mood! : null;
      const emotion = req.emotion && isEmotionKind(req.emotion) ? req.emotion : null;
      if (!mood && !emotion) return fail("Pick a mood or an emotion.");
      if (emotion && !text) return fail("Say what the feeling is about.");
      if (mood) {
        state.mood = mood;
        state.moodHours = 0;
      }
      if (emotion) addEmotion(state, emotion, num(req.strength, 0.1, 1, 0.6), text, day);
      message = `${name} is ${[mood, emotion ? `full of ${emotion} about ${text}` : null].filter(Boolean).join(", and ")}.`;
      break;
    }
    case "regard": {
      const axis = ADMIN_STEER_AXES.includes(req.axis as never) ? req.axis! : null;
      const delta = Math.round(num(req.delta, -50, 50, 0));
      if (!axis || delta === 0) return fail("Pick a feeling (trust, fear, respect, affection) and a change.");
      adjust(state, axis, delta);
      const now = axis === "trust" ? state.relationship : state[axis];
      message = `${name}'s ${axis} for the player is now ${now} (${delta > 0 ? "+" : ""}${delta}).`;
      break;
    }
    case "memory": {
      if (!text) return fail("Say what they remember.");
      const valence = req.valence === -1 || req.valence === 1 ? req.valence : 0;
      remember(state, { id: `admin-${day}-${state.memories.length}`, day, text, importance: Math.round(num(req.importance, 1, 10, 6)), valence }, traitsOf(persona, state));
      message = `${name} now remembers: ${text}.`;
      break;
    }
    case "rumour": {
      if (!text) return fail("Say what the rumour is, naming who it's about.");
      const about = req.about ? stripRef(req.about) : "";
      if (!about) return fail("Say who the rumour is about.");
      if (about === persona.id) return fail("A rumour about themselves goes to someone else.");
      const truth = req.truth === "true" || req.truth === "exaggerated" ? req.truth : "false";
      const fact = `admin${day}x${Object.keys(state.rumours).length}`;
      hearRumour(state, { about, fact, text, truth, accuracy: 1, day });
      if (about !== "player") people.push(`cast:${about}`);
      message = `${name} has heard that ${text}${truth === "true" ? "" : ` (${truth})`}. They pass it on like any gossip.`;
      break;
    }
    case "feud":
    case "bond": {
      const other = steerTarget(host, String(req.with ?? ""));
      if (!other || other === agent) return fail("Pick the other NPC.");
      const reason = text || (req.action === "feud" ? "an old slight" : "a kindness");
      const sign = req.action === "feud" ? -1 : 1;
      const pairs: Array<[NpcAgent, NpcAgent]> = [
        [agent, other],
        [other, agent],
      ];
      for (const [a, b] of pairs) {
        adjustRelation(a.state, b.persona.id, "affection", sign * FEUD_SHIFT.affection);
        adjustRelation(a.state, b.persona.id, "trust", sign * FEUD_SHIFT.trust);
        if (sign < 0) addEmotion(a.state, "resentment", 0.5, `${b.persona.name}: ${reason}`, day);
        else addEmotion(a.state, "gratitude", 0.4, `${b.persona.name}: ${reason}`, day);
        remember(a.state, { id: `admin-${req.action}-${b.persona.id}-${day}`, day, text: `${sign < 0 ? "you fell out with" : "you grew close to"} ${b.persona.name} over ${reason}`, importance: 6, valence: 0 }, traitsOf(a.persona, a.state));
      }
      // Townsfolk rows: the feeling in the social table too, and a feud is a grievance (N37) the drama manager can follow.
      const store = host.store;
      if (store?.people.get(persona.id) && store.people.get(other.persona.id)) {
        for (const [a, b] of pairs) adjustRel(store, a.persona.id, b.persona.id, { affection: sign * FEUD_SHIFT.affection, trust: sign * FEUD_SHIFT.trust }, day);
        if (sign < 0) addGrievance(store, { who: persona.id, against: other.persona.id, cause: `admin:${req.action}:${day}`, weight: FEUD_WEIGHT(), day });
      }
      people.push(`cast:${other.persona.id}`);
      message = req.action === "feud" ? `${name} and ${other.persona.name} have fallen out over ${reason}.` : `${name} and ${other.persona.name} have grown close over ${reason}.`;
      break;
    }
    case "clear": {
      const before = (state.steer ?? []).length;
      if (req.id) state.steer = (state.steer ?? []).filter((n) => n.id !== req.id);
      else delete state.steer;
      if (state.steer?.length === 0) delete state.steer;
      const gone = before - (state.steer ?? []).length;
      if (gone === 0) return fail("Nothing to clear.");
      message = `Cleared ${gone} note${gone > 1 ? "s" : ""} from ${name}.`;
      break;
    }
    default:
      // `master` is the server's (it queues the master's morning), never a push on one NPC.
      return fail("Unknown steering action.");
  }

  // `event` holds the card refs of who it touched (admin/events.ts and the Steer tab read them).
  logDecision(world, { day, kind: by === "master" ? "master-steer" : "admin-steer", ok: true, reason: why || (by === "master" ? "the master's push" : "admin steering"), proposal: `${req.action}: ${message}`, event: people.join(",") }, (e) => host.store?.logDirector(e));
  return { ok: true, message, who: persona.id, notes: liveNotes(state, day) };
}
