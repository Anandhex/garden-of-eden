import { describe, expect, it } from "vitest";
import { runYears } from "../src/balance/run.js";
import { WorldStore } from "../src/game/db.js";
import { streamFor } from "../src/game/dice.js";
import { generateRealm } from "../src/game/realm/generate.js";
import type { Realm } from "../src/game/realm/types.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { answerPleas, pleaReward } from "../src/game/pleas/answer.js";
import { pleaJobDone } from "../src/game/pleas/job.js";
import { PLEA_JOB, PLEAS, type PleaData, type SickData } from "../src/game/pleas/model.js";
import { doorsFor, openPlea } from "../src/game/pleas/troubles.js";
import { ageOn } from "../src/game/realm/who.js";
import { exploreOf } from "../src/game/explore/model.js";
import { withCrowd } from "../src/game/realm/crowd.js";
import { CALL_KIND, type CallData } from "../src/game/pleas/calls.js";
import { hallsFromNeed } from "../src/game/pleas/halls.js";
import { helpOf } from "../src/view/locale.js";
import { cellOfTile } from "../src/game/wild/cells.js";
import { tileOf } from "@garden-of-eden/shared";
import { longOnly } from "./long.js";

/**
 * N81: asking for help up the chain of authority. A person with a trouble asks a door; the one asked helps from their own, posts a job
 * (paid by whoever was asked, if they can), passes it up, or turns it away (and is held to blame for it).
 */

function world(seed = 1) {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  return { realm, store };
}

const rowsAt = (store: WorldStore, site: string) => (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null);

/** A place of this kind with a living head and a liege, and a child of it with a mother there. */
function family(realm: Realm, store: WorldStore, kinds: string[]): { site: string; child: PersonRow; mother: PersonRow } {
  for (const s of Object.values(realm.settlements).sort((a, b) => a.id.localeCompare(b.id))) {
    if (!kinds.includes(s.kind) || !s.leader || !realm.figures[s.leader]?.alive || !s.liege || s.abandoned) continue;
    const rows = rowsAt(store, s.id);
    const child = rows.find((r) => ageOn(r, 1) < 5 && r.mother && rows.some((m) => m.id === r.mother && !m.away));
    if (child) return { site: s.id, child, mother: rows.find((m) => m.id === child.mother)! };
  }
  throw new Error("no family found");
}

function sickChild(store: WorldStore, site: string, child: PersonRow, day: number): string {
  const id = `sick:${child.id}:${day}`;
  store.records.put<SickData>({ id, kind: "sick", site, a: child.id, b: null, since: day, status: "open", ended: null, data: { grave: true, until: day + 10, name: child.name } });
  return id;
}

describe("N81 doors", () => {
  it("a sick person's kin try the healers' hall, then their priest, then the head, then over the head; beasts go to the head with no hunters here", () => {
    const r = { faith: JSON.stringify({ faith: "fac1", devotion: 0.8 }) } as PersonRow;
    expect(doorsFor("sick", r, { factions: { f: { kind: "guild", trade: "healers", offer: 0, need: 0, perYear: 0, prestige: 0, leader: null } } })).toEqual(["guild", "faith", "head", "liege"]);
    expect(doorsFor("beasts", { faith: null } as PersonRow, { factions: {} })).toEqual(["head", "liege"]);
    expect(doorsFor("beasts", { faith: null } as PersonRow, { factions: { f: { kind: "association", trade: "farmers", offer: 0, need: 0, perYear: 0, prestige: 0, leader: null } } })).toEqual(["guild", "head", "liege"]);
  });
});

