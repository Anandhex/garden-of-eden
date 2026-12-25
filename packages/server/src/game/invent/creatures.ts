import type { Form } from "@garden-of-eden/shared/view";
import { catalog, catalogEntries, catalogJson, memoCatalog } from "../../catalog/catalog.js";
import { CreatureSchema, parseCreature, type CreatureTemplate } from "../creatures.js";
import type { WorldStore } from "../db.js";
import { QUEST_TIERS } from "../levels.js";
import { streamFor } from "../dice.js";
import { dayLog } from "../realm/directorDay.js";
import { logPush, realmNews, tally } from "../realm/log.js";
import { packsNear } from "../realm/packIndex.js";
import type { Realm, Settlement } from "../realm/types.js";
import { PeopleSchema } from "../../world/species.js";
import { madeCounts, MAX_MADE, nameLikeness, NAME_CLONE, PER_KINGDOM_SEASON, PER_SEASON } from "./gate.js";
import { knob } from "../../catalog/tuning.js";

/**
 * New kinds of creature (N95 step 5). A creature the world makes is two kinds of its catalog: a people (`peoples/<id>`: its body, ages,
 * temper, so it lives and breeds like any beast) and a creature template (`creatures/<id>`: its fight, its loot, its `look`). It is
 * always **derived**: from a beast that lived through something, and it keeps its parent (`creature:wolf`) and its cause.
 *
 * The first recipe is **blight**: a place with a deep, dangerous dungeon at its door (danger ≥ BLIGHT_DANGER) and a pack of beasts in its
 * woods. Some weeks (BLIGHT_CHANCE) some of the pack change: a *thorn-wolf* in a forest, a *bog-boar* in a marsh, a *stone-bear* in the hills,
 * a *shadow-wolf* elsewhere. A rank above its parent (as far as its body allows), a third more blood, a little stronger, with a look of its
 * own (the parent's art, tinted, a size up, thorns or a glow or horns or eyes in the dark). The changed beasts are the pack's own rows,
 * moved to a new pack of the new kind at the same place: they keep their ids, ages and mothers, and their young are born of the new kind.
 *
 * The gate is the director's (game/invent/gate.ts): a cause, sound shapes (both entries checked by their schemas), no clones, the season's
 * budgets; plus the creature's own: at most one rank above its parent.
 */

export const BLIGHT_DANGER = knob("invent.blight_danger", 80, [0, 320], "New kinds of creature (N95 step 5). A creature the world makes is two kinds of its catalog: a people (`peoples/<id>`: its body, ages, temper, so it lives and breeds like any beast) and a creature template (`creatures/<id>`: its fight,...", { int: true });
export const BLIGHT_CHANCE = knob("invent.blight_chance", 0.3, [0, 1], "BLIGHT_CHANCE in game/invent/creatures.ts");
/** Most beasts that change at once; the parent pack keeps at least one. */
export const BLIGHT_TAKES = knob("invent.blight_takes", 3, [0, 12], "Most beasts that change at once; the parent pack keeps at least one.", { int: true });

const PREFIX: Record<string, { word: string; tint: string; glow?: string; features: Form["features"] }> = {
  forest: { word: "thorn", tint: "#5a7a3a", features: ["thorns"] },
  marsh: { word: "bog", tint: "#4a6a5a", glow: "#9adf6a", features: ["glow", "eyes"] },
  hills: { word: "stone", tint: "#8a8a80", features: ["horns"] },
  mountains: { word: "stone", tint: "#8a8a80", features: ["horns"] },
  mountain: { word: "crag", tint: "#8f959c", features: ["horns"] },
  snow: { word: "frost", tint: "#c8dce8", glow: "#bfe6ff", features: ["frost"] },
  desert: { word: "sand", tint: "#d8b878", glow: "#ffd27a", features: ["horns", "eyes"] },
  steppe: { word: "wind", tint: "#b8a468", features: ["horns"] },
  moor: { word: "mist", tint: "#8a8494", glow: "#c8c0e0", features: ["glow", "eyes"] },
  jungle: { word: "vine", tint: "#3f7a3a", glow: "#b0f060", features: ["thorns", "eyes"] },
  volcanic: { word: "ember", tint: "#3a3234", glow: "#ff7a30", features: ["glow", "eyes"] },
  badlands: { word: "red-rock", tint: "#a4573a", features: ["horns"] },
  lakeland: { word: "lake", tint: "#4a7080", glow: "#90e0d8", features: ["glow", "eyes"] },
  tundra: { word: "frost", tint: "#c8dce8", glow: "#bfe6ff", features: ["frost"] },
};
const SHADOW = { word: "shadow", tint: "#3a3448", glow: "#d04040", features: ["eyes", "glow"] as Form["features"] };

/** The art a creature is drawn from by its id, for those the view has art for; the rest are a tinted beast. */
const ART: Record<string, Form["base"]> = { wolf: "wolf", bear: "bear", boar: "boar", spider: "spider", horse: "horse" };

