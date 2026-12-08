import type { AdminSteerRequest } from "@garden-of-eden/shared";
import { z } from "zod";
import { config } from "../config.js";
import { logDecision } from "../director/validator.js";
import { structured } from "../director/structured.js";
import { dayLog } from "./realm/directorDay.js";
import type { LLMProvider } from "../llm/provider.js";
import { strongestEmotion } from "../npc/emotions.js";
import { knownNameWords, unknownNames } from "../npc/knowledge.js";
import type { NpcAgent } from "../npc/NpcAgent.js";
import { hateOn } from "./chatter/grievance.js";
import { liveNotes } from "../npc/steerNotes.js";
import { describeReputation } from "./reputation.js";
import { steer, type SteerHost } from "./steer.js";

/**
 * The master (the game master, run by the model: Hermes/Haiku, Claude or Ollama). Once a game day, in the background, it looks over the
 * NPCs of the whole world and picks a few to push: it gives one a goal with the player, whispers a thought to another, stirs a feud,
 * starts a rumour, calls someone over. It cannot read thousands of people, so code shortlists them (`masterCast`): a few of the
 * player's place, every other talker in the world (in turn, a different few each day), and townsfolk anywhere who carry a grudge. A
 * townsperson it pushes becomes a talker (their own row, game/steer.ts). Its pushes are the admin's own steering actions (game/steer.ts), so they reach the NPCs the same
 * way (each one's `<situation>` on their next turns), show on /admin, and can be cleared there.
 *
 * The model only proposes. Code decides: who must be one of the people it was shown (by id), the action one of MASTER_ACTIONS, and the
 * words may not name anyone nobody knows. Each accepted push is logged as `master-steer` with the model's reason, and each rejected one
 * with why. Nothing is made up: every push lands on a person with an id. Without a model, or when its call is shed, nobody is pushed.
 *
 * MASTER=off turns it off; MASTER_PUSHES (default 2) is the most pushes a day.
 */
export const MASTER_ACTIONS = ["whisper", "goal", "call", "feel", "rumour", "feud", "bond", "memory"] as const;

const Push = z.object({
  who: z.string().min(1).max(60),
  action: z.enum(MASTER_ACTIONS),
  /** whisper/goal/call/memory/rumour: the words; feel: what the feeling is about; feud/bond: the reason. */
  text: z.string().min(3).max(220),
  /** feud/bond: the other person; rumour: who it is about ("player" for the player). */
  other: z.string().max(60).optional(),
  emotion: z.enum(["pride", "gratitude", "joy", "grief", "embarrassment", "resentment", "worry"]).optional(),
  mood: z.enum(["happy", "neutral", "annoyed", "angry", "afraid", "sad"]).optional(),
  truth: z.enum(["true", "exaggerated", "false"]).optional(),
  why: z.string().max(200).optional(),
});
export const MasterSchema = z.object({ pushes: z.array(Push).max(5) });
export type MasterPush = z.infer<typeof Push>;

export interface MasterHost extends SteerHost {
  /** The talkers around the player now (their place, and companions). */
  around(): string[];
  /** Every talker in the world. */
  talkers(): string[];
  /** The place someone lives in or is at, by settlement id. */
  siteOf(id: string): string | null;
  /** Names of everyone the game knows, for the invented-name check. */
  knownNames(): string[];
}

/** One person the master is shown. */
export interface MasterCandidate {
  id: string;
  name: string;
  /** Where they are, in words. */
  where: string;
  /** In the player's place (only they can be called over). */
  near: boolean;
  /** What moves them, in a line. */
  line: string;
  /** Others named in their line who may be the "other" of a push (whom a grudge is against). */
  others?: Array<{ id: string; name: string }>;
}

export interface MasterResult {
  day: number;
  applied: Array<{ who: string; action: string; message: string; why: string }>;
  rejected: Array<{ push: unknown; reason: string }>;
}

/** Shortlist: up to this many from the player's place, then other talkers, then townsfolk with grudges. */
export const MASTER_SHARES = { near: 4, talkers: 5, grudges: 3 } as const;

/** A stable shuffle key, different each day, so every talker in the world gets their turn. */
const turnKey = (id: string, day: number): number => {
  let h = 2166136261 ^ day;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
};

const pushable = (a: NpcAgent | undefined): a is NpcAgent => !!a && !a.isDead && !a.state.dormant && !a.state.inCombat && a.state.outcome !== "unconscious";

