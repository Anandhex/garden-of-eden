import { CLASS_RANK, hashStr, seeded, type SocialClass } from "@garden-of-eden/shared";
import { config } from "../../config.js";
import { speciesOf } from "../../world/species.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { LIVES } from "./rates.js";
import { ageFrom, ageGapTooWide, canCourtAt } from "./rules.js";

/**
 * Families from the first day (N80 part 1). The generator rolls everyone of a place one by one, so a new world used to start with
 * every grown person single and every child an orphan: a 53-year-old with no wife and no children, and a family tree that took years
 * of slow matches to fill. This pass runs once on a place's freshly rolled rows, before they are stored: it marries a share of the
 * grown people to each other (by the rules a match follows later, but within one class: age gap, never close kin, which on day one nobody is),
 * gives children and some young adults a mother and father of the right ages and class, and has a child live in their parents' house
 * and carry their father's surname. Seeded by the realm's seed and the place, so the same world always starts with the same families.
 */
export const HOUSEHOLDS = {
  /** Share of grown people (old enough to court) who start married, by age: the young are still looking, most of the settled are wed. */
  married: [
    { under: 25, share: 0.35 },
    { under: 35, share: 0.7 },
    { under: 60, share: 0.82 },
    { under: Infinity, share: 0.6 },
  ],
  /** How many candidates a person looking for a spouse at the start weighs. */
  meets: 24,
  /** Share of unmarried young adults (under this age) who are given living parents, when a couple fits. */
  grownChildShare: 0.6,
  grownChildUnder: 30,
  /** Youngest a parent is at a child's birth (years past grown). */
  parentAfterAdult: 2,
} as const;

/** Jobs that keep someone in a house that isn't their own choice (an inn, a temple, a hall, a master's house): they don't move on marrying. */
const TIED = new Set(["innkeeper", "server", "royal", "courtier", "priest", "acolyte", "guard", "knight", "servant"]);
const tied = (r: PersonRow): boolean => TIED.has(r.job) || r.master_id !== null;

/** Clergy of a temple keep no spouse (as the later matches have them: they are never paired here). */
const celibate = (r: PersonRow): boolean => r.job === "priest" || r.job === "acolyte";

const rankOf = (r: PersonRow): number => CLASS_RANK[r.cls as SocialClass] ?? 2;

function marriedShare(age: number): number {
  for (const b of HOUSEHOLDS.married) if (age < b.under) return b.share;
  return 0;
}

const surnameOf = (name: string): string => name.split(" ")[1] ?? name;

/** Replace a name's surname (its second word) with another. */
function withSurname(name: string, surname: string): string {
  const parts = name.split(" ");
  if (parts.length < 2) return `${name} ${surname}`;
  parts[1] = surname;
  return parts.join(" ");
}

export interface HouseholdResult {
  couples: number;
  children: number;
}

/**
 * Pair up a place's freshly rolled people into families. Changes the rows in place (spouse, mother, father, home, a child's surname,
 * a mother's last birth). Rows of other places, and rows already stored, are never touched.
 */
