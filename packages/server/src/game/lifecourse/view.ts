import type { PersonRow } from "../../store/peopleStore.js";
import { speciesOf } from "../../world/species.js";
import { config } from "../../config.js";
import type { Realm } from "../realm/types.js";
import { familyWord } from "./names.js";
import { mourningOf, peekLife, surnameOf, WOUND_LOOK, WOUND_WORDS } from "./state.js";

/**
 * A whole life (N93) as it is seen: the tags a person's body is drawn with (`look.life`: mourning, crutch, eye_patch, one_hand, blind,
 * scar, stoop, stick, veteran, ragged), the byname shown over their head, the words in their hover text, the lines their talk sheet
 * carries (npc/depth/facts.ts), and a place's wreaths, newborns, soup line, elders' benches and council for the iso view (`locale.lifecourse`).
 * Read-only: only peeks at the realm.
 */
export interface FolkLife {
  tags: string[];
  byname?: string;
  words: string[];
}

const MOURN_WORDS: Record<string, string> = { spouse: "a widow's veil", child: "black for a child", parent: "black for a parent", sibling: "a black armband", friend: "a black armband" };

/** How a townsperson looks and is called today, from what is known of them (null: nothing to show). */
export function folkLife(realm: Realm | null | undefined, id: string, years: number, species: string, day: number, site?: string, name?: string): FolkLife | null {
  if (!config.society.lifecourse || !realm) return null;
  const l = peekLife(realm);
  const tags: string[] = [];
  const words: string[] = [];
  const m = mourningOf(realm, id, day);
  if (m) {
    tags.push("mourning");
    words.push(`${MOURN_WORDS[m.kind] ?? "in black"}, mourning ${m.for}`);
  }
  for (const w of l?.wounds[id] ?? []) {
    if (!tags.includes(WOUND_LOOK[w])) tags.push(WOUND_LOOK[w]);
    words.push(WOUND_WORDS[w]);
  }
  const sp = speciesOf(species);
  if (years >= sp.elderAge) tags.push("stoop");
  if (years >= sp.elderAge + 10) {
    tags.push("stick");
    words.push("walks with a stick");
  }
  const v = l?.vets[id];
  if (v) {
    tags.push("veteran");
    words.push(v.path === "teller" ? "an old soldier, full of the war" : v.path === "drunk" ? "an old soldier who drinks" : "an old soldier");
  }
  const f = l?.fostered[id];
  if (f) words.push(`raised by ${f.byName}`);
  if (site && l?.places[site]?.street.includes(id)) {
    tags.push("ragged");
    words.push("a street child");
  }
  if (site && name) {
    const fam = familyWord(realm, site, name);
    if (fam) words.push(`of the ${surnameOf(name)}s, ${fam}`);
  }
  const byname = l?.bynames[id];
  if (tags.length === 0 && words.length === 0 && !byname) return null;
  return { tags, words, ...(byname ? { byname } : {}) };
}

/** What a talking person knows of their own life course, as plain lines for their talk sheet. */
export function lifeTalkLines(realm: Realm | null | undefined, row: Pick<PersonRow, "id" | "name" | "site" | "born_day" | "species"> | null, day: number): string[] {
  if (!config.society.lifecourse || !realm || !row) return [];
  const l = peekLife(realm);
  if (!l) return [];
  const out: string[] = [];
  const m = mourningOf(realm, row.id, day);
  if (m) out.push(`You are in mourning for ${m.for}, and dressed in black; you have no heart for feasts${m.widowUntil && m.widowUntil > day ? " and will not think of marrying again this year" : ""}.`);
  for (const w of l.wounds[row.id] ?? []) out.push(`You live with ${WOUND_WORDS[w]}, and it changed the work you can do.`);
  const b = l.bynames[row.id];
  if (b) out.push(`People call you ${b}.`);
  const v = l.vets[row.id];
  if (v) out.push(`You fought in the war, ${v.battles} battle${v.battles === 1 ? "" : "s"}, and came home a ${v.rank}${v.path === "teller" ? "; you like to tell of it" : v.path === "drunk" ? "; the dreams keep you drinking" : v.path === "quiet" ? "; you do not speak of it" : ""}.`);
  const f = l.fostered[row.id];
  if (f) out.push(`You were orphaned and taken in by ${f.byName}, and you remember it.`);
  const fam = familyWord(realm, row.site, row.name);
  if (fam) out.push(`Your family, the ${surnameOf(row.name)}s, are known here as ${fam}, and strangers treat you by it.`);
  const sp = speciesOf(row.species);
  const age = Math.floor((day - row.born_day) / config.daysPerYear);
  if (age >= sp.elderAge + 10) out.push("Your back is bent, your eyes are failing and you walk with a stick.");
  else if (age >= sp.elderAge) out.push("Age has bent your back and you take less of the hard work.");
  const pl = l.places[row.site];
  if (pl?.council.includes(row.id)) out.push("You sit on the elders' council under the village tree.");
  if (pl?.watching.some((w) => w.id === row.id)) out.push("You have handed your work on, and watch the young one do it, not always quietly.");
  return out;
}

/** The place's life-course things for the iso view: wreaths and newborns on doors, the soup line, elders' benches, the council, street children. */
export interface LocaleLife {
  wreaths: number[];
  newborn: number[];
  benches: number[];
  almshouse?: { queue: number };
  council?: number;
  street?: number;
}

export function localeLife(realm: Realm | null | undefined, site: string | null | undefined, day: number): LocaleLife | null {
  if (!config.society.lifecourse || !realm || !site) return null;
  const pl = peekLife(realm)?.places[site];
  if (!pl) return null;
  const out: LocaleLife = {
    wreaths: pl.wreaths.filter((w) => w.until > day).map((w) => w.home),
    newborn: pl.newborn.filter((w) => w.until > day).map((w) => w.home),
    benches: pl.watching.map((w) => w.home).filter((h): h is number => h !== null),
    ...(pl.almshouse && pl.poor.length > 0 ? { almshouse: { queue: Math.min(8, pl.poor.length) } } : {}),
    ...(pl.council.length >= 3 ? { council: pl.council.length } : {}),
    ...(pl.street.length > 0 ? { street: Math.min(6, pl.street.length) } : {}),
  };
  if (!out.wreaths.length && !out.newborn.length && !out.benches.length && !out.almshouse && !out.council && !out.street) return null;
  return out;
}
