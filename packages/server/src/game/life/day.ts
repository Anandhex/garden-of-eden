import type { SocietyAction, SocietyRow } from "@garden-of-eden/shared";
import { config } from "../../config.js";
import type { PlayerState } from "../../npc/types.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { unitFor } from "../dice.js";
import { bornKids, COURT_AFFECTION, COURT_TRUST, PLAYER, propose, spouseOf, wed, type Kin } from "../family.js";
import { lawAt } from "../kin/estate.js";
import { adjust } from "../../npc/relationship.js";
import type { NpcPersona, NpcState } from "../../npc/types.js";
import { note } from "../journal.js";
import { formatMoney } from "../money.js";
import { mint, transfer } from "../realm/ledger.js";
import type { Realm } from "../realm/types.js";
import type { SavedWorld } from "../save.js";
import { storesFactor } from "../events-calendar.js";
import type { Settlement } from "../realm/types.js";
import { askingWage, businessesOf, emptyHouses, HIREABLE, housePrice, INPUT_SHARE, kindOf, landPrice, LEDGER_DAYS, lifeOf, OTHER_KINDS, peekLife, placeName, rentOf, shopPrice, STOCK_DAYS, TRADES, workshopPrice, type Business, type Employee, type Holding, type Role } from "./model.js";
import { knob } from "../../catalog/tuning.js";

/**
 * The player's own life in play (N66 steps 1–4 and 6): buying or renting a house, setting up a workshop, hiring townsfolk to run it, the
 * business's day whether the player is there or not, wages, taxes and skimming, eviction for unpaid rent, and a will. Every coin moves
 * through the realm's ledger (plans README section 24): the price and rent go to the place's treasury, wages into the place, the tax to the
 * head, and only what the workshop makes and sells is minted (wages from work).
 *
 * The ops are reached through the `society` action (N70's one entry point), with the same offer-then-confirm for anything that costs coin.
 */
/** The living and the dead of a place: a house stands empty where its people are all dead. */
export const houseRows = (store: WorldStore, site: string): PersonRow[] => [...(store.people.loadSite(site, "full") as PersonRow[]), ...store.people.diedAt(site, 0)];

export interface LifeHost {
  world: SavedWorld;
  store?: WorldStore | undefined;
  site(): string;
  /** The talkers and townsfolk about (the society host's), for courting. */
  agents?: Record<string, { persona: NpcPersona; state: NpcState; isDead?: boolean }>;
  /** The place's talkers as N11's family sees them (Town.members). */
  members?(): Kin[];
}

export const LIFE_OPS = new Set(["buyhome", "renthome", "leavehome", "buyworkshop", "buyland", "buyshop", "hire", "letgo", "paystaff", "will", "court", "wed", "bequeath"]);
const COSTLY = new Set(["buyhome", "renthome", "buyworkshop", "buyland", "buyshop"]);
/** Courting moves someone's feelings for the player this much, once a day each (N11's rules decide the rest). */
const COURT_STEP = { affection: 4, trust: 2 } as const;
/** A day's output per hand, by skill (0..5), before the market takes what it can. */
const PER_HAND = (skill: number) => 1 + skill;
/** The head's share of a business's takings on its tax day (every 7 days). */
const TAX_SHARE = knob("life.tax_share", 0.1, [0, 1], "The head's share of a business's takings on its tax day (every 7 days).");

const grownRows = (store: WorldStore, site: string, day: number) => (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && day - r.born_day >= 16 * 48);
const trustAt = (p: PlayerState, site: string) => p.repute?.view[site]?.trust ?? p.repute?.at[site]?.trust ?? 0;
const roleOf = (r: Pick<PersonRow, "job" | "skill">): Role => (r.job === "apprentice" ? "apprentice" : (r.skill ?? 0) >= 2 ? "journeyman" : "labourer");

export interface LifeResult {
  ok: boolean;
  lines: string[];
  confirm?: string;
}

/** What a costly op will cost, in words, for the offer; null when it can't be done. */
function priceOf(h: LifeHost, op: string, a: Record<string, unknown>): string | null {
  const realm = h.world.realm!;
  const s = realm.settlements[h.site()];
  if (!s) return null;
  if (op === "buyhome") return `Buy the empty house (no. ${a.building}) in ${s.name} from ${s.leader ? (realm.figures[s.leader]?.name ?? "the head") : "the place"} for ${formatMoney(housePrice(s))}?`;
  if (op === "renthome") return `Rent the empty house (no. ${a.building}) in ${s.name} at ${formatMoney(rentOf(housePrice(s)))} a week, paid weekly? Miss a week and you're warned; miss two and you're out.`;
  if (op === "buyland") return `Take a field lot outside ${s.name} for ${formatMoney(landPrice(s))}? Its grain goes to the town's stores; you'll need hands to work it.`;
  if (op === "buyshop") return `Take a shop on ${s.name}'s market for ${formatMoney(shopPrice(s))}? It sells wares bought at market; you'll need someone to keep it.`;
  if (op === "buyworkshop") return `Take a workshop lot in ${s.name} for a ${String(a.trade)}'s workshop, for ${formatMoney(workshopPrice(s))}? You'll need hands to run it.`;
  return null;
}

