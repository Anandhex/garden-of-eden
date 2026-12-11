import { config } from "../../config.js";
import { mint, sink, transfer } from "../realm/ledger.js";
import { realmNews } from "../realm/log.js";
import type { Figure, Kingdom, Realm } from "../realm/types.js";
import { GOOD_DEFS } from "../trade/goods.js";
import { count, crownOf, EST, estatesPart, estUnit, placeEst } from "./state.js";

/**
 * Land, money and class (N97): the crowns' month, run on every 28th day of the realm. Touches only crowns, merchant houses and the places'
 * flags (never a townsperson), so it is the same for lived and caught-up places.
 *
 * - E6: a crown at war with bare coffers borrows from its richest merchant house, pays back when it can, and in a long want defaults:
 *   the bank falls (news), and the house refuses it credit for two years.
 * - E14: a broke crown debases its coin (the one place this phase makes coin: the silver stretched further); prices in its coin rise
 *   (household food costs read `coinFactor`); a rich crown recoins slowly.
 * - G1: a crown short of coin farms out a year of its places' taxes to a merchant who pays it a lump now and squeezes harder.
 * - G2: every few years each crown counts its hearths; the count is short where its officers take bribes.
 * - E21: a greedy ruler grants the salt (or another good) to a favourite by charter, for a few years.
 */
