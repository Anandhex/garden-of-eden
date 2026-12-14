import { config } from "../../../config.js";
import { front } from "../../realm/diplomacy.js";
import { realmNews } from "../../realm/log.js";
import { balanceOf, sink } from "../../realm/ledger.js";
import type { Party, Realm } from "../../realm/types.js";
import { temperOf } from "../../chatter/person.js";
import { awayNote, byIdOrder, type ScCtx } from "../ctx.js";
import { clamp, colourOf, count, nextId, note, peekStatecraft, SC, scUnit, statecraftPart, type Company } from "../state.js";

const ADJ = ["Black", "Red", "Iron", "Grey", "White", "Golden", "Broken", "Hungry"];
const NOUN = ["Company", "Lances", "Hounds", "Banner", "Brotherhood", "Wolves", "Free Swords", "Ravens"];

/** The crown party that pays best for a company in a war: the side whose capital has the deepest coffers. */
function bestPayer(realm: Realm, day: number, not?: Party): { party: Party; bal: number } | null {
  let best: { party: Party; bal: number } | null = null;
  for (const w of realm.wars.filter((x) => x.end === undefined).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    for (const p of [...w.attackers, ...w.defenders]) {
      if (!p.startsWith("k:") || p === not) continue;
      const k = realm.kingdoms[p.slice(2)];
      const bal = k ? balanceOf(realm, `s:${k.capital}`) : 0;
      if (bal >= SC.companyWage() * 4 && (!best || bal > best.bal)) best = { party: p, bal };
    }
  }
  void day;
  return best;
}

/**
 * W4 free companies, the realm's part (once a week): a company with no paymaster in a war hires itself to the side with the deepest
 * coffers; paid weekly from the crown's capital (wages sunk out of the books, into the company's own chest); offered twice as much by the
 * other side, it turns its coat. A paid company goes where its war is fought; an unpaid one, or one at peace, wanders the roads. Two years
 * without a paymaster and it breaks up.
 */
export function companiesRealmWeek(realm: Realm, day: number): void {
  const st = statecraftPart(realm);
  for (const co of Object.values(st.companies).filter((x) => x.ended === undefined).sort(byIdOrder)) {
    const warOn = co.employer && realm.wars.some((w) => w.end === undefined && (w.attackers.includes(co.employer!) || w.defenders.includes(co.employer!)));
    if (co.employer && !warOn) {
      realmNews(realm, day, co.at, "war", `With the peace, ${co.name} are paid off and turned loose on the roads.`, 2, [co.name]);
      delete co.employer;
      delete co.paidTo;
    }
    const offer = bestPayer(realm, day, co.employer);
    const mine = co.employer ? balanceOf(realm, `s:${realm.kingdoms[co.employer.slice(2)]?.capital ?? ""}`) : 0;
    if (offer && (!co.employer || offer.bal > mine * 2)) {
      const was = co.employer;
      co.employer = offer.party;
      co.paidTo = day;
      realmNews(realm, day, co.at, "war", was ? `${co.name} have turned their coats: they fight for ${realm.kingdoms[offer.party.slice(2)]?.name} now.` : `${co.name}, a free company under ${co.captainName}, have taken ${realm.kingdoms[offer.party.slice(2)]?.name}'s pay.`, 2, [co.name]);
      count(realm, was ? "companies-turned" : "companies-hired");
    }
    if (co.employer) {
      const k = realm.kingdoms[co.employer.slice(2)];
      const paid = k ? sink(realm, `s:${k.capital}`, SC.companyWage(), `${co.name}'s wages`, undefined, day) : 0;
      co.coin += paid;
      if (paid >= SC.companyWage()) co.paidTo = day + 7;
      const w = realm.wars.find((x) => x.end === undefined && (x.attackers.includes(co.employer!) || x.defenders.includes(co.employer!)));
      const field = w ? front(realm, w, day) : null;
      if (field && field.id !== co.at) {
        co.at = field.id;
        co.arrived = day;
      }
      continue;
    }
    if (day - co.since > 2 * config.daysPerYear && (co.paidTo ?? co.since) < day - 2 * config.daysPerYear) {
      co.ended = day;
      note(realm, day, co.at, `${co.name} broke up`);
      continue;
    }
    // Wandering: down a road to a neighbour, by the week's dice.
    const here = realm.settlements[co.at];
    const roads = (here?.roads ?? []).filter((r) => realm.settlements[r] && !realm.settlements[r]!.way && !realm.settlements[r]!.abandoned).sort();
    if (roads.length > 0 && scUnit(realm, "company-move", co.id, day) < 0.5) {
      co.at = roads[Math.floor(scUnit(realm, "company-road", co.id, day) * roads.length)]!;
      co.arrived = day;
    }
  }
}

