import { catalog, type Def, type DefOrigin } from "../../catalog/catalog.js";
import { EmotionDefSchema, TraitDefSchema, type EmotionDef, type TraitDef } from "../../catalog/kinds.js";
import { knob } from "../../catalog/tuning.js";
import { actionById } from "../choice/registry.js";
import { seasonOf, yearNo } from "../weather.js";

/**
 * The gate every new or changed kind passes (N95 step 4), whoever proposes it: the director's rules (game/invent/day.ts) or /admin's
 * Catalog tab (game/invent/admin.ts). In order:
 * 1. **A cause**: what it came from, in words, kept with it.
 * 2. **Shape**: the type's schema in code (catalog/kinds.ts). A made trait is never core.
 * 3. **Effects only from the library**: a kind's `parts` name only actions the choice menu knows, and a made kind moves none of them by more
 *    than `invent.part_max`.
 * 4. **No clones**: a new kind's id is new, and its name is not (nearly) one the world already has.
 * 5. **Budgets** (the director's, not /admin's): so many new kinds a season in the realm and for each kingdom, so many made kinds alive.
 */

/** The kinds the director can make so far, and their catalog type. Creatures and beings come in step 5. */
export const INVENT_TYPES = { emotion: "emotions", trait: "traits" } as const;
export type InventKind = keyof typeof INVENT_TYPES;
export const isInventKind = (k: string): k is InventKind => k in INVENT_TYPES;

export const PER_SEASON = knob("invent.per_season", 2, [0, 20], "New kinds (feelings, traits) the director may make in the whole realm in a season.", { int: true });
export const PER_KINGDOM_SEASON = knob("invent.per_kingdom_season", 1, [0, 10], "New kinds the director may make for one kingdom's places (or the free places) in a season.", { int: true });
export const MAX_MADE = knob("invent.max_made", 40, [0, 400], "Most kinds the director has made that are alive (not retired) at once.", { int: true });
export const PART_MAX = knob("invent.part_max", 0.4, [0, 1], "The most a made kind may add to or take from one choice, at full strength.");
/** Names this alike (share of words) are the same kind. */
export const NAME_CLONE = knob("invent.name_clone", 0.75, [0, 1], "Names this alike (share of words) are the same kind.");
/** Names this alike with the same effects are the same kind too. */
export const SHAPE_CLONE = knob("invent.shape_clone", 0.5, [0, 1], "Names this alike with the same effects are the same kind too.");

export interface Proposal {
  kind: InventKind;
  /** The kind's entry (its `id` is the def's id). */
  data: unknown;
  origin: DefOrigin;
  /** What it came from: "disease:plague", "creature:wolf", "person:<id>". */
  parent?: string | null;
  cause: string;
}

export type Verdict = { ok: true; id: string; data: EmotionDef | TraitDef } | { ok: false; why: string };

const MADE: ReadonlySet<DefOrigin> = new Set(["director", "derived"]);

const words = (name: string): Set<string> => new Set(name.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 3 && !STOP.has(w)));
const STOP = new Set(["the", "and", "for", "with", "from", "into", "that"]);

/** Share of words two names have in common (Jaccard). */
export function nameLikeness(a: string, b: string): number {
  const wa = words(a);
  const wb = words(b);
  if (wa.size === 0 || wb.size === 0) return a.trim().toLowerCase() === b.trim().toLowerCase() ? 1 : 0;
  let both = 0;
  for (const w of wa) if (wb.has(w)) both++;
  return both / (wa.size + wb.size - both);
}

const sameParts = (a: Record<string, number>, b: Record<string, number>): boolean => {
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && Math.abs(a[k]! - b[k]!) < 0.05);
};

/** The same season of the same year. */
const sameSeason = (a: number, b: number): boolean => yearNo(a) === yearNo(b) && seasonOf(a) === seasonOf(b);

/** Kinds the director made that are alive, and those made this season (all, and for `kingdom`). */
export function madeCounts(day: number, kingdom: string | null): { alive: number; season: number; kingdom: number } {
  let alive = 0;
  let season = 0;
  let mine = 0;
  // A new creature counts once (its creature entry; its people goes with it).
  for (const type of [...Object.values(INVENT_TYPES), "creatures"]) {
    for (const d of catalog.all(type)) {
      if (!MADE.has(d.origin)) continue;
      if (d.status === "active") alive++;
      if (!sameSeason(d.born, day)) continue;
      season++;
      if (fromOf(d)?.kingdom === kingdom) mine++;
    }
  }
  return { alive, season, kingdom: mine };
}

