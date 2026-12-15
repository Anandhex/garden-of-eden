import { addSecret, type SecretData } from "../secrets/model.js";
import { addDeed, killFigure } from "../realm/figures.js";
import { realmNews } from "../realm/log.js";
import type { Figure, Realm } from "../realm/types.js";
import { ruleOf } from "../rule/model.js";
import type { ScCtx } from "./ctx.js";
import { count, nextId, note, peekStatecraft, SC, scUnit, statecraftPart, type CourtPlot } from "./state.js";

const METHODS: Record<CourtPlot["method"], string> = { poison: "poison at table", hunt: "a rigged hunt", letter: "a forged letter" };

/** The courtiers of a crown: its living nobles and lords, by id. */
function courtiers(realm: Realm, k: string): Figure[] {
  return Object.values(realm.figures)
    .filter((f) => f.alive && !f.talks && (f.role === "noble" || f.role === "lord") && !!f.home && realm.settlements[f.home]?.kingdom === k)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
}

/**
 * G6 plots at court (N101). N46's throne plots (secrets/court.ts) go for a new ruler's life; these are the court's smaller wars: an
 * ambitious, disloyal courtier plots against a regent (to have the regency) or a rival in the ruler's favour, by poison, a rigged hunt or
 * a forged letter. The plot is an N46 secret (`plot`) that can leak: then the plotter flees by night to another crown. A plot that ripens
 * strikes: poison or the hunt may kill a rival courtier (rarely); a regent (who sits on the throne) is only ever struck with a forged
 * letter that ruins their name, so the phase adds no regicides (N22). Run in the capital's week.
 */