/** The people the master may push today, from the whole world (see the file's comment). */
export function masterCast(host: MasterHost): MasterCandidate[] {
  const world = host.world;
  const day = world.day;
  const realm = world.realm;
  const player = world.player;
  const here = host.siteOf("player");
  const placeName = (site: string | null) => (site ? (realm?.settlements[site]?.name ?? site) : "on the road");
  const masterPushed = (a: NpcAgent) => liveNotes(a.state, day).some((n) => n.by === "master");
  const ofAgent = (a: NpcAgent, near: boolean): MasterCandidate => {
    const s = a.state;
    const feel = strongestEmotion(s);
    const notes = liveNotes(s, day).map((n) => `${n.kind} "${n.text}"`);
    const site = host.siteOf(a.persona.id);
    return {
      id: a.persona.id,
      name: a.persona.name,
      where: near ? "here" : placeName(site),
      near,
      line: `${a.persona.role}. Mood ${s.mood}${feel ? `, ${feel.kind} about ${feel.about}` : ""}. Toward ${player.name}: ${s.metBefore ? `trust ${s.relationship}, affection ${s.affection}, fear ${s.fear}` : "never met"}. Wants: ${a.persona.goals[0] ?? "a quiet life"}.${notes.length ? ` Already pushed: ${notes.join("; ")}.` : ""}`,
    };
  };
  const out: MasterCandidate[] = [];
  const taken = new Set<string>();
  const take = (c: MasterCandidate) => {
    if (taken.has(c.id)) return;
    taken.add(c.id);
    out.push(c);
  };
  // Those already carrying one of the master's pushes wait their turn.
  const order = (ids: string[]) => ids.filter((id) => pushable(host.agents[id]) && !masterPushed(host.agents[id]!)).sort((a, b) => turnKey(a, day) - turnKey(b, day) || (a < b ? -1 : 1));
  const around = new Set(host.around());
  for (const id of order([...around]).slice(0, MASTER_SHARES.near)) take(ofAgent(host.agents[id]!, true));
  // Then the rest of the world's talkers (and those of the player's place past their share), a different few each day.
  for (const id of order(host.talkers().filter((id) => !taken.has(id))).slice(0, MASTER_SHARES.talkers)) take(ofAgent(host.agents[id]!, around.has(id) || (host.siteOf(id) === here && here !== null)));
  // Townsfolk anywhere with a grudge (N37), heaviest first: a feud already in motion is the best thing to push.
  const store = host.store;
  if (store && realm) {
    const grudges: Array<{ who: string; against: string; weight: number }> = [];
    for (const site of Object.keys(realm.settlements).sort()) for (const g of store.social.openAt(site)) grudges.push({ who: g.who, against: g.against, weight: hateOn(store, g.who, g.against, day) });
    grudges.sort((a, b) => b.weight - a.weight || (a.who < b.who ? -1 : 1));
    let n = 0;
    for (const g of grudges) {
      if (n >= MASTER_SHARES.grudges) break;
      const me = store.people.get(g.who);
      const them = store.people.get(g.against);
      if (!me || !them || me.death !== null || them.death !== null || me.job === "child" || taken.has(g.who)) continue;
      if (host.agents[g.who] && (!pushable(host.agents[g.who]) || masterPushed(host.agents[g.who]!))) continue;
      take({ id: g.who, name: me.name, where: me.site === here ? "here" : placeName(me.site), near: me.site === here, others: [{ id: them.id, name: them.name }], line: `${me.job} (${me.cls}). Holds a grudge against ${them.name} (${them.id}, ${them.job}), ${Math.round(g.weight * 100)}% of the way to wanting revenge.` });
      n++;
    }
  }
  return out;
}

/** The prompt: the player, then each person with where they are and what moves them. */
export function masterPrompt(host: MasterHost, cast: MasterCandidate[], pushes: number): { system: string; prompt: string } {
  const world = host.world;
  const player = world.player;
  const rep = describeReputation(player.reputation);
  const recent = (world.events ?? [])
    .filter((e) => e.day >= world.day - 2 && e.importance >= 4)
    .slice(-6)
    .map((e) => `- day ${e.day}: ${e.details}`);
  const people = cast.map((c) => `- ${c.id}: ${c.name}, in ${c.where}. ${c.line}`);
  // N72: what the realm's director did this morning, so a push can give it a human face (and doesn't do the same thing again).
  const log = world.realm?.directorDay;
  const morning = log && log.day === world.day ? log.pushes.filter((p) => p.ok).slice(0, 6).map((p) => `- ${p.kind.replace(/_/g, " ")}${p.place ? ` in ${placeName(world, p.place)}` : ""}: ${p.why}`) : [];
  const system = [
    "You are the unseen game master of a medieval RPG world. Each morning you choose a few people anywhere in the world to push, so things happen: a want, a quarrel, a secret, a rumour, someone seeking the player out.",
    "Keep it grounded in who they are and what has happened. Small, human pushes; one person at most once. Only name people listed or the player.",
    `Actions: whisper (a thought they can't shake), goal (something they want from the player), call (they come over to the player about text; only people "here"), feel (a mood and/or emotion about text), rumour (they heard text about "other": a listed id or "player"; say truth), feud or bond (with "other", a listed id; text is the reason), memory (something they now remember).`,
    'Reply as JSON: {"pushes": [{"who": "<id>", "action": "...", "text": "...", "other": "<id or player>", "emotion": "...", "mood": "...", "truth": "true|exaggerated|false", "why": "..."}]}',
  ].join("\n");
  const prompt = [
    `Day ${world.day}. The player, ${player.name}, is in ${placeName(world, host.siteOf("player"))}${rep ? `, said to be ${rep}` : ""}.`,
    recent.length ? `Lately:\n${recent.join("\n")}` : null,
    morning.length ? `This morning across the realm (already done; push people it touches, don't repeat it):\n${morning.join("\n")}` : null,
    `People:\n${people.join("\n")}`,
    `Choose up to ${pushes} pushes.`,
  ]
    .filter(Boolean)
    .join("\n\n");
  return { system, prompt };
}

