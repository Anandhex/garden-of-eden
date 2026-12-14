import { config } from "../../config.js";
import { cultureOfKingdom, generateCulture, templates, type Culture } from "../culture/model.js";
import { unitFor } from "../dice.js";
import { distance } from "../realm/generate.js";
import { realmNews, tally } from "../realm/log.js";
import type { Kingdom, Realm } from "../realm/types.js";
import { kingdomsOf, peekKingdoms, type Birth } from "./model.js";
import { knob } from "../../catalog/tuning.js";

/**
 * A new kingdom's culture of its own (N64). A kingdom born in play starts from the ways of the crown it broke from (its customs, taboos,
 * dishes and feasts) but has a tongue of its own: its own given names and families, written down as `c:<kingdom>` the day it is founded.
 * Then it grows: each year for its first `GROW_YEARS` something in it changes (a founding day kept as a feast, new names, a custom taken
 * from a neighbour, an attitude shaped by how it was born, a taboo, a dish of its own place), so that after a few years it is no longer the old
 * kingdom's culture with a new name. Each change is news and is listed in the admin.
 */
export const GROW_YEARS = knob("kingdoms.grow_years", 6, [0, 24], "A new kingdom's culture of its own (N64). A kingdom born in play starts from the ways of the crown it broke from (its customs, taboos, dishes and feasts) but has a tongue of its own: its own given names and families, written down as...", { int: true });

const wordsOf = (s: string) => s.replace(/_/g, " ");

/** Write a new kingdom's own culture down (called from `foundKingdom`). */
export function bornCulture(realm: Realm, k: Kingdom, old: Kingdom | undefined, day: number): void {
  if (!config.society.cultures) return;
  const base = cultureOfKingdom(realm, old?.id ?? k.id);
  if (!base) return;
  const tmpl = templates().find((t) => t.id === base.template) ?? templates()[0]!;
  const own = generateCulture(`c:${k.id}`, `the ways of ${k.name}`, tmpl, realm.seed);
  // Kept from the old crown: customs, taboos, dishes, feasts, speech to the great; its own: the tongue (names).
  const mine: Culture = { ...own, customs: [...base.customs], taboos: [...base.taboos], dishes: [...base.dishes], drinks: [...base.drinks], festivals: structuredClone(base.festivals), greetings: base.greetings, honorifics: base.honorifics, attitudes: { ...base.attitudes }, colours: [...base.colours], tongue: { id: `tongue:c:${k.id}`, family: base.tongue.family } };
  const all = ((realm.society ??= {}).cultures ??= {}) as Record<string, Culture>;
  all[`c:${k.id}`] = mine;
  k.culture = `c:${k.id}`;
  (kingdomsOf(realm).cultures ??= {})[k.id] = { born: day, grown: 0, changes: [] };
}

/** How the new kingdom's culture differs from the culture it came from, counted in customs, taboos, dishes, feasts and attitudes. */
export function distinctness(realm: Realm, kingdomId: string): number {
  const nk = peekKingdoms(realm)?.born.find((b) => b.id === kingdomId);
  const from = nk?.from ? cultureOfKingdom(realm, nk.from) : null;
  const mine = (realm.society?.cultures as Record<string, Culture> | undefined)?.[`c:${kingdomId}`];
  if (!from || !mine) return 0;
  const diff = (a: string[], b: string[]) => a.filter((x) => !b.includes(x)).length;
  return diff(mine.customs, from.customs) + diff(mine.taboos, from.taboos) + diff(mine.dishes, from.dishes) + diff(mine.drinks, from.drinks) + (mine.festivals.summer[0] !== from.festivals.summer[0] ? 1 : 0) + (mine.attitudes.strangers !== from.attitudes.strangers || mine.attitudes.classes !== from.attitudes.classes ? 1 : 0) + (mine.families[0] !== from.families[0] ? 1 : 0);
}