describe("N81 answers", () => {
  it("a head with the coin posts a job for a sick child, paid from the treasury; a party that does it tends the child and the plea is done", () => {
    const { realm, store } = world(1);
    const { site, child, mother } = family(realm, store, ["town", "city", "village"]);
    realm.figures[realm.settlements[site]!.leader!]!.greed = 0.1;
    realm.settlements[site]!.treasury = 5000;
    const sick = sickChild(store, site, child, 3);
    const p = openPlea(store, { trouble: "sick", about: sick, asker: mother, site, day: 3, words: `${child.name} lies gravely ill`, tier: "E", status: "asked", door: "head" })!;
    answerPleas(realm, store, 4);
    const after = store.records.get<PleaData>(p.id)!;
    expect(after.status).toBe("posted");
    expect(after.data.payer).toBe(`s:${site}`);
    const job = store.jobs.job(after.data.job!)!;
    expect(job.kind).toBe(PLEA_JOB);
    expect(job.reward).toBe(pleaReward("E"));
    expect(after.data.chain.at(-1)!.answer).toBe("posted");
    const done = pleaJobDone(realm, store, job, "fig-x", "A party", 1000, 5, streamFor(1, "t"));
    expect(done.ok).toBe(true);
    expect(store.records.get<SickData>(sick)!.data.tended).toBe(5);
    expect(store.records.get<PleaData>(p.id)!.status).toBe("done");
    // The mother thinks better of the head who helped.
    const head = realm.figures[realm.settlements[site]!.leader!]!;
    if ((head.person ?? head.id) !== mother.id) expect(store.social.rel(mother.id, head.person ?? head.id)).not.toBeNull();
  });

  it("an empty treasury passes it up to the lord above, as a petition, and the lord answers the next morning", () => {
    const { realm, store } = world(1);
    const { site, child, mother } = family(realm, store, ["village", "hamlet", "town"]);
    const s = realm.settlements[site]!;
    realm.figures[s.leader!]!.greed = 0.1;
    s.treasury = 0;
    const liege = realm.settlements[s.liege!]!;
    liege.treasury = 10000;
    if (liege.leader) realm.figures[liege.leader]!.greed = 0.1;
    const sick = sickChild(store, site, child, 3);
    const p = openPlea(store, { trouble: "sick", about: sick, asker: { ...mother, cls: "commoner" }, site, day: 3, words: "sick", tier: "F", status: "asked", door: "head" })!;
    answerPleas(realm, store, 4);
    const up = store.records.get<PleaData>(p.id)!;
    expect(up.status).toBe("asked");
    expect(up.data.door).toBe("liege");
    expect(up.data.chain.at(-1)!.answer).toBe("passed-up");
    answerPleas(realm, store, 5);
    const answered = store.records.get<PleaData>(p.id)!;
    expect(["posted", "refused"]).toContain(answered.status);
    if (answered.status === "posted") expect(answered.data.payer).toBe(`s:${liege.id}`);
  });

  it("a greedy head turns a plea away: the asker holds a grudge and goes around after a day or two", () => {
    const { realm, store } = world(1);
    const { site, child, mother } = family(realm, store, ["town", "city", "village"]);
    const head = realm.figures[realm.settlements[site]!.leader!]!;
    head.greed = 1;
    realm.settlements[site]!.treasury = 5000;
    const sick = sickChild(store, site, child, 3);
    const p = openPlea(store, { trouble: "sick", about: sick, asker: mother, site, day: 3, words: "sick", tier: "F", status: "asked", door: "head" })!;
    answerPleas(realm, store, 4);
    const after = store.records.get<PleaData>(p.id)!;
    expect(after.status).toBe("refused");
    expect(after.data.next).toBe(4 + PLEAS.aroundAfter);
    expect(after.data.chain.at(-1)!.answer).toBe("refused");
    if ((head.person ?? head.id) !== mother.id) expect(store.social.openBetween(mother.id, head.person ?? head.id).length).toBeGreaterThan(0);
  });

  it("a priest of the asker's own faith comes to tend the sick themself", () => {
    const { realm, store } = world(1);
    const { site, child, mother } = family(realm, store, ["town", "city", "village"]);
    const faith = Object.values(realm.factions).find((f) => (f.kind === "order" || f.kind === "cult") && f.dissolved === undefined);
    if (!faith) return;
    store.people.update(mother.id, { faith: JSON.stringify({ faith: faith.id, devotion: 0.9 }) });
    const sick = sickChild(store, site, child, 3);
    const p = openPlea(store, { trouble: "sick", about: sick, asker: store.people.get(mother.id)!, site, day: 3, words: "sick", tier: "F", status: "asked", door: "faith" })!;
    answerPleas(realm, store, 4);
    expect(store.records.get<PleaData>(p.id)!.status).toBe("done");
    expect(store.records.get<SickData>(sick)!.data.tended).toBe(4);
  });

  it("a trouble that passes by itself closes its plea", () => {
    const { realm, store } = world(1);
    const { site, child, mother } = family(realm, store, ["town", "city", "village"]);
    const sick = sickChild(store, site, child, 3);
    const p = openPlea(store, { trouble: "sick", about: sick, asker: mother, site, day: 3, words: "sick", tier: "F" })!;
    store.records.end(sick, 4, "recovered");
    answerPleas(realm, store, 5);
    expect(store.records.get<PleaData>(p.id)!.status).toBe("over");
  });
});

