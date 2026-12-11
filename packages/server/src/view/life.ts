/**
 * A world that runs itself (N82–N90) in a place's `locale`, for the view to draw. Read-only: only peek helpers, so building the view
 * never fills in a part of the realm (VIEW_CHECK). Absent when nothing of it shows here.
 */
import type { Frame } from "@garden-of-eden/shared/view";
import type { WorldStore } from "../game/db.js";
import type { Realm, Settlement } from "../game/realm/types.js";
import { peekFeasts } from "../game/feasts/day.js";
import { characterAt } from "../game/seasons/day.js";
import { inPanic } from "../game/reports/model.js";
import { peekTribes } from "../game/tribes/day.js";
import { relicsOf } from "../game/legends/inspire.js";
import { config } from "../config.js";

type Life = NonNullable<NonNullable<Frame["map"]["locale"]>["life"]>;

export function lifeOf(realm: Realm, s: Settlement, store?: Pick<WorldStore, "records" | "people">): Life | null {
  const day = realm.day;
  const out: Life = {};
  const f = peekFeasts(realm)?.last.find((x) => x.site === s.id && x.day === day);
  if (f) out.feast = { kind: f.kind, how: f.how, ...(f.champion ? { champion: f.champion.name } : {}) };
  if (config.society.seasonYears) {
    const ch = characterAt(realm, s, day);
    if (ch !== "ordinary") out.year = ch;
  }
  if (inPanic(realm, s.id, day)) out.panic = true;
  const w = peekTribes(realm)?.warlord;
  if (w && !w.ended && w.target === s.id) out.warlord = w.name;
  const relic = relicsOf(realm).find((r) => r.site === s.id && !r.found);
  if (relic) out.relic = relic.name;
  const pilgrims = (peekFeasts(realm)?.pilgrims ?? []).filter((p) => p.from === s.id && p.back > day).reduce((a, p) => a + p.who.length, 0);
  if (pilgrims) out.pilgrims = pilgrims;
  if (store) {
    const gangs = store.records.openAt("gang", s.id).length;
    if (gangs) out.gangs = gangs;
    const wanted = store.records.list<{ knownAt: string[] }>("wanted", (x) => x.ended === null && x.data.knownAt.includes(s.id)).length;
    if (wanted) out.wanted = wanted;
    const rivals = store.records.openAt("rivalry", s.id).length;
    if (rivals) out.rivals = rivals;
    const dreamers = store.records.openAt("dream", s.id).length;
    if (dreamers) out.dreamers = dreamers;
    if (s.founded?.by) {
      const by = store.people.get(s.founded.by);
      if (by) out.founder = by.name;
    }
  }
  return Object.keys(out).length ? out : null;
}
