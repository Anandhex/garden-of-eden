import type { PersonRow } from "../../store/peopleStore.js";
import { CLASS_RANK, type SocialClass, landLike } from "@garden-of-eden/shared";
import { config } from "../../config.js";
import type { WorldStore } from "../db.js";
import { addGrievance } from "../chatter/grievance.js";
import { recordLifeEvent } from "../people/events.js";
import { fullTraitsOf } from "../people/drift.js";
import { mint, sink } from "../realm/ledger.js";
import { realmNews } from "../realm/log.js";
import { policyOf } from "../realm/policy.js";
import type { Realm, Settlement } from "../realm/types.js";
import { needAt, priceOf, wageAt } from "../trade/model.js";
import { ageOf, grown } from "../liveness/common.js";
import { surnameOf } from "../lifecourse/state.js";
import { coinFactor, count, crownOf, EST, estatesPart, estUnit, marriagePayment, note, placeEst, type EstatePlace, type Purse } from "./state.js";

/**
 * Land, money and class (N97): a place's week, on its own weekday, once its people are worked out to yesterday (liveness/common.ts).
 *
 * In order: the households are weighed (E23: what came in, food at the place's grain price in the crown's coin, rent, the head tax and a
 * loan's interest); rent is gathered house to house (E12, in coin in towns, in a share of the crop in villages); the tax collector and his
 * guards call, and some hide goods (G1); a household short borrows from the moneylender, the temple or a richer neighbour at the faith
 * law's interest (E5); one long behind has its goods carried out by bailiffs, is put off its land in a bad year, or goes into bondage where
 * the law allows; marriage payments are settled (F3); serfs buy their freedom, merchants a minor title, ruined gentry sink (P8); land is
 * bought, and a greedy lord fences in the commons (E12); poachers set snares in the lord's woods (X5); guilds bury their dead (E19); and the
 * families that hold a shop, a farm or a manor are counted (F7).
 */

type Household = { key: string; home: number; rows: PersonRow[]; head: PersonRow };

const rankOf = (cls: string): number => CLASS_RANK[cls as SocialClass] ?? 2;

function householdsOf(rows: readonly PersonRow[], day: number): Household[] {
  const by = new Map<number, PersonRow[]>();
  for (const r of rows) if (r.home !== null) by.set(r.home, [...(by.get(r.home) ?? []), r]);
  const out: Household[] = [];
  for (const [home, rs] of [...by].sort((a, b) => a[0] - b[0])) {
    const adults = rs.filter((r) => grown(r, day)).sort((a, b) => a.born_day - b.born_day || (a.id < b.id ? -1 : 1));
    const head = adults.find((r) => rankOf(r.cls) === Math.max(...adults.map((x) => rankOf(x.cls)))) ?? adults[0];
    if (head) out.push({ key: `hh:${rs[0]!.site}:${home}`, home, rows: rs, head });
  }
  return out;
}

/** The owner a tenant's plot was born with: a serf's is the lord's; a free family's is its own, the lord's, the temple's or the crown's. */
function bornOwner(realm: Realm, s: Settlement, hh: Household, plot: string): string {
  if (hh.head.cls === "serf" || hh.head.cls === "slave") return s.leader ? `lord:${s.leader}` : s.kingdom ? `crown:${s.kingdom}` : hh.key;
  const u = estUnit(realm, "owner", plot);
  if (u < 0.35 || rankOf(hh.head.cls) >= 5) return hh.key;
  if (u < 0.8 && s.leader) return `lord:${s.leader}`;
  if (u < 0.9 && (s.buildings.temple ?? 0) > 0) return `temple:${s.id}`;
  return s.kingdom ? `crown:${s.kingdom}` : hh.key;
}

/** Coin from a household to a holder in the books (lord, crown, guild, place): townsfolk coin comes into the books. */
function payInto(realm: Realm, owner: string, amount: number, why: string, day: number): number {
  if (amount <= 0) return 0;
  if (owner.startsWith("lord:")) return realm.figures[owner.slice(5)]?.alive ? mint(realm, `p:${owner.slice(5)}`, amount, why, undefined, day) : 0;
  if (owner.startsWith("crown:")) {
    const crown = realm.kingdoms[owner.slice(6)]?.crown;
    return crown && realm.factions[crown] ? mint(realm, `f:${crown}`, amount, why, undefined, day) : 0;
  }
  if (owner.startsWith("s:") || owner.startsWith("f:") || owner.startsWith("p:")) return mint(realm, owner, amount, why, undefined, day);
  return 0;
}

