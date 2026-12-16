import { config } from "../../config.js";
import { temperOf } from "../chatter/person.js";
import { transfer } from "../realm/ledger.js";
import { realmNews } from "../realm/log.js";
import type { Realm, Settlement } from "../realm/types.js";
import { atWarWith } from "../statecraft/wards.js";
import { GOOD_DEFS, type Good } from "../trade/goods.js";
import { addStock, priceOf, stockOf, takeStock } from "../trade/model.js";
import { livedIn } from "../liveness/common.js";
import { byIdOrder, neighbours, type CoCtx } from "./ctx.js";
import { COM, commonsPart, coUnit, count, note, peekCommons } from "./state.js";

/** Goods a crown bans or taxes from a rival. */
export const BANNABLE: Good[] = ["wool", "cloth", "salt", "iron", "ale", "horses", "luxuries", "timber"];

/** The pairs of crowns that meet at a road (a place of one joined to a place of the other), as `a>b` both ways, with the border places. */
function borders(realm: Realm): Map<string, Array<[Settlement, Settlement]>> {
  const out = new Map<string, Array<[Settlement, Settlement]>>();
  for (const s of livedIn(realm)) {
    if (!s.kingdom) continue;
    for (const n of neighbours(realm, s)) if (n.kingdom && n.kingdom !== s.kingdom) (out.get(`${n.kingdom}>${s.kingdom}`) ?? out.set(`${n.kingdom}>${s.kingdom}`, []).get(`${n.kingdom}>${s.kingdom}`)!).push([s, n]);
  }
  return out;
}

/**
 * V5 embargoes and trade wars (N104), the realm's week. A crown that hates a neighbouring crown (at war, or its opinion of it -30 or
 * worse) may ban one of its goods (at war, or hatred past -60) or tax it; a crown so treated may answer in kind (a trade war). A ban lasts
 * half a year unless the hatred holds, when it is renewed. Merchants (N94 `bestTrip`) won't carry a banned good across, and a taxed one
 * pays a fifth of its price at the border. At the border places of the banned crown the good piles up (taken from their market each week:
 * their own week), and smugglers run some across: the goods go to the market over the border, which pays for them out of its coffers
 * (coin moved, never made). Shown: bales piling at the border place and a notice of the ban nailed up.
 */
export function embargoesRealmWeek(realm: Realm, day: number): void {
  const st = commonsPart(realm);
  const b = borders(realm);
  for (const key of [...b.keys()].sort()) {
    const [a, other] = key.split(">") as [string, string];
    const ka = realm.kingdoms[a];
    const kb = realm.kingdoms[other];
    if (!ka || !kb || ka.fallen || kb.fallen) continue;
    const war = atWarWith(realm, a, other);
    const op = ka.opinion?.[other] ?? 0;
    const hate = war || op <= -30;
    const e = st.embargoes[key];
    if (e) {
      if (day < e.until) continue;
      if (hate && coUnit(realm, "embargo-renew", key, day) < 0.5) {
        e.until = day + COM.embargoWeeks() * 7;
        continue;
      }
      delete st.embargoes[key];
      count(realm, "embargoes-lifted");
      realmNews(realm, day, ka.capital, "trade", `${ka.name} has lifted its ban on the ${GOOD_DEFS[e.good as Good]?.word ?? e.good} of ${kb.name}.`, 2, [ka.name, kb.name]);
      continue;
    }
    if (!hate) continue;
    const back = st.embargoes[`${other}>${a}`] ? 2 : 1;
    if (coUnit(realm, "embargo", key, day) >= COM.embargo() * back) continue;
    const good = BANNABLE[Math.floor(coUnit(realm, "embargo-good", key, day) * BANNABLE.length)]!;
    const kind: "ban" | "tax" = war || op <= -60 ? "ban" : "tax";
    st.embargoes[key] = { since: day, until: day + COM.embargoWeeks() * 7, kind, good };
    count(realm, kind === "ban" ? "embargoes" : "border-taxes");
    note(realm, day, ka.capital, `${ka.name} ${kind === "ban" ? "bans" : "taxes"} the ${GOOD_DEFS[good].word} of ${kb.name}`);
    realmNews(realm, day, ka.capital, "trade", `${ka.name} has ${kind === "ban" ? "banned" : "put a heavy toll on"} the ${GOOD_DEFS[good].word} of ${kb.name}${back > 1 ? ", answering ban with ban" : ""}.`, 3, [ka.name, kb.name]);
  }
  // Smugglers run piled goods across the border.
  for (const id of Object.keys(st.places).sort()) {
    const pl = st.places[id]!;
    const s = realm.settlements[id];
    if (!pl.pile || !s || s.abandoned || pl.pile.units < 1) continue;
    const den = s.kind !== "hamlet" && s.kind !== "village" ? 1.5 : 1;
    if (coUnit(realm, "smuggle", id, day) >= COM.smuggle() * den) continue;
    const across = neighbours(realm, s).find((n) => n.kingdom === pl.pile!.by);
    if (!across) continue;
    const units = Math.max(1, Math.floor(pl.pile.units / 2));
    const worth = Math.round(units * priceOf(realm, across.id, pl.pile.good as Good) * 0.7);
    const paid = transfer(realm, `s:${across.id}`, `s:${id}`, Math.min(worth, Math.round(across.treasury * 0.1)), `smuggled ${GOOD_DEFS[pl.pile.good as Good]?.word ?? "goods"}`, undefined, day);
    if (paid <= 0) continue;
    pl.pile.units -= units;
    if (config.society.trade) addStock(realm, across.id, pl.pile.good as Good, units);
    pl.smuggled = day;
    count(realm, "smuggled");
    note(realm, day, id, `smugglers ran ${units} ${GOOD_DEFS[pl.pile.good as Good]?.unit ?? "load"}${units === 1 ? "" : "s"} across to ${across.name}`);
  }
}

