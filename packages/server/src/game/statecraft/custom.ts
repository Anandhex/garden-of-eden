import { policyDef } from "../realm/policy.js";
import type { Realm, Settlement } from "../realm/types.js";
import { cultureAt } from "../culture/model.js";
import type { ScCtx } from "./ctx.js";
import { clamp, count, note, r2, SC } from "./state.js";

/** How readily crown law reaches a place this week: near the capital and in open country more, far off and in the hills less. */
export function lawReach(realm: Realm, s: Settlement): number {
  const k = s.kingdom ? realm.kingdoms[s.kingdom] : undefined;
  const cap = k ? realm.settlements[k.capital] : undefined;
  if (!k || !cap) return 0;
  if (cap.id === s.id) return 1;
  const far = Math.hypot(s.pos.x - cap.pos.x, s.pos.y - cap.pos.y);
  const rough = s.terrain === "hills" || s.terrain === "forest" || s.terrain === "marsh" ? 0.5 : 1;
  const small = s.kind === "hamlet" || s.kind === "village" ? 0.7 : 1;
  return (SC.lawReach() * rough * small) / (1 + far / 100);
}

/** Where crown law stands in a place first looked at: whole at the capital, thinner with the distance and the rough country. */
export function firstCrown(realm: Realm, s: Settlement): number {
  const k = s.kingdom ? realm.kingdoms[s.kingdom] : undefined;
  const cap = k ? realm.settlements[k.capital] : undefined;
  if (!k || !cap) return 0.5;
  if (cap.id === s.id) return 1;
  const far = Math.hypot(s.pos.x - cap.pos.x, s.pos.y - cap.pos.y);
  const rough = s.terrain === "hills" || s.terrain === "forest" || s.terrain === "marsh" ? 0.2 : 0;
  const small = s.kind === "hamlet" || s.kind === "village" ? 0.1 : 0;
  return r2(clamp(0.9 - far / 400 - rough - small, 0.1, 1));
}

/** The newest law of the crown, from before today and within the last week: what the place hears it must now keep. */
function newLaw(realm: Realm, s: Settlement, day: number): { key: string; words: string } | null {
  const k = s.kingdom ? realm.kingdoms[s.kingdom] : undefined;
  if (!k?.policy) return null;
  const fresh = Object.entries(k.policy)
    .filter(([, v]) => v.since < day && v.since >= day - 7)
    .sort((a, b) => b[1].since - a[1].since || (a[0] < b[0] ? -1 : 1))[0];
  if (!fresh) return null;
  const [key, v] = fresh;
  return { key, words: policyDef(key)?.words[v.value] ?? `${key}: ${v.value}` };
}

/**
 * G7 local custom against crown law (N101). Each place keeps its old ways (its culture's customs: common grazing, its own fines); crown
 * law reaches it slowly, faster near the capital and in open country (`crown`, 0..1). A new law of the crown that lands in a stubborn place
 * (crown law under half) is kept only by force: the lord loses support (N69), the elders grumble, and the law reaches a little further for
 * having been forced. Shown: townsfolk who say "that's not how we do it here".
 */
export function customWeek(c: ScCtx): void {
  const { realm, s, day, pl } = c;
  if (!c.k) return;
  // A town that changed hands lately (W8) takes to its new crown's law slower still.
  const mixed = pl.mixed && pl.mixed.until > day ? 0.5 : 1;
  if (pl.crown < 0) pl.crown = firstCrown(realm, s);
  pl.crown = r2(clamp(pl.crown + lawReach(realm, s) * mixed));
  if (c.k.capital === s.id) pl.crown = 1;
  const law = newLaw(realm, s, day);
  if (!law || pl.crown >= 0.5 || pl.defied?.law === law.key) return;
  pl.defied = { law: law.key, day };
  const lord = s.leader ? realm.figures[s.leader] : undefined;
  if (lord?.alive) lord.support = Math.max(-20, (lord.support ?? 0) - SC.defyCost());
  pl.crown = r2(clamp(pl.crown + 0.05));
  const elder = [...c.adults].sort((a, b) => a.born_day - b.born_day || (a.id < b.id ? -1 : 1))[0];
  const custom = cultureAt(realm, s.id)?.customs[0];
  if (elder) c.evt("custom-defied", elder.id, `defied:${s.id}:${law.key}:${day}`, `${elder.name} and the elders of ${s.name} would not have the crown's new law (${law.words}): ${custom ? `here they keep ${custom}` : "that is not how they do it here"}`, 2, { why: "old custom" });
  count(realm, "customs-defied");
  note(realm, day, s.id, `the new law (${law.words}) forced on a stubborn place`);
}

/** Is a place still its own in its ways (crown law under half)? */
export const stubborn = (crown: number | undefined): boolean => (crown ?? 0.5) < 0.5;
