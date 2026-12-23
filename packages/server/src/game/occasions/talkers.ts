import { suits, takesOn, taskHours, type CrowdTask, type Townsperson } from "@garden-of-eden/shared";
import type { WorldStore } from "../db.js";
import type { PlaceId } from "../places.js";
import type { Realm } from "../realm/types.js";
import type { Plan } from "../schedule.js";
import { rowOfTalker } from "../office/words.js";
import { weatherAtSite } from "../weather.js";
import { occasionsAt } from "./day.js";
import { shortToday } from "../table/larder.js";
import { years } from "./model.js";

/** Where a talking character is when they are at something; places they have no ground of their own for are the square. */
function placeFor(at: string, home: number | null): PlaceId | null {
  if (at === "gaol") return null;
  if (at === "home" || at === "in" || at === `b:${home}`) return "home";
  if (at === "inn") return "inn";
  if (at === "gate" || at === "fields" || at === "stage:barricade") return "gate";
  return at === "work" ? null : "square";
}

/**
 * What the day asks of a talking character at an hour (N122): the same tasks as everyone else in their place, so they too bake for the feast,
 * stand at a grave, or are found at the market instead of keeping one timetable all year. A thing counts for an hour if it fills half of it.
 */
export function askedOf(realm: Realm, store: WorldStore, id: string, day: number, hour: number): Plan | null {
  const r = rowOfTalker(realm, store, id);
  if (!r || r.death !== null || r.away) return null;
  const p = { id: r.id, age: years(r, day), home: r.home ?? -1, faction: r.faction, job: r.job, cls: r.cls, gender: r.gender } as unknown as Townsperson;
  const weather = weatherAtSite(realm, r.site, day);
  const half = hour * 60 + 30;
  const doing = (t: CrowdTask): Plan | null => {
    // A household's chore falls to someone else of the house.
    if (t.one || !suits(p, t) || !takesOn(p, t, day, { weather })) return null;
    const [from, to] = taskHours(p, t, day);
    const place = from <= half && half < to ? placeFor(t.at, r.home) : null;
    return place ? { activity: t.hold && place !== "inn" ? "work" : "socialise", place, why: t.doing } : null;
  };
  for (const t of occasionsAt(realm, store, r.site, day).tasks) {
    const plan = doing(t);
    if (plan) return plan;
  }
  // Nothing at home to eat, and coin for a meal (N128): dinner and supper are at the inn.
  if ((hour === 12 || hour === 19) && r.home !== null && !["guard", "innkeeper", "server"].includes(r.job)) {
    const short = shortToday(realm, r.site, day)?.[r.home];
    if (short?.bare && !short.broke && (realm.settlements[r.site]?.buildings.inn ?? 0) > 0) return { activity: "eat", place: "inn", why: "nothing in the larder at home" };
  }
  return null;
}