/** Each creature kind's made body (only those with a `look`), read again when the catalog changes. */
const FORMS = memoCatalog((): Map<string, Form> => {
  const out = new Map<string, Form>();
  for (const { id, text } of catalogEntries("creatures")) {
    if (!text.includes('"look"')) continue;
    const look = (JSON.parse(text) as { look?: Form }).look;
    if (look) out.set(id, look);
  }
  return out;
});

/** How a creature kind's body is drawn, when it has a look (made kinds always do). */
export const formOf = (kind: string): Form | undefined => FORMS().get(kind);

const madeSeen = new WeakMap<Record<string, CreatureTemplate>, number>();
/** Add the creature kinds the world has made to a set of templates (a town's), once each time the catalog changes. */
export function addMadeCreatures(templates: Record<string, CreatureTemplate>): void {
  if (madeSeen.get(templates) === catalog.version) return;
  madeSeen.set(templates, catalog.version);
  for (const d of catalog.list("creatures")) {
    if (d.origin === "base" || templates[d.id]) continue;
    try {
      templates[d.id] = parseCreature(JSON.parse(d.text), `creatures/${d.id}`);
    } catch {
      // A made kind that no longer parses stays out (the gate checked it when it was made).
    }
  }
}

type Raw = Record<string, unknown>;

export interface DerivedCreature {
  id: string;
  name: string;
  people: Raw;
  creature: Raw;
}

/** A new creature from a parent creature: a rank up as far as its body allows, a third more blood, a little stronger, its own look. */
export function deriveCreature(parentId: string, terrain: string): DerivedCreature | null {
  const parent = catalog.get("creatures", parentId) ? (catalogJson("creatures", parentId) as Raw) : null;
  const species = parent ? String(parent.species) : "";
  const people = parent && catalog.get("peoples", species) ? (catalogJson("peoples", species) as Raw) : null;
  if (!parent || !people) return null;
  const p = PREFIX[terrain] ?? SHADOW;
  const id = `${p.word}_${parentId}`.replace(/[^a-z_]/g, "");
  const name = `${p.word}-${String(parent.name)}`;
  const body = people.body as { maxTier: string };
  const max = QUEST_TIERS.indexOf(body.maxTier as never);
  const tierAt = Math.min(QUEST_TIERS.indexOf(parent.tier as never) + 1, max);
  const pot = parent.potential as [string, string];
  const potHigh = Math.min(Math.max(QUEST_TIERS.indexOf(pot[1] as never), tierAt), max);
  const stats = parent.stats as { maxHp: number; maxMp: number; attributes: Record<string, number> };
  const attributes = Object.fromEntries(Object.entries(stats.attributes).map(([k, v]) => [k, ["strength", "agility", "endurance"].includes(k) ? Math.min(20, v + 2) : v]));
  const attack = parent.attack as { name: string; die: number; skill: string } | undefined;
  const look: Form = { body: "four_legged", base: ART[parentId] ?? (formOf(parentId)?.base ?? "beast"), tint: p.tint, size: 1.15, features: p.features, ...(p.glow ? { glow: p.glow } : {}) };
  if (parentId === "spider") look.body = "crawler";
  return {
    id,
    name,
    people: { ...people, id, name: `a ${name}`, creature: id, stances: {} },
    creature: {
      ...parent,
      id,
      name,
      species: id,
      tier: QUEST_TIERS[tierAt],
      potential: [QUEST_TIERS[tierAt], QUEST_TIERS[potHigh]],
      stats: { ...stats, maxHp: Math.round(stats.maxHp * 1.3), attributes },
      ...(attack ? { attack: { ...attack, name: `${p.word} ${attack.name}` } } : {}),
      look,
    },
  };
}

export type CreatureVerdict = { ok: true } | { ok: false; why: string };

/** The gate for a new creature: a cause, both entries sound, no clones, at most a rank above its parent, the director's budgets. */
export function checkCreature(d: DerivedCreature, parentId: string, cause: string, day: number, kingdom: string | null, o: { budget: boolean }): CreatureVerdict {
  if (cause.trim().length < 3) return { ok: false, why: "a new kind needs a cause" };
  if (catalog.any("creatures", d.id) || catalog.any("peoples", d.id)) return { ok: false, why: `${d.id} is already a kind of the world` };
  for (const x of catalog.all("creatures")) {
    const other = (JSON.parse(x.text) as { name?: string }).name ?? x.id;
    if (nameLikeness(d.name, other) >= NAME_CLONE()) return { ok: false, why: `"${d.name}" is the same as "${other}"` };
  }
  const people = PeopleSchema.safeParse(d.people);
  if (!people.success) return { ok: false, why: `its people is not sound: ${people.error.issues[0]?.path.join(".")} ${people.error.issues[0]?.message}` };
  // Checked as its parent's kind: its body is its parent's, and its own people isn't in the catalog until it passes.
  const parent = catalogJson("creatures", parentId) as Raw;
  const fight = CreatureSchema.safeParse({ ...d.creature, species: parent.species });
  if (!fight.success) return { ok: false, why: `its fight is not sound: ${fight.error.issues[0]?.path.join(".")} ${fight.error.issues[0]?.message}` };
  if (QUEST_TIERS.indexOf(fight.data.tier) > QUEST_TIERS.indexOf(parent.tier as never) + 1) return { ok: false, why: "more than a rank above its parent" };
  if (o.budget) {
    const n = madeCounts(day, kingdom);
    if (n.alive >= MAX_MADE()) return { ok: false, why: "too many made kinds alive" };
    if (n.season >= PER_SEASON()) return { ok: false, why: "the season's new kinds are made" };
    if (n.kingdom >= PER_KINGDOM_SEASON()) return { ok: false, why: "this kingdom's new kinds for the season are made" };
  }
  return { ok: true };
}

