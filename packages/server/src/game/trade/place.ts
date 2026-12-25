import type { PersonRow } from "../../store/peopleStore.js";
import { TRADES } from "../ambition/kinds.js";
import { JOBS } from "../ambition/careers.js";
import { addGrievance } from "../chatter/grievance.js";
import type { WorldStore } from "../db.js";
import { streamFor, unitFor, type Rng } from "../dice.js";
import { clamp01, grown } from "../liveness/common.js";
import { recordLifeEvent } from "../people/events.js";
import { traitsOfRow } from "../people/traits.js";
import { KIND_SCALE } from "../realm/economy.js";
import { sink } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import { policyAt, setPolicy } from "../realm/policy.js";
import type { Realm, Settlement } from "../realm/types.js";
import { inPanic } from "../reports/model.js";
import { hallOf } from "../roles/customary.js";
import { seasonDays, seasonOf } from "../weather.js";
import { threatOf } from "../works/threat.js";
import { GOOD_DEFS, type Good } from "./goods.js";
import { marketOf, priceFactorAt, tradeLog, tradeOf, type PlaceMarket } from "./model.js";

/**
 * A place's week in the living economy (N94), on its own weekday: wages that follow labour (E10), how hard the times are and the theft that
 * follows (C1), hoarding and bread riots (E4), buying ahead of fear (E22), a mill built (E17) and the shops' books (E9).
 */
export const PLACE = {
  /** A hand's wage a day where labour is as plentiful as ever, and the cap a crown sets (E10). */
  wage: 2,
  wageCap: 2.5,
  /** Above this wage a crown thinks of capping it. */
  capAt: 3,
  /** Bread this dear (against its base) sets the granary owners hoarding; this dear, with a hoard, a riot is likely (E4). */
  hoardAt: 1.5,
  riotAt: 2,
  riotChance: 0.4,
  /** Days between riots at one place at least. */
  riotRest: 21,
  /** Share of bread and flour held back in a hoard, and laid by in larders when folk are afraid (E22). */
  hoard: 0.25,
  larder: 0.3,
  /** Fear at which folk buy ahead. */
  fearAt: 0.5,
  /** A week's chance of one theft from need, at need 1 (C1). */
  theft: 0.5,
  /** A mill's cost, times the size of the place (E17). */
  mill: 120,
  /** A shop's custom a week at full share, its rent and its stuff (E9); a shop whose book falls to `closeAt` after `minWeeks` shuts. */
  takings: 70,
  rent: 3,
  stuff: 4,
  closeAt: -120,
  minWeeks: 8,
  bookCap: 300,
} as const;

/** The good a trade buys to work, and the good it sells as (E9). */
export const SHOP_GOODS: Record<string, { input: Good; output: Good }> = {
  smith: { input: "iron", output: "tools" },
  baker: { input: "flour", output: "bread" },
  weaver: { input: "wool", output: "cloth" },
  carpenter: { input: "timber", output: "timber" },
  cobbler: { input: "leather", output: "leather" },
  tailor: { input: "cloth", output: "cloth" },
  potter: { input: "stone", output: "stone" },
};

const POOR: ReadonlySet<string> = new Set(["commoner", "serf", "slave"]);

export function placeWeek(realm: Realm, store: WorldStore | undefined, s: Settlement, rows: readonly PersonRow[], day: number): void {
  const m = marketOf(realm, s.id);
  const rng = streamFor(realm.seed, "trade", "week", s.id, day);
  wages(realm, store, s, m, rows, day, rng);
  needAndTheft(realm, store, s, m, rows, day, rng);
  hoardAndRiot(realm, store, s, m, rows, day, rng);
  fearBuying(realm, s, m, day);
  millFor(realm, s, day);
  if (store) shopsWeek(realm, store, s, rows, day);
}

