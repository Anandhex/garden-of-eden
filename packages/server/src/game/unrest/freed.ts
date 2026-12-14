import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import { settleAll } from "../chatter/grievance.js";
import { unitFor } from "../dice.js";
import { recordLifeEvent } from "../people/events.js";
import type { LifeCtx } from "../people/step.js";
import { tally } from "../realm/log.js";
import { unrestState } from "./memory.js";
import { knob } from "../../catalog/tuning.js";

/** The share of a place's serfs a manumission frees (by lot: the same ones whenever the place's day is worked out). */
export const FREED_SHARE = knob("unrest.freed_share", 0.3, [0, 1], "The share of a place's serfs a manumission frees (by lot: the same ones whenever the place's day is worked out).");

/**
 * Freed serfs (N58, a concession): when a crown with serfs gives way to unrest it frees a share of them (unrest/memory.ts sets the day).
 * Each place's own day frees its own: real rows, by lot, who become commoners; what they held against the head for their bondage is let
 * go. Lived or caught up, the same rows are freed. Returns who was freed.
 */
export function freeSerfsSiteDay(ctx: LifeCtx, site: string, day: number): string[] {
  const { realm, store } = ctx;
  const s = realm.settlements[site];
  const k = s?.kingdom;
  const st = realm.society?.unrest as ReturnType<typeof unrestState> | undefined;
  const granted = k ? st?.manumit?.[k] : undefined;
  if (!s || granted === undefined || day < granted) return [];
  const done = st!.freed?.[site];
  if (done && done.day >= granted) return [];
  const freed: string[] = [];
  for (const r of (store.people.loadSite(site, "full") as PersonRow[]).sort((a, b) => a.id.localeCompare(b.id))) {
    // A revolution's council of the free (N77) frees the serfs and the slaves of the place, all of them; a crown's manumission a share of the serfs.
    const all = !!st!.manumitAll?.[k!];
    if (all ? (r.cls !== "serf" && r.cls !== "slave") || r.death !== null : r.cls !== "serf" || r.death !== null || unitFor(realm.seed, "manumit", r.id, granted) >= FREED_SHARE()) continue;
    store.people.update(r.id, { cls: "commoner" });
    if (s.leader && config.chatter) settleAll(store, r.id, s.leader, day);
    recordLifeEvent(realm, store, { kind: "manumission", actor: r.id, site, day, key: `${r.id}:freed:${granted}`, details: `${r.name} was freed from serfdom by the crown's grant`, importance: 3 });
    freed.push(r.id);
  }
  (st!.freed ??= {})[site] = { day, n: freed.length };
  if (freed.length > 0) tally(realm, "serfs_freed", freed.length);
  return freed;
}