const fromOf = (d: Def): { kingdom: string | null } | undefined => {
  try {
    return (JSON.parse(d.text) as { from?: { kingdom: string | null } }).from;
  } catch {
    return undefined;
  }
};

/**
 * Check a proposal. `editing`: it changes a kind the world has (/admin), so its id is not new and its name may be its own. `budget`: the
 * director's budgets apply.
 */
export function check(p: Proposal, day: number, o: { budget: boolean; editing?: boolean }): Verdict {
  if (!p.cause || p.cause.trim().length < 3) return { ok: false, why: "a new kind needs a cause: what it came from" };
  const type = INVENT_TYPES[p.kind];
  const shape = p.kind === "emotion" ? EmotionDefSchema.safeParse(p.data) : TraitDefSchema.safeParse(p.data);
  if (!shape.success) return { ok: false, why: `its shape is wrong: ${shape.error.issues.map((i) => `${i.path.join(".") || "entry"}: ${i.message}`).join("; ")}` };
  const data = shape.data;
  const old = catalog.any(type, data.id);
  if (p.kind === "trait" && (data as TraitDef).core && !(old && (JSON.parse(old.text) as TraitDef).core)) return { ok: false, why: "a made trait is never a core one: only code reads core traits" };
  if (p.kind === "trait" && old && (JSON.parse(old.text) as TraitDef).core && !(data as TraitDef).core) return { ok: false, why: "a core trait stays core" };
  const made = MADE.has(p.origin);
  for (const [action, v] of Object.entries(data.parts)) {
    if (!actionById(action)) return { ok: false, why: `"${action}" is not an effect the game knows (parts name actions of the choice menu)` };
    if (made && Math.abs(v) > PART_MAX() + 1e-9) return { ok: false, why: `it moves "${action}" by ${v}, more than a made kind may (${PART_MAX()})` };
  }
  if (o.editing) {
    if (!old) return { ok: false, why: `the world has no ${type}/${data.id} to change` };
  } else {
    if (old) return { ok: false, why: `${type}/${data.id} is already a kind of the world${old.status === "retired" ? " (retired)" : ""}` };
    for (const d of catalog.all(type)) {
      const other = JSON.parse(d.text) as { name?: string; parts?: Record<string, number> };
      const like = nameLikeness(data.name, other.name ?? d.id);
      if (like >= NAME_CLONE()) return { ok: false, why: `"${data.name}" is the same as "${other.name ?? d.id}", a kind the world has` };
      if (like >= SHAPE_CLONE() && sameParts(data.parts, other.parts ?? {})) return { ok: false, why: `"${data.name}" does what "${other.name ?? d.id}" does under a like name` };
    }
  }
  if (o.budget && !o.editing) {
    const n = madeCounts(day, data.from?.kingdom ?? null);
    if (n.alive >= MAX_MADE()) return { ok: false, why: `the world already has ${n.alive} made kinds alive (at most ${MAX_MADE()})` };
    if (n.season >= PER_SEASON()) return { ok: false, why: `${n.season} new kinds this season already (at most ${PER_SEASON()})` };
    if (n.kingdom >= PER_KINGDOM_SEASON()) return { ok: false, why: `this kingdom has had ${n.kingdom} new kinds this season (at most ${PER_KINGDOM_SEASON()})` };
  }
  return { ok: true, id: data.id, data };
}

/** Check and, if it passes, put it in the world's catalog. */
export function propose(p: Proposal, day: number, by: string, why: string, o: { budget: boolean; editing?: boolean }): Verdict {
  const v = check(p, day, o);
  if (!v.ok) return v;
  const type = INVENT_TYPES[p.kind];
  if (o.editing) {
    // A changed starting kind is the world's own from now on (it no longer follows the pack); a made one keeps where it came from.
    const old = catalog.any(type, v.id)!;
    catalog.put({ type, id: v.id, data: v.data, origin: old.origin === "base" ? "admin" : old.origin }, day, by, why);
  } else catalog.put({ type, id: v.id, data: v.data, origin: p.origin, parent: p.parent ?? null, cause: p.cause }, day, by, why);
  return v;
}
