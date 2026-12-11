import type { PersonRow } from "../../store/peopleStore.js";
import { CLASS_RANK, type SocialClass } from "@garden-of-eden/shared";
import type { WorldStore } from "../db.js";
import { recordLifeEvent } from "../people/events.js";
import type { Realm, Settlement } from "../realm/types.js";
import { NEUTRAL_DAY, type SiteDay } from "../people/conditions.js";
import { temperOf } from "../chatter/person.js";
import { addGrievance } from "../chatter/grievance.js";
import { outlookOf } from "../people/outlook.js";
import { mourningOf } from "../lifecourse/state.js";
import { peekEstates } from "../estates/state.js";
import { beliefCell, beliefOf } from "../faith/model.js";
import { grown } from "../liveness/common.js";
import { speciesOf } from "../../world/species.js";
import { ageFrom } from "../people/rules.js";
import { clamp, count, inner, MIND, mindDice, mindPart, mindUnit, note, pairKey, placeMind, r2, strongestHabit, type Cope, type HabitKind, type Inner, type Madness } from "./state.js";

/**
 * Inner life (N98), a place's week: strain weighed and coped with (P1), habits grown, paid for and beaten (P3), minds turned by a shock
 * (P4), friends made, sworn and broken (P5), oaths kept or broken (P9), faith that moves with life (P10), a neighbours' quarrel (D1),
 * envy of the neighbours (D2), circles of regulars (D5) and gifts handed down in the blood (M1). Moving for a reason and lovers against the
 * family are moves.ts. Rows are the place's people as of yesterday (liveness `homeRows`); memories read are of days before today.
 */
