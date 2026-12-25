import type { ForgeBase, MakeRow, MakingView } from "@garden-of-eden/shared";
import type { MadeWeapon } from "../../catalog/weapons.js";
import { playerUsesSkill } from "../../npc/growth.js";
import { skillLevel } from "../../npc/skills.js";
import type { NpcPersona, NpcState, PlayerState } from "../../npc/types.js";
import { countItem, inputBonus, RECIPES, type Recipe, recipeOf, rollOutputTier, takeItems } from "../crafting.js";
import type { Rng } from "../dice.js";
import { playerHasRoom } from "../gear.js";
import { type WorkResult, WORKPLACE } from "../gathering.js";
import { ITEMS, itemKey, itemLabel, itemValue } from "../items.js";
import { formatMoney } from "../money.js";
import { recordCraft } from "../quests.js";
import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { addWeapon, badName, baseById, BASES, FINISH_WORDS, levelFor, type Material, materialById, MATERIALS, rollDesign, strengthOf, tidyName } from "./design.js";
import { learnDesign, playerDesigns } from "./state.js";

/**
 * The player at the forge (N130): a new weapon type of their own from a base type, a material and a name, and what they can make and what
 * it takes. Ore they lack is sold to them by the smith whose forge it is, at a smith's price, so a design isn't out of reach for want of
 * a seam of tin; rarer things (a wyvern's scale) they bring themselves. The smith has watched: the place knows the design from then on, and
 * it may spread down the road (day.ts).
 */
export interface ForgeCtx {
  realm: Realm | null;
  site: string;
  day: number;
  rng: Rng;
  /** The talking smith of this place, if there is one alive to sell ore. */
  smith: { persona: NpcPersona; state: NpcState } | null;
}

/** What a smith sells to someone working at their forge, over its value. */
const FORGE_MARKUP = 1.3;
const SOLD_AT_FORGE: ReadonlySet<string> = new Set(["iron ore", "copper ore", "tin ore", "silver ore", "coal"]);

const short = (p: PlayerState, inputs: Record<string, number>) => Object.entries(inputs).flatMap(([item, qty]) => (countItem(p.inventory, item) < qty ? [{ item, qty: qty - countItem(p.inventory, item) }] : []));
const priceOf = (lack: Array<{ item: string; qty: number }>) => lack.reduce((n, x) => n + Math.ceil(itemValue(itemKey(x.item))! * FORGE_MARKUP) * x.qty, 0);
const list = (xs: Array<{ item: string; qty: number }>) => xs.map((x) => `${x.qty} ${x.item}`).join(" and ");

/** Whether the player can put these together at the forge now, what buying the rest costs, and why not. */
function reach(p: PlayerState, inputs: Record<string, number>, smith: ForgeCtx["smith"]): { cost: number; why: string | null } {
  const lack = short(p, inputs);
  if (lack.length === 0) return { cost: 0, why: null };
  const rare = lack.filter((x) => !SOLD_AT_FORGE.has(x.item));
  if (rare.length > 0) return { cost: 0, why: `You need ${list(rare)}, and no smith sells that.` };
  if (!smith) return { cost: 0, why: `You need ${list(lack)}, and there's no smith here to buy from.` };
  const cost = priceOf(lack);
  return p.money < cost ? { cost, why: `You need ${list(lack)}: ${formatMoney(cost)} from ${smith.persona.name}, and you have ${formatMoney(p.money)}.` } : { cost, why: null };
}