const ownerWords = (realm: Realm, owner: string): string =>
  owner.startsWith("lord:") ? (realm.figures[owner.slice(5)]?.name ?? "the lord") : owner.startsWith("temple:") ? "the temple" : owner.startsWith("crown:") ? "the crown" : "a neighbour";

export function estatesWeek(realm: Realm, store: WorldStore, s: Settlement, rows: readonly PersonRow[], day: number): void {
  const e = estatesPart(realm);
  const pl = placeEst(realm, s.id);
  const hhs = householdsOf(rows, day);
  if (hhs.length === 0) return;
  const town = s.kind === "town" || s.kind === "city" || s.kind === "capital";
  const need = needAt(realm, s.id);
  const bad = s.food < 40 || need > 0.45;
  const wage = wageAt(realm, s.id) / 2;
  const grain = priceOf(realm, s.id, "grain") * coinFactor(realm, s.kingdom);
  const usury = policyOf(realm, s.kingdom, "usury");
  const rate = (EST.usury[usury] ?? 0.15) / (config.daysPerYear / 7);
  const bondLaw = policyOf(realm, s.kingdom, "debt_bondage") === "allowed" && !!s.kingdom && !!(realm.kingdoms[s.kingdom]?.laws.serfdom || realm.kingdoms[s.kingdom]?.laws.slavery);
  pl.rent = [];
  pl.tax = [];
  pl.bailiff = [];
  pl.snares = 0;
  pl.hid = 0;
  pl.evicted = pl.evicted.filter((x) => x.until > day);
  const leader = s.leader ? realm.figures[s.leader] : undefined;

  // ---- E12: who holds which plot, and who owns it ----
  const kept = !!s.fields?.kept;
  const plots = kept ? store.farm.plotsOf(s.id) : new Map();
  const held = new Map<string, string[]>();
  for (const p of [...plots.values()].sort((a, b) => (a.id < b.id ? -1 : 1))) if (p.holder.startsWith("hh:")) held.set(p.holder, [...(held.get(p.holder) ?? []), p.id]);
  const farming = (h: Household) => h.rows.some((r) => r.job === "farmer" || (r.cls === "serf" && r.job === "labourer"));
  // Without the fields kept (N26G), a farming household is taken to work one strip.
  const strips = (h: Household): string[] => held.get(h.key) ?? (!kept && farming(h) ? [`${h.key}:strip`] : []);
  const ownerOf = (h: Household, plot: string): string => pl.owners[plot] ?? bornOwner(realm, s, h, plot);

  // ---- E23: each household's purse ----
  const purses = new Map<string, Purse>();
  for (const h of hhs) {
    const p = (e.purses[h.key] ??= { coin: Math.round(10 + (EST.earn[h.head.cls] ?? 4) * 3 * estUnit(realm, "purse0", h.key)), debt: 0, missed: 0, inc: 0, out: 0, rent: 0, tax: 0, week: day });
    purses.set(h.key, p);
  }
  let rentMinted = 0;
  let charterMinted = 0;
  const charter = s.kingdom ? crownOf(realm, s.kingdom).charter : undefined;
  const lenders = new Map<string, number>();
  for (const h of hhs) {
    const p = purses.get(h.key)!;
    const earners = h.rows.filter((r) => grown(r, day) && r.job !== "child" && ageOf(r, day) < 70);
    const inc = Math.round(earners.reduce((n, r) => n + (EST.earn[r.cls] ?? 4) * (r.job === "beggar" ? 0.4 : 1), 0) * wage * (p.ox ? 1.15 : 1) * (1 - need * 0.3));
    let food = Math.round(h.rows.length * EST.eats * grain);
    // A good granted by charter (E21) costs a household more, and the holder of the charter takes it.
    if (charter) {
      food += 1;
      if (charterMinted < 10 && realm.figures[charter.holder]?.alive) charterMinted += mint(realm, `p:${charter.holder}`, 1, `the ${charter.good} charter, in ${s.name}`, undefined, day);
    }
    // Rent (E12): a free tenant's coin in town or share of the crop in a village goes to the owner; a serf owes days, not coin.
    let rent = 0;
    if (h.head.cls !== "serf" && h.head.cls !== "slave") {
      for (const plot of strips(h)) {
        const owner = ownerOf(h, plot);
        if (owner === h.key) continue;
        const due = town ? EST.rentCoin : Math.round(EST.rentShare * grain);
        rent += due;
        if (town && rentMinted < EST.rentCap) rentMinted += payInto(realm, owner, due, `rent from the ${surnameOf(h.head.name) || h.head.name} household`, day);
        else if (owner.startsWith("hh:") && e.purses[owner]) e.purses[owner]!.coin += due;
      }
      if (rent > 0) pl.rent.push(h.home);
    }
    // The head tax (G1): what the collector asks, more where a farmer has bought the right to gather it.
    let tax = Math.max(1, Math.round(EST.headTax * (s.taxRate + 0.1) * Math.max(0.5, (EST.earn[h.head.cls] ?? 4) / 4)));
    if (h.head.cls === "slave" || h.head.cls === "clergy") tax = 0;
    if (pl.farmed && tax > 0) tax = Math.round(tax * EST.farmSqueeze);
    if (tax > 0) {
      pl.tax.push(h.home);
      const poor = p.coin + inc < food + rent + tax;
      const t = fullTraitsOf(h.head);
      const hide = (poor ? 0.3 : 0.06) * (0.5 + t.greed) * (0.6 + t.bravery * 0.8);
      if (estUnit(realm, "hide", h.key, day) < hide) {
        pl.hid++;
        // Found out a quarter of the time: the collector takes twice over, carried out by his guards.
        if (estUnit(realm, "hide-found", h.key, day) < 0.25) {
          tax *= 2;
          pl.bailiff.push(h.home);
          recordLifeEvent(realm, store, { kind: "hid-goods", actor: h.head.id, site: s.id, day, key: `hid:${h.key}:${day}`, details: `${h.head.name} hid goods from the tax collector, was found out, and the guards carted off twice the tax`, importance: 2 });
          count(realm, "hid-found");
        } else {
          tax = 0;
          count(realm, "hid");
        }
      }
      if (pl.farmed && tax > 0) {
        const farmer = pl.farmed;
        if (realm.figures[farmer]?.alive) mint(realm, `p:${farmer}`, Math.round(tax * (1 - 1 / EST.farmSqueeze)), `the tax farmer's cut in ${s.name}`, undefined, day);
      }
    }
    const interest = p.debt > 0 ? Math.max(0, Math.round(p.debt * rate)) : 0;
    if (interest > 0 && p.lender?.startsWith("hh:") && e.purses[p.lender]) e.purses[p.lender]!.coin += interest;
    p.debt += interest;
    p.coin += inc - food - rent - tax;
    p.inc = inc;
    p.out = food + rent + tax;
    p.rent = rent;
    p.tax = tax;
    p.week = day;
    // Paying back (E5): what is over a small reserve.
    if (p.debt > 0 && p.coin > 15) {
      const back = Math.min(p.debt, p.coin - 15);
      p.debt -= back;
      p.coin -= back;
      if (p.lender?.startsWith("hh:") && e.purses[p.lender]) e.purses[p.lender]!.coin += back;
      if (p.debt <= 0) delete p.lender;
    }
  }

  // ---- E5: a household short borrows ----
  const rich = hhs.filter((h) => rankOf(h.head.cls) >= 3 && (purses.get(h.key)?.coin ?? 0) > 80).sort((a, b) => purses.get(b.key)!.coin - purses.get(a.key)!.coin);
  for (const h of hhs) {
    const p = purses.get(h.key)!;
    if (p.coin >= 0) {
      if (p.debt <= Math.max(10, p.inc * 8)) p.missed = 0;
      continue;
    }
    const want = -p.coin;
    const lender = usury === "banned" ? ((s.buildings.temple ?? 0) > 0 ? `temple:${s.id}` : undefined) : rich.find((x) => x.key !== h.key && purses.get(x.key)!.coin > want * 3)?.key;
    if (lender && (!p.lender || p.lender === lender)) {
      if (lender.startsWith("hh:")) purses.get(lender)!.coin -= want;
      if (!p.lender) recordLifeEvent(realm, store, { kind: "loan", actor: h.head.id, site: s.id, day, key: `loan:${h.key}:${day}`, details: `${h.head.name} borrowed ${want} copper from ${lender.startsWith("temple:") ? "the temple" : (hhs.find((x) => x.key === lender)?.head.name ?? "a moneylender")}${usury === "banned" ? ", without interest, as the faith's law asks" : ""}`, importance: 1 });
      p.lender = lender;
      p.debt += want;
      p.coin = 0;
      lenders.set(lender, (lenders.get(lender) ?? 0) + 1);
      count(realm, "loans");
    } else {
      p.debt += want;
      p.coin = 0;
    }
    p.missed++;
  }
  pl.lender = undefined;
  for (const [l, n] of lenders) if (n >= 2 && l.startsWith("hh:")) pl.lender = Number(l.split(":")[2]);

  // ---- E5, E12: bailiffs, eviction, bondage ----
  for (const h of hhs) {
    const p = purses.get(h.key)!;
    if (p.missed < EST.seizeAfter || p.debt <= 0) continue;
    if (p.missed === EST.seizeAfter || (p.missed - EST.seizeAfter) % 4 === 0) {
      const took = Math.min(p.debt, p.ox ? 40 : 15);
      p.debt -= took;
      if (p.lender?.startsWith("hh:") && e.purses[p.lender]) e.purses[p.lender]!.coin += took;
      delete p.ox;
      pl.bailiff.push(h.home);
      recordLifeEvent(realm, store, { kind: "goods-seized", actor: h.head.id, site: s.id, day, key: `seized:${h.key}:${day}`, details: `bailiffs carried the furniture and tools out of ${h.head.name}'s house against a debt of ${p.debt + took} copper`, importance: 2 });
      count(realm, "seized");
    }
    const tenant = strips(h).filter((pid) => ownerOf(h, pid) !== h.key);
    const own = strips(h).filter((pid) => ownerOf(h, pid) === h.key);
    if (p.missed >= EST.evictAfter && bad && tenant.length > 0 && pl.evicted.length < 3 && !pl.evicted.some((x) => x.until === day + 21)) {
      for (const pid of tenant) {
        const owner = ownerOf(h, pid);
        if (plots.has(pid)) store.farm.setPlot(s.id, pid, { holder: owner.startsWith("hh:") || owner.startsWith("crown:") ? (s.leader ? `lord:${s.leader}` : "commons") : owner.startsWith("temple:") ? owner : owner });
      }
      pl.evicted.push({ name: surnameOf(h.head.name) || h.head.name, home: h.home, until: day + 21 });
      recordLifeEvent(realm, store, { kind: "evicted", actor: h.head.id, site: s.id, day, key: `evicted:${h.key}:${day}`, details: `${h.head.name} and family were put off their land by ${ownerWords(realm, ownerOf(h, tenant[0]!))}, owing ${p.debt} copper in a hard year, and stood on the road with what they could carry`, importance: 4 });
      realmNews(realm, day, s.id, "estates", `In ${s.name} a family is put out on the road for rent they cannot pay.`, 2, [s.name]);
      note(realm, day, s.id, `${h.head.name}'s family evicted`);
      count(realm, "evicted");
      p.debt = 0;
      p.missed = 0;
      delete p.lender;
      continue;
    }
    // Land seized for a debt (E12): a freeholder's own strip goes to the lender.
    if (p.missed >= EST.evictAfter && own.length > 0 && p.lender) {
      const pid = own[0]!;
      pl.owners[pid] = p.lender;
      p.debt = Math.max(0, p.debt - 20);
      recordLifeEvent(realm, store, { kind: "goods-seized", actor: h.head.id, site: s.id, day, key: `land-seized:${pid}`, details: `${h.head.name}'s own strip of land was taken for the debt, and they farm it now as a tenant`, importance: 3 });
      count(realm, "land-seized");
    }
    if (p.missed >= EST.bondAfter && bondLaw && h.head.cls === "commoner") {
      store.people.update(h.head.id, { cls: "serf" });
      rankChange(realm, h.head, "serf", "bound for debt", day);
      recordLifeEvent(realm, store, { kind: "debt-bondage", actor: h.head.id, site: s.id, day, key: `bond:${h.head.id}`, details: `${h.head.name} could not pay ${p.debt} copper and went into bondage to work it off, as the law allows`, importance: 4 });
      count(realm, "bondage");
      p.debt = 0;
      p.missed = 0;
      delete p.lender;
    } else if (p.missed >= EST.bondAfter && rankOf(h.head.cls) >= 5) {
      // A ruined gentle family sinks into trade (P8).
      const to = "merchant";
      for (const r of h.rows.filter((x) => x.cls === h.head.cls)) store.people.update(r.id, { cls: to });
      rankChange(realm, h.head, to, "ruined by debt", day);
      recordLifeEvent(realm, store, { kind: "fell-in-rank", actor: h.head.id, site: s.id, day, key: `fell:${h.head.id}:${day}`, details: `${h.head.name}, ruined by debt, sold the family's arms and lives by trade now`, importance: 4 });
      realmNews(realm, day, s.id, "estates", `The ${surnameOf(h.head.name) || h.head.name} family of ${s.name}, ruined, has sunk into trade.`, 3, [s.name]);
      count(realm, "fell");
      p.debt = 0;
      p.missed = 0;
      delete p.lender;
    }
  }

  // ---- F3: marriage payments ----
  const kind = marriagePayment(realm, s.id);
  const firstLook = pl.seen === undefined;
  for (const r of rows) {
    if (r.gender !== "female" || !r.spouse || r.home === null) continue;
    if (e.wed[r.id] !== undefined) continue;
    e.wed[r.id] = day;
    if (firstLook || kind === "none") continue;
    const mother = r.mother ? rows.find((x) => x.id === r.mother) : undefined;
    const father = r.father ? rows.find((x) => x.id === r.father) : undefined;
    const parent = father ?? mother;
    if (!parent || parent.home === null || parent.home === r.home) continue;
    const bride = `hh:${s.id}:${parent.home}`;
    const groom = `hh:${s.id}:${r.home}`;
    const [from, to] = kind === "dowry" ? [bride, groom] : [groom, bride];
    const pf = e.purses[from];
    const pt = e.purses[to];
    if (!pf || !pt) continue;
    const amount = Math.round(EST.dowry * Math.max(0.5, (EST.earn[parent.cls] ?? 4) / 4));
    const paid = Math.max(0, Math.min(amount, pf.coin));
    pf.coin -= paid;
    pt.coin += paid;
    recordLifeEvent(realm, store, { kind: "dowry", actor: r.id, target: r.spouse, site: s.id, day, key: `dowry:${r.id}`, details: kind === "dowry" ? `${r.name}'s family carried her dowry to her husband's house in procession: ${paid} copper in goods${paid < amount ? `, ${amount - paid} still owed` : ""}` : `a bride-price of ${paid} copper was paid for ${r.name}${paid < amount ? `, ${amount - paid} still owed` : ""}`, importance: paid >= 60 ? 3 : 1 });
    count(realm, "dowries");
    if (paid < amount) e.dowries[r.id] = { from, to, amount: amount - paid, since: day, kind };
  }
  pl.seen = day;
  // Unpaid a year on, it is a feud between the families.
  for (const [bride, d] of Object.entries(e.dowries)) {
    if (!d.from.startsWith(`hh:${s.id}:`)) continue;
    const pf = e.purses[d.from];
    if (pf && pf.coin > d.amount + 10) {
      pf.coin -= d.amount;
      if (e.purses[d.to]) e.purses[d.to]!.coin += d.amount;
      delete e.dowries[bride];
      continue;
    }
    if (day - d.since < config.daysPerYear) continue;
    const payer = hhs.find((h) => h.key === d.from)?.head;
    const owed = hhs.find((h) => h.key === d.to)?.head;
    delete e.dowries[bride];
    if (!payer || !owed) continue;
    addGrievance(store, { who: owed.id, against: payer.id, cause: `dowry:${bride}`, weight: 0.5, day });
    recordLifeEvent(realm, store, { kind: "dowry-unpaid", actor: owed.id, target: payer.id, site: s.id, day, key: `dowry-unpaid:${bride}`, details: `the ${d.kind} promised by the ${surnameOf(payer.name)} family a year ago is still unpaid, and the ${surnameOf(owed.name)}s will not forget it`, importance: 3 });
    count(realm, "dowry-feuds");
  }
  // A daughter of age in a household that cannot yet meet her dowry waits (read by people/step.ts).
  for (const h of hhs) {
    const p = purses.get(h.key)!;
    const daughter = kind === "dowry" && h.rows.some((r) => r.gender === "female" && !r.spouse && grown(r, day) && r.home === h.home && r.id !== h.head.id);
    if (daughter && p.coin < EST.dowry * 0.6) p.short = true;
    else delete p.short;
  }

  // ---- P8: buying freedom, buying a title; E23: a new ox ----
  const serfLaw = !!s.kingdom && !!realm.kingdoms[s.kingdom]?.laws.serfdom;
  for (const h of hhs) {
    const p = purses.get(h.key)!;
    if (h.head.cls === "serf" && p.coin >= EST.freedom && p.debt === 0) {
      const price = serfLaw ? EST.freedom : Math.round(EST.freedom / 2);
      p.coin -= price;
      if (leader?.alive) mint(realm, `p:${leader.id}`, price, `${h.head.name} bought their freedom`, undefined, day);
      for (const r of h.rows.filter((x) => x.cls === "serf")) store.people.update(r.id, { cls: "commoner" });
      rankChange(realm, h.head, "commoner", "bought their freedom", day);
      recordLifeEvent(realm, store, { kind: "bought-freedom", actor: h.head.id, site: s.id, day, key: `freedom:${h.head.id}`, details: `${h.head.name} paid ${price} copper ${leader ? `to ${leader.name} ` : ""}for the family's freedom`, importance: 4 });
      count(realm, "freedom-bought");
    } else if (h.head.cls === "merchant" && p.coin >= EST.title && p.debt === 0 && estUnit(realm, "title", h.key, day) < 0.3) {
      p.coin -= Math.round(EST.title * 0.8);
      if (leader?.alive) mint(realm, `p:${leader.id}`, Math.round(EST.title * 0.2), `a title sold to ${h.head.name}`, undefined, day);
      store.people.update(h.head.id, { cls: "gentry" });
      const sp = h.head.spouse ? h.rows.find((x) => x.id === h.head.spouse) : undefined;
      if (sp && sp.cls === "merchant") store.people.update(sp.id, { cls: "gentry" });
      rankChange(realm, h.head, "gentry", "bought land and a minor title", day);
      recordLifeEvent(realm, store, { kind: "rose-in-rank", actor: h.head.id, site: s.id, day, key: `title:${h.head.id}`, details: `${h.head.name}, grown rich in trade, bought land and a minor title, and dresses as gentry now`, importance: 5 });
      realmNews(realm, day, s.id, "estates", `${h.head.name} of ${s.name}, a merchant, has bought land and a title.`, 3, [h.head.name, s.name]);
      count(realm, "titles-bought");
    } else if (!p.ox && farming(h) && p.coin > 90 && p.debt === 0) {
      p.coin -= 60;
      p.ox = true;
      count(realm, "oxen");
    }
  }

  // ---- E12: land bought from the lord; the commons enclosed ----
  if (kept && plots.size > 0) {
    const buyer = hhs.find((h) => (purses.get(h.key)?.coin ?? 0) > 180 && rankOf(h.head.cls) >= 2 && rankOf(h.head.cls) <= 4);
    const lordPlot = [...plots.values()].sort((a, b) => (a.id < b.id ? -1 : 1)).find((p) => p.holder === `lord:${s.leader}`);
    if (buyer && lordPlot && leader?.alive && leader.wealth < 400 && estUnit(realm, "sale", s.id, day) < 0.25) {
      const price = 120;
      purses.get(buyer.key)!.coin -= price;
      mint(realm, `p:${leader.id}`, price, `a plot sold to ${buyer.head.name}`, undefined, day);
      store.farm.setPlot(s.id, lordPlot.id, { holder: buyer.key });
      pl.owners[lordPlot.id] = buyer.key;
      recordLifeEvent(realm, store, { kind: "bought-land", actor: buyer.head.id, site: s.id, day, key: `buy:${lordPlot.id}`, details: `${buyer.head.name} bought a plot of the lord's land for ${price} copper`, importance: 3 });
      count(realm, "land-sold");
    }
    const commons = [...plots.values()].filter((p) => p.holder === "commons").sort((a, b) => (a.id < b.id ? -1 : 1));
    const greedy = leader?.alive && leader.greed > 0.6;
    if (greedy && commons.length > 1 && estUnit(realm, "enclose", s.id, day) < 1 - (1 - 0.5) ** (7 / config.daysPerYear)) {
      const pid = commons[0]!.id;
      store.farm.setPlot(s.id, pid, { holder: `lord:${leader!.id}`, fence: 1 });
      pl.owners[pid] = `lord:${leader!.id}`;
      pl.enclosed++;
      recordLifeEvent(realm, store, { kind: "enclosure", actor: leader!.person ?? leader!.id, site: s.id, day, key: `enclose:${pid}`, details: `${leader!.name} fenced in a piece of the common pasture at ${s.name} for sheep; the cottagers may not graze it now`, importance: 3 });
      realmNews(realm, day, s.id, "estates", `${leader!.name} has fenced in common land at ${s.name}.`, 2, [leader!.name, s.name]);
      for (const h of hhs.filter((x) => rankOf(x.head.cls) <= 2).slice(0, 4)) addGrievance(store, { who: h.head.id, against: leader!.person ?? leader!.id, cause: `enclosure:${pid}`, weight: 0.3, day });
      count(realm, "enclosures");
    }
  }

  // ---- G1: a hard year's tax revolt (N56 takes the grievances up) ----
  const hidShare = pl.hid / Math.max(1, pl.tax.length);
  const short = hhs.filter((h) => (purses.get(h.key)?.missed ?? 0) > 0).length / hhs.length;
  pl.take = Math.max(0.8, Math.min(1, 1 - hidShare * 0.5 - (pl.farmed ? 0.05 : 0)));
  const purity = s.kingdom ? crownOf(realm, s.kingdom).purity : 1;
  if ((pl.revolt ?? 0) <= day - config.daysPerYear && short + hidShare >= 0.45 && (pl.farmed || purity < 0.85 || need > 0.5) && leader && estUnit(realm, "revolt", s.id, day) < 0.25) {
    pl.revolt = day + 28;
    const who = hhs.filter((h) => rankOf(h.head.cls) <= 3).slice(0, 6);
    for (const h of who) addGrievance(store, { who: h.head.id, against: leader.person ?? leader.id, cause: `taxes:${s.id}:${day}`, weight: 0.4, day });
    if (who[0]) recordLifeEvent(realm, store, { kind: "tax-revolt", actor: who[0].head.id, site: s.id, day, key: `revolt:${s.id}:${day}`, details: `the people of ${s.name} drove off the tax collector${pl.farmed ? " the crown farmed their taxes to" : ""} with sticks and stones`, importance: 5 });
    realmNews(realm, day, s.id, "estates", `A tax revolt in ${s.name}: the collector was driven out.`, 4, [s.name]);
    count(realm, "tax-revolts");
  }
  if ((pl.revolt ?? 0) > day) pl.take = 0.85;

  // ---- X5: poachers in the lord's woods ----
  const forest = policyOf(realm, s.kingdom, "forest_law") === "royal" || (leader?.alive && ["forest", "hills"].includes(landLike(s.terrain)));
  if (forest) {
    for (const h of hhs) {
      const p = purses.get(h.key)!;
      if (rankOf(h.head.cls) > 2 || !(p.missed > 0 || bad)) continue;
      if (estUnit(realm, "poach", h.key, day) >= 0.15) continue;
      pl.snares++;
      p.coin += 4;
      if (estUnit(realm, "keeper", h.key, day) < 0.3) {
        const fine = Math.min(Math.max(0, p.coin), 10);
        p.coin -= fine;
        if (fine > 0) mint(realm, `s:${s.id}`, fine, `a poacher's fine, ${h.head.name}`, undefined, day);
        recordLifeEvent(realm, store, { kind: "poached", actor: h.head.id, site: s.id, day, key: `poach:${h.key}:${day}`, details: `${h.head.name} was caught by the gamekeeper with a hare from ${leader ? `${leader.name}'s` : "the crown's"} woods and fined ${fine} copper${policyOf(realm, s.kingdom, "punishments") === "harsh" ? ", and put in the stocks" : ""}`, importance: 2 });
        count(realm, "poachers-caught");
      }
    }
    // The lord's hunting party, an autumn day.
    if (leader?.alive && estUnit(realm, "hunt", s.id, day) < 0.15) pl.hunt = day + 3;
  }

  // ---- E19: guild burials ----
  burials(realm, store, s, pl, day);

  // ---- F7: family firms and seats ----
  firms(realm, s, hhs, purses, held, day);
}

/** A rise or fall in class is kept (P8). */
export function rankChange(realm: Realm, r: Pick<PersonRow, "id" | "cls">, to: string, why: string, day: number): void {
  const e = estatesPart(realm);
  e.ranks[r.id] = { from: r.cls, to, why, day };
}

/** E19: a guild buries its members from its fund (coin out of its coffer to the gravedigger and the priest); a fund robbed is a scandal. */
function burials(realm: Realm, store: WorldStore, s: Settlement, pl: EstatePlace, day: number): void {
  const guilds = Object.values(realm.factions).filter((f) => !f.dissolved && f.kind === "guild" && f.branches.includes(s.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
  if (guilds.length === 0) return;
  const e = estatesPart(realm);
  const dead = (store.people.loadSite(s.id, "full") as PersonRow[]).filter((r) => r.death !== null && r.faction && guilds.some((g) => g.id === r.faction));
  for (const r of dead) {
    let d: { day: number } | null = null;
    try {
      d = JSON.parse(r.death!) as { day: number };
    } catch {
      d = null;
    }
    if (!d || d.day > day || d.day <= day - 7) continue;
    const g = realm.factions[r.faction!]!;
    const fund = (e.funds[g.id] ??= { set: 0, paid: 0 });
    if (g.wealth < 20) continue;
    const cost = Math.min(12, g.wealth - 10);
    const paid = sinkFund(realm, g.id, cost, `the burial of ${r.name}`, day);
    fund.paid += paid;
    pl.funeral = day + 3;
    recordLifeEvent(realm, store, { kind: "guild-burial", actor: r.id, site: s.id, day, key: `gburial:${r.id}`, details: `${g.name} buried ${r.name} from its burial fund, the members walking behind in the guild's colours`, importance: 2 });
    count(realm, "guild-burials");
  }
  // Once in a long while a fund's keeper makes off with it.
  for (const g of guilds) {
    const fund = (e.funds[g.id] ??= { set: 0, paid: 0 });
    fund.set = Math.round(g.wealth * 0.1);
    if (g.seat !== s.id || fund.set < 30 || estUnit(realm, "fund-robbed", g.id, day) >= 7 / config.daysPerYear / 8) continue;
    const took = sinkFund(realm, g.id, fund.set, "the burial fund, made off with", day);
    fund.robbed = day;
    pl.scandal = day + 7;
    realmNews(realm, day, s.id, "estates", `Scandal in ${s.name}: ${g.name}'s burial fund (${took} copper) is gone, and the widows are owed.`, 3, [g.name, s.name]);
    count(realm, "funds-robbed");
  }
}

/** Paid out to the gravedigger, the priest and the widows: out of the books, as wages to townsfolk are. */
const sinkFund = (realm: Realm, faction: string, amount: number, why: string, day: number): number => sink(realm, `f:${faction}`, amount, why, undefined, day);

/** F7: the families holding a shop, a farm or a manor, carried on through the generations. */
function firms(realm: Realm, s: Settlement, hhs: Household[], purses: Map<string, Purse>, held: Map<string, string[]>, day: number): void {
  const e = estatesPart(realm);
  const pl = placeEst(realm, s.id);
  const live = new Set<string>();
  for (const h of hhs) {
    const fam = surnameOf(h.head.name);
    if (!fam) continue;
    const shop = h.rows.some((r) => r.job.startsWith("shop") || r.cls === "artisan" || r.cls === "merchant");
    const plotsHeld = (held.get(h.key) ?? []).length;
    const kind: "shop" | "farm" | "manor" | null = rankOf(h.head.cls) >= 5 ? "manor" : shop ? "shop" : plotsHeld >= 2 ? "farm" : null;
    if (!kind) continue;
    const id = `${s.id}:${fam}`;
    live.add(id);
    const p = purses.get(h.key)!;
    const fortune = Math.max(0, p.coin - p.debt) + plotsHeld * 20;
    const f = e.firms[id];
    if (!f) {
      if (fortune < 40) continue;
      e.firms[id] = { family: fam, site: s.id, kind, home: h.home, head: h.head.id, headName: h.head.name, since: day, gens: 1, fortune, peak: fortune };
      continue;
    }
    if (f.head !== h.head.id) {
      // The head changed: a child of the old head carries it on (a generation), anyone else of the name keeps it going.
      const heir = h.head.father === f.head || h.head.mother === f.head;
      if (heir) f.gens++;
      f.head = h.head.id;
      f.headName = h.head.name;
    }
    f.kind = kind;
    f.home = h.home;
    f.fortune = fortune;
    f.peak = Math.max(f.peak, fortune);
  }
  for (const [id, f] of Object.entries(e.firms)) {
    if (f.site !== s.id || live.has(id)) continue;
    if (day - f.since > 14) note(realm, day, s.id, `the ${f.family} family's ${f.kind} is gone after ${f.gens} generation${f.gens === 1 ? "" : "s"}`);
    delete e.firms[id];
  }
  pl.signs = Object.values(e.firms)
    .filter((f) => f.site === s.id && f.kind === "shop" && f.home !== null && (f.gens >= 2 || day - f.since >= config.daysPerYear))
    .map((f) => f.home!)
    .slice(0, 12);
}