/** E10: the wage follows how many hands there are against the most the place has had; a crown caps it when it climbs. */
function wages(realm: Realm, store: WorldStore | undefined, s: Settlement, m: PlaceMarket, rows: readonly PersonRow[], day: number, rng: Rng): void {
  m.peak = Math.max(s.population, Math.round(m.peak * 0.995));
  const scarcity = m.peak / Math.max(1, s.population);
  let w = PLACE.wage * Math.max(0.7, Math.min(3, scarcity ** 1.5 * (0.85 + (0.3 * s.prosperity) / 100)));
  const capped = s.kingdom ? policyAt(realm, s.id, "wage_cap", day) === "capped" : false;
  if (capped) w = Math.min(w, PLACE.wageCap);
  m.wage = Math.round(w * 100) / 100;
  if (capped || !s.kingdom || w < PLACE.capAt || rng() >= 0.5) return;
  const k = realm.kingdoms[s.kingdom];
  if (!k || k.fallen) return;
  setPolicy(realm, k.id, "wage_cap", "capped", day, `hands in ${s.name} asked ${m.wage} copper a day after so many were lost`, day + 48);
  tradeLog(realm, day, s.id, `the crown of ${k.name} capped wages at ${PLACE.wageCap} copper a day; hands here had asked ${m.wage}`);
  // The workers are angry at the lord who keeps their pay down.
  if (store && s.leader) {
    for (const r of rows.filter((r) => (r.job === "labourer" || r.job === "porter" || r.job === "farmhand") && grown(r, day)).slice(0, 4)) addGrievance(store, { who: r.id, against: s.leader, cause: "wages capped by law", weight: 0.3, day });
  }
}

/** C1: how hard the times are (dear bread, empty stores, low pay), and now and then a desperate person steals. */
function needAndTheft(realm: Realm, store: WorldStore | undefined, s: Settlement, m: PlaceMarket, rows: readonly PersonRow[], day: number, rng: Rng): void {
  const bread = priceFactorAt(realm, s.id, "bread");
  const need = clamp01(0.6 * clamp01((bread - 1.15) / 1.2) + (s.food < 12 ? 0.3 : 0) + 0.2 * clamp01((PLACE.wage - m.wage) / 0.6));
  m.need = Math.round(need * 100) / 100;
  if (!store || need < 0.15 || rng() >= PLACE.theft * need) return;
  const poor = rows.filter((r) => grown(r, day) && POOR.has(r.cls) && r.job !== "child").sort((a, b) => traitsOfRow(b).greed - traitsOfRow(a).greed || (a.id < b.id ? -1 : 1)).slice(0, 6);
  const who = poor[Math.floor(rng() * poor.length)];
  if (!who) return;
  const honest = traitsOfRow(who).greed < 0.4;
  const what = bread >= 1.5 ? "a loaf from the baker's cart" : s.food < 12 ? "a sack of grain from the granary" : "a purse in the market";
  recordLifeEvent(realm, store, { kind: "need-theft", actor: who.id, site: s.id, day, key: `${who.id}:need:${day}`, details: `${who.name} stole ${what}${honest ? ", for the first time, and is ashamed of it" : ""}`, importance: honest ? 3 : 2, why: bread >= 1.5 ? "bread is too dear" : s.food < 12 ? "there is hunger in the place" : "the pay is too low" });
  tally(realm, "need_thefts");
}