/** Put a checked creature in the world's catalog: its people, then its fight. */
export function putCreature(d: DerivedCreature, parentId: string, cause: string, day: number, from: { kingdom: string | null; place: string | null }): void {
  const why = `made at ${from.place} from what happened there`;
  catalog.put({ type: "peoples", id: d.id, data: d.people, origin: "derived", parent: `creature:${parentId}`, cause }, day, "director", why);
  catalog.put({ type: "creatures", id: d.id, data: { ...d.creature, from }, origin: "derived", parent: `creature:${parentId}`, cause }, day, "director", why);
}

/**
 * Blight at one place (its weekly turn): a dangerous dungeon at its door and a pack of beasts in its woods; some weeks part of the pack
 * changes into a new kind, made (through the gate) the first time.
 */
export function blight(realm: Realm, store: WorldStore, s: Settlement, day: number): boolean {
  const pit = Object.values(realm.dungeons)
    .filter((d) => d.near === s.id && d.danger >= BLIGHT_DANGER())
    .sort((a, b) => b.danger - a.danger || (a.id < b.id ? -1 : 1))[0];
  if (!pit) return false;
  const pack = packsNear(realm, s.id)
    .filter((p) => p.count >= 3 && catalog.get("creatures", p.species)?.origin === "base")
    .sort((a, b) => b.count - a.count || (a.id < b.id ? -1 : 1))[0];
  if (!pack) return false;
  const key = `blight:${s.id}`;
  if ((realm.cooldowns[key] ?? 0) > day) return false;
  const rng = streamFor(realm.seed, "liveness", "blight", s.id, day);
  if (rng() >= BLIGHT_CHANCE()) return false;
  const d = deriveCreature(pack.species, s.terrain);
  if (!d) return false;
  const cause = `${pit.name} near ${s.name} is deep and full of evil (danger ${pit.danger}), and the ${pack.species} pack in its woods drank of it`;
  let first = false;
  if (!catalog.get("creatures", d.id)) {
    const v = checkCreature(d, pack.species, cause, day, s.kingdom ?? null, { budget: true });
    if (!v.ok) {
      tally(realm, "invent_refused");
      realm.cooldowns[key] = day + 28;
      return false;
    }
    putCreature(d, pack.species, cause, day, { kingdom: s.kingdom ?? null, place: s.id });
    first = true;
  }
  // The changed: the pack's own grown rows, moved to a new pack of the new kind at the same place (ids, ages and mothers kept).
  const n = Math.min(BLIGHT_TAKES(), pack.count - 1);
  const id = `pack_${d.id}_${s.id}`;
  if (realm.packs[id] && realm.packs[id]!.count > 0) return false;
  const rows = store.beasts.living(pack.id).filter((b) => !(pack.alpha && b.figure === pack.alpha)).slice(0, n);
  for (const b of rows) store.beasts.update(b.id, { pack: id, species: d.id });
  const moved = rows.length > 0 ? rows.length : n;
  pack.count -= moved;
  realm.packs[id] = { id, species: d.id, near: s.id, count: moved, cap: Math.max(4, Math.round(pack.cap / 2)), tier: String((d.creature as { tier: string }).tier) as never, alpha: null, bounty: 0, made: day };
  realm.cooldowns[key] = day + 96;
  tally(realm, "invent_creature_born", moved);
  realmNews(realm, day, s.id, "new_kind", first ? `Something has changed in the woods by ${s.name}: ${moved} of the ${pack.species}s came back from ${pit.name} as ${d.name}s, a kind nobody has seen before.` : `More ${d.name}s by ${s.name}: ${moved} of the ${pack.species}s came back changed from ${pit.name}.`, first ? 4 : 3, [s.name, pit.name], { why: cause });
  if (first) {
    logPush(realm, { day, kind: "new_creature", target: d.id, reason: cause, ok: true });
    dayLog(realm, day).pushes.push({ kind: "new_creature", target: d.id, place: s.id, kingdom: s.kingdom ?? null, why: cause, ok: true });
  }
  return true;
}