export function mindWeek(realm: Realm, store: WorldStore, s: Settlement, rows: PersonRow[], day: number): void {
  const m = mindPart(realm);
  const pl = placeMind(realm, s.id);
  pl.week = day;
  pl.shut = pl.shut.filter((x) => x.until > day);
  if (pl.oath && day - pl.oath.day > 7) delete pl.oath;
  if (pl.quarrel && day - pl.quarrel.day > 7) delete pl.quarrel;
  const byId = new Map(rows.map((r) => [r.id, r]));
  const adults = rows.filter((r) => grown(r, day));
  const sd = store.people.siteDay<SiteDay>(s.id, day - 1) ?? NEUTRAL_DAY;
  const purses = peekEstates(realm)?.purses ?? {};
  const purseOf = (r: PersonRow) => (r.home === null ? undefined : purses[`hh:${s.id}:${r.home}`]);
  // Memories of the past week (made before today): who was shamed or hurt, who had a shock of 9 or more.
  const shamed = store.book.wronged(day - 7, day);
  const shocked = new Set<string>();
  for (let d = day - 7; d < day; d++) for (const id of store.book.shockedOn(d, 9)) shocked.add(id);
  const evt = (kind: Parameters<typeof recordLifeEvent>[2]["kind"], actor: string, key: string, details: string, importance: number, target?: string) =>
    recordLifeEvent(realm, store, { kind, actor, site: s.id, day, key, details, importance, ...(target ? { target } : {}) });

  // ---- D2 envy: the richest household of each class is envied by the poorest of it ----
  const byClass = new Map<string, PersonRow[]>();
  for (const r of adults) if (r.home !== null && purseOf(r)) byClass.set(r.cls, [...(byClass.get(r.cls) ?? []), r]);
  const envious = new Map<string, { of: PersonRow; thing: string }>();
  for (const [, group] of [...byClass].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (group.length < 4) continue;
    const sorted = [...group].sort((a, b) => purseOf(b)!.coin - purseOf(a)!.coin || (a.id < b.id ? -1 : 1));
    const top = sorted[0]!;
    const tp = purseOf(top)!;
    if (tp.coin < 20) continue;
    const thing = tp.ox ? "new ox" : top.shop !== null ? "busy shop" : tp.coin > 80 ? "new roof" : "full larder";
    for (const r of sorted.slice(-Math.max(1, Math.floor(sorted.length / 6)))) if (r.home !== top.home && purseOf(r)!.coin < tp.coin / 4) envious.set(r.id, { of: top, thing });
  }

  // ---- P5 who has friends here (before the strain: friends ease it) ----
  const friendCount = new Map<string, number>();
  for (const f of Object.values(m.friends)) {
    if (byId.has(f.a) && byId.has(f.b)) {
      friendCount.set(f.a, (friendCount.get(f.a) ?? 0) + 1);
      friendCount.set(f.b, (friendCount.get(f.b) ?? 0) + 1);
    }
  }
  const circleIds = new Set(pl.circles.flatMap((c) => c.ids));

  // ---- P1 strain, P3 habits, P4 madness, P10 faith, person by person ----
  const innkeeper = rows.find((r) => r.job === "innkeeper" && r.home !== null);
  for (const r of adults) {
    const i = inner(realm, r.id);
    const t = temperOf(r);
    const p = purseOf(r);
    const mourn = mourningOf(realm, r.id, day);
    const belief = beliefOf(r);
    const devotion = belief?.devotion ?? 0;
    const elder = ageFrom(r.born_day, day) >= speciesOf(r.species).elderAge;
    const causes: Array<[string, number]> = [
      ["hunger", MIND.hunger * sd.famine * (CLASS_RANK[r.cls as SocialClass] <= 2 ? 1 : 0.5)],
      ["debt", p && p.debt > 0 ? MIND.debt * Math.min(2, p.debt / Math.max(5, p.coin + 5)) : 0],
      ["missed payments", p ? MIND.missed * Math.min(3, p.missed) : 0],
      ["grief", mourn ? MIND.grief : 0],
      ["overwork", !elder && (r.job === "labourer" || r.job === "serf" || r.job === "slave" || r.job === "miner") ? MIND.overwork : 0],
      ["fear", sd.raided || sd.besieged ? MIND.fear : sd.atWar || sd.beasts ? MIND.fear * 0.4 : sd.plague > 0 ? MIND.fear * 0.5 : 0],
      ["humiliation", shamed.has(r.id) ? MIND.shamed : 0],
      ["envy", envious.has(r.id) ? MIND.envy : 0],
      ["the drink", (i.habits?.drink ?? 0) >= MIND.strong ? 0.05 : 0],
    ];
    const eases = MIND.friends * Math.min(2, friendCount.get(r.id) ?? 0) + MIND.faith * devotion + (circleIds.has(r.id) ? MIND.circle : 0) + (elder ? 0.03 : 0);
    const push = causes.reduce((a, [, v]) => a + v, 0);
    const was = i.s;
    i.s = r2(clamp(was * MIND.keep + push - eases));
    i.w = day;
    const top = causes.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])[0];
    if (top) i.why = top[0];
    else delete i.why;
    if (envious.has(r.id)) {
      const e = envious.get(r.id)!;
      if (!i.envy || i.envy.of !== e.of.id) {
        i.envy = { of: e.of.id, ofName: e.of.name, thing: e.thing };
        if (mindUnit(realm, "envy-news", r.id, day) < 0.3) evt("envy", r.id, `envy:${r.id}:${e.of.id}`, `${r.name} looks long at ${e.of.name}'s ${e.thing}`, 1, e.of.id);
        count(realm, "envy");
      }
    } else delete i.envy;

    // Coping, by temperament, once strain is high.
    if (i.s >= MIND.cope && !i.cope) {
      const u = mindUnit(realm, "cope", r.id, day);
      const ways: Array<[Cope, number]> = [
        ["drink", 0.3 + 0.3 * (1 - t.honesty)],
        ["pray", 0.2 + 0.8 * devotion],
        ["fight", 0.1 + 0.6 * t.temper],
        ["work", 0.15 + 0.4 * (t.pride ?? 0.5)],
        ["run", r.spouse ? 0.05 : 0.15],
        ["break", 0.08],
      ];
      const total = ways.reduce((a, [, w]) => a + w, 0);
      let at = u * total;
      i.cope = ways.find(([, w]) => (at -= w) < 0)?.[0] ?? "work";
      const words: Record<Cope, string> = { drink: "has taken to the drink to get through", pray: "has gone to the temple every night", fight: "has been quick to pick a fight", work: "works from dark to dark and will not stop", run: "talks of getting away from here", break: "broke down and cannot work" };
      evt("strain", r.id, `strain:${r.id}:${day}`, `${r.name} ${words[i.cope]} (${i.why ?? "the strain"})`, i.cope === "break" ? 3 : 2);
      count(realm, `cope-${i.cope}`);
    } else if (i.cope && i.s < MIND.cope - 0.25) delete i.cope;

    // ---- P3 habits: grow under strain (the coping and the temperament pick which), cost coin, beaten by faith, family or a shock ----
    const habits = (i.habits ??= {});
    const start: HabitKind | null = i.cope === "drink" ? (t.greed > 0.6 ? "dice" : "drink") : i.cope === "break" && mindUnit(realm, "herbs", r.id) < 0.4 ? "herbs" : null;
    if (start && !habits[start]) {
      habits[start] = 0.2;
      evt("habit", r.id, `habit:${r.id}:${start}`, `${r.name} has taken to ${start === "dice" ? "the dice at the inn" : start === "herbs" ? "the dream-herbs" : "the drink"}`, 2);
      count(realm, `habit-${start}`);
    }
    for (const k of Object.keys(habits) as HabitKind[]) {
      const v = habits[k]!;
      const fed = i.s >= 0.5 && (i.cope === "drink" || i.cope === "break" || v >= MIND.strong);
      habits[k] = r2(clamp(fed ? v + MIND.grow * i.s : v - MIND.fade));
      if (habits[k]! <= 0.05) delete habits[k];
    }
    const h = strongestHabit(i);
    if (h && p && innkeeper) {
      const cost = Math.round(MIND.cost[h.kind]! * h.v);
      const inn = purses[`hh:${s.id}:${innkeeper.home}`];
      if (cost > 0 && inn && innkeeper.home !== r.home) {
        // Coin moves from the drinker's household to the innkeeper's; short of it, it is owed (to the inn).
        const paid = Math.min(cost, Math.max(0, p.coin));
        p.coin -= paid;
        inn.coin += paid;
        if (paid < cost) {
          p.debt += cost - paid;
          p.lender ??= `hh:${s.id}:${innkeeper.home}`;
        }
      }
    }
    if (h && h.v >= MIND.strong) {
      i.strongWeeks = (i.strongWeeks ?? 0) + 1;
      if (r.spouse && i.strongWeeks === 12) {
        const sp = byId.get(r.spouse);
        if (sp) {
          const ev = evt("habit", sp.id, `sour:${r.id}:${sp.id}`, `${sp.name}'s marriage to ${r.name} has gone sour over the ${h.kind === "dice" ? "gambling" : h.kind}`, 3, r.id);
          addGrievance(store, { who: sp.id, against: r.id, cause: `e:${ev.id}`, weight: 0.3, day });
          count(realm, "marriage-soured");
        }
      }
    } else i.strongWeeks = 0;
    if (h) {
      const u = mindUnit(realm, "beat", r.id, day);
      const why = devotion >= 0.7 && u < MIND.beatFaith ? "the faith" : r.spouse && u < MIND.beatFaith + MIND.beatFamily ? "the family" : shocked.has(r.id) && u < 0.2 ? "a shock" : null;
      if (why) {
        delete habits[h.kind];
        evt("habit-beaten", r.id, `beaten:${r.id}:${h.kind}:${day}`, `${r.name} gave up the ${h.kind === "dice" ? "dice" : h.kind}, by ${why}`, 2);
        count(realm, "habit-beaten");
      }
    }
    if (Object.keys(habits).length === 0) delete i.habits;

    // ---- P4 madness after a shock of 9 or more ----
    if (!i.mad && shocked.has(r.id) && mindUnit(realm, "mad", r.id, day) < MIND.madness * (1 + i.s)) {
      const u = mindUnit(realm, "mad-kind", r.id);
      const kind: Madness = devotion >= 0.6 || u < 0.25 ? "holy" : u < 0.6 ? "withdrawn" : "raving";
      i.mad = { kind, since: day };
      evt("madness", r.id, `mad:${r.id}`, `${r.name}'s mind has turned since the shock: ${kind === "holy" ? "they see visions and speak of the gods" : kind === "withdrawn" ? "they will not speak to anyone" : "they rave in the street"}`, 4);
      count(realm, `mad-${kind}`);
    } else if (i.mad) {
      if (mindUnit(realm, "heal", r.id, day) < MIND.heal) {
        delete i.mad;
        count(realm, "mad-healed");
      } else if (i.mad.kind !== "withdrawn" && mindUnit(realm, "odd", r.id, day) < MIND.odd) {
        const seen: "fear" | "pity" | "worship" = i.mad.kind === "holy" && devotionHere(rows) >= 0.5 ? "worship" : i.mad.kind === "raving" ? "fear" : "pity";
        i.mad.seen = seen;
        pl.madSeen = seen;
        evt("mad-act", r.id, `odd:${r.id}:${day}`, i.mad.kind === "holy" ? `${r.name} preached in the square, and ${seen === "worship" ? "a crowd knelt to hear" : "people kept away"}` : `${r.name} wandered off the paths raving, and folk ${seen === "fear" ? "barred their doors" : "brought them home"}`, 2);
        count(realm, "mad-acts");
      }
    }

    // ---- P10 faith that changes with life ----
    if (belief) {
      let d = 0;
      let why = "";
      if (mourn?.kind === "child" && devotion >= 0.5 && mourn.since >= day - 7) {
        d = MIND.childLost;
        why = `${mourn.for} died for all the prayers`;
      } else if (i.cope === "pray") {
        d = MIND.prayed;
        why = "the temple was all that held them up";
      }
      // A spouse here of another faith: the one less devout may come over (a conversion that follows a marriage).
      const sp = r.spouse ? byId.get(r.spouse) : undefined;
      const sb = sp ? beliefOf(sp) : null;
      if (sb && sb.faith !== belief.faith && sb.devotion > devotion + 0.2 && mindUnit(realm, "convert", r.id, day) < MIND.convert) {
        store.people.update(r.id, { faith: beliefCell(sb.faith, Math.max(0.3, devotion)) });
        i.faith = { way: "converted", why: `came over to ${sp!.name}'s faith`, day };
        evt("faith-changed", r.id, `convert:${r.id}:${day}`, `${r.name} came over to ${sp!.name}'s faith`, 3, sp!.id);
        count(realm, "faith-converted");
      } else if (d !== 0) {
        store.people.update(r.id, { faith: beliefCell(belief.faith, devotion + d) });
        if (Math.abs(d) >= 0.2 || (devotion < 0.7 && devotion + d >= 0.7)) {
          i.faith = { way: d > 0 ? "up" : "down", why, day };
          evt("faith-changed", r.id, `faith:${r.id}:${day}`, d > 0 ? `${r.name} has grown devout: ${why}` : `${r.name} has lost the faith: ${why}`, 3);
          count(realm, d > 0 ? "faith-up" : "faith-down");
        }
      }
    }
  }

  // ---- P5 friendships: strong affection between two adults here makes named friends; a grievance between them breaks it ----
  let made = 0;
  const rng = mindDice(realm, "friends", s.id, day);
  for (const r of [...adults].sort((a, b) => mindUnit(realm, "fr", a.id, day) - mindUnit(realm, "fr", b.id, day)).slice(0, 60)) {
    if (made >= MIND.friendsPerWeek) break;
    if ((friendCount.get(r.id) ?? 0) >= 2) continue;
    for (const rel of store.social.relsOf(r.id)) {
      if (rel.affection < MIND.friendAffection || rel.b === r.spouse || !byId.has(rel.b) || !grown(byId.get(rel.b)!, day)) continue;
      const k = pairKey(r.id, rel.b);
      if (m.friends[k] || rng() > 0.5) continue;
      const o = byId.get(rel.b)!;
      const [a, b] = r.id < o.id ? [r, o] : [o, r];
      m.friends[k] = { a: a.id, b: b.id, names: [a.name, b.name], since: day };
      evt("friendship", r.id, `friends:${k}`, `${r.name} and ${o.name} are fast friends now`, 2, o.id);
      count(realm, "friends-made");
      made++;
      break;
    }
  }
  for (const [k, f] of Object.entries(m.friends)) {
    const a = byId.get(f.a);
    const b = byId.get(f.b);
    if (!a || !b) {
      if (k.startsWith(`t_${s.id}_`) && (store.people.get(f.a)?.death || store.people.get(f.b)?.death)) delete m.friends[k];
      continue;
    }
    const broken = store.social.openBetween(a.id, b.id).length > 0 || store.social.openBetween(b.id, a.id).length > 0;
    if (broken) {
      const [who, by] = store.social.openBetween(a.id, b.id).length > 0 ? [a, b] : [b, a];
      delete m.friends[k];
      evt("friendship-broken", by.id, `unfriend:${k}:${day}`, `${who.name} will not speak to ${by.name} now: a friend's betrayal`, 3, who.id);
      count(realm, "friends-broken");
      continue;
    }
    if (!f.sworn && day - f.since >= MIND.swornWeeks * 7 && mindUnit(realm, "sworn", k) < 0.4) {
      f.sworn = true;
      count(realm, "sworn-companions");
      note(realm, day, s.id, `${f.names[0]} and ${f.names[1]} swore to stand by each other`);
    }
    // A friend in debt is lent coin by one who has it (household to household; never minted).
    const pa = purseOf(a);
    const pb = purseOf(b);
    for (const [need, give] of [
      [pa, pb],
      [pb, pa],
    ] as const) {
      if (need && give && need !== give && need.debt > 0 && need.coin < 5 && give.coin > 40) {
        const lend = Math.min(need.debt, Math.floor(give.coin / 5));
        give.coin -= lend;
        need.coin += lend;
        f.lent = (f.lent ?? 0) + lend;
        count(realm, "friends-lent");
      }
    }
  }

  // ---- P9 oaths: vows of revenge sworn from the review's want; kept when acted on, broken when the weeks run out ----
  for (const r of adults) {
    const o = outlookOf(r);
    const id = `revenge:${r.id}`;
    if (o.goal?.kind === "avenge" && !m.oaths[id] && mindUnit(realm, "vow", r.id, o.goal.since) < 0.3) {
      m.oaths[id] = { id, who: r.id, kind: "revenge", to: o.goal.target ?? "someone", ...(o.goal.target && store.people.get(o.goal.target) ? { toId: o.goal.target } : {}), day, due: day + MIND.oathWeeks * 7, site: s.id };
      pl.oath = { at: "temple", day };
      evt("oath", r.id, id, `${r.name} swore before the temple to have revenge`, 3);
      count(realm, "oaths-sworn");
    }
  }
  for (const o of Object.values(m.oaths)) {
    if (o.site !== s.id) continue;
    const r = byId.get(o.who);
    if (!r) {
      if (store.people.get(o.who)?.death) delete m.oaths[o.id];
      continue;
    }
    const i = inner(realm, r.id);
    const goal = outlookOf(r).goal;
    const kept = o.kind === "revenge" ? !!goal?.acted : o.kind === "marry" ? !!r.spouse && r.spouse === o.toId : o.kind === "shrine" ? !strongestHabit(i) : false;
    if (kept) {
      i.honour = r2(clamp((i.honour ?? 0) + 0.2, -1, 1));
      evt("oath-kept", r.id, `kept:${o.id}`, `${r.name} kept the oath sworn ${o.kind === "shrine" ? "at the shrine" : o.kind === "marry" ? `to marry ${o.to}` : "for revenge"}`, 2);
      count(realm, "oaths-kept");
      delete m.oaths[o.id];
    } else if (day >= o.due) {
      i.honour = r2(clamp((i.honour ?? 0) - 0.4, -1, 1));
      const ev = evt("oath-broken", r.id, `broken:${o.id}`, `${r.name} broke an oath sworn ${o.kind === "shrine" ? "at the shrine" : o.kind === "marry" ? `to marry ${o.to}` : `against ${o.to}`}, and is called oathbreaker behind their back`, 4, o.toId);
      if (o.toId && byId.has(o.toId)) addGrievance(store, { who: o.toId, against: r.id, cause: `e:${ev.id}`, weight: 0.4, day });
      count(realm, "oaths-broken");
      delete m.oaths[o.id];
    }
  }
  // A drinker who prays vows at the shrine to give it up.
  for (const r of adults) {
    const i = m.people[r.id];
    const id = `shrine:${r.id}`;
    if (i?.cope === "pray" && strongestHabit(i) && !m.oaths[id]) {
      m.oaths[id] = { id, who: r.id, kind: "shrine", to: "the shrine", day, due: day + MIND.oathWeeks * 7, site: s.id };
      pl.oath = { at: "temple", day };
      evt("oath", r.id, id, `${r.name} vowed at the shrine to give up the ${strongestHabit(i)!.kind}`, 2);
      count(realm, "oaths-sworn");
    }
  }

  // ---- D1 everyday trouble: a quarrel or two between neighbours over small things; the same two again and again makes a grudge ----
  const homes = new Map<number, PersonRow>();
  for (const r of adults) if (r.home !== null && !homes.has(r.home)) homes.set(r.home, r);
  const homeList = [...homes.keys()].sort((a, b) => a - b);
  const qn = Math.min(3, Math.floor((rows.length * MIND.quarrelsPer100) / 100 + mindUnit(realm, "quarrels", s.id, day)));
  const what = ["a borrowed tool not given back", "a goat in the neighbour's garden", "a fence moved in the night", "a debt of a few coppers", "a promise to help with the roof, broken", "the muck heap by the door", "a dog that will not stop barking"];
  const qrng = mindDice(realm, "quarrel", s.id, day);
  for (let q = 0; q < qn && homeList.length >= 2; q++) {
    const at = Math.floor(qrng() * (homeList.length - 1));
    const a = homes.get(homeList[at]!)!;
    const b = homes.get(homeList[at + 1]!)!;
    const thing = what[Math.floor(qrng() * what.length)]!;
    const k = pairKey(a.id, b.id);
    const qq = (m.quarrels[k] ??= { n: 0, day });
    qq.n++;
    qq.day = day;
    const ev = evt("quarrel", a.id, `quarrel:${k}:${day}`, `${a.name} and ${b.name} quarrelled over ${thing}`, qq.n >= MIND.grudgeAt ? 3 : 1, b.id);
    addGrievance(store, { who: b.id, against: a.id, cause: `e:${ev.id}`, weight: qq.n >= MIND.grudgeAt ? 0.45 : 0.12, day });
    if (qq.n === MIND.grudgeAt) count(realm, "quarrel-grudges");
    count(realm, "quarrels");
    if (q === 0) pl.quarrel = { homes: [homeList[at]!, homeList[at + 1]!], what: thing, day };
  }

  // ---- D5 circles: the same faces at the inn, the well, the old men's bench and the youths' corner ----
  const steady = (ids: PersonRow[], key: string) => [...ids].sort((a, b) => mindUnit(realm, key, a.id) - mindUnit(realm, key, b.id)).slice(0, 6).map((r) => r.id);
  const drinkers = adults.filter((r) => strongestHabit(m.people[r.id]) || (temperOf(r).honesty < 0.4 && r.gender === "male"));
  const women = adults.filter((r) => r.gender === "female" && !(ageFrom(r.born_day, day) >= speciesOf(r.species).elderAge));
  const old = adults.filter((r) => r.gender === "male" && ageFrom(r.born_day, day) >= speciesOf(r.species).elderAge);
  const youths = rows.filter((r) => {
    const a = ageFrom(r.born_day, day);
    const sp = speciesOf(r.species);
    return a >= sp.adultAge - 2 && a < sp.adultAge + 5 && !r.spouse;
  });
  pl.circles = [
    ...(drinkers.length >= 3 ? [{ kind: "regulars" as const, ids: steady(drinkers, "regulars") }] : []),
    ...(women.length >= 4 ? [{ kind: "well" as const, ids: steady(women, "well") }] : []),
    ...(old.length >= 3 ? [{ kind: "bench" as const, ids: steady(old, "bench") }] : []),
    ...(youths.length >= 4 ? [{ kind: "youths" as const, ids: steady(youths, "youths") }] : []),
  ];

  // ---- M1 gifts that run in the blood: a child born here takes a parent's gift, now and then one of its own ----
  for (const r of rows) {
    const i = m.people[r.id];
    if (i?.gifts || ageFrom(r.born_day, day) > 1) continue;
    const from = [r.mother, r.father].map((x) => (x ? m.people[x]?.gifts ?? giftsBorn(realm, x) : [])).flat();
    const own = giftsBorn(realm, r.id);
    const gifts = [...new Set([...from.filter((g, n) => mindUnit(realm, "inherit", r.id, g, n) < 0.5), ...own])].slice(0, 2);
    if (gifts.length) inner(realm, r.id).gifts = gifts;
  }
}

/** Gifts a person was born with by their own dice (M1): one in five has one. A parent unknown to the state has theirs from the same dice. */
export const GIFTS = ["music", "strength", "a weak chest", "a good eye", "a head for figures", "a way with beasts", "healing hands"] as const;
export function giftsBorn(realm: Pick<Realm, "seed">, id: string): string[] {
  const u = mindUnit(realm, "gift", id);
  return u < 0.2 ? [GIFTS[Math.floor(u * 5 * GIFTS.length)]!] : [];
}

const devotionHere = (rows: PersonRow[]): number => {
  let n = 0;
  let sum = 0;
  for (const r of rows) {
    const b = beliefOf(r);
    if (b) {
      n++;
      sum += b.devotion;
    }
  }
  return n ? sum / n : 0;
};

export type { Inner };