/** E4: in a shortage the granary owners and merchants hold bread and flour back; bread too dear sets off a riot, and the crown forbids hoarding. */
function hoardAndRiot(realm: Realm, store: WorldStore | undefined, s: Settlement, m: PlaceMarket, rows: readonly PersonRow[], day: number, rng: Rng): void {
  const forbidden = s.kingdom ? policyAt(realm, s.id, "hoarding", day) === "forbidden" : false;
  const bread = priceFactorAt(realm, s.id, "bread");
  const hoarders = (s.buildings.granary ?? 0) > 0 || !!hallOf(realm, s.id, "merchants");
  if (m.hoard && (forbidden || (bread < 1.2 && s.food > 30))) {
    release(m, 1);
    tradeLog(realm, day, s.id, forbidden ? "the hoarded bread and flour were brought out by order of the crown" : "the hoarders sold what they held back, the shortage over");
  }
  if (!m.hoard && !forbidden && hoarders && (bread >= PLACE.hoardAt || s.food < 25)) {
    m.hoard = {};
    for (const g of ["bread", "flour"] as const) {
      const n = Math.round((m.stock[g] ?? 0) * PLACE.hoard * 100) / 100;
      m.hoard[g] = n;
      m.stock[g] = Math.max(0, (m.stock[g] ?? 0) - n);
    }
    realmNews(realm, day, s.id, "trade", `In ${s.name} the granaries are shut and the merchants hold their flour back, waiting for the price to climb.`, 2, [s.name]);
    tradeLog(realm, day, s.id, "the granary owners and merchants are holding bread and flour back");
  }
  if (!m.hoard || bread < PLACE.riotAt || (m.riot !== undefined && day - m.riot < PLACE.riotRest) || rng() >= PLACE.riotChance) return;
  // The riot: the granary's shutters broken, the hoard looted (half of it into the town's mouths, half spoiled), the watch called.
  m.riot = day;
  release(m, 0.5);
  s.prosperity = Math.max(0, s.prosperity - 3);
  tally(realm, "bread_riots");
  realmNews(realm, day, s.id, "riot", `A crowd broke the shutters of the granary in ${s.name}: bread is too dear and the hoarders would not sell. The watch was called to the square.`, 5, [s.name], { why: "hoarding while bread is dear" });
  tradeLog(realm, day, s.id, "a bread riot: the granary was broken open");
  if (store) {
    const crowd = rows.filter((r) => grown(r, day) && POOR.has(r.cls)).sort((a, b) => (a.id < b.id ? -1 : 1));
    for (let i = 0; i < 4 && crowd.length > 0; i++) {
      const r = crowd.splice(Math.floor(rng() * crowd.length), 1)[0]!;
      recordLifeEvent(realm, store, { kind: "bread-riot", actor: r.id, site: s.id, day, key: `${s.id}:riot:${day}:${r.id}`, details: `${r.name} was in the crowd that broke open the granary of ${s.name}`, importance: 3, why: "bread is too dear and the hoarders would not sell" });
    }
  }
  const k = s.kingdom ? realm.kingdoms[s.kingdom] : undefined;
  if (k && !k.fallen) setPolicy(realm, k.id, "hoarding", "forbidden", day, `after the bread riot in ${s.name}`, day + 48);
}

function release(m: PlaceMarket, share: number): void {
  for (const [g, n] of Object.entries(m.hoard ?? {}) as Array<[Good, number]>) m.stock[g] = Math.round(((m.stock[g] ?? 0) + n * share) * 100) / 100;
  delete m.hoard;
}

/** E22: folk buy ahead when a raid, a war, a panic or a hard winter is feared, and the shortage comes early. */
function fearBuying(realm: Realm, s: Settlement, m: PlaceMarket, day: number): void {
  if (m.panic !== undefined && m.panic >= day) return;
  const t = threatOf(realm, s, day);
  const winter = seasonOf(day) === "autumn" && s.food < 40;
  const why = inPanic(realm, s.id, day) ? "word of a great band in the country" : t.level >= PLACE.fearAt ? (t.why ?? "what is coming") : winter ? "a hard winter coming with the stores low" : null;
  if (!why) return;
  m.larder ??= {};
  for (const g of ["bread", "flour", "salt"] as const) {
    const n = Math.round((m.stock[g] ?? 0) * PLACE.larder * 100) / 100;
    m.larder[g] = (m.larder[g] ?? 0) + n;
    m.stock[g] = Math.max(0, (m.stock[g] ?? 0) - n);
  }
  m.panic = day + 6;
  tally(realm, "panic_buying");
  realmNews(realm, day, s.id, "trade", `Crowds in the market at ${s.name} buy up sacks of flour and salt, afraid of ${why}.`, 2, [s.name], { why });
  tradeLog(realm, day, s.id, `folk are buying ahead, afraid of ${why}`);
}

