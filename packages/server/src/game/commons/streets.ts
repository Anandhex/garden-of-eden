import { temperOf } from "../chatter/person.js";
import { fastOn } from "../devotion/state.js";
import { faithOfPlace } from "../faith/model.js";
import { feastOn } from "../feasts/day.js";
import { realmNews } from "../realm/log.js";
import { ageOf } from "../liveness/common.js";
import { byIdOrder, neighbours, POOR, type CoCtx } from "./ctx.js";
import { clamp, COM, coUnit, count, note, standingOf } from "./state.js";

const BUSY = new Set(["town", "city", "capital"]);
/** What the hawkers cry. */
export const CRIES = ["Hot pies! Hot pies!", "Fresh herring, fresh!", "Ribbons and pins, ribbons and pins!", "Knives to grind!", "Sweet apples, a penny a dozen!", "Rags and bones!"];

/**
 * D6 street life (N104), a place's week, from the people really there: performers are young folk of the poorer sort who juggle and sing
 * for pennies (how many, by the dice and how busy the place is; more on a feast week), hawkers are the place's stallholders crying their
 * wares, a procession goes through at a feast or the start of a fast. A brawl outside the tavern between two hot-tempered young men is
 * likelier where the place has a bitter neighbour (V1) or it is a feast; bruises, never a death. In a busy town a child may be lost in the
 * crowd and found by evening. Shown: jugglers, a hawker's cry, a procession, a brawl outside the tavern, a crying child.
 */
export function streetsWeek(c: CoCtx): void {
  const { realm, s, day, pl } = c;
  const busy = BUSY.has(s.kind);
  const feast = Array.from({ length: 7 }, (_, k) => feastOn(day + k)).find((f) => f !== null) ?? null;
  const faith = faithOfPlace(realm, s.id);
  const fastStarts = fastOn(realm, faith, day + 6) && !fastOn(realm, faith, day - 1);
  const young = c.adults.filter((r) => ageOf(r, day) < 30);
  const performers = young
    .filter((r) => POOR.has(r.cls) && ["labourer", "porter", "beggar", "washer"].includes(r.job))
    .filter((r) => coUnit(realm, "perform", r.id, day) < (busy ? 0.08 : 0.03) * (feast ? 2 : 1))
    .sort(byIdOrder)
    .slice(0, 3);
  const hawkers = c.adults.filter((r) => r.job === "stallholder").length;
  pl.street = { performers: performers.length, hawkers: Math.min(6, hawkers), procession: !!feast || fastStarts };
  if (performers[0] && coUnit(realm, "show", s.id, day) < 0.3) {
    count(realm, "street-shows");
    c.evt("street-show", performers[0].id, `show:${s.id}:${day}`, `${performers[0].name} juggled and sang in the streets of ${s.name} and went home with a hatful of pennies`, 1, { witnesses: performers.slice(1).map((r) => r.id) });
  }
  // A brawl outside the tavern.
  if (pl.brawl && day - pl.brawl.day > 14) delete pl.brawl;
  const bitter = Math.max(0, ...neighbours(realm, s).map((n) => -standingOf(realm, s.id, n.id)));
  const hot = young.filter((r) => r.gender === "male" && temperOf(r).temper > 0.6).sort((a, b) => coUnit(realm, "brawler", a.id, day) - coUnit(realm, "brawler", b.id, day) || byIdOrder(a, b));
  if (hot.length >= 2 && ((s.buildings.inn ?? 0) > 0 || s.kind !== "hamlet") && coUnit(realm, "brawl", s.id, day) < clamp(COM.brawl() * (1 + bitter + (feast ? 1 : 0)), 0, 0.5)) {
    const [a, b] = [hot[0]!, hot[1]!];
    pl.brawl = { day, a: a.name, b: b.name };
    count(realm, "street-brawls");
    note(realm, day, s.id, `${a.name} and ${b.name} came to blows outside the tavern`);
    c.evt("street-brawl", a.id, `brawl:${s.id}:${day}`, `${a.name} and ${b.name} came to blows outside the tavern in ${s.name}; both went home bloodied`, 1, { target: b.id, why: "drink and hot tempers" });
  }
  // A child lost in a busy town's streets, found by evening.
  if (pl.lost && day - pl.lost.day > 14) delete pl.lost;
  if (busy) {
    const child = c.children.filter((r) => ageOf(r, day) >= 3 && ageOf(r, day) <= 8).sort((a, b) => coUnit(realm, "lost-who", a.id, day) - coUnit(realm, "lost-who", b.id, day) || byIdOrder(a, b))[0];
    if (child && coUnit(realm, "lost", s.id, day) < COM.lost() * (feast ? 2 : 1)) {
      pl.lost = { day, name: child.name };
      count(realm, "children-lost");
      const parent = (child.mother && c.byId.get(child.mother)) || (child.father && c.byId.get(child.father)) || null;
      c.evt("child-lost", parent ? parent.id : child.id, `lost:${s.id}:${day}`, `${child.name} was lost in the crowds of ${s.name} and found by evening${parent ? `, ${parent.name} beside themselves until then` : ""}`, 1, parent ? { target: child.id } : {});
      if (feast && coUnit(realm, "lost-news", s.id, day) < 0.2) realmNews(realm, day, s.id, "life", `A child was lost in the feast-day crowds of ${s.name}, and found by the watch at dusk.`, 1, [s.name]);
    }
  }
}
