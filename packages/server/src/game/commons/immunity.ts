import { config } from "../../config.js";
import { diseaseOf, peekEpidemics } from "../epidemic/model.js";
import type { Realm } from "../realm/types.js";
import { ageOf } from "../liveness/common.js";
import { byIdOrder, type CoCtx } from "./ctx.js";
import { clamp, COM, coUnit, count, note, peekCommons, r2 } from "./state.js";

const BUSY = new Set(["town", "city", "capital"]);

/**
 * M3 immunity and endemic disease (N104), a place's week. When an outbreak here has passed (N61), those who came through it are immune:
 * the share of the place's people who recovered is kept as its immunity to that disease, and it wanes slowly as survivors die and children
 * are born. A new outbreak of the same disease starts with that share already safe (epidemic/day.ts `seedOutbreak` asks `immuneShare`),
 * so a place that lived through the pox is spared the worst the next time. The pox leaves its mark: the scarred are counted for the view.
 * Young children catch the common fevers every year (more in towns, which carry fevers the countryside lacks: the ague is N61's): laid low
 * a few days, never killed here; a lean diet (M4) lays more of them low. Shown: pockmarked survivors in the streets, and a child abed with a fever.
 */
export function immunityWeek(c: CoCtx): void {
  const { realm, s, day, pl } = c;
  for (const k of Object.keys(pl.immune)) {
    pl.immune[k] = r2(pl.immune[k]! * (1 - COM.wane()));
    if (pl.immune[k]! < 0.01) delete pl.immune[k];
  }
  for (const o of (peekEpidemics(realm)?.outbreaks ?? []).filter((x) => x.site === s.id && x.ended !== undefined && x.ended <= day && !pl.seen.includes(x.id))) {
    pl.seen.push(o.id);
    if (pl.seen.length > 20) pl.seen.splice(0, pl.seen.length - 20);
    const d = diseaseOf(o.disease);
    if (d.endemic || o.disease === "camp_fever") continue;
    const share = clamp((o.R ?? 0) / Math.max(1, s.population), 0, 0.95);
    if (share < 0.01) continue;
    pl.immune[o.disease] = r2(Math.max(pl.immune[o.disease] ?? 0, share));
    count(realm, "came-through");
    note(realm, day, s.id, `${Math.round(share * 100)} in a hundred came through ${d.name} and will not take it again`);
    const who = c.adults.slice().sort((a, b) => coUnit(realm, "survivor", a.id, o.id) - coUnit(realm, "survivor", b.id, o.id) || byIdOrder(a, b))[0];
    if (who && coUnit(realm, "survivor-lives", o.id) < share * 2) c.evt("came-through", who.id, `through:${o.id}`, `${who.name} came through ${d.name} in ${s.name}${o.disease === "pox" ? ", and carries the pockmarks of it" : ""}: it will not take them twice`, 1);
  }
  pl.scarred = Math.round((pl.immune.pox ?? 0) * c.adults.length);
  // The common fevers of childhood.
  const small = c.children.filter((r) => ageOf(r, day) <= 6).sort(byIdOrder);
  pl.fevers = Math.round(small.length * COM.fever() * (BUSY.has(s.kind) ? 2 : 1) * (1 + (pl.diet?.lean ?? 0)) + (coUnit(realm, "fevers", s.id, day) - 0.5));
  if (pl.fevers < 0) pl.fevers = 0;
  if (pl.fevers > 0 && coUnit(realm, "fever-told", s.id, day) < 0.15) {
    const ch = small[Math.floor(coUnit(realm, "fever-who", s.id, day) * small.length)];
    const mum = ch?.mother ? c.byId.get(ch.mother) : undefined;
    if (ch && mum) c.evt("childhood-fever", mum.id, `fever:${ch.id}:${day}`, `${ch.name} lay three days with a fever while ${mum.name} sat up with them; it broke on the fourth`, 1, { target: ch.id });
  }
}

/** The share of a place already safe from a disease (M3): its survivors of the last outbreak, waning. */
export function immuneShare(realm: Realm, site: string, disease: string): number {
  if (!config.society.commons) return 0;
  return clamp(peekCommons(realm)?.places[site]?.immune[disease] ?? 0, 0, 0.95);
}
