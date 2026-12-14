import { capList } from "../liveness/common.js";
import { peekDisasters } from "../disaster/model.js";
import { outbreakAt } from "../epidemic/model.js";
import { decidePolicy, policyAt, policyDef } from "../realm/policy.js";
import { sink } from "../realm/ledger.js";
import type { Realm } from "../realm/types.js";
import { byIdOrder, type ScCtx } from "./ctx.js";
import { clamp, count, note, peekStatecraft, SC, statecraftPart } from "./state.js";

/** What the place has just lived through that a law might answer: a famine, a fire, a plague (each read as it stood before today). */
function trouble(c: ScCtx): { key: string; value: string; why: string } | null {
  const { realm, s, day } = c;
  if (s.hungrySince !== undefined && s.hungrySince < day && day - s.hungrySince >= 7) return { key: "granary_law", value: "kept", why: `the famine in ${s.name}` };
  const fire = (peekDisasters(realm)?.list ?? []).find((d) => d.kind === "fire" && d.site === s.id && d.day < day && day - d.day <= 7 && (d.houses ?? d.burned?.length ?? 0) >= 2);
  if (fire) return { key: "stone_roofs", value: "stone", why: `the fire in ${s.name}` };
  const o = outbreakAt(realm, s.id);
  if (o && o.since < day && o.dead >= 3) return { key: "quarantine_law", value: "gates", why: `the plague in ${s.name}` };
  return null;
}

/**
 * G14 laws from events (N101). A famine moves the crown (or its council: N74 `decidePolicy`, the event its why) to a granary law, a fire
 * to stone roofs, a plague to a quarantine law. The new law is cried in the square of every town of the crown for a fortnight (R9). The
 * laws then do something: a granary kept by law feeds a hungry town a little (its upkeep from the coffers), and under a quarantine law a
 * town with plague shuts its gates at once (N61).
 */
export function edictsWeek(c: ScCtx): void {
  const { realm, s, day } = c;
  const k = c.k;
  if (!k) return;
  const st = statecraftPart(realm);
  const t = trouble(c);
  if (t && policyAt(realm, s.id, t.key, day) !== t.value) {
    const ch = decidePolicy(realm, k.id, t.key, day, `edict:${s.id}:${day}`, { [t.value]: SC.edict() }, `after ${t.why}`);
    if (ch) {
      const words = policyDef(t.key)?.words[t.value] ?? t.value;
      st.edicts.push({ k: k.id, key: t.key, words, day, site: s.id });
      capList(st.edicts, 60);
      const crier = c.adults.filter((r) => r.job === "guard" || r.job === "clerk").sort(byIdOrder)[0] ?? c.adults[0];
      if (crier) c.evt("edict-cried", crier.id, `edict:${k.id}:${t.key}:${day}`, `${crier.name} cried the crown's new law in the square of ${s.name}: ${words}`, 2, { why: t.why });
      count(realm, "edicts");
      note(realm, day, s.id, `a new law after ${t.why}: ${words}`);
    }
  }
  // The laws at work.
  if (policyAt(realm, s.id, "granary_law", day) === "kept" && s.hungrySince !== undefined && s.food < 30) {
    const paid = sink(realm, `s:${s.id}`, 2, "the granary's upkeep", undefined, day);
    if (paid > 0) s.food = clamp(s.food + 2, 0, 100);
  }
  if (policyAt(realm, s.id, "quarantine_law", day) === "gates") {
    const o = outbreakAt(realm, s.id);
    if (o && o.quarantine === undefined && o.since < day) o.quarantine = day;
  }
}

/** The newest law of a place's crown cried within the last fortnight (the view: the crier in the square). */
export function criedAt(realm: Realm, site: string, day: number): { words: string; day: number } | undefined {
  const k = realm.settlements[site]?.kingdom;
  const e = (peekStatecraft(realm)?.edicts ?? []).filter((x) => x.k === k && day - x.day < 14).at(-1);
  return e ? { words: e.words, day: e.day } : undefined;
}