/** The player's children, born in play, eldest first. */
const playerKids = (world: SavedWorld): NpcPersona[] => bornKids(world).filter((k) => (k.parents ?? []).includes(PLAYER)).sort((a, b) => (a.bornOnDay ?? 0) - (b.bornOnDay ?? 0) || a.id.localeCompare(b.id));
const talkerDead = (world: SavedWorld, id: string) => world.npcStates?.[id]?.outcome === "dead";

/**
 * Who gets the player's property when they hand it on (N66 decision 6): whom the will names, if they are living; else the kingdom's law
 * (N45's `lawAt`) over the player's grown children (eldest, or eldest son first), then the spouse.
 */
export function heirFor(h: LifeHost, site: string, day: number): { id: string; name: string; by: "will" | "law" } | null {
  const realm = h.world.realm!;
  const life = peekLife(h.world.player);
  const w = life?.will;
  if (w) {
    const row = h.store?.people.get(w.heir);
    const alive = row ? row.death === null : !!h.world.talkers?.[w.heir] && !talkerDead(h.world, w.heir);
    if (alive) return { id: w.heir, name: w.name, by: "will" };
  }
  const law = lawAt(realm, site, day);
  let kids = playerKids(h.world).filter((k) => !k.minor && !talkerDead(h.world, k.id));
  if (law === "eldest_son") kids = [...kids.filter((k) => k.voice?.gender === "male"), ...kids.filter((k) => k.voice?.gender !== "male")];
  const kid = kids[0];
  if (kid) return { id: kid.id, name: kid.name, by: "law" };
  const sp = spouseOf(h.world, PLAYER, (id) => !talkerDead(h.world, id) && (h.store?.people.get(id)?.death ?? null) === null);
  if (sp) return { id: sp, name: h.world.talkers?.[sp]?.persona.name ?? h.store?.people.get(sp)?.name ?? h.agents?.[sp]?.persona.name ?? "your spouse", by: "law" };
  return null;
}

/** A talker as a hand (the player's grown child working the family business). */
export function talkerHand(world: SavedWorld): TalkerHand {
  return (id) => {
    const t = world.talkers?.[id];
    if (!t) return null;
    const skill = Math.max(1, ...Object.values((t.persona.skills ?? {}) as Record<string, number>).map((x) => Number(x) || 0));
    return { name: t.persona.name, site: t.site, dead: talkerDead(world, id), away: !!world.npcStates?.[id]?.companion, skill: Math.min(5, skill) };
  };
}

/** The player's grown children who live where a family business is come to work in it (N66 decision 7), as apprentices. */
export function childrenJoin(h: LifeHost, day: number): string[] {
  const life = peekLife(h.world.player);
  const all = businessesOf(life);
  if (all.length === 0) return [];
  const out: string[] = [];
  for (const k of playerKids(h.world)) {
    if (k.minor || talkerDead(h.world, k.id) || h.world.npcStates?.[k.id]?.companion) continue;
    if (all.some((b) => b.employees.some((e) => e.id === k.id))) continue;
    const site = h.world.talkers?.[k.id]?.site;
    const bz = all.find((b) => b.site === site);
    if (!bz) continue;
    bz.employees.push({ id: k.id, name: k.name, role: "apprentice", wage: 1, loyalty: 80, since: day, owed: 0, stolen: 0, talker: true });
    const line = `${k.name}, grown now, has come to work in the family ${kindOf(bz) === "workshop" ? "workshop" : kindOf(bz)} in ${placeName(h.world.realm!, bz.site)}.`;
    note(h.world.player, { id: `life:child-joins:${k.id}`, day, kind: "family", text: line });
    out.push(line);
  }
  return out;
}

