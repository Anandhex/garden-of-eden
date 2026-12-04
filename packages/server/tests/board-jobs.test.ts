import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import type { PlayerState } from "../src/npc/types.js";
import type { LifeCtx } from "../src/game/people/step.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { totalCoin } from "../src/game/realm/ledger.js";
import type { Figure, Realm } from "../src/game/realm/types.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { materialisePeople } from "../src/store/materialise.js";
import { seedOutbreak } from "../src/game/epidemic/day.js";
import { collapse, flood } from "../src/game/disaster/day.js";
import { disastersOf } from "../src/game/disaster/model.js";
import { festivalOn } from "../src/game/events-calendar.js";
import { contestDay } from "../src/game/leisure/contests.js";
import { postBoardJobs, takeDownBoardJobs } from "../src/game/boardjobs/post.js";
import { BOARD, cureHerb } from "../src/game/boardjobs/model.js";
import { partyBoardJob, rescueDone } from "../src/game/boardjobs/resolve.js";
import { championPaid, playerCure, playerRescue, takeBoardJob } from "../src/game/boardjobs/player.js";
import { orderBoardJob } from "../src/game/boardjobs/faction.js";
import { expelledNow, guildHearsOfPlayer, guildHearsOfRow } from "../src/game/boardjobs/expel.js";
import { formParties, marketDay } from "../src/game/market/day.js";
import { gradeRecord, saveGrade } from "../src/game/market/grades.js";
import { foundPlayerFaction, playerFactionOf } from "../src/game/unrest/player.js";
import { sentencePerson } from "../src/game/law/justice.js";
import { seededRng } from "../src/game/dice.js";
import { ADVENTURERS } from "../src/game/realm/wilds.js";

/**
 * The half-wired items as board jobs (game/boardjobs/): cures for a sick place, rescues from a fallen mine, a flood or a fire, a
 * champion for a town's festival, a player faction's job off the board, and the guild's expulsion for crimes. Every person in them is
 * a real row or figure.
 */
vi.setConfig({ testTimeout: 300_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.market = true;
  config.leisure = true;
  config.society.epidemics = true;
  config.society.disasters = true;
  config.society.unrest = true;
});

function world(seed = 1): { realm: Realm; store: WorldStore; ctx: LifeCtx } {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  return { realm, store, ctx: { realm, store } };
}

const rowsOf = (store: WorldStore, site: string) => (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null);
const towns = (realm: Realm) => Object.values(realm.settlements).filter((s) => s.kind === "town" && !s.way).sort((a, b) => a.id.localeCompare(b.id));

function player(site: string, money = 500): PlayerState {
  return {
    name: "Wren",
    money,
    renown: 20,
    hp: 30,
    maxHp: 30,
    level: 3,
    xp: 0,
    site,
    society: {},
    inventory: {},
    equipment: {},
    skills: {},
    attributes: { strength: 14, dexterity: 12, endurance: 12, intelligence: 10, charisma: 10 },
    quests: { active: [], completed: [] },
    factions: [ADVENTURERS],
  } as unknown as PlayerState;
}

/** A die that always rolls high (a 20 on a d20; the first beast, the first miner). */
const high = () => 0.999;
const low = () => 0;

