import type { WorldStore } from "../db.js";
import { recordLifeEvent } from "../people/events.js";
import { squattersOf } from "../realm/abandon.js";
import { transfer } from "../realm/ledger.js";
import { realmNews } from "../realm/log.js";
import type { Realm, Settlement } from "../realm/types.js";
import { grown, homeRows } from "../liveness/common.js";
import { addStock } from "../trade/model.js";
import { config } from "../../config.js";
import { byIdOrder } from "./ctx.js";
import { clamp, COM, coUnit, count, note, peekCommons, placeCo, type RuinState } from "./state.js";

/** What a ruin's searchers may turn up. */
const FINDS = ["a silver cup under a hearthstone", "a rusted sword", "a pot of old coins", "a saint's medal", "a locked chest, empty", "a mill's iron gear", "a child's wooden horse"];
/** Stones in a ruin by what it was. */
const STONES: Record<string, number> = { hamlet: 6, village: 10, town: 16, city: 24, capital: 30 };

/** A ruin's lived neighbours along its roads, by id. */
const livedNear = (realm: Realm, s: Settlement): Settlement[] =>
  [...new Set(s.roads)]
    .sort()
    .map((id) => realm.settlements[id])
    .filter((x): x is Settlement => !!x && !x.abandoned && !x.fallen && !x.way);

/**
 * B8 ruins that come back (N104). Once a week, every place given up (realm/abandon.ts) or overrun (N26I) is looked at: an overrun place is a
 * beasts' lair or a gang's hold (their banner over it); a given-up one holds squatters (N62) or is being taken up by settlers (the liege's
 * choice), or it stands empty, and beasts may make it a den (they take the neighbours' herds: food). Its neighbours cart its stones away
 * for their own walls (prosperity and stone at their market) until little is left, and now and then someone searches it and finds what
 * was left behind (the ruin's last coin, if any, goes to their coffers: moved, never made). Shown: ruins with smoke from a squatters' fire,
 * a goblin banner, settlers' tents, carts of stones into the next town.
 */
