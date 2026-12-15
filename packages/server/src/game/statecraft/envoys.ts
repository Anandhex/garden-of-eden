import { config } from "../../config.js";
import { killPerson } from "../people/index.js";
import { realmNews } from "../realm/log.js";
import { sign } from "../realm/diplomacy.js";
import type { Kingdom, Realm } from "../realm/types.js";
import { roadsFrom } from "../justice/roads.js";
import { awayNote, byIdOrder, highBorn, type ScCtx } from "./ctx.js";
import { atWarWith } from "./wards.js";
import { addTie, colourOf, count, nextId, note, peekStatecraft, SC, scUnit, statecraftPart, type Envoy } from "./state.js";

const PURPOSE: Record<Envoy["purpose"], string> = { greeting: "greetings and gifts", treaty: "terms of a treaty", marriage: "a match between the houses", peace: "terms of peace" };

/** What a crown sends an envoy to another for: peace in a war, a match when warm, a treaty when cool, greetings to a friend. */
function purposeFor(realm: Realm, k: Kingdom, to: Kingdom, day: number): Envoy["purpose"] {
  if (atWarWith(realm, k.id, to.id)) return "peace";
  const op = k.opinion[to.id] ?? 0;
  const bound = realm.treaties.some((t) => !t.broken && t.until > day && ((t.a === `k:${k.id}` && t.b === `k:${to.id}`) || (t.b === `k:${k.id}` && t.a === `k:${to.id}`)));
  if (op >= 20 && !realm.treaties.some((t) => t.kind === "marriage_alliance" && !t.broken && t.until > day && [t.a, t.b].includes(`k:${k.id}`) && [t.a, t.b].includes(`k:${to.id}`))) return "marriage";
  return bound ? "greeting" : "treaty";
}

/**
 * G10 envoys and embassies (N101). A crown sends one of its capital's people (a gentleman or a merchant, by id; away, purpose "envoy") to
 * another crown's court with greetings, a treaty, a match or terms of peace. The party rides with banners for days by the distance. At the
 * host's court (its week) the envoy is received (warmer ties; a treaty or a marriage may be signed: N78), or insulted by a hostile or proud
 * host (cooler), or never arrives: killed on a dangerous road (N100 R7), a cause of war (a heavy grudge for two years). Back home (the
 * sending place's week) the envoy's row comes home, or is buried.
 */
