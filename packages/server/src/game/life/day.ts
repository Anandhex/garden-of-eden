import type { SocietyAction, SocietyRow } from "@garden-of-eden/shared";
import { config } from "../../config.js";
import type { PlayerState } from "../../npc/types.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { unitFor } from "../dice.js";
import { bornKids, PLAYER, spouseOf } from "../family.js";
import { note } from "../journal.js";
import { formatMoney } from "../money.js";
import { mint, transfer } from "../realm/ledger.js";
import type { Realm } from "../realm/types.js";
import type { SavedWorld } from "../save.js";
import { askingWage, emptyHouses, HIREABLE, housePrice, LEDGER_DAYS, lifeOf, peekLife, placeName, rentOf, TRADES, workshopPrice, type Business, type Employee, type Holding, type Role } from "./model.js";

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
}

export const LIFE_OPS = new Set(["buyhome", "renthome", "leavehome", "buyworkshop", "hire", "letgo", "paystaff", "will"]);
const COSTLY = new Set(["buyhome", "renthome", "buyworkshop"]);
/** A day's output per hand, by skill (0..5), before the market takes what it can. */
const PER_HAND = (skill: number) => 1 + skill;
/** The head's share of a business's takings on its tax day (every 7 days). */
const TAX_SHARE = 0.1;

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
  if (op === "buyworkshop") return `Take a workshop lot in ${s.name} for a ${String(a.trade)}'s workshop, for ${formatMoney(workshopPrice(s))}? You'll need hands to run it.`;
  return null;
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
    case "hire": {
      const bz = life.business;
      if (!bz || bz.site !== site) return res(["You have no workshop here to hire for."], false);
      const r = typeof args.npc === "string" ? store.people.get(args.npc) : null;
      if (!r || r.site !== site || r.death !== null || r.away) return res(["They aren't here."], false);
      if (bz.employees.some((e) => e.id === r.id)) return res([`${r.name} already works for you.`], false);
      if (!HIREABLE.has(r.job) || r.shop !== null) return res([`${r.name} has work of their own and won't leave it.`], false);
      const ask = askingWage(r, trustAt(p, site));
      const wage = Math.max(1, Math.floor(Number(args.wage ?? ask)));
      if (wage < ask) return res([`${r.name} wants ${formatMoney(ask)} a day, not ${formatMoney(wage)}.`], false);
      const e: Employee = { id: r.id, name: r.name, role: roleOf(r), wage, loyalty: 60, since: day, owed: 0, stolen: 0 };
      bz.employees.push(e);
      return res([`${r.name} will work your ${bz.trade}'s workshop as a ${e.role}, for ${formatMoney(wage)} a day.`]);
    }
    case "letgo": {
      const bz = life.business;
      const e = bz?.employees.find((x) => x.id === args.npc);
      if (!bz || !e) return res(["They don't work for you."], false);
      bz.employees = bz.employees.filter((x) => x.id !== e.id);
      return res([`You let ${e.name} go.`]);
    }
    case "paystaff": {
      const bz = life.business;
      if (!bz) return res(["You have nobody to pay."], false);
      let paid = 0;
      for (const e of bz.employees) {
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

/** A business's day: its hands make goods, the market takes what it can, wages are paid (or owed), a disloyal hand skims, the tax is paid. */
export function businessDay(realm: Realm, store: WorldStore, p: PlayerState, bz: Business, day: number): string[] {
  const s = realm.settlements[bz.site];
  if (!s) return [];
  const out: string[] = [];
  const away = !!p.road || p.site !== bz.site;
  const t = TRADES[bz.trade] ?? { goods: "goods", price: 3 };
  let made = 0;
  let wages = 0;
  let short = 0;
  const here: Array<{ e: Employee; row: PersonRow }> = [];
  for (const e of [...bz.employees]) {
    const row = store.people.get(e.id);
    if (!row || row.death !== null || row.site !== bz.site) {
      bz.employees = bz.employees.filter((x) => x.id !== e.id);
      out.push(`${e.name} no longer works your workshop in ${s.name}${row?.death ? ": they have died" : ""}.`);
      continue;
    }
    if (row.away) continue;
    here.push({ e, row });
    made += PER_HAND(row.skill ?? 1);
  }
  // The market takes what a place of its size and fortune wants of a workshop's goods.
  const demand = Math.max(2, Math.ceil(s.population / 40));
  const sold = Math.min(made, demand);
  const price = Math.max(1, Math.round(t.price * (0.6 + s.prosperity / 100)));
  let takings = sold * price;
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
  if (takings > 0) mint(realm, "player", takings, `${bz.trade}'s workshop takings`, p, day);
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
      const line = `${e.name} has left your workshop in ${s.name}${e.owed >= 5 ? ", tired of waiting for wages" : ""}.`;
      note(p, { id: `life:left:${e.id}:${day}`, day, kind: "consequence", text: line });
      out.push(line);
    }
  }
  // The head's share on the tax day.
  let tax = 0;
  if ((day - bz.since) % 7 === 6) {
    const week = bz.ledger.filter((l) => day - l.day < 7).reduce((a, l) => a + l.takings, 0) + takings;
    tax = transfer(realm, "player", `s:${bz.site}`, Math.floor(week * TAX_SHARE), "a workshop's tax", p, day);
  }
  bz.ledger.push({ day, made, sold, takings, wages, tax, short, away });
  if (bz.ledger.length > LEDGER_DAYS) bz.ledger.splice(0, bz.ledger.length - LEDGER_DAYS);
  bz.totals.takings += takings;
  bz.totals.wages += wages;
  bz.totals.tax += tax;
  bz.totals.short += short;
  // The steward's word (N34's letters, as a note for now): once a week while the player is away.
  if (away && here.length > 0 && (bz.wordSent === undefined || day - bz.wordSent >= 7)) {
    bz.wordSent = day;
    const week = bz.ledger.filter((l) => day - l.day < 7);
    const head = [...here].sort((a, b) => (b.row.skill ?? 0) - (a.row.skill ?? 0) || a.e.id.localeCompare(b.e.id))[0]!;
    note(p, { id: `life:word:${bz.id}:${day}`, day, kind: "consequence", text: `Word from ${head.e.name} in ${s.name}: the workshop sold ${week.reduce((a, l) => a + l.sold, 0)} lots of ${t.goods} this week, for ${formatMoney(week.reduce((a, l) => a + l.takings, 0))}.` });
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
  if (life.business) out.push(...businessDay(realm, store, p, life.business, day));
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
  const bz = life?.business;
  if (bz) {
    const last = bz.ledger.slice(-7);
    const awayDays = last.filter((l) => l.away && l.sold > 0).length;
    rows.push({ text: `Your ${bz.trade}'s workshop in ${placeName(realm, bz.site)}: ${bz.employees.length} hand${bz.employees.length === 1 ? "" : "s"}. This week: ${last.reduce((a, l) => a + l.sold, 0)} sold for ${formatMoney(last.reduce((a, l) => a + l.takings, 0))}${awayDays > 0 ? ` (${awayDays} day${awayDays === 1 ? "" : "s"} while you were away)` : ""}; wages ${formatMoney(last.reduce((a, l) => a + l.wages, 0))}; tax ${formatMoney(last.reduce((a, l) => a + l.tax, 0))}.${last.some((l) => l.short > 0) ? " Some days' takings come up short." : ""}` });
    const owed = bz.employees.reduce((a, e) => a + e.owed * e.wage, 0);
    for (const e of bz.employees) rows.push({ text: `${e.name}, ${e.role}, ${formatMoney(e.wage)} a day${e.owed > 0 ? `, owed ${e.owed} days` : ""}; ${e.loyalty >= 70 ? "loyal" : e.loyalty >= 40 ? "content" : "sullen"}.`, actions: [btn(`letgo:${e.id}`, "Let go", "letgo", { args: { npc: e.id }, danger: true })] });
    if (owed > 0) rows.push({ text: `You owe ${formatMoney(owed)} in wages.`, actions: [btn("paystaff", "Pay what's owed", "paystaff", { enabled: p.money >= owed })] });
    if (bz.site === site && !p.road) {
      const hands = npcIds.map((id) => store.people.get(id)).filter((r): r is PersonRow => !!r && r.site === site && r.death === null && HIREABLE.has(r.job) && r.shop === null && !bz.employees.some((e) => e.id === r.id));
      for (const r of hands.slice(0, 4)) rows.push({ text: `${r.name} (${r.job}) might work for you.`, actions: [btn(`hire:${r.id}`, `Hire (${formatMoney(askingWage(r, trustAt(p, site)))} a day)`, "hire", { args: { npc: r.id, wage: askingWage(r, trustAt(p, site)) } })] });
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
    if (!bz && s.kind !== "hamlet") rows.push({ text: `${s.name}'s head will grant a workshop lot for ${formatMoney(workshopPrice(s))}.`, actions: Object.keys(TRADES).map((t) => btn(`shop:${t}`, `A ${t}'s`, "buyworkshop", { args: { trade: t }, enabled: p.money >= workshopPrice(s) })) });
  }
  // The household (N11's family: a spouse and children who live their own lives).
  const spouse = spouseOf(h.world, PLAYER);
  const nameOf = (id: string) => ((h.world.talkers?.[id]?.persona as { name?: string } | undefined)?.name ?? id);
  const kids = bornKids(h.world).filter((k) => (k.parents ?? []).includes(PLAYER));
  if (spouse || kids.length > 0) rows.push({ text: `Your household: ${[spouse ? `married to ${nameOf(spouse)}` : null, kids.length > 0 ? `children ${kids.map((k) => k.name).join(", ")}` : null].filter(Boolean).join("; ")}. You don't age; they do.` });
  if (life?.will) rows.push({ text: `Your will names ${life.will.name} (day ${life.will.day}).` });
  void day;
  return rows;
}
