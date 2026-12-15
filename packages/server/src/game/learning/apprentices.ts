import { config } from "../../config.js";
import { addGrievance } from "../chatter/grievance.js";
import { addRowRenown } from "../office/repute.js";
import { realmNews } from "../realm/log.js";
import { byIdOrder, neighbours, type LeCtx } from "./ctx.js";
import { guildsAt } from "./schools.js";
import { WAYS, WAY_KINDS } from "./ways.js";
import { count, LEARN, learningPart, leUnit, note, placeLe, type Apprenticeship } from "./state.js";

/**
 * E8 apprentices, journeymen and masterpieces (N103). The master and apprentice pairs ambition/day.ts binds (`master_id`) are kept here
 * with their term (five to seven years, by the master) and whether the master is hard. A good master's teaching makes the apprentice
 * better (skill); a hard one may mistreat them (a grievance). Out of their time (their term served, or made a tradesman), they are
 * journeymen: they travel to learn and carry their master's ways (K3) to a neighbouring town; after some weeks the guild (or the elders
 * where there is none) judges their masterpiece: passed, they are masters (skill and renown); failed, they try again in a year. Shown: an
 * apprentice at the master's bench in the workshop, and the masterpiece shown in the guild hall.
 */
export function apprenticesWeek(c: LeCtx): void {
  const { realm, s, day, pl } = c;
  const st = learningPart(realm);
  const Y = config.daysPerYear;
  // ---- Bound pairs: take up new ones ----
  const bound = c.rows.filter((r) => r.job === "apprentice" && r.master_id && c.byId.has(r.master_id)).sort(byIdOrder);
  for (const r of bound) {
    if (st.apprentices[r.id]) continue;
    const term = Math.max(1, LEARN.term() - 1 + Math.floor(leUnit(realm, "term", r.master_id!) * 3));
    st.apprentices[r.id] = { id: r.id, name: r.name, master: r.master_id!, site: s.id, since: day, term, ...(leUnit(realm, "hard", r.master_id!) < 0.15 ? { hard: true } : {}) };
  }
  pl.bench = bound.length;
  const mine = Object.values(st.apprentices).filter((a) => a.site === s.id && !a.judged?.passed).sort(byIdOrder);
  const judges = guildsAt(realm, s.id)[0];
  for (const a of mine) {
    const r = c.byId.get(a.id);
    if (!r) {
      // Gone from the place (moved, away a long while, dead): out of the books unless only away on the road.
      if (!c.store.people.get(a.id) || c.store.people.get(a.id)!.death !== null || c.store.people.get(a.id)!.site !== s.id) delete st.apprentices[a.id];
      continue;
    }
    const master = c.byId.get(a.master);
    // ---- Still bound: taught well or badly ----
    if (a.journeyman === undefined) {
      if (master && r.job === "apprentice") {
        if (!a.hard && (master.skill ?? 0) >= 3 && (r.skill ?? 0) < (master.skill ?? 0) - 1 && leUnit(realm, "taught", a.id, day) < 0.08) {
          const skill = (r.skill ?? 0) + 1;
          c.store.people.update(r.id, { skill });
          r.skill = skill;
          count(realm, "apprentices-taught");
        }
        if (a.hard && leUnit(realm, "abuse", a.id, day) < LEARN.abuse()) {
          c.evt("apprentice-beaten", master.id, `beaten:${a.id}:${day}`, `${master.name} beat their apprentice ${r.name} again; the neighbours heard it`, 2, { target: r.id, why: "a hard master" });
          addGrievance(c.store, { who: r.id, against: master.id, cause: `beaten:${a.id}:${day}`, weight: 0.2, day });
          count(realm, "apprentices-beaten");
        }
      }
      const served = day - a.since >= a.term * Y || r.job !== "apprentice";
      if (!served) continue;
      a.journeyman = day;
      count(realm, "journeymen");
      c.evt("journeyman", r.id, `journeyman:${a.id}`, `${r.name} has served their time with ${master?.name ?? "their master"} and goes as a journeyman to learn the trade elsewhere`, 2);
      // They carry their master's ways to a neighbour that lacks them (taken up there on its own week).
      const way = WAY_KINDS.find((w) => pl.ways[w] && !pl.ways[w]!.secret);
      const to = way ? neighbours(realm, s).find((n) => !placeLe(realm, n.id).ways[way] && !placeLe(realm, n.id).caught) : undefined;
      if (way && to) {
        placeLe(realm, to.id).caught = { way, from: s.id, day };
        note(realm, day, s.id, `${r.name} carried ${WAYS[way].name} to ${to.name} as a journeyman`);
      }
      continue;
    }
    // ---- A journeyman's masterpiece, judged ----
    if (day - a.journeyman < LEARN.journeyWeeks() * 7) continue;
    const passed = (r.skill ?? 0) + leUnit(realm, "masterpiece", a.id, day) * 3 >= 3;
    a.judged = { day, passed };
    pl.masterpiece = { name: r.name, day, passed };
    const by = judges ? `the ${judges.name}` : "the elders";
    if (passed) {
      const skill = Math.max(3, r.skill ?? 0);
      c.store.people.update(r.id, { skill });
      r.skill = skill;
      addRowRenown(realm, c.store, r.id, 2);
      count(realm, "masterpieces-passed");
      c.evt("masterpiece", r.id, `masterpiece:${a.id}`, `${by} judged ${r.name}'s masterpiece and made them a master of the trade`, 3, { why: "years of work" });
      realmNews(realm, day, s.id, "life", `${r.name}'s masterpiece is shown in the hall at ${s.name}: a master now.`, 1, [r.name, s.name]);
    } else {
      count(realm, "masterpieces-failed");
      c.evt("masterpiece-failed", r.id, `failed:${a.id}:${day}`, `${by} turned down ${r.name}'s masterpiece; they must try again next year`, 2);
      // Another year as a journeyman.
      a.journeyman = day + Y - LEARN.journeyWeeks() * 7;
      delete (a as Partial<Apprenticeship>).judged;
    }
  }
}
