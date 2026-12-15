import { beliefCell, beliefOf } from "../faith/model.js";
import { realmNews } from "../realm/log.js";
import { neighbours } from "../realm/generate.js";
import { policyAt } from "../realm/policy.js";
import { needAt } from "../trade/model.js";
import { foundBand } from "../unrest/bands.js";
import type { WeekCtx } from "./ctx.js";
import { count, DEV, devDice, devotionPart, devUnit, note, type Preacher } from "./state.js";

/**
 * H4 preachers and revivals (N99). In hard times (dear bread and low pay, N94 `needAt`; hunger; sickness; a run of bad luck) a fiery
 * preacher may rise from the common folk of a place: one of the most devout, not a priest. Each week they preach where they are (a cart in
 * the square, a crowd that grows each visit), win followers (whose devotion rises), and move on down a road. After some months, or once the
 * following is large, the movement turns: into a rising against the lord where the people are angry and hungry (N56 `foundBand`, with the
 * followers of that place), into a heresy before the law where the crown hunts heresy or the preacher's faith is not the crown's (N50), or
 * into a new religious house (H2) at the preacher's home. A small following simply fades.
 */
export function preachersWeek(c: WeekCtx): void {
  const { realm, store, s, day, sd } = c;
  const d = devotionPart(realm);
  const need = needAt(realm, s.id);
  const hard = need >= 0.4 || sd.famine > 0.3 || sd.plague > 0 || c.pl.luck >= 0.5;

  // ---- A preacher rises here ----
  const active = Object.values(d.preachers).filter((p) => !p.fate);
  if (hard && !active.some((p) => p.home === s.id) && active.length < 6 && devUnit(realm, "preacher-rise", s.id, day) < DEV.rise()) {
    const who = c.adults
      .filter((r) => !r.figure && r.job !== "priest" && r.job !== "acolyte" && r.cls !== "clergy" && r.cls !== "noble" && r.cls !== "royal" && c.devotionOf(r) >= 0.85 && !d.preachers[r.id])
      .sort((a, b) => c.devotionOf(b) - c.devotionOf(a) || (a.id < b.id ? -1 : 1))[0];
    if (who) {
      d.preachers[who.id] = { id: who.id, name: who.name, home: s.id, at: s.id, faith: c.faithOf(who), since: day, followers: [], crowd: 0, visits: 0 };
      const why = sd.famine > 0.3 ? "the hunger" : sd.plague > 0 ? "the sickness" : need >= 0.4 ? "dear bread and low pay" : "the run of bad luck";
      c.evt("preacher", who.id, `preacher:${who.id}`, `${who.name} began to preach in the square of ${s.name}, crying that ${why} is a judgement`, 3, { why });
      realmNews(realm, day, s.id, "faith", `A preacher, ${who.name}, has risen in ${s.name}, crying that ${why} is a judgement.`, 2, [s.name], { why: `hard times: ${why}` });
      count(realm, "preachers");
      note(realm, day, s.id, `${who.name} began to preach`);
    }
  }

  // ---- Preachers here this week ----
  for (const p of Object.values(d.preachers)) {
    // One moved here today by another place's week waits for this place's next week (the order of places in a day does not matter).
    if (p.fate || p.at !== s.id || (p.arrived ?? -1) >= day) continue;
    const self = store.people.get(p.id);
    if (!self || self.death !== null) {
      end(c, p, "faded", `${p.name} is dead, and the following melts away`);
      continue;
    }
    p.visits++;
    const following = new Set(p.followers);
    const rng = devDice(realm, "preach", p.id, day);
    let won = 0;
    // A preacher stirs those of their own faith (or none); turning a whole place to another faith is N50's slow conversion, not a sermon's
    // (converts in a kingdom that hunts heresy would each be denounced and keep a secret: N22's persecution and secrets bounds).
    const listeners = c.adults.filter((r) => r.id !== p.id && !following.has(r.id) && c.devotionOf(r) >= 0.35 && (!p.faith || !c.faithOf(r) || c.faithOf(r) === p.faith));
    for (const r of listeners) {
      if (won >= 6) break;
      if (rng() >= 0.06 + 0.15 * need + (sd.famine > 0.3 ? 0.08 : 0)) continue;
      p.followers.push(r.id);
      won++;
      const b = beliefOf(r);
      if (b) store.people.update(r.id, { faith: beliefCell(b.faith, b.devotion + 0.05) });
    }
    if (p.followers.length > 60) p.followers.splice(0, p.followers.length - 60);
    const hereFollow = p.followers.filter((id) => c.byId.has(id)).length;
    p.crowd = Math.min(40, hereFollow + Math.round(listeners.length * 0.1) + p.visits);
    count(realm, "sermons");
    const weeks = (day - p.since) / 7;
    if (p.followers.length >= DEV.turnAt() || weeks >= DEV.wander()) {
      turn(c, p, hereFollow);
      continue;
    }
    // On down the road.
    const next = neighbours(realm, s.id).filter((n) => !n.fallen && !n.way).sort((a, b) => (a.id < b.id ? -1 : 1));
    if (next.length) {
      p.at = next[Math.floor(rng() * next.length)]!.id;
      p.arrived = day;
    }
  }
}

