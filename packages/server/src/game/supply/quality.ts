import type { PersonRow } from "../../store/peopleStore.js";
import { honesty, purseToHolder, purseToPurse } from "../justice/ctx.js";
import { realmNews } from "../realm/log.js";
import { watchArmed } from "./extras.js";
import { count, NE, neUnit, note, type Fraud, type Home } from "./state.js";
import { evt, type NeedsCtx } from "./week.js";

/**
 * N105 fourth cut: quality and fraud.
 *
 * - **Quality.** Tools and clothes come good, middling or poor, by the skill of the smith or weaver who made them (N40 skill 0..5): a
 *   master's tools last longer, an apprentice's wear out fast (`poorWear`). Good goods cost a little more, poor ones less.
 * - **Poor goods sold as good.** A dishonest maker with little skill sells poor work at a good price. The buyer finds out when it wears
 *   through. It is a cheat like any other, and the watch can catch it.
 * - **Short weight and watered ale.** A dishonest baker, brewer, miller, stallholder or innkeeper may start cheating: each week a few
 *   households are served short and their coin goes to the cheat's household. The watch (or the market reeve) catches a cheat now and then,
 *   more often with a watch in good arms (N105 third cut) and the longer it runs. A caught cheat pays back what they took, pays a fine to
 *   the town, faces a case before the law (N100, theft), and their shop is shut for a while.
 *
 * Shown: a master's shop has a gilt sign; a caught cheat's shop has boards across the door and the town's notice nailed to it.
 */

/** How fast a thing of quality q (0 poor, 1 middling, 2 good) wears, against middling. */
export const qWear = (q: number | undefined): number => (q === 0 ? NE.poorWear() : q === 2 ? 1 / NE.poorWear() : 1);

/** What a thing of quality q costs, against middling. */
export const qPrice = (q: number): number => (q === 0 ? 0.8 : q === 2 ? 1.25 : 1);

export const Q_WORDS = ["poor", "middling", "good"] as const;

/** The quality a maker's work comes out at: their skill decides; no maker at the place means the market's middling. */
export function qualityOf(maker: PersonRow | undefined): number {
  if (!maker) return 1;
  const sk = maker.skill ?? 1;
  return sk >= 4 ? 2 : sk >= 2 ? 1 : 0;
}

/** Would this maker pass poor work off as good? The dishonest with poor skill. */
export const passesOff = (maker: PersonRow | undefined): boolean => !!maker && qualityOf(maker) === 0 && honesty(maker) < 0.3;

/** A purchase of tools (k 0) or clothes (k 1) from a maker: sets the home's quality, and returns the price factor paid. */
export function bought(c: NeedsCtx, home: Home, k: 0 | 1, maker: PersonRow | undefined): number {
  const q = qualityOf(maker);
  const cheat = passesOff(maker);
  const qs = (home.q ??= [1, 1]);
  qs[k] = q;
  if (cheat && maker) {
    startCheat(c, maker, "poor goods sold as good");
    count(c.realm, "poor-sold-as-good");
    return qPrice(2);
  }
  return qPrice(q);
}

/** Quality in words for a home's tip, or null when middling. */
export function qualityWords(home: Home): string | null {
  if (!home.q) return null;
  const bits = [home.q[0] !== 1 ? `${Q_WORDS[home.q[0]!]} tools` : null, home.q[1] !== 1 ? `${Q_WORDS[home.q[1]!]} clothes` : null].filter((x) => x !== null);
  return bits.length ? bits.join(" and ") : null;
}

const SELLERS: Record<string, Fraud> = { baker: "short weight", brewer: "watered ale", innkeeper: "watered ale", miller: "chalked flour", stallholder: "short weight", merchant: "short weight" };

function startCheat(c: NeedsCtx, r: PersonRow, how: Fraud): void {
  const cheats = (c.pl.cheats ??= {});
  if (cheats[r.id]) return;
  cheats[r.id] = { name: r.name, since: c.day, how, took: 0, shop: r.shop ?? null };
  count(c.realm, "cheats-started");
}

const byId = (a: { id: string }, b: { id: string }): number => (a.id < b.id ? -1 : 1);