export function estatesMonth(realm: Realm, day: number): void {
  const e = estatesPart(realm);
  for (const k of Object.values(realm.kingdoms).filter((x) => !x.fallen).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const crown = realm.factions[k.crown];
    if (!crown || crown.dissolved) continue;
    const c = crownOf(realm, k.id);
    const places = Object.values(realm.settlements).filter((s) => s.kingdom === k.id && !s.abandoned && !s.fallen && !s.way);
    const war = realm.wars.some((w) => w.end === undefined && [...w.attackers, ...w.defenders].includes(`k:${k.id}`));
    const bank = bankerOf(realm, k, places.map((s) => s.id));
    // ---- E6: borrowing, paying back, defaulting ----
    const owed = Object.values(c.debts).reduce((n, x) => n + x, 0);
    if (war && crown.wealth < 300 && bank && (c.denied ?? 0) <= day && owed < 3000) {
      const lent = transfer(realm, `p:${bank.id}`, `f:${crown.id}`, Math.min(1500, Math.floor(bank.wealth * 0.6)), `a loan to the crown of ${k.name}`, undefined, day);
      if (lent > 0) {
        c.debts[bank.id] = (c.debts[bank.id] ?? 0) + Math.round(lent * 1.2);
        const h = (e.houses[bank.id] ??= { name: `the house of ${bank.name}`, site: bank.home ?? k.capital, lent: 0 });
        h.lent += lent;
        realmNews(realm, day, k.capital, "estates", `The crown of ${k.name} has borrowed ${lent} copper from ${h.name} for the war.`, 3, [k.name, bank.name], { people: [bank.id] });
        count(realm, "crown-loans");
      }
    }
    for (const [id, debt] of Object.entries(c.debts).sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      const banker = realm.figures[id];
      if (!banker?.alive) {
        delete c.debts[id];
        continue;
      }
      if (crown.wealth > 800) {
        const back = transfer(realm, `f:${crown.id}`, `p:${id}`, Math.min(debt, crown.wealth - 600), "the crown's debt repaid", undefined, day);
        c.debts[id] = debt - back;
        if (c.debts[id]! <= 0) delete c.debts[id];
      } else if (crown.wealth < 100 && !war && estUnit(realm, "default", k.id, day) < 0.2) {
        delete c.debts[id];
        c.defaulted = day;
        c.denied = day + 2 * config.daysPerYear;
        const h = (e.houses[id] ??= { name: `the house of ${banker.name}`, site: banker.home ?? k.capital, lent: debt });
        h.fallen = day;
        banker.renown = Math.max(-100, banker.renown - 15);
        realmNews(realm, day, k.capital, "estates", `The crown of ${k.name} will not pay its debts: ${h.name} is ruined, and lends to it no more.`, 6, [k.name, banker.name], { people: [id] });
        count(realm, "crown-defaults");
      }
    }
    // ---- E14: debasing and recoining ----
    if (crown.wealth < 120 && (war || Object.keys(c.debts).length > 0) && c.purity > 0.6 && estUnit(realm, "debase", k.id, day) < 0.35) {
      c.purity = Math.round((c.purity - 0.1) * 100) / 100;
      const made = mint(realm, `f:${crown.id}`, Math.round(places.reduce((n, s) => n + s.population, 0) * 0.3), "the coin debased: more coins from the same silver", undefined, day);
      realmNews(realm, day, k.capital, "estates", `The crown of ${k.name} has thinned its silver; merchants bite the new coins and ask for more of them.`, 4, [k.name]);
      count(realm, "debasements");
      void made;
    } else if (c.purity < 1 && crown.wealth > 1500) {
      c.purity = Math.min(1, Math.round((c.purity + 0.05) * 100) / 100);
      sink(realm, `f:${crown.id}`, 100, "good silver for a new coin", undefined, day);
    }
    // ---- G1: farming out the taxes ----
    const farmedHere = places.filter((s) => placeEst(realm, s.id).farmed);
    if (farmedHere.length > 0 && day % config.daysPerYear < 28) for (const s of farmedHere) delete placeEst(realm, s.id).farmed;
    else if (farmedHere.length === 0 && crown.wealth < 200 && bank && estUnit(realm, "farm-taxes", k.id, day) < 0.3) {
      const lump = transfer(realm, `p:${bank.id}`, `f:${crown.id}`, Math.min(800, Math.floor(bank.wealth * 0.4)), `the year's taxes of ${k.name}, bought`, undefined, day);
      if (lump > 0) {
        for (const s of places) placeEst(realm, s.id).farmed = bank.id;
        realmNews(realm, day, k.capital, "estates", `The crown of ${k.name} has sold this year's taxes to ${bank.name}, whose collectors will squeeze harder.`, 3, [k.name, bank.name], { people: [bank.id] });
        count(realm, "taxes-farmed");
      }
    }
    // ---- G2: the count of hearths ----
    const years = EST.censusYears * config.daysPerYear;
    if (!c.census || day - c.census.day >= years) {
      if (estUnit(realm, "census", k.id, Math.floor(day / years)) < 0.5 || (c.census && day - c.census.day >= years * 2) || !c.census) {
        const real = places.reduce((n, s) => n + (s.houses ?? Math.ceil(s.population / 5)), 0);
        const greed = Object.values(realm.offices ?? {}).filter((o) => o.holder && o.skim > 0 && places.some((s) => o.inst === `s:${s.id}`)).length;
        const under = Math.min(0.25, 0.03 + greed * 0.02 + estUnit(realm, "census-dodge", k.id, day) * 0.06);
        c.census = { day, hearths: Math.round(real * (1 - under)), real };
        for (const s of places) placeEst(realm, s.id).clerk = day + 14;
        if (c.census.day > 1) realmNews(realm, day, k.capital, "estates", `Clerks of ${k.name} go door to door with their ledgers, counting the hearths for the tax and the levy.`, 2, [k.name]);
        count(realm, "censuses");
      }
    }
    // ---- E21: a charter monopoly ----
    const ruler = k.ruler ? realm.figures[k.ruler] : undefined;
    if (c.charter && (day - c.charter.since > 3 * config.daysPerYear || !realm.figures[c.charter.holder]?.alive)) {
      realmNews(realm, day, k.capital, "estates", `The ${c.charter.good} of ${k.name} is free to all again: ${c.charter.name}'s charter is over.`, 2, [k.name]);
      delete c.charter;
    } else if (!c.charter && ruler?.alive && ruler.greed > 0.6 && bank && estUnit(realm, "charter", k.id, day) < 0.1) {
      const goods = ["salt", "iron", "ale"] as const;
      const good = goods[Math.floor(estUnit(realm, "charter-good", k.id, day) * goods.length)]!;
      c.charter = { good, holder: bank.id, name: bank.name, since: day };
      realmNews(realm, day, k.capital, "estates", `${ruler.name} has granted ${bank.name} the ${GOOD_DEFS[good].word} of ${k.name} by charter; the price will rise, and the people grumble.`, 3, [ruler.name, bank.name], { people: [bank.id, ruler.id] });
      count(realm, "charters");
    }
  }
}

/** The richest merchant of a kingdom's places with coin to lend: its merchant house (E6). Not one already ruined, nor the ruler. */
function bankerOf(realm: Realm, k: Kingdom, sites: string[]): Figure | undefined {
  const e = estatesPart(realm);
  const at = new Set(sites);
  return Object.values(realm.figures)
    .filter((f) => f.alive && (f.role === "merchant" || f.role === "guildmaster") && f.home && at.has(f.home) && f.wealth >= 400 && f.id !== k.ruler && !e.houses[f.id]?.fallen)
    .sort((a, b) => b.wealth - a.wealth || (a.id < b.id ? -1 : 1))[0];
}