/** A good from one place to another under a crown's ban or toll (V5): "ban", "tax", or null. */
export function embargoOn(realm: Realm, from: string, to: string, good: string): "ban" | "tax" | null {
  if (!config.society.commons) return null;
  const a = realm.settlements[to]?.kingdom;
  const b = realm.settlements[from]?.kingdom;
  if (!a || !b || a === b) return null;
  const e = peekCommons(realm)?.embargoes[`${a}>${b}`];
  return e && e.good === good ? e.kind : null;
}

/**
 * V5 at a border place of a banned crown (its own week): the banned good piles up there (taken from its market), at most a few dozen
 * units, and goes back to the market when the ban is lifted. A smuggler's run (the realm's week) is told as an event for one of the
 * place's less honest folk.
 */
export function pileWeek(c: CoCtx): void {
  const { realm, s, day, pl } = c;
  const st = commonsPart(realm);
  const across = s.kingdom ? neighbours(realm, s).filter((n) => n.kingdom && n.kingdom !== s.kingdom) : [];
  const ban = across.map((n) => ({ by: n.kingdom!, e: st.embargoes[`${n.kingdom}>${s.kingdom}`] })).find((x) => x.e?.kind === "ban");
  if (!ban) {
    if (pl.pile) {
      if (config.society.trade && pl.pile.units > 0) addStock(realm, s.id, pl.pile.good as Good, pl.pile.units);
      delete pl.pile;
    }
  } else {
    const good = ban.e!.good as Good;
    if (pl.pile && (pl.pile.good !== good || pl.pile.by !== ban.by)) {
      if (config.society.trade && pl.pile.units > 0) addStock(realm, s.id, pl.pile.good as Good, pl.pile.units);
      delete pl.pile;
    }
    if (!pl.pile) {
      const by = realm.kingdoms[ban.by]?.name ?? "the crown over the border";
      const who = c.adults.filter((r) => r.job === "merchant" || r.job === "stallholder").sort(byIdOrder)[0] ?? c.households[0]?.head;
      if (who) c.evt("embargo", who.id, `embargo:${s.id}:${ban.by}:${good}:${day}`, `A notice went up in ${s.name}: ${by} will take none of our ${GOOD_DEFS[good].word}`, 1, { why: "a trade war" });
    }
    const want = Math.min(COM.pile(), Math.max(0, 40 - (pl.pile?.units ?? 0)));
    const took = config.society.trade ? takeStock(realm, s.id, good, Math.min(want, stockOf(realm, s.id, good))) : 0;
    pl.pile = { good, units: (pl.pile?.units ?? 0) + took, by: ban.by, since: pl.pile?.since ?? day };
  }
  if (pl.smuggled !== undefined && pl.smuggled > day - 7 && pl.smuggled <= day) {
    const who = c.adults.filter((r) => temperOf(r).honesty < 0.4).sort((a, b) => coUnit(realm, "smuggler", a.id, day) - coUnit(realm, "smuggler", b.id, day) || byIdOrder(a, b))[0];
    if (who) c.evt("embargo-smuggled", who.id, `smuggle:${s.id}:${pl.smuggled}`, `${who.name} ran banned ${GOOD_DEFS[(pl.pile?.good ?? "wool") as Good]?.word ?? "goods"} across the border by night, and came home with coin`, 1);
  }
  if (pl.smuggled !== undefined && day - pl.smuggled > 28) delete pl.smuggled;
}
