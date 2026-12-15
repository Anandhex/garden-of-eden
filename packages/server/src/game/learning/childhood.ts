import { config } from "../../config.js";
import { adjustRel } from "../chatter/rel.js";
import { ageOf } from "../liveness/common.js";
import { byIdOrder, HIGH, type LeCtx } from "./ctx.js";
import { count, LEARN, leUnit } from "./state.js";

/**
 * F8 childhood (N103). Children play, and from six do chores by their family's class: the high-born and merchants' children play and go to
 * school (K1), common children carry water and mind the geese, and at twelve or so go to a master (E8; ambition/day.ts binds them).
 * Children of an age who play together grow fond of each other (or come to blows), and what they feel is kept into their grown lives (N37
 * feelings: P5 friendships and N90 rivalries are made from them). Shown: children playing in the streets by day, carrying water from the
 * well, herding geese.
 */
export function childhoodWeek(c: LeCtx): void {
  const { realm, s, day, pl } = c;
  const kids = c.children.filter((r) => r.job === "child" || r.job === "apprentice" || ageOf(r, day) < 14).sort(byIdOrder);
  if (kids.length === 0) {
    delete pl.kids;
    return;
  }
  const out = { play: 0, water: 0, geese: 0, school: 0, apprenticed: 0 };
  for (const r of kids) {
    const age = ageOf(r, day);
    if (r.job === "apprentice") out.apprenticed++;
    else if (HIGH.has(r.cls) || r.cls === "merchant" || age < 6) out.play++;
    else if (s.kind === "hamlet" || s.kind === "village" ? leUnit(realm, "chore", r.id) < 0.5 : leUnit(realm, "chore", r.id) < 0.8) out.water++;
    else out.geese++;
  }
  out.school = Math.min(pl.school?.pupils ?? 0, kids.length);
  pl.kids = out;
  // ---- Friends and enemies of an age ----
  const players = kids.filter((r) => ageOf(r, day) >= 5 && r.job !== "apprentice");
  const order = players.slice().sort((a, b) => leUnit(realm, "playmate", a.id, day) - leUnit(realm, "playmate", b.id, day));
  let pairs = 0;
  for (let i = 0; i + 1 < order.length && pairs < 4; i += 2) {
    const a = order[i]!;
    const b = order.slice(i + 1).find((x) => Math.abs(x.born_day - a.born_day) <= 3 * config.daysPerYear);
    if (!b) continue;
    pairs++;
    const enemies = leUnit(realm, "fall-out", a.id, b.id, day) < 0.15;
    const d = (enemies ? -1 : 1) * LEARN.friends() * 20;
    const ab = adjustRel(c.store, a.id, b.id, { affection: d }, day);
    adjustRel(c.store, b.id, a.id, { affection: d }, day);
    if (!enemies && ab.affection >= 40 && ab.affection - d < 40) {
      c.evt("childhood-friends", a.id, `kidfriends:${a.id < b.id ? a.id : b.id}:${a.id < b.id ? b.id : a.id}`, `${a.name} and ${b.name} are always together, the best of friends since they were small`, 2, { target: b.id });
      count(realm, "childhood-friends");
    } else if (enemies && ab.affection <= -30 && ab.affection - d > -30) {
      c.evt("childhood-enemies", a.id, `kidfoes:${a.id < b.id ? a.id : b.id}:${a.id < b.id ? b.id : a.id}`, `${a.name} and ${b.name} can't be in the same street without a fight`, 1, { target: b.id });
      count(realm, "childhood-enemies");
    }
  }
}