/** E17: a place with fields and coin builds a mill (water where there is a stream, wind on open ground); most are the lord's. */
function millFor(realm: Realm, s: Settlement, day: number): void {
  const st = tradeOf(realm);
  if (st.mills[s.id] || s.kind === "hamlet" || (s.buildings.farms ?? 0) < 1) return;
  const cost = Math.round(PLACE.mill * KIND_SCALE[s.kind]);
  if (s.treasury < cost * 1.5) return;
  if (sink(realm, `s:${s.id}`, cost, "building a mill", undefined, day) < cost) return;
  const kind = ["valley", "marsh", "coast", "forest", "lakeland", "jungle", "mountain", "moor"].includes(s.terrain) ? "water" : "wind";
  const lord = unitFor(realm.seed, "trade-mill-lord", s.id) < 0.6;
  st.mills[s.id] = { kind, built: day, lord };
  tally(realm, "mills_built");
  realmNews(realm, day, s.id, "building", `${s.name} has built a ${kind === "water" ? "water mill on its stream" : "windmill"}${lord ? ", the lord's, where all must grind their grain" : ""}.`, 2, [s.name]);
  tradeLog(realm, day, s.id, `a ${kind === "water" ? "water mill" : "windmill"} was built${lord ? " (the lord's mill)" : ""}`);
}

/** E9: every shop keeps a book; shops of one trade split its custom by skill; one that loses money long enough shuts and is boarded up. */
export function shopsWeek(realm: Realm, store: WorldStore, s: Settlement, rows: readonly PersonRow[], day: number): void {
  const st = tradeOf(realm);
  const keepers = rows.filter((r) => r.shop !== null && r.shop !== undefined && r.job in TRADES && grown(r, day));
  const byTrade = new Map<string, PersonRow[]>();
  for (const r of keepers) byTrade.set(r.job, [...(byTrade.get(r.job) ?? []), r]);
  const here = new Set(keepers.map((r) => r.id));
  for (const [id, b] of Object.entries(st.shops)) if (b.site === s.id && !here.has(id)) delete st.shops[id];
  for (const [job, list] of [...byTrade].sort((a, b) => a[0].localeCompare(b[0]))) {
    const goods = SHOP_GOODS[job] ?? { input: "timber", output: "timber" };
    const custom = Math.max(5, s.population) / (TRADES[job as keyof typeof TRADES]?.demand ?? 150);
    const weight = (r: PersonRow) => (1 + (r.skill ?? 1)) ** 1.5;
    const all = list.reduce((a, r) => a + weight(r), 0);
    const out = Math.sqrt(priceFactorAt(realm, s.id, goods.output));
    const cost = 7 * (PLACE.rent + PLACE.stuff * priceFactorAt(realm, s.id, goods.input));
    for (const r of list.sort((a, b) => (a.id < b.id ? -1 : 1))) {
      const b = (st.shops[r.id] ??= { site: s.id, trade: job, name: r.name, book: 0, weeks: 0, last: day });
      const takings = PLACE.takings * Math.min(1.5, custom) * (weight(r) / all) * out;
      b.book = Math.min(PLACE.bookCap, Math.round(b.book + takings - cost));
      b.weeks++;
      b.last = day;
      if (b.book > PLACE.closeAt || b.weeks < PLACE.minWeeks || (list.length === 1 && custom >= 0.5)) continue;
      // Shut: the keeper gives it up, the sign comes down, the front is boarded.
      const lot = r.shop!;
      store.careers.endJob(r.id, JOBS.shop(s.id, job), day);
      store.people.update(r.id, { shop: null });
      delete st.shops[r.id];
      const boards = (st.boarded[s.id] ??= []);
      boards.push({ lot, day, trade: job, name: r.name });
      if (boards.length > 6) boards.splice(0, boards.length - 6);
      tally(realm, "shops_failed");
      const shop = TRADES[job as keyof typeof TRADES]?.shop ?? "shop";
      recordLifeEvent(realm, store, { kind: "closed-shop", actor: r.id, site: s.id, day, key: `${r.id}:failed:${day}`, details: `${r.name} shut their ${shop} in ${s.name}: it lost money week after week${list.length > 1 ? `, and the custom went to the other ${GOOD_DEFS[goods.output].word === "tools" ? "smiths" : `${job}s`}` : ""}`, importance: 3, why: "it lost money" });
      tradeLog(realm, day, s.id, `${r.name}'s ${shop} closed, its book ${b.book} copper`);
    }
  }
  // Boarded fronts come down after a season (the house is lived in again or let).
  const boards = st.boarded[s.id];
  if (boards) {
    st.boarded[s.id] = boards.filter((x) => day - x.day <= seasonDays());
    if (st.boarded[s.id]!.length === 0) delete st.boarded[s.id];
  }
}