describe("N81 seen and reported", () => {
  it("an expedition home from the wild tells its head of a goblin lair nearby; the head puts coin on it or sends it up", () => {
    const { realm, store } = world(1);
    const { site } = family(realm, store, ["town", "city"]);
    const s = realm.settlements[site]!;
    const cx = cellOfTile(tileOf(s.pos.x));
    const cy = cellOfTile(tileOf(s.pos.y));
    for (const p of Object.values(realm.packs)) if (p.cell) delete realm.packs[p.id];
    realm.packs["band:test"] = { id: "band:test", species: "goblin", near: "", cell: `${cx}:${cy}`, kind: "goblin_band", count: 8, cap: 10, tier: "D", alpha: null, bounty: 0 };
    s.treasury = 50_000;
    const ex = exploreOf(realm);
    ex.expeditions.push({ id: "ex:test", site, why: "hunters", set: 1, back: 4, done: true });
    answerPleas(realm, store, 5);
    const plea = store.records.list<PleaData>("plea", (p) => p.data.trouble === "lair")[0];
    expect(plea).toBeDefined();
    expect(plea!.data.about).toBe("band:test");
    expect(realm.packs["band:test"]!.reported).toBe(site);
    const answered = realm.packs["band:test"]!.bounty > 0 || plea!.data.chain.length > 0;
    expect(answered).toBe(true);
    // Told once: the next morning brings no second plea for the same band.
    answerPleas(realm, store, 6);
    expect(store.records.list<PleaData>("plea", (p) => p.data.about === "band:test").length).toBe(1);
  });
});

describe("N81 calls to arms", () => {
  it("a lord asked against a big band calls the people to arms: they leave their work, meet the band, come home or fall, and the call ends", () => {
    const { realm, store } = world(1);
    const { site } = family(realm, store, ["town", "village"]);
    const s = realm.settlements[site]!;
    const lord = realm.settlements[s.liege!]!;
    const head = realm.figures[s.leader!]!;
    const cx = cellOfTile(tileOf(s.pos.x));
    const cy = cellOfTile(tileOf(s.pos.y));
    realm.packs["band:call"] = { id: "band:call", species: "goblin", near: "", cell: `${cx}:${cy}`, kind: "goblin_band", count: 10, cap: 12, tier: "D", alpha: null, bounty: 0 };
    lord.treasury = 100_000;
    // Not a greedy lord, who might turn it away.
    for (const f of [lord.leader, realm.kingdoms[lord.kingdom ?? ""]?.ruler]) if (f && realm.figures[f]) realm.figures[f]!.greed = 0.1;
    store.records.put<PleaData>({ id: `plea:lair:band:call:${head.id}`, kind: "plea", site, a: head.id, b: null, since: 3, status: "asked", ended: null, data: { trouble: "lair", about: "band:call", words: "goblins", tier: "D", askerName: head.name, tried: ["head", "liege"], door: "liege", level: 1, asked: 3, chain: [] } });
    const live = new Set(Object.keys(realm.settlements));
    realm.day = 4;
    withCrowd(realm, store, live, 4, () => answerPleas(realm, store, 4));
    const call = store.records.list<CallData>(CALL_KIND)[0];
    expect(call).toBeDefined();
    expect(call!.data.raised.length).toBeGreaterThan(1);
    // They left their work: away with the muster, hired for their term.
    for (const id of call!.data.raised) expect(store.people.get(id)!.away).not.toBeNull();
    expect(store.records.list("hire", (h) => (h.data as { why: string }).why === call!.id).length).toBe(call!.data.raised.length);
    const day = call!.data.fight;
    realm.day = day;
    withCrowd(realm, store, live, day, () => answerPleas(realm, store, day));
    const done = store.records.get<CallData>(call!.id)!;
    expect(done.ended).toBe(day);
    expect(["won", "lost"]).toContain(done.data.result);
    for (const id of done.data.raised) {
      const r = store.people.get(id)!;
      if (r.death === null) expect(r.away).toBeNull();
    }
    expect(realm.packs["band:call"]?.count ?? 0).toBeLessThan(10);
  });
});

