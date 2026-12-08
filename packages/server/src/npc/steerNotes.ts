import type { AdminSteerNote } from "@garden-of-eden/shared";
import type { NpcState } from "./types.js";

/**
 * The admin's standing notes on an NPC, as the NPC is told them (game/steer.ts makes them). Kept apart from game/steer.ts, with no
 * imports of the game, so the prompt (npc/persona.ts) and the openings (npc/initiative.ts) can read them.
 */

/** Their notes that still hold today. */
export function liveNotes(state: Pick<NpcState, "steer">, day: number): AdminSteerNote[] {
  return (state.steer ?? []).filter((n) => n.until >= day);
}

/**
 * The situation lines for an NPC's standing notes (npc/persona.ts): what the admin put in their head, as their own thoughts. Never says
 * where it came from.
 */
export function describeSteer(state: Pick<NpcState, "steer">, day: number, playerName: string): string[] {
  const out: string[] = [];
  for (const n of liveNotes(state, day)) {
    if (n.kind === "whisper") out.push(`A thought you can't shake, and let colour what you say (never say where it came from): ${n.text}`);
    else if (n.kind === "goal") out.push(`What you're after with ${playerName} right now: ${n.text}. Work toward it in your own way${n.raised ? "" : "; bring it up soon"}.`);
    else if (n.raised) out.push(`You came over to talk to ${playerName} about this: ${n.text}`);
  }
  return out;
}

/** A goal or call not yet raised: what they speak first about (npc/initiative.ts). A call goes before a goal. */
export function steerOpening(state: Pick<NpcState, "steer">, day: number): AdminSteerNote | null {
  const open = liveNotes(state, day).filter((n) => (n.kind === "call" || n.kind === "goal") && !n.raised);
  return open.find((n) => n.kind === "call") ?? open[0] ?? null;
}

/** The opening line's event for a note (npc/initiative.ts). */
export function steerOpeningEvent(note: AdminSteerNote, playerName: string): string {
  return note.kind === "call"
    ? `You've come over to ${playerName} on purpose, to talk about this: ${note.text}. Open with it, in your own way.`
    : `There's something you want from ${playerName}: ${note.text}. Bring it up, in your own way.`;
}

/** Mark the note raised once they have opened with it. */
export function markRaised(state: NpcState, id: string): void {
  const n = state.steer?.find((x) => x.id === id);
  if (n) n.raised = true;
}

/** Have they been called over to the player and not yet spoken? (web/server.ts stands them by the player.) */
export function isCalled(state: Pick<NpcState, "steer">, day: number): boolean {
  return liveNotes(state, day).some((n) => n.kind === "call" && !n.raised);
}