/** A week of the market's cheats: new ones start, each takes from a few households, and some are caught. */
export function fraudWeek(c: NeedsCtx): void {
  const { realm, s, day, pl } = c;
  const live = new Map(c.adults.map((r) => [r.id, r]));
  // Masters' shops: a gilt sign over the door.
  const masters = c.adults.filter((r) => r.shop !== null && r.shop !== undefined && (r.skill ?? 0) >= 4).map((r) => r.shop!).sort((a, b) => a - b);
  if (masters.length) pl.masters = [...new Set(masters)].slice(0, 20);
  else delete pl.masters;
  // New cheats.
  for (const r of c.adults.filter((x) => SELLERS[x.job] !== undefined && honesty(x) < 0.3).sort(byId)) {
    if (pl.cheats?.[r.id]) continue;
    if (neUnit(realm, "cheat", r.id, day) < NE.cheat()) startCheat(c, r, SELLERS[r.job]!);
  }
  if (!pl.cheats) return;
  const watch = c.adults.filter((r) => r.job === "guard" || r.job === "watchman").length;
  for (const id of Object.keys(pl.cheats).sort()) {
    const ch = pl.cheats[id]!;
    const r = live.get(id);
    // Dead, gone or the trade given up: the cheat ends with them.
    if (!r || (ch.how !== "poor goods sold as good" && SELLERS[r.job] === undefined)) {
      delete pl.cheats[id];
      continue;
    }
    const own = r.home === null ? undefined : c.purse(`hh:${s.id}:${r.home}`);
    // Serve a few households short (poor goods sold as good took its coin at the sale).
    if (ch.how !== "poor goods sold as good" && c.households.length > 1) {
      const start = Math.floor(neUnit(realm, "cheat-who", id, day) * c.households.length);
      const n = Math.min(8, c.households.length);
      for (let k = 0; k < n; k++) {
        const h = c.households[(start + k) % c.households.length]!;
        if (h.lot === r.home) continue;
        ch.took += purseToPurse(c.purse(h.key), own, NE.cheatTake());
      }
    }
    // Caught?
    const weeks = (day - ch.since) / 7;
    const chance = NE.catchCheat() * watchArmed(realm, s.id) * (watch > 0 ? 1.4 : 0.7) * (1 + weeks / 26);
    if (neUnit(realm, "cheat-caught", id, day) >= chance) continue;
    // Pay back what they took (spread over the households they cheated, the first ones first) and the fine to the town.
    let back = Math.min(ch.took, Math.max(0, Math.floor(own?.coin ?? 0)));
    for (const h of c.households) {
      if (back <= 0) break;
      if (h.lot === r.home) continue;
      back -= purseToPurse(own, c.purse(h.key), Math.min(back, NE.cheatTake() * 4));
    }
    const fined = purseToHolder(realm, own, `s:${s.id}`, NE.fine(), `fine for ${ch.how}`, day);
    c.store.records.put({ id: `case:fraud:${id}:${day}`, kind: "case", site: s.id, a: null, b: id, since: day, status: "open", ended: null, data: { crime: "theft", accused: id, text: `${ch.how} at the market` } });
    const what = ch.how === "watered ale" ? "watering the ale" : ch.how === "chalked flour" ? "chalking the flour" : ch.how === "poor goods sold as good" ? "selling poor work as good" : "giving short weight";
    evt(c, "fraud-caught", id, `fraud:${id}:${day}`, `${r.name} was caught ${what} at ${s.name} and fined ${fined} copper`, 3, "the watch weighed the goods");
    realmNews(realm, day, s.id, "crime", `${r.name} of ${s.name} was caught ${what}; the shop is shut and the case goes before the law.`, 2, [s.name, r.name], { why: "the watch weighed the goods" });
    note(realm, day, s.id, `${r.name} caught ${what}`);
    count(realm, "cheats-caught");
    (pl.caught ??= []).push({ id, name: r.name, day, how: ch.how, shop: ch.shop });
    delete pl.cheats[id];
  }
  if (Object.keys(pl.cheats).length === 0) delete pl.cheats;
  if (pl.caught) {
    pl.caught = pl.caught.filter((x) => day - x.day < 28).slice(-6);
    if (pl.caught.length === 0) delete pl.caught;
  }
}