describe("cure jobs (N61 with N42)", () => {
  it("a sick place posts for the herb; the player brings it, the sick are nursed with it, and the place pays", () => {
    const { realm, store, ctx } = world();
    const s = towns(realm)[0]!;
    s.treasury = 2000;
    const o = seedOutbreak(realm, s.id, "plague", 10, { via: "rats in the granaries" })!;
    o.share = 0.1;
    expect(postBoardJobs(realm, store, 10)).toContain(`cure:${o.id}`);
    const job = store.jobs.job(`cure:${o.id}`)!;
    expect(job.kind).toBe("cure");
    expect(job.title).toContain(cureHerb("plague"));
    const p = player(s.id);
    expect(takeBoardJob(ctx, p, job.id, 10).ok).toBe(true);
    expect(playerCure(ctx, p, s.id, 11).ok).toBe(false); // no herbs yet
    p.inventory[cureHerb("plague")] = BOARD.cureQty + 1;
    const coin0 = totalCoin(realm);
    const money0 = p.money;
    const r = playerCure(ctx, p, s.id, 11);
    expect(r.ok, r.lines.join(" ")).toBe(true);
    expect(o.nursed).toMatchObject({ herbs: true, by: "player", until: 11 + BOARD.cureDays - 1 });
    expect(p.inventory[cureHerb("plague")]).toBe(1);
    expect(p.money).toBe(money0 + job.reward);
    // Out of the place's coffers to the player (whose purse is outside the realm's books).
    expect(totalCoin(realm)).toBe(coin0 - job.reward);
    expect(store.jobs.job(job.id)!.status).toBe("done");
    // Over, it comes down: a second outbreak's job when the sickness ends.
    const o2 = seedOutbreak(realm, towns(realm)[1]!.id, "pox", 12, { via: "travellers" })!;
    o2.share = 0.1;
    realm.settlements[o2.site]!.treasury = 1000;
    postBoardJobs(realm, store, 12);
    o2.ended = 14;
    takeDownBoardJobs(realm, store, 15);
    expect(store.jobs.job(`cure:${o2.id}`)!.status).toBe("expired");
  });

  it("an NPC party takes a cure off the board in the market's day and forages the herbs", () => {
    const { realm, store } = world(2);
    const s = towns(realm)[0]!;
    s.treasury = 2000;
    const o = seedOutbreak(realm, s.id, "flux", 5, { via: "foul water" })!;
    o.share = 0.2;
    postBoardJobs(realm, store, 5);
    const job = store.jobs.job(`cure:${o.id}`)!;
    const ms = Object.values(realm.figures).filter((f) => f.alive && (f.role === "adventurer" || f.role === "hunter")).slice(0, 3);
    expect(ms.length).toBeGreaterThan(0);
    const r = partyBoardJob(realm, store, job, ms, ms[0]!, 6, low);
    expect(r).toEqual({ ok: true, gone: false });
    expect(o.nursed?.by).toBe(ms[0]!.id);
    // And the market's own day takes cures and rescues too (a party claims some of the realm's jobs over a few days).
    for (let d = 6; d < 12; d++) marketDay(realm, store, d);
    expect(store.jobs.list((j) => j.kind === "cure" || j.kind === "rescue").length).toBeGreaterThan(0);
  });
});

describe("rescue jobs (N62 with N42)", () => {
  it("a fallen mine posts for diggers; a party brings named miners out", () => {
    const { realm, store } = world();
    const s = Object.values(realm.settlements).filter((x) => (x.buildings.mine ?? 0) > 0 && rowsOf(store, x.id).some((r) => r.job === "miner")).sort((a, b) => a.id.localeCompare(b.id))[0]!;
    s.treasury = 3000;
    const d = collapse(realm, disastersOf(realm), s, 20, { store, live: new Set([s.id]) });
    expect(d.trapped!.length).toBeGreaterThan(0);
    expect(postBoardJobs(realm, store, 20)).toContain(`rescue:${d.id}`);
    const job = store.jobs.job(`rescue:${d.id}`)!;
    const r = rescueDone(realm, store, job, "fig-x", "Ser Tam's party", 60, 20, low);
    expect(r.ok).toBe(true);
    expect(r.saved.length).toBe(Math.min(2, d.trapped!.length));
    for (const id of r.saved) expect(store.people.get(id)).toBeDefined();
    expect(d.rescued).toEqual(expect.arrayContaining(r.saved));
    expect(d.helped?.[0]?.by).toBe("fig-x");
  });

  it("a flood posts for hands; the player wades in, half the spoiled stores are saved, and the job comes down after", () => {
    const { realm, store, ctx } = world(3);
    const s = towns(realm)[0]!;
    s.treasury = 2000;
    s.food = 100;
    const st = disastersOf(realm);
    flood(realm, st, s, 30, {});
    const d = st.list.at(-1)!;
    expect(d.kind).toBe("flood");
    const food = s.food;
    postBoardJobs(realm, store, 30);
    const job = store.jobs.job(`rescue:${d.id}`)!;
    const p = player(s.id);
    expect(takeBoardJob(ctx, p, job.id, 30).ok).toBe(true);
    const r = playerRescue(ctx, p, s.id, 30, high);
    expect(r.ok, r.lines.join(" ")).toBe(true);
    expect(s.food).toBe(food + Math.ceil((d.food ?? 0) / 2));
    expect(store.jobs.job(job.id)!.status).toBe("done");
  });

  it("a fire that burned homes posts for hands to clear them; their marks are rebuilt in half the time", () => {
    const { realm, store } = world();
    const s = towns(realm)[0]!;
    s.treasury = 2000;
    const st = disastersOf(realm);
    const day = 40;
    st.list.push({ id: `ds${st.next++}`, kind: "fire", site: s.id, day, cause: "a hearth left burning", burned: [0, 1], houses: 2, of: 20, dead: 0, ended: day });
    const d = st.list.at(-1)!;
    for (const i of [0, 1]) store.marks.add({ id: `fire:${s.id}:${day}:${i}`, site: s.id, kind: "burned", x: i, y: 0, w: 1, h: 1, building: i, ref: `fire:${day}:${s.id}`, label: "burned in the fire", since: day, ends: day + 20, data: null });
    postBoardJobs(realm, store, day);
    const job = store.jobs.job(`rescue:${d.id}`)!;
    expect(job.title).toMatch(/burned-out homes/);
    expect(rescueDone(realm, store, job, "player", "Wren", 10, day + 1, low).ok).toBe(true);
    expect(store.marks.active(s.id, day + 1).filter((m) => m.ref === `fire:${day}:${s.id}`).map((m) => m.ends)).toEqual([day + 11, day + 11]);
  });
});

