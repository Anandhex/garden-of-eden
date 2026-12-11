import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import { unitFor } from "../dice.js";
import { LIFE } from "./state.js";

/**
 * Births and child deaths (N93: F9 period-real child deaths, M2 childbirth, F6 names by custom), the parts the life step (people/step.ts)
 * asks for. Pure: what they read is the family's own rows and the place's conditions of the day.
 *
 * The numbers (F9): small children's illness is raised toward period rates and weighted by the family's station (CHILD_POVERTY): under two
 * 0.035 a year becomes about 0.07 (times 1.1 for a commoner), two to four 0.006 becomes 0.02. With crowding, filth (N71) and hunger, which
 * already scale with it, about one child in five dies before five (one in four in a poor, dirty, hungry place), where one in twelve did.
 * Conception rises by 15% (0.2 to 0.23 a year), twins add 1.5% of births and stillbirths take 3%: births rise by about 13%, and the
 * children who live past five stay within 2% of what they were, so the realm grows as it did (N22 population band, N25 rates).
 */

/** A mother's chance of dying in childbed: the base, by whether a midwife is at hand, worse with hunger and filth. */
export function childbirthOdds(base: number, midwife: boolean, famine: number, squalor: number): number {
  return base * (midwife ? LIFE.midwife : LIFE.noMidwife) * (1 + 0.5 * Math.min(1, famine)) * (1 + 0.4 * Math.min(1, squalor));
}

const given = (name: string | undefined): string | null => (name ? (name.split(" ")[0] ?? null) : null);

/**
 * A child's name by custom (F6): after a child of the same sex the family lost (about half the time), else after a grandparent of the same
 * sex (a third of the time), else null (the culture's roll). Seeded by the mother and the day.
 */
export function customName(
  seed: number,
  mother: PersonRow,
  father: PersonRow | null,
  gender: "female" | "male",
  day: number,
  row: (id: string) => PersonRow | null,
  childrenOf: (id: string) => PersonRow[],
): string | null {
  const u = unitFor(seed, "life-name", mother.id, day, gender);
  const lost = childrenOf(mother.id).filter((c) => c.death !== null && c.gender === gender && day - c.born_day < 20 * config.daysPerYear);
  if (lost.length > 0 && u < 0.5) return given(lost[lost.length - 1]!.name);
  if (u < 0.5 + 0.33) {
    const grand = [father?.father, father?.mother, mother.father, mother.mother]
      .map((id) => (id ? row(id) : null))
      .filter((g): g is PersonRow => !!g && g.gender === gender);
    if (grand.length > 0) return given(grand[Math.floor(unitFor(seed, "life-name-who", mother.id, day) * grand.length)]!.name);
  }
  return null;
}