export function lifeAct(h: LifeHost, op: string, args: Record<string, unknown> = {}): LifeResult {
  const realm = h.world.realm;
  const store = h.store;
  const p = h.world.player;
  if (!realm || !store) return { ok: false, lines: ["There's no wider world here for that."] };
  if (!config.society.ownLife) return { ok: false, lines: ["That isn't part of this game (OWN_LIFE is off)."] };
  const day = h.world.day;
  const site = h.site();
  const s = realm.settlements[site];
  const life = lifeOf(p);
  const res = (lines: string[], ok = true): LifeResult => ({ ok, lines });
  if (p.road && op !== "paystaff" && op !== "will") return res(["Not on the road."], false);
  if (COSTLY.has(op) && args.confirm !== true) {
    const text = priceOf(h, op, args);
    if (!text) return res(["That can't be done here."], false);
    (p.society ??= {}).offer = { op, args: { ...args }, text, day };
    return { ok: true, lines: [text], confirm: text };
  }
  switch (op) {
    case "buyhome":
    case "renthome": {
      if (!s) return res(["There's nowhere here to live."], false);
      const b = Number(args.building);
      if (!emptyHouses(houseRows(store, site), life.holdings, site).includes(b)) return res(["That house isn't empty, or isn't for sale."], false);
      if (life.holdings.some((x) => x.kind === "house" && x.site === site)) return res([`You already have a house in ${s.name}.`], false);
      const price = housePrice(s);
      const cost = op === "buyhome" ? price : rentOf(price);
      if (p.money < cost) return res([`You need ${formatMoney(cost)}.`], false);
      transfer(realm, "player", `s:${site}`, cost, op === "buyhome" ? "a house bought" : "rent", p, day);
      const hd: Holding = { id: `ho${life.next++}`, site, kind: "house", building: b, how: op === "buyhome" ? "owned" : "rented", since: day, price: cost, ...(op === "renthome" ? { paidTo: day + 6 } : {}) };
      life.holdings.push(hd);
      p.home = { site, building: b };
      const line = op === "buyhome" ? `The house is yours: a home of your own in ${s.name}.` : `You rent the house in ${s.name}; the first week is paid.`;
      note(p, { id: `life:${hd.id}`, day, kind: "consequence", text: line });
      return res([line]);
    }
    case "leavehome": {
      const hd = life.holdings.find((x) => x.id === args.holding);
      if (!hd) return res(["You hold no such place."], false);
      life.holdings = life.holdings.filter((x) => x.id !== hd.id);
      if (p.home && p.home.site === hd.site && p.home.building === hd.building) delete p.home;
      return res([hd.how === "rented" ? "You give up the house and hand back the key." : "You give the house up: it stands empty again."]);
    }
    case "buyworkshop": {
      if (!s) return res(["There's nowhere here for a workshop."], false);
      if (life.business) return res([`You already run a workshop in ${placeName(realm, life.business.site)}.`], false);
      const trade = String(args.trade ?? "");
      if (!TRADES[trade]) return res(["Not a trade a workshop can take up."], false);
      const price = workshopPrice(s);
      if (p.money < price) return res([`You need ${formatMoney(price)}.`], false);
      transfer(realm, "player", `s:${site}`, price, "a workshop lot", p, day);
      const hd: Holding = { id: `ho${life.next++}`, site, kind: "workshop", building: null, how: "owned", since: day, price };
      life.holdings.push(hd);
      life.business = { id: `bz${life.next++}`, site, holding: hd.id, trade, employees: [], ledger: [], totals: { takings: 0, wages: 0, tax: 0, short: 0 }, since: day };
      const line = `You own a ${trade}'s workshop in ${s.name} now. It needs hands to run it.`;
      note(p, { id: `life:${hd.id}`, day, kind: "consequence", text: line });
      return res([line]);
    }
    case "buyland":
    case "buyshop": {
      if (!s) return res(["There's nowhere here for that."], false);
      const kind = op === "buyland" ? "farm" : "shop";
      if (kind === "shop" && s.kind === "hamlet") return res([`${s.name} has no market for a shop.`], false);
      if ((life.others ?? []).some((b) => kindOf(b) === kind)) return res([`You already have a ${kind}.`], false);
      const price = op === "buyland" ? landPrice(s) : shopPrice(s);
      if (p.money < price) return res([`You need ${formatMoney(price)}.`], false);
      transfer(realm, "player", `s:${site}`, price, op === "buyland" ? "a field lot" : "a shop", p, day);
      const hd: Holding = { id: `ho${life.next++}`, site, kind: op === "buyland" ? "land" : "shop", building: null, how: "owned", since: day, price };
      life.holdings.push(hd);
      (life.others ??= []).push({ id: `bz${life.next++}`, kind, site, holding: hd.id, trade: OTHER_KINDS[kind].trade, employees: [], ledger: [], totals: { takings: 0, wages: 0, tax: 0, short: 0 }, since: day });
      const line = kind === "farm" ? `A field lot outside ${s.name} is yours. It needs hands to work it.` : `You have a shop on ${s.name}'s market. It needs someone to keep it.`;
      note(p, { id: `life:${hd.id}`, day, kind: "consequence", text: line });
      return res([line]);
    }
    case "court": {
      const id = String(args.npc ?? "");
      const a = h.agents?.[id];
      if (!a || a.isDead) return res(["They aren't here."], false);
      if (!config.content.romance) return res(["Romance is off in this game (start with ROMANCE=on)."], false);
      if (a.persona.minor) return res([`${a.persona.name} is a child.`], false);
      if (a.persona.romance?.open === false) return res([`${a.persona.name} isn't looking for that.`], false);
      if (spouseOf(h.world, id) || store.people.get(id)?.spouse) return res([`${a.persona.name} is married.`], false);
      const st = a.state;
      if (st.triggerDay["court"] === day) return res([`You've already spent today with ${a.persona.name}.`], false);
      st.triggerDay["court"] = day;
      adjust(st, "affection", COURT_STEP.affection);
      adjust(st, "trust", COURT_STEP.trust);
      return res([st.affection >= COURT_AFFECTION() && st.relationship >= COURT_TRUST() ? `You walk out with ${a.persona.name}. They'd say yes, if you asked.` : `You walk out with ${a.persona.name}, and they seem glad of it.`]);
    }
    case "wed": {
      const id = String(args.npc ?? "");
      const members = h.members?.() ?? [];
      // A talker of the place: N11's proposal, as it is.
      if (members.some((m) => m.id === id)) {
        const r = propose(h.world, members, id);
        return res([r.message], r.ok);
      }
      // A townsperson who has been courted: N11's rules (both free, old enough, fond and trusting enough), then the wedding.
      const a = h.agents?.[id];
      const row = store.people.get(id);
      if (!a || a.isDead || !row || row.death !== null) return res(["They aren't here."], false);
      if (!config.content.romance) return res(["Romance is off in this game (start with ROMANCE=on)."], false);
      if (a.persona.minor || row.job === "child" || day - row.born_day < 18 * config.daysPerYear) return res([`${a.persona.name} is too young.`], false);
      if (row.spouse || spouseOf(h.world, id)) return res([`${a.persona.name} is already married.`], false);
      const mine = spouseOf(h.world, PLAYER);
      if (mine) return res(["You're already married."], false);
      if (a.state.affection < COURT_AFFECTION() || a.state.relationship < COURT_TRUST()) return res([`${a.persona.name} isn't ready for that. (Court them first.)`], false);
      return res([wed(h.world, members, PLAYER, id)]);
    }
    case "bequeath": {
      const things = [...life.holdings.map((x) => (x.kind === "house" ? "a house" : x.kind === "land" ? "a field lot" : x.kind === "shop" ? "a shop" : "a workshop"))];
      if (things.length === 0) return res(["You have nothing to hand on."], false);
      const heir = heirFor(h, site, day);
      if (!heir) return res(["Nobody to hand it to: name someone in your will, or have a family the law can see."], false);
      // The house goes to the heir as their home, where they live in that place; the businesses are theirs to run.
      for (const hd of life.holdings) {
        if (hd.kind !== "house" || hd.building === null) continue;
        const r = store.people.get(heir.id);
        if (r && r.death === null && r.site === hd.site) store.people.update(r.id, { home: hd.building });
        if (p.home && p.home.site === hd.site && p.home.building === hd.building) delete p.home;
      }
      (life.given ??= []).push({ day, to: heir.id, name: heir.name, what: things, by: heir.by });
      life.holdings = [];
      delete life.business;
      delete life.others;
      const line = `You hand on ${things.join(", ")} to ${heir.name}${heir.by === "law" ? `, as ${placeName(realm, site)}'s law has it` : ", as your will says"}.`;
      note(p, { id: `life:given:${day}`, day, kind: "consequence", text: line });
      return res([line]);
    }
    case "hire": {
      const bz = typeof args.bz === "string" ? businessesOf(life).find((b) => b.id === args.bz) : businessesOf(life).find((b) => b.site === site);
      if (!bz || bz.site !== site) return res(["You have nothing here to hire for."], false);
      const r = typeof args.npc === "string" ? store.people.get(args.npc) : null;
      if (!r || r.site !== site || r.death !== null || r.away) return res(["They aren't here."], false);
      if (businessesOf(life).some((b) => b.employees.some((e) => e.id === r.id))) return res([`${r.name} already works for you.`], false);
      if (!HIREABLE.has(r.job) || r.shop !== null) return res([`${r.name} has work of their own and won't leave it.`], false);
      const ask = askingWage(r, trustAt(p, site));
      const wage = Math.max(1, Math.floor(Number(args.wage ?? ask)));
      if (wage < ask) return res([`${r.name} wants ${formatMoney(ask)} a day, not ${formatMoney(wage)}.`], false);
      const e: Employee = { id: r.id, name: r.name, role: roleOf(r), wage, loyalty: 60, since: day, owed: 0, stolen: 0 };
      bz.employees.push(e);
      return res([`${r.name} will work your ${kindOf(bz) === "workshop" ? `${bz.trade}'s workshop` : kindOf(bz)} as a ${kindOf(bz) === "shop" ? "shopkeeper" : e.role}, for ${formatMoney(wage)} a day.`]);
    }
    case "letgo": {
      const bz = businessesOf(life).find((b) => b.employees.some((x) => x.id === args.npc));
      const e = bz?.employees.find((x) => x.id === args.npc);
      if (!bz || !e) return res(["They don't work for you."], false);
      bz.employees = bz.employees.filter((x) => x.id !== e.id);
      return res([`You let ${e.name} go.`]);
    }
    case "paystaff": {
      const all = businessesOf(life);
      if (all.length === 0) return res(["You have nobody to pay."], false);
      let paid = 0;
      for (const bz of all) for (const e of bz.employees) {
        const due = e.owed * e.wage;
        if (due <= 0) continue;
        const moved = transfer(realm, "player", `s:${bz.site}`, due, "wages owed", p, day);
        if (moved < due) break;
        paid += moved;
        e.owed = 0;
        e.loyalty = Math.min(100, e.loyalty + 10);
      }
      return res([paid > 0 ? `You pay what you owed: ${formatMoney(paid)}.` : "Nobody is owed anything, or you haven't the coin."], paid > 0);
    }
    case "will": {
      const r = typeof args.npc === "string" ? store.people.get(args.npc) : null;
      const talker = typeof args.npc === "string" ? h.world.talkers?.[args.npc] : undefined;
      const name = r?.name ?? (talker?.persona as { name?: string } | undefined)?.name;
      if (!name || (r && r.death !== null)) return res(["Name someone living."], false);
      life.will = { heir: String(args.npc), name, day };
      return res([`Your will names ${name}: what you own goes to them if you give it up.`]);
    }
  }
  return res(["Nothing to do."], false);
}

/** A hand as the business sees them on a day: a townsperson row, or a talker (the player's grown child). */
export interface HandInfo {
  name: string;
  site: string | null;
  dead: boolean;
  away: boolean;
  skill: number;
}
export type TalkerHand = (id: string) => HandInfo | null;

function handInfo(store: WorldStore, e: Employee, talker?: TalkerHand): HandInfo | null {
  if (e.talker) return talker?.(e.id) ?? null;
  const row = store.people.get(e.id);
  return row ? { name: row.name, site: row.site, dead: row.death !== null, away: !!row.away, skill: row.skill ?? 1 } : null;
}

/** What a business makes and what it fetches: its goods' word and base price, and how much of them the place buys a day. */
function goodsOf(bz: Business, s: Settlement): { goods: string; price: number; demand: number } {
  const k = kindOf(bz);
  if (k === "farm") return { goods: OTHER_KINDS.farm.goods, price: Math.max(1, Math.round(OTHER_KINDS.farm.price * storesFactor(s.food) * (0.6 + s.prosperity / 100))), demand: Math.max(2, Math.ceil(s.population / 25)) };
  if (k === "shop") return { goods: OTHER_KINDS.shop.goods, price: Math.max(1, Math.round(OTHER_KINDS.shop.price * (0.6 + s.prosperity / 100))), demand: Math.max(2, Math.ceil(s.population / 30)) };
  const t = TRADES[bz.trade] ?? { goods: "goods", price: 3 };
  return { goods: t.goods, price: Math.max(1, Math.round(t.price * (0.6 + s.prosperity / 100))), demand: Math.max(2, Math.ceil(s.population / 40)) };
}

/**
 * A business's day: its hands make goods from raw stock bought at the place's market (N10), the market takes what it wants of the
 * stock (unsold lots wait, up to a few days' worth), wages are paid (or owed), a disloyal hand skims, the tax is paid. A farm's grain goes
 * into the place's stores.
 */
export function businessDay(realm: Realm, store: WorldStore, p: PlayerState, bz: Business, day: number, talker?: TalkerHand): string[] {
  const s = realm.settlements[bz.site];
  if (!s) return [];
  const out: string[] = [];
  const away = !!p.road || p.site !== bz.site;
  const g = goodsOf(bz, s);
  let made = 0;
  let wages = 0;
  let short = 0;
  const here: Array<{ e: Employee; hand: HandInfo }> = [];
  for (const e of [...bz.employees]) {
    const hand = handInfo(store, e, talker);
    if (!hand || hand.dead || hand.site !== bz.site) {
      bz.employees = bz.employees.filter((x) => x.id !== e.id);
      out.push(`${e.name} no longer works your ${kindOf(bz) === "workshop" ? `${bz.trade}'s workshop` : kindOf(bz)} in ${s.name}${hand?.dead ? ": they have died" : ""}.`);
      continue;
    }
    if (hand.away) continue;
    here.push({ e, hand });
    made += PER_HAND(hand.skill);
  }
  // Raw stock from the place's market for what is made: bought by the hands from the day's till, and paid into the place (below).
  const inputCost = Math.ceil(g.price * INPUT_SHARE[kindOf(bz)]);
  // The market takes what a place of its size and fortune wants; the rest waits on the shelf (and past a few days' worth, spoils).
  bz.stock = (bz.stock ?? 0) + made;
  const sold = Math.min(bz.stock, g.demand);
  bz.stock = Math.min(bz.stock - sold, g.demand * STOCK_DAYS());
  let takings = sold * g.price;
  // A farm's grain feeds the place (N30's stores).
  if (kindOf(bz) === "farm" && sold > 0) s.food = Math.min(100, s.food + sold * 0.05);
  // A hand who has little love for the player, with the till in reach, takes some of it (N47's rule: the greedy and the disloyal); one
  // owed wages pays themselves.
  for (const { e } of here) {
    if ((e.loyalty >= 40 && e.owed === 0) || takings <= 0) continue;
    const tempt = e.owed > 0 ? Math.min(0.9, 0.5 + e.owed * 0.1) : (40 - e.loyalty) / 40;
    if (unitFor(realm.seed, "skim", bz.id, e.id, day) < tempt) {
      const take = Math.max(1, Math.floor((takings / Math.max(1, here.length)) * 0.4));
      takings -= take;
      short += take;
      e.stolen += take;
    }
  }
  if (takings > 0) mint(realm, "player", takings, `${g.goods} sold`, p, day);
  const inputs = made > 0 && inputCost > 0 ? transfer(realm, "player", `s:${bz.site}`, made * inputCost, "raw stock", p, day) : 0;
  // Wages: paid from the player's purse into the place, or owed.
  for (const { e } of here) {
    const moved = p.money >= e.wage ? transfer(realm, "player", `s:${bz.site}`, e.wage, "wages", p, day) : 0;
    if (moved >= e.wage) {
      wages += moved;
      e.loyalty = Math.min(100, e.loyalty + 1);
    } else {
      e.owed++;
      e.loyalty = Math.max(0, e.loyalty - 8);
    }
  }
  // Leaving: owed too long, or no loyalty left.
  for (const { e } of here) {
    if (e.owed >= 5 || e.loyalty <= 5) {
      bz.employees = bz.employees.filter((x) => x.id !== e.id);
      const line = `${e.name} has left your ${kindOf(bz) === "workshop" ? "workshop" : kindOf(bz)} in ${s.name}${e.owed >= 5 ? ", tired of waiting for wages" : ""}.`;
      note(p, { id: `life:left:${e.id}:${day}`, day, kind: "consequence", text: line });
      out.push(line);
    }
  }
  // The head's share on the tax day.
  let tax = 0;
  if ((day - bz.since) % 7 === 6) {
    const week = bz.ledger.filter((l) => day - l.day < 7).reduce((a, l) => a + l.takings, 0) + takings;
    tax = transfer(realm, "player", `s:${bz.site}`, Math.floor(week * TAX_SHARE()), "a business's tax", p, day);
  }
  bz.ledger.push({ day, made, sold, takings, wages, tax, short, away, inputs, stock: bz.stock });
  if (bz.ledger.length > LEDGER_DAYS()) bz.ledger.splice(0, bz.ledger.length - LEDGER_DAYS());
  bz.totals.takings += takings;
  bz.totals.wages += wages;
  bz.totals.tax += tax;
  bz.totals.short += short;
  // The steward's word (N34's letters, as a note for now): once a week while the player is away.
  if (away && here.length > 0 && (bz.wordSent === undefined || day - bz.wordSent >= 7)) {
    bz.wordSent = day;
    const week = bz.ledger.filter((l) => day - l.day < 7);
    const head = [...here].sort((a, b) => b.hand.skill - a.hand.skill || a.e.id.localeCompare(b.e.id))[0]!;
    note(p, { id: `life:word:${bz.id}:${day}`, day, kind: "consequence", text: `Word from ${head.e.name} in ${s.name}: the ${kindOf(bz) === "workshop" ? "workshop" : kindOf(bz)} sold ${week.reduce((a, l) => a + l.sold, 0)} lots of ${g.goods} this week, for ${formatMoney(week.reduce((a, l) => a + l.takings, 0))}.` });
  }
  return out;
}

/** Rent due on a rented house: paid from the purse, a warning, then out. */
function rentDay(realm: Realm, p: PlayerState, hd: Holding, day: number): string[] {
  if (hd.how !== "rented" || hd.paidTo === undefined || day <= hd.paidTo) return [];
  const name = placeName(realm, hd.site);
  const paid = p.money >= hd.price ? transfer(realm, "player", `s:${hd.site}`, hd.price, "rent", p, day) : 0;
  if (paid >= hd.price) {
    hd.paidTo += 7;
    delete hd.warned;
    return [];
  }
  if (hd.warned === undefined) {
    hd.warned = day;
    return [`The rent on your house in ${name} is due (${formatMoney(hd.price)}) and you haven't paid. Pay within the week or you're out.`];
  }
  if (day - hd.warned < 7) return [];
  const life = lifeOf(p);
  life.holdings = life.holdings.filter((x) => x.id !== hd.id);
  if (p.home && p.home.site === hd.site && p.home.building === hd.building) delete p.home;
  const line = `You're turned out of the house in ${name} for the rent you owed.`;
  note(p, { id: `life:evicted:${hd.id}`, day, kind: "consequence", text: line });
  return [line];
}

/** The player's day for N66: rent, the business, a spouse moving into the player's house. */
export function lifePlayerDay(h: LifeHost, day: number): string[] {
  const realm = h.world.realm;
  const store = h.store;
  const p = h.world.player;
  const life = peekLife(p);
  if (!realm || !store || !life || !config.society.ownLife) return [];
  const out: string[] = [];
  for (const hd of [...life.holdings]) out.push(...rentDay(realm, p, hd, day));
  out.push(...childrenJoin(h, day));
  for (const bz of businessesOf(life)) out.push(...businessDay(realm, store, p, bz, day, talkerHand(h.world)));
  // A spouse lives with the player once they have a house (N66 decision 4: the spouse moves into the player's home).
  const spouse = spouseOf(h.world, PLAYER);
  const house = life.holdings.find((x) => x.kind === "house");
  if (spouse && house) note(p, { id: `life:spouse-home:${spouse}`, day, kind: "family", text: `${h.world.talkers?.[spouse] ? ((h.world.talkers[spouse]!.persona as { name?: string }).name ?? "Your spouse") : "Your spouse"} lives with you in your house in ${placeName(realm, house.site)}.` });
  return out;
}

const btn = (id: string, label: string, op: string, o: { args?: Record<string, string | number>; enabled?: boolean; why?: string; danger?: boolean; input?: { arg: string; placeholder: string } } = {}): SocietyAction => ({
  id: `life:${id}`,
  label,
  op,
  enabled: o.enabled ?? true,
  ...(o.args ? { args: o.args } : {}),
  ...(o.why ? { why: o.why } : {}),
  ...(o.danger ? { danger: true } : {}),
  ...(o.input ? { input: o.input } : {}),
});

/** The rows of the player's Life page: what they hold, the workshop and its hands, what's for sale here, the household and the will. */
export function lifeRows(h: LifeHost, npcIds: readonly string[] = []): SocietyRow[] {
  const realm = h.world.realm;
  const store = h.store;
  const p = h.world.player;
  if (!realm || !store || !config.society.ownLife) return [];
  const day = h.world.day;
  const site = h.site();
  const s = realm.settlements[site];
  const life = peekLife(p);
  const rows: SocietyRow[] = [];
  for (const hd of life?.holdings ?? []) {
    const where = placeName(realm, hd.site);
    rows.push({
      text: hd.kind === "house" ? `${hd.how === "owned" ? "Your house" : "The house you rent"} in ${where}${hd.how === "rented" ? ` (${formatMoney(hd.price)} a week${hd.warned !== undefined ? ", rent owed" : ""})` : ""}.` : `Your workshop lot in ${where}.`,
      ...(hd.kind === "house" ? { actions: [btn(`leave:${hd.id}`, hd.how === "rented" ? "Give it up" : "Give it up", "leavehome", { args: { holding: hd.id }, enabled: !p.road, danger: true })] } : {}),
    });
  }
  for (const bz of businessesOf(life)) {
    const last = bz.ledger.slice(-7);
    const awayDays = last.filter((l) => l.away && l.sold > 0).length;
    const what = kindOf(bz) === "workshop" ? `${bz.trade}'s workshop` : kindOf(bz);
    const stock = bz.stock ? `; ${bz.stock} lot${bz.stock === 1 ? "" : "s"} unsold` : "";
    const inputs = last.reduce((a, l) => a + (l.inputs ?? 0), 0);
    rows.push({ text: `Your ${what} in ${placeName(realm, bz.site)}: ${bz.employees.length} hand${bz.employees.length === 1 ? "" : "s"}. This week: ${last.reduce((a, l) => a + l.sold, 0)} sold for ${formatMoney(last.reduce((a, l) => a + l.takings, 0))}${awayDays > 0 ? ` (${awayDays} day${awayDays === 1 ? "" : "s"} while you were away)` : ""}; stock bought ${formatMoney(inputs)}; wages ${formatMoney(last.reduce((a, l) => a + l.wages, 0))}; tax ${formatMoney(last.reduce((a, l) => a + l.tax, 0))}${stock}.${last.some((l) => l.short > 0) ? " Some days' takings come up short." : ""}` });
    const owed = bz.employees.reduce((a, e) => a + e.owed * e.wage, 0);
    for (const e of bz.employees) rows.push({ text: `${e.name}, ${e.talker ? "your child, " : ""}${e.role}, ${formatMoney(e.wage)} a day${e.owed > 0 ? `, owed ${e.owed} days` : ""}; ${e.loyalty >= 70 ? "loyal" : e.loyalty >= 40 ? "content" : "sullen"}.`, actions: [btn(`letgo:${e.id}`, "Let go", "letgo", { args: { npc: e.id }, danger: true })] });
    if (owed > 0) rows.push({ text: `You owe ${formatMoney(owed)} in wages at the ${what}.`, actions: [btn(`paystaff:${bz.id}`, "Pay what's owed", "paystaff", { enabled: p.money >= owed })] });
    if (bz.site === site && !p.road) {
      const taken = new Set(businessesOf(life).flatMap((b) => b.employees.map((e) => e.id)));
      const hands = npcIds.map((id) => store.people.get(id)).filter((r): r is PersonRow => !!r && r.site === site && r.death === null && HIREABLE.has(r.job) && r.shop === null && !taken.has(r.id));
      for (const r of hands.slice(0, 4)) rows.push({ text: `${r.name} (${r.job}) might work your ${what}.`, actions: [btn(`hire:${bz.id}:${r.id}`, `Hire (${formatMoney(askingWage(r, trustAt(p, site)))} a day)`, "hire", { args: { npc: r.id, wage: askingWage(r, trustAt(p, site)), bz: bz.id } })] });
    }
  }
  if (s && !p.road) {
    const empty = emptyHouses(houseRows(store, site), life?.holdings ?? [], site).slice(0, 3);
    const hasHouse = (life?.holdings ?? []).some((x) => x.kind === "house" && x.site === site);
    for (const b of hasHouse ? [] : empty)
      rows.push({
        text: `An empty house in ${s.name} (no. ${b}): its household is gone.`,
        actions: [btn(`buy:${b}`, `Buy (${formatMoney(housePrice(s))})`, "buyhome", { args: { building: b }, enabled: p.money >= housePrice(s) }), btn(`rent:${b}`, `Rent (${formatMoney(rentOf(housePrice(s)))} a week)`, "renthome", { args: { building: b }, enabled: p.money >= rentOf(housePrice(s)) })],
      });
    const others = life?.others ?? [];
    if (!others.some((b) => kindOf(b) === "farm")) rows.push({ text: `A field lot outside ${s.name} is to be had for ${formatMoney(landPrice(s))}.`, actions: [btn("land", "Take the field lot", "buyland", { enabled: p.money >= landPrice(s) })] });
    if (!others.some((b) => kindOf(b) === "shop") && s.kind !== "hamlet") rows.push({ text: `A shop on ${s.name}'s market is to be had for ${formatMoney(shopPrice(s))}.`, actions: [btn("shop", "Take the shop", "buyshop", { enabled: p.money >= shopPrice(s) })] });
    if (!life?.business && s.kind !== "hamlet") rows.push({ text: `${s.name}'s head will grant a workshop lot for ${formatMoney(workshopPrice(s))}.`, actions: Object.keys(TRADES).map((t) => btn(`shop:${t}`, `A ${t}'s`, "buyworkshop", { args: { trade: t }, enabled: p.money >= workshopPrice(s) })) });
  }
  // The household (N11's family: a spouse and children who live their own lives).
  const spouse = spouseOf(h.world, PLAYER);
  const nameOf = (id: string) => ((h.world.talkers?.[id]?.persona as { name?: string } | undefined)?.name ?? id);
  const kids = bornKids(h.world).filter((k) => (k.parents ?? []).includes(PLAYER));
  if (spouse || kids.length > 0) rows.push({ text: `Your household: ${[spouse ? `married to ${nameOf(spouse)}` : null, kids.length > 0 ? `children ${kids.map((k) => k.name).join(", ")}` : null].filter(Boolean).join("; ")}. You don't age; they do.` });
  if (life?.will) rows.push({ text: `Your will names ${life.will.name} (day ${life.will.day}).` });
  // Courting (N11's rules through the one action): people about who are free and grown.
  if (config.content.romance && !spouse && !p.road) {
    for (const id of npcIds.slice(0, 40)) {
      const a = h.agents?.[id];
      if (!a || a.isDead || a.persona.minor || a.persona.romance?.open === false || !a.state.metBefore) continue;
      const row = store.people.get(id);
      if (row && (row.spouse || row.death !== null || row.job === "child")) continue;
      if (spouseOf(h.world, id)) continue;
      const ready = a.state.affection >= COURT_AFFECTION() && a.state.relationship >= COURT_TRUST();
      rows.push({ text: `${a.persona.name} ${ready ? "would have you, if you asked" : "is free"}.`, actions: [btn(`court:${id}`, "Walk out with them", "court", { args: { npc: id }, enabled: a.state.triggerDay["court"] !== day }), ...(ready ? [btn(`wed:${id}`, "Ask them to marry you", "wed", { args: { npc: id } })] : [])] });
      if (rows.length > 40) break;
    }
  }
  if ((life?.holdings.length ?? 0) > 0) {
    const heir = heirFor(h, site, day);
    rows.push({ text: heir ? `If you hand on what you own, it goes to ${heir.name} (${heir.by === "will" ? "your will" : "the law here"}).` : "If you hand on what you own, nobody would take it: name someone in your will.", actions: [btn("bequeath", "Hand it all on", "bequeath", { enabled: !!heir, danger: true })] });
  }
  for (const g of (life?.given ?? []).slice(-2)) rows.push({ text: `Day ${g.day}: you handed on ${g.what.join(", ")} to ${g.name}.` });
  return rows;
}
