import { unitFor } from "../dice.js";
import { cultureOfKingdom, templates } from "../culture/model.js";
import type { Figure, Kingdom, Realm } from "../realm/types.js";

/**
 * Piety by kingdom (N76 step 1, plans/n76-churches-with-power.md decision 1). A kingdom's **piety**, 0..1, is how devout its people are:
 * born from its seed and its culture's lean (`data/cultures`, `piety`) or its people's (`PEOPLES_PIETY`), spread so a realm of three or more
 * human kingdoms has one devout (≥ 0.65) and one worldly (≤ 0.35), written down in `Kingdom.piety` on its first faith day and moved a
 * season at a time (game/faith/power.ts). A new person's devotion is drawn around it (± 0.25). Pure functions of the realm: no store, no
 * imports of the faith model, so the laws (game/realm/policy.ts) can read a ruler's devotion.
 */

/** Other peoples' lean, where it isn't the human cultures' (by species). */
export const PEOPLES_PIETY: Record<string, number> = { dwarf: 0.72, elf: 0.6, orc: 0.3, goblin: 0.4, halfling: 0.55 };

const clamp01 = (n: number): number => Math.max(0, Math.min(1, n));
const hundredth = (n: number): number => Math.round(n * 100) / 100;

const isHuman = (k: Kingdom): boolean => !k.species || k.species === "human";

/** A kingdom's lean before the realm spreads them: culture (or people) and the seed's own dice. */
function rawPiety(realm: Realm, k: Kingdom): number {
  let lean = 0.5;
  if (!isHuman(k)) lean = PEOPLES_PIETY[k.species!] ?? 0.5;
  else {
    const t = cultureOfKingdom(realm, k.id)?.template;
    lean = templates().find((x) => x.id === t)?.piety ?? 0.5;
  }
  return clamp01(0.5 + (lean - 0.5) * 0.6 + (unitFor(realm.seed, "piety", k.id) - 0.5) * 0.7);
}

const memo = new WeakMap<Realm, { key: string; born: Map<string, number> }>();

/** What a kingdom was born with: its lean, with the most devout of a realm's human kingdoms (three or more) at ≥ 0.65 and the most worldly at ≤ 0.35. */
export function bornPiety(realm: Realm, k: Kingdom): number {
  // The kingdoms the realm was made with: later ones (N64) don't move the spread.
  const humans = Object.values(realm.kingdoms).filter((x) => isHuman(x) && !x.founded).sort((a, b) => a.id.localeCompare(b.id));
  const key = humans.map((x) => x.id).join(",");
  let m = memo.get(realm);
  if (!m || m.key !== key) memo.set(realm, (m = { key, born: new Map() }));
  const have = m.born.get(k.id);
  if (have !== undefined) return have;
  let v = rawPiety(realm, k);
  if (humans.length >= 3 && humans.some((x) => x.id === k.id)) {
    const ranked = humans.map((x) => ({ id: x.id, raw: rawPiety(realm, x) })).sort((a, b) => b.raw - a.raw || a.id.localeCompare(b.id));
    if (ranked[0]!.id === k.id) v = Math.max(v, 0.65 + 0.15 * unitFor(realm.seed, "piety-top", k.id));
    else if (ranked[ranked.length - 1]!.id === k.id) v = Math.min(v, 0.2 + 0.15 * unitFor(realm.seed, "piety-low", k.id));
  }
  v = hundredth(v);
  m.born.set(k.id, v);
  return v;
}

/** A kingdom's piety now: written down, else what it was born with. */
export function pietyOf(realm: Realm, kingdomId: string | null | undefined): number {
  const k = kingdomId ? realm.kingdoms[kingdomId] : undefined;
  if (!k) return 0.5;
  return k.piety ?? bornPiety(realm, k);
}

/** The piety of the kingdom a place belongs to. */
export const pietyAt = (realm: Realm, site: string | null | undefined): number => pietyOf(realm, site ? realm.settlements[site]?.kingdom : null);

/** A devotion drawn around a piety (± 0.25, clamped) from a unit dice. */
export const devotionAround = (piety: number, u: number): number => clamp01(piety + (u * 2 - 1) * 0.25);

/** A figure's devotion: written down, else drawn around their kingdom's piety with hashed dice (the same every time). */
export function figureDevotion(realm: Realm, fig: Pick<Figure, "id" | "home" | "devotion">): number {
  if (fig.devotion !== undefined) return fig.devotion;
  return hundredth(devotionAround(pietyAt(realm, fig.home), unitFor(realm.seed, "fig-devotion", fig.id)));
}
