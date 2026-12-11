import type { PersonRow } from "../../store/peopleStore.js";
import { siteMap } from "../../web/sites.js";
import type { WorldStore } from "../db.js";
import { adjustRel } from "../chatter/rel.js";
import { config } from "../../config.js";
import { recordLifeEvent } from "../people/events.js";
import { fullTraitsOf } from "../people/drift.js";
import { balanceOf, sink } from "../realm/ledger.js";
import type { Realm } from "../realm/types.js";
import { count, isChild, LIFE, lifePart, lifeUnit, placeLife } from "./state.js";

/**
 * Charity and the poor (E16) and street children (F1), N93: a place's week.
 *
 * The poor of a place have names: beggars (the maimed poor, P11), the old with nobody (F10), street children (F1). A place with a temple
 * keeps an almshouse whose soup line feeds them, paid from the place's coffers (a little coin sunk, never made); the generous of means
 * (merchants, gentry, nobles of little greed) give alms on the temple steps, and those given to remember it. A street child nobody feeds
 * is taken up by a gang with a hall here a quarter of the time a season (N47's thieves).
 */
export function charityWeek(realm: Realm, store: WorldStore, site: string, rows: readonly PersonRow[], day: number): void {
  const pl = placeLife(realm, site);
  const s = realm.settlements[site];
  if (!s) return;
  const byId = new Map(rows.map((r) => [r.id, r]));
  const l = lifePart(realm);
  // Who is poor this week.
  const poor = new Map<string, { id: string; name: string; why: string }>();
  for (const p of pl.poor) if (byId.has(p.id) && p.why.startsWith("old")) poor.set(p.id, p);
  for (const r of rows) {
    if (r.job === "beggar") poor.set(r.id, { id: r.id, name: r.name, why: (l.wounds[r.id] ?? []).length ? "maimed, begs" : "begs" });
  }
  pl.street = pl.street.filter((id) => byId.has(id));
  for (const id of pl.street) {
    const r = byId.get(id)!;
    if (!isChild(r, day)) continue;
    poor.set(id, { id, name: r.name, why: "a street child" });
  }
  pl.poor = [...poor.values()].slice(0, LIFE.maxPoorShown);
  pl.almshouse = siteMap(s, "village", realm).buildings.some((b) => b.kind === "temple");
  pl.alms = 0;
  if (pl.poor.length === 0) return;
  // The almshouse's soup.
  if (pl.almshouse && balanceOf(realm, `s:${site}`) >= 50) {
    const cost = Math.min(6, pl.poor.length);
    pl.alms += sink(realm, `s:${site}`, cost, `alms for the poor of ${s.name}`, undefined, day);
  }
  // Givers on the temple steps.
  const givers = rows.filter((r) => ["merchant", "gentry", "noble", "clergy"].includes(r.cls) && fullTraitsOf(r).greed < 0.35).slice(0, 4);
  for (const g of givers) {
    const to = pl.poor[Math.floor(lifeUnit(realm, "alms-to", g.id, day) * pl.poor.length)]!;
    if (to.id === g.id || lifeUnit(realm, "alms", g.id, day) > 0.5) continue;
    pl.alms += LIFE.almsPerGiver;
    if (config.chatter) adjustRel(store, to.id, g.id, { affection: 4, respect: 3 }, day);
    recordLifeEvent(realm, store, { kind: "alms", actor: g.id, target: to.id, site, day, key: `alms:${g.id}:${day}`, details: `${g.name} gave alms to ${to.name} on the temple steps`, importance: 1 });
    count(realm, "alms");
  }
  // Street children and the gangs (F1, N47).
  const gang = Object.values(realm.factions).filter((f) => !f.dissolved && f.kind === "gang" && f.branches.includes(site)).sort((a, b) => (a.id < b.id ? -1 : 1))[0];
  if (gang) {
    for (const id of pl.street) {
      const r = byId.get(id);
      if (!r || r.faction || lifeUnit(realm, "street-gang", id, day) >= 1 - (1 - LIFE.streetRecruit) ** (7 / Math.max(1, config.daysPerYear / 4))) continue;
      store.people.update(id, { faction: gang.id });
      recordLifeEvent(realm, store, { kind: "recruited", actor: id, site, day, key: `street:${id}`, details: `${r.name}, a street child, was taken up by ${gang.name}`, importance: 2 });
      count(realm, "street-recruited");
    }
  }
}