const placeName = (world: MasterHost["world"], site: string | null) => (site ? (world.realm?.settlements[site]?.name ?? site) : "the village");

/** Code's check of one push, and the steering request it becomes. A string is why it was refused. */
export function masterRequest(push: MasterPush, cast: MasterCandidate[], known: Set<string>): AdminSteerRequest | string {
  const ids = new Map<string, string>();
  for (const c of cast) {
    ids.set(c.id.toLowerCase(), c.id);
    ids.set(c.name.toLowerCase(), c.id);
  }
  const others = new Map(ids);
  for (const c of cast) for (const o of c.others ?? []) {
    others.set(o.id.toLowerCase(), o.id);
    others.set(o.name.toLowerCase(), o.id);
  }
  const who = ids.get(push.who.trim().toLowerCase());
  if (!who) return `"${push.who}" is not one of the people shown`;
  if (push.action === "call" && !cast.find((c) => c.id === who)!.near) return "only someone in the player's place can come over";
  const bad = unknownNames(push.text, known);
  if (bad.length > 0) return `names nobody knows: ${bad.join(", ")}`;
  const other = push.other ? (push.other.trim().toLowerCase() === "player" ? "player" : others.get(push.other.trim().toLowerCase())) : undefined;
  const req: AdminSteerRequest = { action: push.action, who, text: push.text, by: "master", ...(push.why ? { why: push.why } : {}) };
  switch (push.action) {
    case "feud":
    case "bond":
      if (!other || other === "player" || other === who) return `${push.action} needs another person about`;
      return { ...req, with: other };
    case "rumour":
      if (!other || other === who) return "a rumour needs who it is about";
      return { ...req, about: other, truth: push.truth ?? "false" };
    case "feel":
      if (!push.mood && !push.emotion) return "a feeling needs a mood or an emotion";
      return { ...req, ...(push.mood ? { mood: push.mood } : {}), ...(push.emotion ? { emotion: push.emotion } : {}) };
    default:
      return req;
  }
}

/** One morning of the master: ask, check, push. */
export async function masterDay(llm: LLMProvider, host: MasterHost, pushes = config.master.pushes): Promise<MasterResult> {
  const world = host.world;
  const result: MasterResult = { day: world.day, applied: [], rejected: [] };
  const cast = masterCast(host);
  if (cast.length === 0 || pushes <= 0) return result;
  const { system, prompt } = masterPrompt(host, cast, pushes);
  const out = await structured(llm, MasterSchema, { kind: "master", system, prompt, maxTokens: 600, temperature: 0.8 });
  if (!out) return result;
  const known = knownNameWords(
    cast.flatMap((c) => [{ name: c.name }, ...(c.others ?? [])]),
    [world.player.name, ...host.knownNames()],
  );
  const pushed = new Set<string>();
  for (const push of out.pushes) {
    if (result.applied.length >= pushes) break;
    let reason: string | null = null;
    const req = masterRequest(push, cast, known);
    if (typeof req === "string") reason = req;
    else if (pushed.has(req.who)) reason = "already pushed today";
    if (reason || typeof req === "string") {
      result.rejected.push({ push, reason: reason! });
      logDecision(world, { day: world.day, kind: "master-steer", ok: false, reason: reason!, proposal: JSON.stringify(push) }, (e) => host.store?.logDirector(e));
      continue;
    }
    const r = steer(host, req);
    if (!r.ok) {
      result.rejected.push({ push, reason: r.message });
      logDecision(world, { day: world.day, kind: "master-steer", ok: false, reason: r.message, proposal: JSON.stringify(push) }, (e) => host.store?.logDirector(e));
      continue;
    }
    pushed.add(req.who);
    result.applied.push({ who: req.who, action: req.action, message: r.message, why: push.why ?? "" });
    if (world.realm) dayLog(world.realm, world.day).nudges.push({ who: req.who, kind: req.action, why: push.why ?? "" });
  }
  return result;
}