export function ruinsRealmWeek(realm: Realm, store: WorldStore, day: number): void {
  for (const id of Object.keys(realm.settlements).sort()) {
    const s = realm.settlements[id]!;
    if (s.way || (!s.abandoned && !s.fallen)) continue;
    const pl = placeCo(realm, id);
    const was = pl.ruin;
    let state: RuinState = "empty";
    let banner: string | undefined;
    if (s.fallen) {
      state = s.fallen.to === "pack" ? "beasts" : "bandits";
      banner = s.fallen.to === "pack" ? (realm.packs[s.fallen.id]?.species ?? "beast") : (realm.factions[s.fallen.id]?.name ?? "outlaws");
    } else if (squattersOf(s).length > 0) state = "squatters";
    else if (s.lapsed?.choice === "resettle") state = "settlers";
    else if (was?.state === "beasts") state = "beasts";
    else if (coUnit(realm, "retake", id, day) < COM.retake()) state = "beasts";
    pl.ruin = { state, since: was && was.state === state ? was.since : day, stones: was?.stones ?? STONES[s.kind] ?? 8, ...(was?.searched !== undefined ? { searched: was.searched, ...(was.found ? { found: was.found } : {}) } : {}), ...(banner ? { banner } : {}) };
    const near = livedNear(realm, s);
    if (state !== was?.state && was) {
      count(realm, `ruin-${state}`);
      note(realm, day, id, `the ruin of ${s.name} is ${state === "beasts" ? "a beasts' den now" : state === "bandits" ? "an outlaws' hold" : state === "squatters" ? "lived in by squatters" : state === "settlers" ? "being settled again" : "empty"}`);
      if (state === "beasts" && near[0]) realmNews(realm, day, id, "beasts", `Beasts have made a den in the ruins of ${s.name}; the herds of ${near[0].name} are not safe.`, 2, [s.name, near[0].name]);
      const who = near[0] ? homeRows(realm, store, near[0].id, day).filter((r) => grown(r, day)).sort(byIdOrder)[0] : undefined;
      if (who) recordLifeEvent(realm, store, { kind: "ruin-retaken", actor: who.id, site: near[0]!.id, day, key: `ruin:${id}:${state}:${day}`, details: `Word came to ${near[0]!.name} that the ruins of ${s.name} are ${state === "beasts" ? "a beasts' den" : state === "bandits" ? "held by outlaws" : state === "squatters" ? "lived in again by a few stubborn souls" : state === "settlers" ? "being settled again" : "empty"}`, importance: 1 });
    }
    // Beasts in the ruin take the neighbours' herds.
    if (state === "beasts") for (const n of near) n.food = Math.max(0, n.food - 0.2);
    // Stones carted off by a neighbour (not while outlaws hold it).
    if (pl.ruin.stones > 0 && state !== "bandits" && near.length > 0 && coUnit(realm, "cart", id, day) < COM.cart()) {
      const n = near[Math.floor(coUnit(realm, "cart-who", id, day) * near.length)]!;
      pl.ruin.stones--;
      n.prosperity = clamp(n.prosperity + COM.stoneWorth(), 0, 100);
      if (config.society.trade) addStock(realm, n.id, "stone", 2);
      placeCo(realm, n.id).carted = { from: id, day };
      count(realm, "stones-carted");
      note(realm, day, n.id, `stones carted from the ruins of ${s.name}`);
      const who = homeRows(realm, store, n.id, day).filter((r) => grown(r, day) && (r.job === "labourer" || r.job === "carpenter" || r.job === "porter")).sort((a, b) => coUnit(realm, "carter", a.id, day) - coUnit(realm, "carter", b.id, day) || byIdOrder(a, b))[0];
      if (who) recordLifeEvent(realm, store, { kind: "stones-carted", actor: who.id, site: n.id, day, key: `stones:${id}:${day}`, details: `${who.name} carted dressed stones from the ruins of ${s.name} to ${n.name}`, importance: 1 });
    }
    // Searched for what was left behind (not a den or a hold).
    if ((state === "empty" || state === "squatters") && near.length > 0 && coUnit(realm, "search", id, day) < COM.search()) {
      const n = near[Math.floor(coUnit(realm, "search-who", id, day) * near.length)]!;
      const found = FINDS[Math.floor(coUnit(realm, "find", id, day) * FINDS.length)]!;
      pl.ruin.searched = day;
      pl.ruin.found = found;
      if (s.treasury > 0) transfer(realm, `s:${id}`, `s:${n.id}`, s.treasury, `found in the ruins of ${s.name}`, undefined, day);
      count(realm, "ruins-searched");
      const who = homeRows(realm, store, n.id, day).filter((r) => grown(r, day)).sort((a, b) => coUnit(realm, "seeker", a.id, day) - coUnit(realm, "seeker", b.id, day) || byIdOrder(a, b))[0];
      if (who) recordLifeEvent(realm, store, { kind: "ruin-searched", actor: who.id, site: n.id, day, key: `search:${id}:${day}`, details: `${who.name} of ${n.name} went poking in the ruins of ${s.name} and came back with ${found}`, importance: 1 });
      note(realm, day, n.id, `${found} found in the ruins of ${s.name}`);
    }
  }
}

/** The nearest ruin along a place's roads, and what it is now (for the place's view and talk). */
export function ruinNear(realm: Realm, site: string): { id: string; name: string; state: RuinState; stones: number; banner?: string } | null {
  const s = realm.settlements[site];
  if (!s) return null;
  for (const id of [...new Set(s.roads)].sort()) {
    const r = realm.settlements[id];
    if (!r || r.way || (!r.abandoned && !r.fallen)) continue;
    const ru = peekCommons(realm)?.places[id]?.ruin;
    if (ru) return { id, name: r.name, state: ru.state, stones: ru.stones, ...(ru.banner ? { banner: ru.banner } : {}) };
  }
  return null;
}