/** Yearly: each new kingdom still growing its culture takes one step. */
export function cultureYear(realm: Realm, day: number): void {
  const st = peekKingdoms(realm);
  if (!st?.cultures || !config.society.cultures) return;
  for (const nk of st.born) {
    const g = st.cultures[nk.id];
    const k = realm.kingdoms[nk.id];
    const c = (realm.society?.cultures as Record<string, Culture> | undefined)?.[`c:${nk.id}`];
    if (!g || !k || k.fallen || nk.ended || !c || g.grown >= GROW_YEARS() || day - g.born < (g.grown + 1) * config.daysPerYear) continue;
    const change = grow(realm, k, c, nk.how, g.grown, day);
    g.grown++;
    if (!change) continue;
    g.changes.push(`${Math.floor(day / config.daysPerYear)}: ${change}`);
    tally(realm, "culture_changes");
    realmNews(realm, day, k.capital, "culture", `In ${k.name} ${change}.`, 2, [k.name], { why: "a young kingdom grows its own ways" });
  }
}

function grow(realm: Realm, k: Kingdom, c: Culture, how: Birth, step: number, day: number): string | null {
  const u = (key: string) => unitFor(realm.seed, "culture-grow", k.id, step, key);
  const seat = realm.settlements[k.capital]?.name ?? k.name;
  const tmpl = templates().find((t) => t.id === c.template) ?? templates()[0]!;
  // A neighbour's ways to borrow from: the nearest other standing kingdom's, else another people's template.
  const near = Object.values(realm.kingdoms)
    .filter((o) => !o.fallen && o.id !== k.id)
    .sort((a, b) => distance(realm, a.capital, k.capital) - distance(realm, b.capital, k.capital) || (a.id < b.id ? -1 : 1))[0];
  const other = near ? cultureOfKingdom(realm, near.id) : null;
  const pool = (list: "customs" | "taboos") => [...new Set([...(other?.[list] ?? []), ...templates().flatMap((t) => t[list])])].filter((x) => !c[list].includes(x)).sort();
  switch (step) {
    case 0:
      c.festivals.summer = [`Held-Out Day`, `${seat} keeps the day it stood against the old crown`];
      return `the day ${seat} held out is kept as a feast, Held-Out Day`;
    case 1: {
      const fresh = generateCulture(`c:${k.id}:names`, c.name, tmpl, realm.seed + 1);
      c.female = fresh.female;
      c.male = fresh.male;
      c.families = fresh.families;
      return "children are given names the old kingdom does not use";
    }
    case 2: {
      const p = pool("customs");
      if (p.length === 0) return null;
      const take = p[Math.floor(u("custom") * p.length)]!;
      if (c.customs.length >= 3) c.customs.splice(c.customs.length - 1, 1);
      c.customs.push(take);
      return `people take up a custom from beyond their borders: ${wordsOf(take)}`;
    }
    case 3: {
      const before = `${c.attitudes.strangers}/${c.attitudes.classes}`;
      if (how === "liberation") c.attitudes = { strangers: "warm", classes: "loose" };
      else if (how === "revolt" || how === "rebels") c.attitudes = { ...c.attitudes, classes: "loose" };
      else if (how === "settlers") c.attitudes = { ...c.attitudes, strangers: "warm" };
      else c.attitudes = { ...c.attitudes, strangers: "wary" };
      return before === `${c.attitudes.strangers}/${c.attitudes.classes}` ? "its people grow set in the ways they were born with" : `its people turn ${c.attitudes.strangers} to strangers and ${c.attitudes.classes} in their ranks, as the way it was born taught them`;
    }
    case 4: {
      const p = pool("taboos");
      if (p.length === 0) return null;
      const take = p[Math.floor(u("taboo") * p.length)]!;
      c.taboos.splice(Math.floor(u("which") * c.taboos.length), 1, take);
      return `a new taboo is spoken of: ${wordsOf(take)}`;
    }
    default: {
      const dish = `${seat} ${c.dishes[0]!.replace(/^(a |the )/, "")}`;
      if (c.dishes.includes(dish)) return null;
      c.dishes.unshift(dish);
      c.dishes.splice(5);
      void day;
      return `${seat}'s own dish, ${dish}, is served in every inn`;
    }
  }
}
