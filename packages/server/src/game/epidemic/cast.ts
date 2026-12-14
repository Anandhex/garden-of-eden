import { unitFor } from "../dice.js";
import { fallIll, ILLNESSES, type IllnessId, type Sufferer } from "../health.js";
import { tally } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { gatesShut, outbreakAt, epidemicsOf, diseaseOf } from "./model.js";
import { catchChance, EPIDEMIC_ILLNESS } from "./player.js";
import { knob } from "../../catalog/tuning.js";

/**
 * The talking cast and the epidemics (N61): the named people the player talks to fall ill in a sick place like anyone, by the share sick
 * there. The sickness is an illness like N8.1's (it saps their strength and work, shows on them, and a cure quest is open for the herb), so
 * it shows in how they talk (npc/persona.ts) and in what they can do. It never kills a talker by itself: the counts and the rows already
 * carry the dead, and a talker's death is the life step's (N25). Once over it they're spared it for a long while.
 */
export interface Talker {
  id: string;
  name: string;
  site: string | null;
  state: Sufferer & { outcome?: string | null };
}

/** Days a talker who had a disease is spared it again (the illness's days, and then four years). */
export const CAST_SPARED = knob("epidemic.cast_spared", 4 * 48, [0, 768], "Days a talker who had a disease is spared it again (the illness's days, and then four years).", { int: true });
/** A talker's day among the sick counts as this many meetings (they are about the town; the player's is two). */
export const CAST_CONTACTS = knob("epidemic.cast_contacts", 2, [0, 8], "A talker's day among the sick counts as this many meetings (they are about the town; the player's is two).", { int: true });

/** One night: the talkers of sick places may fall ill. Returns the lines (who came down with what). */
export function castDay(realm: Realm, talkers: readonly Talker[], day: number): string[] {
  const out: string[] = [];
  const st = epidemicsOf(realm);
  for (const t of talkers) {
    if (!t.site || t.state.outcome === "dead" || t.state.illness) continue;
    const o = outbreakAt(realm, t.site);
    if (!o || o.share <= 0) continue;
    const illness = EPIDEMIC_ILLNESS[o.disease] as IllnessId | undefined;
    if (!illness) continue;
    const had = st.cast?.[t.id];
    if (had && had.disease === o.disease && day - had.day < CAST_SPARED()) continue;
    // Behind shut gates the sick are kept in and the well keep away: a third of the chance.
    const contacts = gatesShut(realm, t.site) ? CAST_CONTACTS() / 3 : CAST_CONTACTS();
    if (unitFor(realm.seed, "cast-catch", t.id, day) >= catchChance(o, contacts)) continue;
    if (!fallIll(t.state, illness, day)) continue;
    (st.cast ??= {})[t.id] = { disease: o.disease, day };
    tally(realm, "cast_ill");
    out.push(`${t.name} has come down with ${ILLNESSES[illness].name}.`);
  }
  // Forget the old ones.
  if (st.cast) for (const [id, h] of Object.entries(st.cast)) if (day - h.day >= CAST_SPARED()) delete st.cast[id];
  return out;
}

/** For the admin: the cast who are ill with an epidemic's disease now, in words. */
export function castRows(realm: Realm, talkers: readonly Talker[]): string[] {
  const out: string[] = [];
  for (const t of talkers) {
    const id = t.state.illness?.id;
    if (!id || !(Object.values(EPIDEMIC_ILLNESS) as string[]).includes(id)) continue;
    const dis = Object.keys(EPIDEMIC_ILLNESS).find((k) => EPIDEMIC_ILLNESS[k] === id)!;
    out.push(`${t.name} (${realm.settlements[t.site ?? ""]?.name ?? t.site ?? "away"}): ${diseaseOf(dis).name}, ${t.state.illness!.daysLeft} days to go.`);
  }
  return out;
}