describe("N81 new halls from need, and what the view is sent", () => {
  it("a place whose people keep asking about beasts, with no hunters' hall, gets one from the kingdom's hunters; the view sees the askers", () => {
    const { realm, store } = world(1);
    const hunters = Object.values(realm.factions).find((f) => f.dissolved === undefined && f.trade === "hunters" && !!f.seat && !!realm.settlements[f.seat]?.kingdom);
    if (!hunters) return;
    const kingdom = realm.settlements[hunters.seat!]!.kingdom;
    const s = Object.values(realm.settlements)
      .filter((x) => x.kingdom === kingdom && !x.abandoned && x.population >= 60)
      .find((x) => !Object.values(realm.factions).some((f) => f.trade === "hunters" && (f.seat === x.id || f.branches.includes(x.id))))!;
    expect(s).toBeDefined();
    const rows = rowsAt(store, s.id).slice(0, 3);
    for (const r of rows) openPlea(store, { trouble: "beasts", about: "deer", asker: r, site: s.id, day: 5, words: "deer in the barley", tier: "F", status: "asked", door: "head" });
    expect(helpOf(store, s.id)?.asking).toBe(3);
    expect(hallsFromNeed(realm, store, 6)).toBeGreaterThan(0);
    expect(Object.values(realm.factions).some((f) => f.trade === "hunters" && f.branches.includes(s.id))).toBe(true);
    // Not twice in a season.
    expect(hallsFromNeed(realm, store, 7)).toBe(0);
  });
});

describe("N81 in a living realm", () => {
  longOnly(it)("over a year people fall ill and ask, beasts at the fields bring pleas, and most pleas are answered somewhere up the chain", () => {
    const r = runYears({ seed: 2, years: 1 });
    const st = r.realm.stats;
    expect(st.sick_fell ?? 0).toBeGreaterThan(5);
    const asked = (st.pleas_asked_guild ?? 0) + (st.pleas_asked_faith ?? 0) + (st.pleas_asked_head ?? 0) + (st.pleas_asked_liege ?? 0);
    expect(asked).toBeGreaterThan(5);
    const answered = (st.pleas_answered_guild ?? 0) + (st.pleas_answered_faith ?? 0) + (st.pleas_answered_head ?? 0) + (st.pleas_answered_liege ?? 0);
    expect(answered).toBeGreaterThan(0);
    // Every plea names a person who exists: a townsperson or a figure.
    for (const p of r.store.records.list<PleaData>("plea")) expect(!!r.store.people.get(p.a ?? "") || !!r.realm.figures[p.a ?? ""]).toBe(true);
    expect(r.bounds.filter((b) => !b.ok).map((b) => `${b.id}: ${b.detail}`)).toEqual([]);
  }, 600_000);
});