describe("champion jobs (N41 with N42)", () => {
  it("a town posts for a champion before its festival; it goes to the townsperson who wins that game, by id", () => {
    const { realm, store, ctx } = world();
    const s = towns(realm)[0]!;
    s.treasury = 5000;
    let fest = 2;
    while (!festivalOn(fest)) fest++;
    postBoardJobs(realm, store, fest - 2);
    const job = store.jobs.job(`champion:${s.id}:${fest}`)!;
    expect(job).toBeDefined();
    const res = contestDay(ctx, s.id, fest);
    const game = res?.games.find((g) => g.game === job.target);
    const after = store.jobs.job(job.id)!;
    if (game?.winner) {
      expect(after.status).toBe("done");
      expect(after.holder).toBe(game.winner);
      expect(store.people.get(game.winner)).toBeDefined();
    } else expect(after.status).toBe("open");
    takeDownBoardJobs(realm, store, fest + 2);
    expect(["done", "expired"]).toContain(store.jobs.job(job.id)!.status);
  });

  it("the player who holds it and wins is paid at the board", () => {
    const { realm, store, ctx } = world();
    const s = towns(realm)[0]!;
    s.treasury = 5000;
    let fest = 2;
    while (!festivalOn(fest)) fest++;
    postBoardJobs(realm, store, fest - 1);
    const job = store.jobs.job(`champion:${s.id}:${fest}`)!;
    const p = player(s.id);
    expect(takeBoardJob(ctx, p, job.id, fest - 1).ok).toBe(true);
    const m0 = p.money;
    expect(championPaid(ctx, p, s.id, fest, job.target!).length).toBeGreaterThan(0);
    expect(p.money).toBe(m0 + job.reward);
    expect(store.jobs.job(job.id)!.holder).toBe("player");
  });
});

