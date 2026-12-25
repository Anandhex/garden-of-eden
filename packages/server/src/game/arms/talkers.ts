import { config } from "../../config.js";
import { skillLevel } from "../../npc/skills.js";
import type { NpcPersona } from "../../npc/types.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { ITEMS } from "../items.js";
import type { Realm } from "../realm/types.js";
import { designsAt } from "./state.js";

/** Designs a talking smith keeps in stock at once, and the most coin of metal one may take. */
const KEPT = 2;
const DEAR = 500;

/**
 * A talking smith sells what their place's smiths know how to make (N130): the newest designs they are up to go on their price list, so they
 * forge them in their working hours, sell them and take orders for them (game/crafting.ts tradeRecipes), like the sword and the dagger.
 */
export function stockDesigns(realm: Realm, site: string, persona: NpcPersona): void {
  if (persona.prices["iron sword"] === undefined && persona.prices.dagger === undefined) return;
  const level = skillLevel(persona.skills, "smithing");
  const known = designsAt(realm, site).map((d) => d.kind);
  let kept = known.filter((k) => persona.prices[k.name] !== undefined).length;
  for (const k of known) {
    if (kept >= KEPT) return;
    if (persona.prices[k.name] !== undefined || k.minLevel > level) continue;
    if (Object.entries(k.inputs).reduce((n, [item, q]) => n + (ITEMS[item]?.value ?? 0) * q, 0) > DEAR) continue;
    persona.prices[k.name] = k.value;
    kept++;
  }
}

/** What a townsperson says of the weapon types invented here: the smith of their own, the rest of a new one for a while. */
export function armsTalkLines(realm: Realm | null | undefined, row: Pick<PersonRow, "id" | "site" | "job"> | null, day: number): string[] {
  if (!config.society.arms || !realm || !row) return [];
  const here = designsAt(realm, row.site);
  const own = here.find((d) => d.kind.by.id === row.id)?.kind;
  if (own) return [`You came up with a weapon of your own, the ${own.name}, and you're proud of it.`];
  const d = here[0];
  if (!d) return [];
  const whose = d.kind.by.id === "player" ? "the stranger you're talking to" : d.kind.by.name;
  if (row.job === "smith") return [`You can make the ${d.kind.name}, the work of ${whose}.`];
  return day - d.since < 48 ? [`The forge here has begun making a new weapon, the ${d.kind.name}, the work of ${whose}.`] : [];
}