function turn(c: WeekCtx, p: Preacher, hereFollow: number): void {
  const { realm, store, s, day, sd } = c;
  if (p.followers.length < 8) return end(c, p, "faded", `${p.name}'s following melted away`);
  const angry = (sd.mood?.anger ?? 0) >= 50 && (sd.famine > 0.2 || needAt(realm, s.id) >= 0.5);
  const lord = s.leader ? realm.figures[s.leader] : undefined;
  if (angry && lord?.alive && hereFollow >= 3) {
    const band = foundBand({ realm, store }, s.id, { against: lord.id, as: "figure", name: lord.name, sum: hereFollow, aggrieved: p.followers.filter((id) => c.byId.has(id)) }, day, sd);
    if (band) return end(c, p, "rising", `${p.name}'s followers in ${s.name} rose against ${lord.name}`, 5);
  }
  const home = realm.settlements[p.home];
  const state = home?.kingdom ? policyAt(realm, p.home, "state_faith", day) : "";
  if (home && (policyAt(realm, p.home, "heresy", day) === "persecute" || (p.faith && state && p.faith !== state))) {
    const id = `case:heresy:${p.id}:${day}`;
    const accuser = c.adults.find((r) => r.job === "priest") ?? c.adults.find((r) => c.devotionOf(r) >= 0.7 && r.id !== p.id);
    if (accuser && store.people.get(p.id)?.site === p.home) {
      store.records.put({ id, kind: "case", site: p.home, a: accuser.id, b: p.id, since: day, status: "open", ended: null, data: { crime: "heresy", accused: p.id, accuser: accuser.id, witnesses: [accuser.id] } });
    }
    return end(c, p, "heresy", `the church named ${p.name}'s preaching a heresy`, 4);
  }
  // A new order: the followers found a religious house at the preacher's home (if it has none).
  const d = devotionPart(realm);
  if (home && !d.houses[p.home] && p.faith && realm.factions[p.faith]) {
    const members = [p.id, ...p.followers.filter((id) => store.people.get(id)?.site === p.home)].slice(0, 12);
    d.houses[p.home] = { site: p.home, name: `the House of ${p.name.split(" ")[0]}'s Brethren by ${home.name}`, faith: p.faith, kind: "monastery", founded: day, members, took: [], coin: 0, land: 1, books: 0, pupils: 0, sick: 0 };
  }
  end(c, p, "order", `${p.name}'s followers became an order of their own`, 3);
}

function end(c: WeekCtx, p: Preacher, fate: NonNullable<Preacher["fate"]>, words: string, importance = 2): void {
  const { realm, day } = c;
  p.fate = fate;
  p.ended = day;
  c.evt("revival", p.id, `revival:${p.id}:${fate}`, `${words} (${p.followers.length} had followed)`, importance);
  if (fate !== "faded") realmNews(realm, day, c.s.id, "faith", `${words}.`, importance, [c.s.name]);
  count(realm, `revival-${fate}`);
  note(realm, day, c.s.id, words);
}