/**
 * W4 free companies, a place's week: in a time of war a captain raises a company from the town's sellswords and idle men (their rows away,
 * purpose "company"); a company at the place (come before today) bars the gates of a walled or fearful place, and an unpaid one plunders
 * what it can (household purses into its chest, the stores eaten; no killing). A company broken up sends its men home.
 */
export function companiesWeek(c: ScCtx): void {
  const { realm, s, day, pl } = c;
  const st = statecraftPart(realm);
  // Home: the men of a company that broke up.
  for (const co of Object.values(st.companies).filter((x) => x.home === s.id && x.ended !== undefined && x.men.length > 0).sort(byIdOrder)) {
    for (const id of [co.captain, ...co.men]) {
      const r = c.store.people.get(id);
      if (r && r.death === null && r.away) c.store.people.update(id, { away: null });
    }
    co.men = [];
  }
  // Passing through.
  for (const co of Object.values(st.companies).filter((x) => x.ended === undefined && x.at === s.id && x.arrived < day).sort(byIdOrder)) {
    const walled = (s.buildings.walls ?? 0) >= 1 || (s.works?.palisade ?? 0) >= 50;
    if (walled || (s.works?.fear ?? 0) >= 0.3) pl.barred = day + 7;
    const unpaid = !co.employer || (co.paidTo ?? 0) < day;
    if (!unpaid || scUnit(realm, "plunder", co.id, s.id, day) >= SC.companyPlunder()) continue;
    let took = 0;
    if (!walled) {
      const homes = c.adults.filter((r) => r.home !== null && scUnit(realm, "plunder-home", co.id, r.id, day) < 0.2).sort(byIdOrder).slice(0, 4);
      for (const r of homes) {
        const p = c.purseOf(r);
        if (!p) continue;
        const n = Math.min(3, Math.max(0, Math.floor(p.coin)));
        p.coin -= n;
        took += n;
        if (n > 0) c.evt("company-plunder", co.captain, `plunder:${co.id}:${r.id}:${day}`, `${co.name}'s men took ${n} copper and a ham from ${r.name}'s house`, 2, { target: r.id });
      }
    }
    s.food = clamp(s.food - (walled ? 1 : 3), 0, 100);
    co.coin += took;
    co.plundered++;
    if (!walled) realmNews(realm, day, s.id, "war", `${co.name}, unpaid, plundered the farms about ${s.name}.`, 2, [co.name, s.name]);
    count(realm, "plunders");
    note(realm, day, s.id, `${co.name} plundered (${took} copper)`);
  }
  // A captain raises a company.
  if (!realm.wars.some((w) => w.end === undefined) || s.kind === "hamlet") return;
  if (Object.values(st.companies).some((x) => x.home === s.id && x.ended === undefined)) return;
  if (scUnit(realm, "company", s.id, day) >= SC.company()) return;
  const fighters = c.adults.filter((r) => !r.away && (r.job === "sellsword" || r.job === "guard" || r.job === "labourer" || r.job === "beggar") && !r.figure && !r.persona);
  const bold = (r: (typeof fighters)[number]) => temperOf(r).bravery ?? 0.5;
  const captain = fighters.filter((r) => r.job === "sellsword" || r.job === "guard").sort((a, b) => bold(b) - bold(a) || byIdOrder(a, b))[0];
  if (!captain) return;
  const men = fighters.filter((r) => r.id !== captain.id && r.job !== "guard").sort((a, b) => bold(b) - bold(a) || byIdOrder(a, b)).slice(0, 6);
  if (men.length < 3) return;
  const name = `the ${ADJ[Math.floor(scUnit(realm, "co-adj", s.id, day) * ADJ.length)]} ${NOUN[Math.floor(scUnit(realm, "co-noun", s.id, day) * NOUN.length)]}`;
  const co: Company = { id: nextId(realm, "co"), name, captain: captain.id, captainName: captain.name, home: s.id, men: men.map((r) => r.id), colour: colourOf(realm, name), at: s.id, arrived: day, since: day, coin: 0, plundered: 0 };
  st.companies[co.id] = co;
  for (const r of [captain, ...men]) c.store.people.update(r.id, { away: awayNote(co.id, "company", day) });
  c.evt("company-hired", captain.id, `company:${co.id}`, `${captain.name} raised a free company, ${name}, from ${men.length} of ${s.name}'s idle hands, to sell its swords to the war`, 3, { witnesses: men.map((r) => r.id) });
  realmNews(realm, day, s.id, "war", `${captain.name} of ${s.name} has raised a free company, ${name}.`, 2, [captain.name, name]);
  count(realm, "companies");
  note(realm, day, s.id, `${captain.name} raised ${name}`);
}

/** The free company at a place (the view: its banner and camp). */
export const companyAt = (realm: Realm, site: string): Company | undefined => Object.values(peekStatecraft(realm)?.companies ?? {}).find((x) => x.ended === undefined && x.at === site);