export function envoysWeek(c: ScCtx): void {
  const { realm, s, day } = c;
  const st = statecraftPart(realm);
  // ---- Received here: the host's court ----
  for (const e of Object.values(st.envoys).filter((x) => x.toSite === s.id && !x.fate && x.arrives < day).sort(byIdOrder)) {
    const from = realm.kingdoms[e.from];
    const host = realm.kingdoms[e.to];
    if (!from || !host) {
      e.fate = "received";
      e.day = day;
      continue;
    }
    const danger = Math.max(0, ...roadsFrom(realm, s.id).map((r) => r.danger), ...roadsFrom(realm, e.fromSite).map((r) => r.danger));
    if (danger > 0.3 && scUnit(realm, "envoy-road", e.id) < SC.envoyKilled() * danger) {
      e.fate = "killed";
      e.day = day;
      addTie(realm, from.id, host.id, -20, `our envoy ${e.name} was murdered on the road to their court`, day + 2 * config.daysPerYear);
      realmNews(realm, day, s.id, "politics", `${from.name}'s envoy, ${e.name}, was murdered on the road to ${s.name}. ${from.name} holds ${host.name} to blame.`, 4, [e.name, from.name, host.name]);
      count(realm, "envoys-killed");
      note(realm, day, s.id, `${from.name}'s envoy ${e.name} killed on the road`);
      continue;
    }
    const op = host.opinion[from.id] ?? 0;
    const ruler = host.ruler ? realm.figures[host.ruler] : undefined;
    const proud = ruler ? ruler.ambition * 0.5 + (1 - ruler.loyalty) * 0.5 : 0.5;
    const insult = scUnit(realm, "envoy-insult", e.id) < SC.insult() * (op < 0 ? 2 : 1) * (0.5 + proud);
    e.day = day;
    if (insult) {
      e.fate = "insulted";
      addTie(realm, from.id, host.id, -6, `our envoy was insulted at their court`, day + config.daysPerYear);
      c.evt("envoy-insulted", ruler?.person ?? e.id, `envoy:${e.id}`, `${ruler?.name ?? `The court of ${host.name}`} sent ${from.name}'s envoy ${e.name} away with insults`, 3, { why: PURPOSE[e.purpose] });
      realmNews(realm, day, s.id, "politics", `${host.name} insulted ${from.name}'s envoy, ${e.name}, and sent them home empty-handed.`, 3, [host.name, from.name, e.name]);
      count(realm, "envoys-insulted");
      continue;
    }
    e.fate = "received";
    addTie(realm, from.id, host.id, 3, `our envoy was well received`, day + config.daysPerYear);
    addTie(realm, host.id, from.id, 3, `their envoy came with ${PURPOSE[e.purpose]}`, day + config.daysPerYear);
    let signed = "";
    const yes = scUnit(realm, "envoy-yes", e.id) < 0.4 + Math.max(0, op) / 200;
    if (e.purpose === "marriage" && yes && op >= 0) {
      sign(realm, "marriage_alliance", `k:${from.id}`, `k:${host.id}`, day, 2 * config.daysPerYear, `a match brought by ${e.name}`);
      signed = ", and a match between the houses was agreed";
    } else if (e.purpose === "treaty" && yes) {
      sign(realm, "non_aggression", `k:${from.id}`, `k:${host.id}`, day, config.daysPerYear, `terms brought by ${e.name}`);
      signed = ", and the two crowns swore peace";
    }
    c.evt("envoy-received", ruler?.person ?? e.id, `envoy:${e.id}`, `${ruler?.name ?? `The court of ${host.name}`} received ${from.name}'s envoy ${e.name} in the hall with ${PURPOSE[e.purpose]}${signed}`, 2);
    if (signed) realmNews(realm, day, s.id, "politics", `${from.name}'s envoy ${e.name} was received at ${s.name}${signed}.`, 3, [from.name, host.name, e.name]);
    count(realm, "envoys-received");
    note(realm, day, s.id, `${from.name}'s envoy received${signed}`);
  }
  // ---- This place's own envoys: home again, or mourned ----
  for (const e of Object.values(st.envoys).filter((x) => x.fromSite === s.id && x.row && x.fate && (x.day ?? day) < day).sort(byIdOrder)) {
    const row = c.store.people.get(e.row!);
    if (row && row.death === null && row.away) {
      if (e.fate === "killed") killPerson(realm, c.store, row.id, { cause: "murder", day, note: `murdered on the road as an envoy to ${realm.kingdoms[e.to]?.name ?? "a foreign court"}` });
      else c.store.people.update(row.id, { away: null });
    }
    delete e.row;
  }
  // ---- The capital sends an envoy ----
  const k = c.k;
  if (!k || k.capital !== s.id || k.fallen) return;
  if (scUnit(realm, "envoy", s.id, day) >= SC.envoy()) return;
  const busy = new Set(Object.values(st.envoys).filter((e) => e.from === k.id && !e.fate).map((e) => e.to));
  const here = s.pos;
  const others = Object.values(realm.kingdoms)
    .filter((x) => x.id !== k.id && !x.fallen && !busy.has(x.id) && realm.settlements[x.capital])
    .sort((a, b) => {
      const pa = realm.settlements[a.capital]!.pos;
      const pb = realm.settlements[b.capital]!.pos;
      return Math.hypot(pa.x - here.x, pa.y - here.y) - Math.hypot(pb.x - here.x, pb.y - here.y) || (a.id < b.id ? -1 : 1);
    });
  const to = others[Math.floor(scUnit(realm, "envoy-to", s.id, day) * Math.min(3, others.length))];
  if (!to) return;
  const toSite = realm.settlements[to.capital]!;
  const who = c.adults.filter((r) => !r.away && (highBorn(r) || r.job === "merchant")).sort(byIdOrder)[0];
  if (!who) return;
  const far = Math.hypot(toSite.pos.x - here.x, toSite.pos.y - here.y);
  const e: Envoy = { id: nextId(realm, "env"), row: who.id, name: who.name, from: k.id, to: to.id, fromSite: s.id, toSite: toSite.id, purpose: purposeFor(realm, k, to, day), since: day, arrives: day + Math.max(3, Math.ceil(far / 45)), colour: colourOf(realm, k.name) };
  st.envoys[e.id] = e;
  c.store.people.update(who.id, { away: awayNote(e.id, "envoy", day) });
  c.evt("envoy-sent", who.id, `envoy-sent:${e.id}`, `${who.name} rode out from ${s.name} under ${k.name}'s banners, envoy to ${to.name} with ${PURPOSE[e.purpose]}`, 2);
  count(realm, "envoys");
  note(realm, day, s.id, `${who.name} sent as envoy to ${to.name} (${e.purpose})`);
}

/** Envoys on the road from or to a place this week (the view: a party with banners), and one received in its hall this week. */
export function envoysOf(realm: Realm, site: string, day: number): { riding: Envoy[]; received?: Envoy } {
  const st = peekStatecraft(realm);
  if (!st) return { riding: [] };
  const all = Object.values(st.envoys);
  return {
    riding: all.filter((e) => !e.fate && (e.fromSite === site || e.toSite === site)),
    received: all.find((e) => e.toSite === site && e.fate === "received" && e.day !== undefined && day - e.day < 7),
  };
}
