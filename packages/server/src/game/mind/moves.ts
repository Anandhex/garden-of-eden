import type { PersonRow } from "../../store/peopleStore.js";
import { CLASS_RANK, type SocialClass } from "@garden-of-eden/shared";
import type { WorldStore } from "../db.js";
import { recordLifeEvent } from "../people/events.js";
import type { Realm, Settlement } from "../realm/types.js";
import { departHouseholds } from "../people/migration.js";
import { outlookOf } from "../people/outlook.js";
import { neighbours } from "../realm/generate.js";
import { lazySites } from "../people/live.js";
import { catchUp } from "../people/world.js";
import { peekEstates } from "../estates/state.js";
import { wageAt } from "../trade/model.js";
import { beliefOf } from "../faith/model.js";
import { addGrievance } from "../chatter/grievance.js";
import { grown } from "../liveness/common.js";
import { mayCourt } from "../lifecourse/state.js";
import { count, inner, MIND, mindDice, mindPart, mindUnit, note, pairKey, placeMind } from "./state.js";

/**
 * Inner life (N98): people who move for a reason (P7, the N80 want to move acted on at last) and lovers the families forbid (D3). Run in a
 * place's week after mindWeek. A household goes as tracked travellers on the road (people/migration.ts `departHouseholds`), with the reason
 * as the journey's purpose; its house is shown shut for a month. Both ends are worked out to yesterday first, as the realm's migration does.
 */

/** Is a place ready to give or take people today (a lazy one brought up to yesterday; one left behind is not used)? */
function ready(store: WorldStore, realm: Realm, site: string, day: number): boolean {
  if (store.people.count(site) === 0) return false;
  if (lazySites().has(site) && store.people.seq(site).stepped > 0) catchUp({ realm, store }, site, day - 1);
  const stepped = store.people.seq(site).stepped;
  return !(stepped > 0 && stepped < day - 1);
}

function go(realm: Realm, store: WorldStore, s: Settlement, to: Settlement, ids: string[], purpose: string, day: number, homes: number[]): number {
  if (!ready(store, realm, to.id, day)) return 0;
  const gone = departHouseholds({ realm, store }, s, to, ids.length, mindDice(realm, "move", s.id, day, ids[0]!), day, { only: new Set(ids), purpose });
  if (gone > 0) {
    s.population = store.people.livingCount(s.id);
    to.population = store.people.livingCount(to.id);
    const pl = placeMind(realm, s.id);
    for (const h of homes) pl.shut.push({ home: h, until: day + 28 });
    if (pl.shut.length > 12) pl.shut.splice(0, pl.shut.length - 12);
  }
  return gone;
}