export function plotsWeek(c: ScCtx): void {
  const { realm, s, day, store } = c;
  const k = c.k;
  if (!k || k.capital !== s.id || k.fallen) return;
  const st = statecraftPart(realm);
  const open = Object.values(st.plots).find((p) => p.k === k.id && !p.end);
  if (!open) {
    if (scUnit(realm, "plot", k.id, day) >= SC.plot()) return;
    const court = courtiers(realm, k.id);
    const plotter = court.filter((f) => f.ambition >= 0.6 && f.loyalty < 0.45 && f.id !== k.ruler).sort((a, b) => b.ambition - a.ambition || (a.id < b.id ? -1 : 1))[0];
    if (!plotter) return;
    const regent = ruleOf(realm, k).regent;
    const regentFig = regent ? realm.figures[regent.who] : undefined;
    const target = regentFig?.alive && regentFig.id !== plotter.id ? regentFig : court.filter((f) => f.id !== plotter.id && f.id !== k.ruler).sort((a, b) => b.renown - a.renown || (a.id < b.id ? -1 : 1))[0];
    if (!target) return;
    const aim: CourtPlot["aim"] = target.id === regentFig?.id ? "regency" : "favour";
    const u = scUnit(realm, "plot-method", plotter.id, day);
    const method: CourtPlot["method"] = target.id === k.ruler || aim === "regency" ? "letter" : u < 0.4 ? "poison" : u < 0.7 ? "hunt" : "letter";
    const p: CourtPlot = { id: nextId(realm, "plot"), k: k.id, plotter: plotter.id, plotterName: plotter.name, target: target.id, targetName: target.name, aim, method, since: day, strength: 1 };
    const sec = addSecret(store, { site: s.id, day, key: p.id, data: { what: "plot", about: plotter.person ?? plotter.id, others: [target.person ?? target.id], text: `${plotter.name} plots against ${target.name} by ${METHODS[method]}`, weight: 8 } });
    p.secret = sec.id;
    st.plots[p.id] = p;
    c.evt("court-plot", plotter.person ?? plotter.id, `plot:${p.id}`, `${plotter.name} began to plot against ${target.name}${aim === "regency" ? " for the regency" : ""}`, 2, { why: "ambition at court" });
    count(realm, "plots");
    note(realm, day, s.id, `${plotter.name} plots against ${target.name} (${method})`);
    return;
  }
  const p = open;
  const plotter = realm.figures[p.plotter];
  const target = realm.figures[p.target];
  if (!plotter?.alive || !target?.alive) {
    p.end = { day, how: "dropped" };
    return;
  }
  p.strength += 1 + plotter.ambition;
  // Leaked: whispers become talk; the plotter flees by night to another crown's capital.
  const mouths = 1 + Math.floor(p.strength / 3);
  if (scUnit(realm, "plot-leak", p.id, day) < SC.plotLeak() * mouths) {
    const away = Object.values(realm.kingdoms)
      .filter((x) => x.id !== k.id && !x.fallen && realm.settlements[x.capital])
      .sort((a, b) => (a.id < b.id ? -1 : 1))[0];
    p.end = { day, how: "leaked", ...(away ? { fled: away.capital } : {}) };
    if (p.secret) store.records.patch<SecretData>(p.secret, { status: "exposed", ended: day, data: { exposed: { day, event: p.id, by: "talk" } } });
    if (away) plotter.home = away.capital;
    plotter.renown = Math.max(-100, plotter.renown - 10);
    addDeed(plotter, `fled ${k.name} by night when a plot was found out`);
    c.evt("courtier-fled", plotter.person ?? plotter.id, `fled:${p.id}`, `${plotter.name}'s plot against ${target.name} was whispered in the hall, and they fled by night${away ? ` to ${away.name}` : ""}`, 4, { why: "the plot leaked" });
    realmNews(realm, day, s.id, "plot", `${plotter.name}'s plot against ${target.name} is out: they fled ${s.name} by night${away ? ` for ${away.name}` : ""}.`, 3, [plotter.name, target.name]);
    count(realm, "plots-leaked");
    note(realm, day, s.id, `${plotter.name}'s plot leaked; fled`);
    return;
  }
  if (p.strength < 6) return;
  // The stroke.
  const hit = scUnit(realm, "plot-stroke", p.id) < SC.plotStrike();
  if (hit && p.method !== "letter") {
    p.end = { day, how: "struck" };
    const how = p.method === "poison" ? "died suddenly at table" : "was killed in a hunting accident";
    killFigure(realm, target, day, p.method === "poison" ? `poisoned by ${plotter.name}'s plotters` : `killed in a hunt rigged by ${plotter.name}`, { cause: "murder", killer: plotter.id } as never);
    plotter.renown = Math.min(100, plotter.renown + 5);
    c.evt("plot-struck", plotter.person ?? plotter.id, `struck:${p.id}`, `${target.name} ${how}; nobody can say it was ${plotter.name}`, 5, { why: METHODS[p.method] });
    realmNews(realm, day, s.id, "plot", `${target.name} ${how} at ${s.name}. Some at court say it was no accident.`, 4, [target.name]);
    count(realm, "plots-struck");
  } else if (hit) {
    p.end = { day, how: "ruined" };
    target.renown = Math.max(-100, target.renown - 15);
    if (target.legit !== undefined) target.legit = Math.max(0, target.legit - 10);
    addDeed(target, "was shamed by a forged letter");
    c.evt("plot-struck", plotter.person ?? plotter.id, `struck:${p.id}`, `A forged letter in ${target.name}'s hand ruined their name at court: ${plotter.name}'s work`, 4, { why: METHODS.letter });
    realmNews(realm, day, s.id, "plot", `A letter in ${target.name}'s hand has shamed them before the court of ${k.name}.`, 3, [target.name]);
    count(realm, "plots-ruined");
  } else {
    p.end = { day, how: "failed" };
    plotter.renown = Math.max(-100, plotter.renown - 5);
    count(realm, "plots-failed");
  }
  if (p.secret) store.records.end(p.secret, day, "done");
  note(realm, day, s.id, `${plotter.name}'s plot against ${target.name}: ${p.end.how}`);
}

/** The open plot at a capital (the view: whispers in the hall), if any. */
export const plotAt = (realm: Realm, site: string): CourtPlot | undefined => {
  const k = realm.settlements[site]?.kingdom;
  const st = peekStatecraft(realm);
  if (!k || !st || realm.kingdoms[k]?.capital !== site) return undefined;
  return Object.values(st.plots).find((p) => p.k === k && !p.end);
};

/** A plot that ended this week at a capital (a sudden death, a courtier fled). */
export const plotEndedAt = (realm: Realm, site: string, day: number): CourtPlot | undefined => {
  const k = realm.settlements[site]?.kingdom;
  const st = peekStatecraft(realm);
  if (!k || !st || realm.kingdoms[k]?.capital !== site) return undefined;
  return Object.values(st.plots).find((p) => p.k === k && p.end && day - p.end.day < 7);
};