describe("a player faction takes a board job (N57)", () => {
  it("the band's people go on a cull or a rescue; done, the place pays the band's purse", () => {
    const { realm, store, ctx } = world();
    const s = towns(realm)[0]!;
    s.treasury = 3000;
    s.food = 100;
    const p = player(s.id, 2000);
    expect(foundPlayerFaction(ctx, p, { kind: "company", name: "The Grey Company", creed: "Coin and steel", seat: s.id }, 2).ok).toBe(true);
    const st = playerFactionOf(realm, p)!;
    for (const r of rowsOf(store, s.id).filter((x) => x.job !== "child" && !["noble", "royal", "gentry", "slave"].includes(x.cls)).slice(0, 8)) st.members[r.id] = { joined: 2, wage: 3, loyalty: 95, rank: "member", why: [] };
    const dst = disastersOf(realm);
    flood(realm, dst, s, 50, {});
    postBoardJobs(realm, store, 50);
    const job = store.jobs.job(`rescue:${dst.list.at(-1)!.id}`)!;
    const purse0 = realm.factions[st.id]!.wealth ?? 0;
    const coin0 = totalCoin(realm);
    const r = orderBoardJob(ctx, p, job.id, s.id, 50);
    expect(r.ok, r.lines.join(" ")).toBe(true);
    expect(r.went.length).toBeGreaterThan(0);
    const done = store.jobs.job(job.id)!;
    expect(done.status).toBe("done");
    expect(done.holder).toBe(`f:${st.id}`);
    expect(realm.factions[st.id]!.wealth).toBe(purse0 + job.reward);
    expect(totalCoin(realm)).toBe(coin0);
    // Not a job of this board, or one already held: refused.
    expect(orderBoardJob(ctx, p, job.id, s.id, 50).ok).toBe(false);
  });
});

describe("expulsion from the guild for crimes (N42 with N48)", () => {
  it("a townsperson with a grade sentenced for assault is put out a grade down; the player is struck off and can take no job", () => {
    const { realm, store, ctx } = world();
    const s = towns(realm)[0]!;
    const row = rowsOf(store, s.id).find((r) => r.job !== "child")!;
    const rec = gradeRecord(realm, row.id, { store, day: 5 });
    rec.g = "D";
    saveGrade(realm, row.id, rec, store);
    expect(guildHearsOfRow(realm, store, row, "petty_theft", 1, s.id, 5)).toBe(false);
    expect(guildHearsOfRow(realm, store, store.people.get(row.id)!, "assault", 3, s.id, 5)).toBe(true);
    expect(expelledNow(realm, row.id, 6, { store })).toBe(true);
    expect(gradeRecord(realm, row.id, { store }).g).toBe("E");
    expect(expelledNow(realm, row.id, 5 + config.daysPerYear, { store })).toBe(false);
    // Through the sentence itself (law/justice.ts).
    const other = rowsOf(store, s.id).filter((r) => r.job !== "child" && r.id !== row.id)[1]!;
    saveGrade(realm, other.id, gradeRecord(realm, other.id, { store, day: 5 }), store);
    sentencePerson(realm, store, other, "breaking_in", s.id, 7, seededRng(1));
    if (store.people.get(other.id)!.death === null) expect(expelledNow(realm, other.id, 8, { store })).toBe(true);
    // The player.
    const p = player(s.id);
    s.treasury = 2000;
    const o = seedOutbreak(realm, s.id, "plague", 8, { via: "rats" })!;
    o.share = 0.1;
    postBoardJobs(realm, store, 8);
    expect(takeBoardJob(ctx, p, `cure:${o.id}`, 8).ok).toBe(true);
    expect(guildHearsOfPlayer(realm, store, p, "arson", 4, s.id, 9, ADVENTURERS).length).toBe(1);
    expect(p.factions).not.toContain(ADVENTURERS);
    expect(store.jobs.job(`cure:${o.id}`)!.status).toBe("open");
    expect(takeBoardJob(ctx, p, `cure:${o.id}`, 10).ok).toBe(false);
    expect(expelledNow(realm, "player", 10, { player: p })).toBe(true);
  });

  it("an adventurer put out leaves their party and goes in no new one until the year is up", () => {
    const { realm, store } = world();
    formParties(realm, store, 3);
    const party = store.jobs.partyList((x) => x.disbanded === null && JSON.parse(x.members).length >= 2)[0]!;
    const fid = (JSON.parse(party.members) as string[])[1]!;
    const f = realm.figures[fid] as Figure;
    const row = rowsOf(store, f.home!).find((r) => r.job !== "child")!;
    store.people.update(row.id, { figure: f.id });
    expect(guildHearsOfRow(realm, store, store.people.get(row.id)!, "murder", 5, f.home!, 4)).toBe(true);
    expect(JSON.parse(store.jobs.party(party.id)!.members)).not.toContain(fid);
    formParties(realm, store, 5);
    expect(store.jobs.partyList((x) => x.disbanded === null && JSON.parse(x.members).includes(fid))).toEqual([]);
  });
});
