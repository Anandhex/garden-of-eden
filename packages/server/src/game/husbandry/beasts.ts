import { packsNear } from "../realm/packIndex.js";
import type { Pack, Realm } from "../realm/types.js";
import { seasonDays } from "../weather.js";
import { peekWild } from "../wild/state.js";
import { neighbours } from "../wild/cells.js";
import { someone, type HuCtx } from "./ctx.js";
import { count, HU, husbandryPart, note, peekHusbandry, type BeastMind } from "./state.js";

const mindOf = (realm: Realm, p: Pack): BeastMind => (husbandryPart(realm).beasts[p.id] ??= { hurt: [], grudge: [], raids: p.raids ?? 0 });

const nameOf = (realm: Realm, p: Pack): string => {
  const alpha = p.alpha ? realm.figures[p.alpha] : undefined;
  return alpha?.name ?? `the ${p.species === "wolf" ? "wolves" : p.species === "bear" ? "bear" : (p.kind ?? p.species).replace(/_/g, " ")}`;
};

/**
 * X7 wild beasts that learn (N102). A band or pack near a place that has lost enough of its own to the place's hunters in a season grows
 * wary: it keeps clear of snares and of the place (N79's `timid`: no raids for a while) and moves a cell off. One that has won raids
 * without loss grows bold (X9's hungry beasts at the door come from it first). A named beast (one with a leader figure) remembers who
 * killed its own: X9's bites go to them first. Shown: tracks circling round the place's traps; talk like "that wolf knows our snares".
 */
export function beastsWeek(c: HuCtx): void {
  const { realm, s, day, pl, store } = c;
  pl.wary = [];
  pl.bold = [];
  const season = seasonDays();
  for (const p of [...packsNear(realm, s.id)].filter((x) => x.count > 0).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const m = mindOf(realm, p);
    // Its own killed by people since the mind last looked (before today), kept a season.
    const seen = new Set(m.hurt.map((h) => `${h.day}:${h.by}`));
    for (const b of store.beasts.ofPack(p.id)) {
      if (b.died === null || b.died >= day || b.died < day - season || !b.died_by || b.died_by.startsWith("pack:")) continue;
      const k = `${b.died}:${b.died_by}`;
      if (seen.has(k)) continue;
      seen.add(k);
      m.hurt.push({ day: b.died, by: b.died_by });
    }
    m.hurt = m.hurt.filter((h) => h.day >= day - season).slice(-12);
    if (p.alpha) for (const h of m.hurt) if (!m.grudge.includes(h.by)) m.grudge = [...m.grudge, h.by].slice(-5);
    // Wary: hunted hard this season.
    if (m.hurt.length >= HU.wary() && (m.wary ?? 0) <= day) {
      m.wary = day + season * 2;
      p.timid = Math.max(p.timid ?? 0, m.wary);
      delete m.bold;
      const wild = peekWild(realm);
      const here = p.cell && wild ? wild.cells[p.cell] : undefined;
      if (here && wild) {
        const away = neighbours(wild.cells, here)
          .filter((x) => !x.places.includes(s.id) && x.owner !== s.id)
          .sort((a, b) => Math.hypot(b.cx - here.cx, b.cy - here.cy) - Math.hypot(a.cx - here.cx, a.cy - here.cy) || (a.id < b.id ? -1 : 1))[0];
        if (away) p.cell = away.id;
      }
      const who = someone(c, ["hunter", "trapper", "herder"], "wary");
      if (who) c.evt("beast-wary", who.id, `wary:${p.id}:${day}`, `${nameOf(realm, p)} will not come near the snares about ${s.name} any more; their tracks go round them`, 2, { why: "hunted hard" });
      count(realm, "wary");
      note(realm, day, s.id, `${nameOf(realm, p)} grew wary of the snares`);
    }
    // Bold: raids won since last looked, with none of its own lost to people this season.
    const raids = p.raids ?? 0;
    if (raids > m.raids && m.hurt.length === 0 && raids - m.raids >= 1) {
      m.bold = m.bold ?? (raids >= HU.bold() ? day : undefined);
      if (m.bold === day) {
        const who = someone(c, ["guard", "herder", "farmer"], "bold");
        if (who) c.evt("beast-bold", who.id, `bold:${p.id}:${day}`, `${nameOf(realm, p)} has grown bold; it comes closer every time and nobody can stop it`, 2, { why: "easy raids" });
        count(realm, "bold");
      }
    }
    m.raids = raids;
    if (m.wary !== undefined && m.wary > day) pl.wary.push(p.id);
    if (m.bold !== undefined && (m.wary ?? 0) <= day) pl.bold.push(p.id);
  }
  pl.wary = pl.wary.slice(0, 4);
  pl.bold = pl.bold.slice(0, 4);
}

/** A beast's mind (for X9, the talk and the tests). */
export const beastMind = (realm: Realm, pack: string): BeastMind | undefined => peekHusbandry(realm)?.beasts[pack];
export { nameOf as beastName };
