import type { LifeCtx } from "../people/step.js";
import { learn } from "../gossip/knowledge.js";
import { eventRef, storyRef } from "../gossip/refs.js";
import { storyById } from "./detect.js";

/**
 * Stories told as rumours (N20 step 4). A story found or grown today becomes something people can tell ("did you hear how the miller's
 * feud ended?"): everyone who knows how it ended (the sink event, in their knowledge or its record) and the people in it, each a real
 * person of the people table, learns it as `t:<story>`, as sure of it as the share of its chain they know themselves. From there N33's
 * gossip carries it like any news, less sure at every telling; a talker hears it as a rumour, and passes it to the player when asked.
 * Nobody hears a story from no one: it starts only with people who were there or were told how it ended.
 */
export const STORY_RUMOUR = {
  /** Most people who start a story going on the day it's found or grows. */
  tellers: 12,
  /** How sure someone is of a story they know only the end of; knowing the whole chain makes it 1. */
  endOnly: 0.5,
} as const;

/** Start today's new and grown stories going. Returns how many people learned one. */
export function storyRumoursDay(ctx: LifeCtx, ids: readonly string[], day: number): number {
  const { store } = ctx;
  let n = 0;
  for (const id of ids) {
    const st = storyById(store, id);
    if (!st) continue;
    const sink = store.eventById(st.sink);
    if (!sink) continue;
    // Who knows how it ended: their knowledge, the event's own record of who saw or heard it, and those in the chain.
    const who = new Set<string>();
    for (const r of store.knowledge.holders(eventRef(st.sink))) who.add(r.who);
    for (const x of sink.knownBy ?? sink.witnesses ?? []) who.add(x);
    for (const ref of st.refs) {
      const e = store.eventById(ref);
      if (e) for (const x of [e.actor, e.target]) if (x) who.add(x);
    }
    // Only people with a row, alive: everyone who tells anything is a real, tracked person.
    const tellers = [...who].filter((x) => x !== "player" && store.people.get(x) && !store.people.get(x)!.death).sort().slice(0, STORY_RUMOUR.tellers);
    for (const t of tellers) {
      const known = st.refs.filter((ref) => {
        const e = store.eventById(ref);
        return !!e && (e.actor === t || e.target === t || (e.knownBy ?? e.witnesses ?? []).includes(t) || store.knowledge.has(t, eventRef(ref)));
      }).length;
      const accuracy = STORY_RUMOUR.endOnly + (1 - STORY_RUMOUR.endOnly) * (known / st.refs.length);
      if (learn(ctx, t, storyRef(id), { day, source: "saw", accuracy })) n++;
    }
  }
  return n;
}