export function formHouseholds(rows: PersonRow[], seed: number, site: string, day: number): HouseholdResult {
  const rng = seeded(hashStr(`${seed}:${site}:households`));
  const out: HouseholdResult = { couples: 0, children: 0 };
  const age = (r: PersonRow) => ageFrom(r.born_day, day);
  const grown = rows.filter((r) => r.death === null && r.job !== "child" && !celibate(r) && canCourtAt(r.species, age(r)));
  // Who wants to be married at the start, and in what order they choose (seeded).
  const order = grown.map((r) => ({ r, k: rng() })).sort((a, b) => a.k - b.k).map((x) => x.r);
  const want = new Set(order.filter((r) => rng() < marriedShare(age(r))).map((r) => r.id));
  const pool = { female: order.filter((r) => r.gender === "female" && want.has(r.id)), male: order.filter((r) => r.gender === "male" && want.has(r.id)) };
  const byId = new Map(rows.map((r) => [r.id, r]));

  for (const a of order) {
    if (!want.has(a.id) || a.spouse) continue;
    const others = a.gender === "female" ? pool.male : pool.female;
    if (others.length === 0) continue;
    let best: { b: PersonRow; score: number } | null = null;
    for (let k = 0; k < HOUSEHOLDS.meets; k++) {
      const b = others[Math.floor(rng() * others.length)]!;
      if (b.spouse || b.id === a.id || b.species !== a.species) continue;
      if (ageGapTooWide(age(a), age(b))) continue;
      // On day one a couple are of one class: they share a house, and a house sits in its class's part of town (a serf's in the
      // poor end, never on the craft street). Matches across a step of class come later, as people court.
      if (rankOf(a) !== rankOf(b)) continue;
      // A husband a few years older is the common match; the closer in age and class, the better.
      const [h, w] = a.gender === "male" ? [a, b] : [b, a];
      const diff = age(h) - age(w);
      const score = (1 - Math.abs(diff - 3) / 20) * (a.faction && b.faction && a.faction !== b.faction ? 0.7 : 1);
      if (score > 0 && (!best || score > best.score)) best = { b, score };
    }
    if (!best) continue;
    const b = best.b;
    const [husband, wife] = a.gender === "male" ? [a, b] : [b, a];
    husband.spouse = wife.id;
    wife.spouse = husband.id;
    // They live together: in his house, unless she is the one tied to hers.
    if (!tied(wife)) wife.home = husband.home;
    else if (!tied(husband)) husband.home = wife.home;
    out.couples++;
  }

  // Couples who could be parents, wife first: [wife, husband].
  const couples: Array<[PersonRow, PersonRow]> = [];
  for (const r of rows) if (r.gender === "female" && r.spouse && byId.has(r.spouse)) couples.push([r, byId.get(r.spouse)!]);
  const kids = new Map<string, number>();
  const youngestBorn = new Map<string, number>();

  const parentsFor = (child: PersonRow, requireTied: boolean): [PersonRow, PersonRow] | null => {
    const sp = speciesOf(child.species);
    const minGap = sp.adultAge + HOUSEHOLDS.parentAfterAdult;
    const fits = couples.filter(([w, h]) => {
      if (w.species !== child.species) return false;
      const atBirthW = age(w) - age(child);
      const atBirthH = age(h) - age(child);
      if (atBirthW < minGap || atBirthW > LIVES.fertileUntil || atBirthH < minGap) return false;
      if ((kids.get(w.id) ?? 0) >= LIVES.maxChildren) return false;
      // A child is of their parents' class (a slave's child a slave): the father's or the mother's.
      if (child.cls !== w.cls && child.cls !== h.cls) return false;
      return !requireTied || w.home === child.home || h.home === child.home;
    });
    if (fits.length === 0) return null;
    return fits[Math.floor(rng() * fits.length)]!;
  };

  const adopt = (child: PersonRow, w: PersonRow, h: PersonRow, moveIn: boolean) => {
    child.mother = w.id;
    child.father = h.id;
    child.name = withSurname(child.name, surnameOf(h.name));
    if (moveIn && !tied(child)) child.home = h.home;
    kids.set(w.id, (kids.get(w.id) ?? 0) + 1);
    youngestBorn.set(w.id, Math.max(youngestBorn.get(w.id) ?? -Infinity, child.born_day));
    out.children++;
  };

  // Children: their parents, in their house. Those who already live with a couple who fit go to them first.
  for (const child of rows) {
    if (child.death !== null || canCourtAt(child.species, age(child)) || child.mother) continue;
    const p = parentsFor(child, true) ?? parentsFor(child, false);
    if (p) adopt(child, p[0], p[1], true);
  }
  // Some unmarried young adults have living parents too (they keep their own house).
  for (const r of order) {
    if (r.spouse || r.mother || age(r) >= HOUSEHOLDS.grownChildUnder || rng() >= HOUSEHOLDS.grownChildShare) continue;
    const p = parentsFor(r, false);
    if (p) adopt(r, p[0], p[1], false);
  }
  // A small child nobody here can be the parent of was taken in, not born last week: no foundling is under four.
  for (const r of rows) if (!r.mother && age(r) < 4) r.born_day -= 4 * config.daysPerYear;
  // A mother rests after her youngest's birth (so a new world's couples don't all conceive on day one).
  for (const [mother, born] of youngestBorn) {
    const m = byId.get(mother)!;
    m.last_birth = born;
  }
  // A wife with no child here may have lost one, or be only lately wed: her rest is spread over the last year, so a new world
  // doesn't open with every young couple expecting at once.
  for (const [w] of couples) if (w.last_birth === null) w.last_birth = day - Math.floor(rng() * config.family.restDays);
  return out;
}