/** The player tries a weapon type of their own (/invent). */
export function playerInvent(p: PlayerState, what: { base: string; material: string; name: string }, c: ForgeCtx): WorkResult {
  const no = (message: string): WorkResult => ({ ok: false, hours: 0, notes: [], message });
  if (p.place !== "forge") return no("You need the forge for that.");
  const base = baseById(what.base.trim().toLowerCase());
  const material = materialById(what.material.trim().toLowerCase());
  if (!base) return no(`Make it from what? ${BASES.map((b) => b.id).join(", ")}.`);
  if (!material) return no(`Make it of what? ${MATERIALS.map((m) => m.id).join(", ")}.`);
  const name = tidyName(what.name);
  const bad = badName(name);
  if (bad) return no(bad);
  const level = skillLevel(p.skills, "smithing");
  const need = levelFor(base, material);
  if (level < need) return no(`A ${base.label.toLowerCase()} of ${material.label.toLowerCase()} takes smithing at ${need}; you're at ${level}. Train first.`);
  const inputs = material.inputs(base.parts);
  const r = reach(p, inputs, c.smith);
  if (r.why) return no(r.why);
  // It is as big as the kind it is made from, whatever it will be called.
  if (!playerHasRoom(p, { [itemKey(base.like)]: 1 })) return no("No room in your pack for what you'd make.");
  const bought = short(p, inputs);
  if (r.cost > 0) {
    p.money -= r.cost;
    c.smith!.state.money += r.cost;
  }
  const taken = Object.entries(inputs).flatMap(([item, qty]) => takeItems(p.inventory, item, qty, true));
  for (const b of bought) for (let i = 0; i < b.qty; i++) taken.push(itemKey(b.item));
  const paid = r.cost > 0 ? ` (${list(bought)} from ${c.smith!.persona.name} for ${formatMoney(r.cost)})` : "";
  const finish = rollDesign(level, c.rng);
  const notes: string[] = [];
  if (finish === null) {
    const rose = playerUsesSkill(p, "smithing", false, base.hours / 2);
    if (rose) notes.push(rose);
    return { ok: true, hours: base.hours, notes, message: `You work ${base.hours} hours at your idea${paid}, and it cracks in the quench. The metal is spoiled, but the name is still yours to use.` };
  }
  const s = c.realm?.settlements[c.site];
  const kind = addWeapon({ base, material, name, finish, by: { id: "player", name: p.name }, from: { kingdom: s?.kingdom ?? null, place: s?.id ?? null, placeName: s?.name ?? "the village" }, cause: `${p.name} worked it out at the forge` }, c.day);
  const tier = rollOutputTier(recipeOf(kind), level, c.rng, inputBonus(taken));
  const key = itemKey(kind.name, tier);
  p.inventory[key] = (p.inventory[key] ?? 0) + 1;
  (p.crafted ??= []).push({ item: kind.name, tier, day: c.day });
  if (p.crafted.length > 50) p.crafted.shift();
  notes.push(...recordCraft(p, key));
  const rose = playerUsesSkill(p, "smithing", true, base.hours / 2);
  if (rose) notes.push(rose);
  if (c.realm && s) {
    learnDesign(c.realm, s.id, kind.id, c.day);
    realmNews(c.realm, c.day, s.id, "new_kind", `A stranger at the forge in ${s.name} has made a weapon nobody has seen before: the ${kind.name}, a ${base.label.toLowerCase()} of ${material.label.toLowerCase()}.`, 4, [s.name], { why: `${p.name} worked it out at the forge` });
  }
  return { ok: true, hours: base.hours, notes, message: `You work ${base.hours} hours at your idea${paid}, and it holds. The design is ${FINISH_WORDS[finish]}, and the first ${kind.name} is yours: ${itemLabel(key)}, 1d${kind.die}, good for ${kind.durability} blows at its usual grade.` };
}

/** Recipes for the invented types the player can make here (playerCraft). */
export const designRecipes = (realm: Realm | null, site: string): Recipe[] => playerDesigns(realm, site).map(recipeOf);

// ---------- what the craft dialog shows ----------

function makeRow(p: PlayerState, r: Recipe, made?: MadeWeapon): MakeRow {
  const needs = Object.entries(r.inputs).map(([item, qty]) => ({ item, qty, have: countItem(p.inventory, item) }));
  const where = WORKPLACE[r.skill];
  const level = skillLevel(p.skills, r.skill);
  const lack = needs.filter((n) => n.have < n.qty);
  const why =
    level < r.minLevel
      ? `Takes ${r.skill} at ${r.minLevel}; you're at ${level}.`
      : where && p.place !== where
        ? `You need the ${where === "forge" ? "forge" : "inn's kitchen"} for that.`
        : lack.length > 0
          ? `You need ${lack.map((n) => `${n.qty - n.have} more ${n.item}`).join(" and ")}.`
          : null;
  return { item: r.output, qty: r.qty, hours: r.hours, needs, why, ...(made ? { by: made.by.id === "player" ? "your own design" : `${made.by.name}'s design` } : {}) };
}

function materialRow(p: PlayerState, base: (typeof BASES)[number], m: Material, c: Pick<ForgeCtx, "smith">): ForgeBase["materials"][number] {
  const s = strengthOf(base, m);
  const level = skillLevel(p.skills, "smithing");
  const r = reach(p, s.inputs, c.smith);
  return {
    id: m.id,
    label: m.label,
    words: m.words,
    die: s.die,
    tier: s.tier,
    durability: s.durability,
    needs: Object.entries(s.inputs).map(([item, qty]) => ({ item, qty, have: countItem(p.inventory, item) })),
    cost: r.cost,
    why: p.place !== "forge" ? "You need the forge for that." : level < s.minLevel ? `Takes smithing at ${s.minLevel}; you're at ${level}.` : r.why,
  };
}

/** Everything the player can make, what each takes, and (`invent`) what they could make a new type from. */
export function makingView(p: PlayerState, c: Pick<ForgeCtx, "realm" | "site" | "smith">, invent: boolean): MakingView {
  return {
    rows: [...RECIPES.map((r) => makeRow(p, r)), ...playerDesigns(c.realm, c.site).map((w) => makeRow(p, recipeOf(w), w))],
    bases: invent ? BASES.map((b) => ({ id: b.id, label: b.label, like: b.like, die: ITEMS[b.like]!.weapon!.die, materials: MATERIALS.map((m) => materialRow(p, b, m, c)) })) : [],
  };
}