export function mindMoves(realm: Realm, store: WorldStore, s: Settlement, rows: PersonRow[], day: number): void {
  const m = mindPart(realm);
  const near = neighbours(realm, s.id).filter((n) => !n.fallen && !n.way && n.food > 30).sort((a, b) => b.prosperity - a.prosperity || (a.id < b.id ? -1 : 1));
  if (near.length === 0) return;
  const byId = new Map(rows.map((r) => [r.id, r]));
  const purses = peekEstates(realm)?.purses ?? {};

  // ---- D3 love against the family ----
  const rng = mindDice(realm, "lovers", s.id, day);
  for (const [k, l] of Object.entries(m.lovers)) {
    const a = byId.get(l.a);
    const b = byId.get(l.b);
    if (!a || !b || a.spouse || b.spouse) {
      if (!a && !b) delete m.lovers[k];
      else if ((a && !b) || (!a && b)) delete m.lovers[k];
      continue;
    }
    if (day - l.since < MIND.secretWeeks * 7) continue;
    const u = rng();
    const [husband, wife] = a.gender === "male" ? [a, b] : [b, a];
    const marry = () => {
      store.people.update(husband.id, { spouse: wife.id });
      store.people.update(wife.id, { spouse: husband.id, home: husband.home });
      delete m.oaths[`marry:${a.id}`];
      delete m.oaths[`marry:${b.id}`];
      delete m.lovers[k];
    };
    if (u < MIND.elope) {
      const to = near[Math.floor(rng() * near.length)]!;
      marry();
      const gone = go(realm, store, s, to, [husband.id, wife.id], `eloping to ${to.name}, ${husband.name} and ${wife.name}`, day, []);
      const parent = [wife.father, wife.mother].find((p) => p && byId.has(p));
      recordLifeEvent(realm, store, { kind: "elopement", actor: husband.id, target: wife.id, site: s.id, day, key: `elope:${k}`, details: `${husband.name} and ${wife.name} ran off together to ${to.name}, against their families${parent ? `, and ${byId.get(parent)!.name} rode after them` : ""}`, importance: 5 });
      if (parent) addGrievance(store, { who: parent, against: husband.id, cause: `d:${wife.id}`, weight: 0.4, day });
      m.eloped.push({ names: [husband.name, wife.name], from: s.id, to: to.id, day });
      if (m.eloped.length > 30) m.eloped.splice(0, m.eloped.length - 30);
      count(realm, gone > 0 ? "eloped" : "eloped-wed");
    } else if (u < MIND.elope + MIND.giveIn) {
      marry();
      recordLifeEvent(realm, store, { kind: "marriage", actor: husband.id, target: wife.id, site: s.id, day, key: `${husband.id}+${wife.id}`, details: `${husband.name} married ${wife.name}: the families gave in at last (${l.why})`, importance: 4 });
      count(realm, "families-gave-in");
    } else if (u < MIND.elope + MIND.giveIn + MIND.disown) {
      const who = mindUnit(realm, "disown", k) < 0.5 ? a : b;
      inner(realm, who.id).disowned = day;
      recordLifeEvent(realm, store, { kind: "disowned", actor: who.id, site: s.id, day, key: `disown:${who.id}`, details: `${who.name} was disowned by the family for loving ${who === a ? b.name : a.name}`, importance: 4 });
      delete m.lovers[k];
      count(realm, "disowned");
    }
  }
  // New forbidden lovers: strong affection between two unmarried adults whose families stand apart (rank, faith or a feud of neighbours).
  let found = 0;
  for (const r of rows) {
    if (found >= 1 || r.spouse || r.gender !== "female" || !grown(r, day) || !mayCourt(realm, r.id, day)) continue;
    if (mindUnit(realm, "love-look", r.id, day) > 0.1) continue;
    for (const rel of store.social.relsOf(r.id)) {
      const o = byId.get(rel.b);
      if (!o || rel.affection < 60 || o.spouse || o.gender !== "male" || !grown(o, day)) continue;
      const gap = Math.abs(CLASS_RANK[r.cls as SocialClass] - CLASS_RANK[o.cls as SocialClass]);
      const fa = beliefOf(r)?.faith;
      const fb = beliefOf(o)?.faith;
      const feud = (m.quarrels[pairKey(String(r.father ?? r.id), String(o.father ?? o.id))]?.n ?? 0) >= 2 || (r.father && o.father ? store.social.openBetween(r.father, o.father).length > 0 : false);
      const why = gap >= 2 ? `a ${o.cls} and a ${r.cls}` : fa && fb && fa !== fb ? "of two faiths" : feud ? "their fathers are at odds" : null;
      if (!why) continue;
      const k = pairKey(r.id, o.id);
      if (m.lovers[k]) continue;
      m.lovers[k] = { a: r.id, b: o.id, names: [r.name, o.name], since: day, why };
      m.oaths[`marry:${r.id}`] = { id: `marry:${r.id}`, who: r.id, kind: "marry", to: o.name, toId: o.id, day, due: day + MIND.oathWeeks * 7, site: s.id };
      recordLifeEvent(realm, store, { kind: "secret-love", actor: r.id, target: o.id, site: s.id, day, key: `love:${k}`, details: `${r.name} and ${o.name} have been meeting at night, though their families forbid it (${why})`, importance: 2 });
      count(realm, "forbidden-love");
      found++;
      break;
    }
  }

  // ---- P7 moving for a reason ----
  let moved = 0;
  const seen = new Set<string>();
  const mrng = mindDice(realm, "reasons", s.id, day);
  const best = near[0]!;
  const richest = [...near].sort((a, b) => wageAt(realm, b.id) - wageAt(realm, a.id) || (a.id < b.id ? -1 : 1))[0]!;
  for (const r of [...rows].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (moved >= MIND.movesPerWeek) break;
    if (!grown(r, day) || r.home === null || r.figure || r.cls === "slave" || r.cls === "serf" || seen.has(`${r.home}`)) continue;
    seen.add(`${r.home}`);
    const p = purses[`hh:${s.id}:${r.home}`];
    const i = m.people[r.id];
    const open = store.social.openAgainst(r.id).filter((g) => g.weight >= 0.4 && g.since < day && byId.has(g.who)).length;
    const reason: [string, Settlement] | null =
      p && p.missed >= MIND.fleeMissed && p.debt > p.coin ? ["to escape their debts", near[near.length - 1]!]
      : open >= 2 ? ["to get away from a feud and the shame of it", best]
      : i?.cope === "run" ? ["to get away from it all", best]
      : r.job === "labourer" && wageAt(realm, richest.id) >= wageAt(realm, s.id) * MIND.wageGap ? [`for better pay in ${richest.name}`, richest]
      : outlookOf(r).goal?.kind === "move" && best.prosperity + best.food > s.prosperity + s.food ? [`for a better life in ${best.name}`, best]
      : null;
    if (!reason || mrng() > MIND.moveChance) continue;
    const house = rows.filter((x) => x.home === r.home && !x.figure).map((x) => x.id);
    const gone = go(realm, store, s, reason[1], house, `leaving ${s.name} ${reason[0]}`, day, [r.home]);
    if (gone <= 0) continue;
    recordLifeEvent(realm, store, { kind: "moved-for-reason", actor: r.id, site: s.id, day, key: `reason:${r.id}:${day}`, details: `${r.name}${house.length > 1 ? " and the household" : ""} left ${s.name} ${reason[0]}${reason[0].startsWith("to escape") ? ", leaving the debts behind" : ""}`, importance: 3 });
    count(realm, reason[0].startsWith("to escape") ? "fled-debt" : reason[0].includes("feud") ? "fled-feud" : reason[0].includes("pay") ? "moved-for-pay" : "moved-for-hope");
    note(realm, day, s.id, `${r.name}'s household left ${reason[0]}`);
    moved++;
  }
}
