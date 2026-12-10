import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import type { PlayerState } from "../src/npc/types.js";
import type { LifeCtx } from "../src/game/people/step.js";
import { generateRealm } from "../src/game/realm/generate.js";
import type { Realm, Settlement } from "../src/game/realm/types.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { materialisePeople } from "../src/store/materialise.js";
import { festivalOn } from "../src/game/events-calendar.js";
import { ITEM_TIERS } from "../src/game/items.js";
import { postBoardJobs, takeDownBoardJobs } from "../src/game/boardjobs/post.js";
import { ERRAND_JOB } from "../src/game/boardjobs/model.js";
import { championTier, PAY_FLOOR, payForTier, runawayTier } from "../src/game/boardjobs/rank.js";
import { ERRAND } from "../src/game/boardjobs/errand.js";
import { playerErrand, takeBoardJob } from "../src/game/boardjobs/player.js";
import { marketDay } from "../src/game/market/day.js";
import { guildHands } from "../src/game/roles/adventurers.js";
import { withCrowd } from "../src/game/realm/crowd.js";
import { setPolicy } from "../src/game/realm/policy.js";
import { ADVENTURERS } from "../src/game/realm/wilds.js";

/**
 * Board jobs are ranked by how hard they are (boardjobs/rank.ts), pay at least their rank's least, and every place's board carries
 * low-grade errands (boardjobs/errand.ts) that bring the guild new hands (roles/adventurers.ts). The world is made by seeded dice, so the
 * checks are ranges over several seeds, not exact values.
 */
vi.setConfig({ testTimeout: 300_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.market = true;
  config.leisure = true;
});

function world(seed = 1): { realm: Realm; store: WorldStore; ctx: LifeCtx } {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  return { realm, store, ctx: { realm, store } };
}

const idx = (t: string) => ITEM_TIERS.indexOf(t as (typeof ITEM_TIERS)[number]);
const firstFestival = () => {
  let fest = 2;
  while (!festivalOn(fest)) fest++;
  return fest;
};

function player(site: string): PlayerState {
  return {
    name: "Wren", money: 0, renown: 0, hp: 30, maxHp: 30, level: 1, xp: 0, site,
    society: {}, inventory: {}, equipment: {}, skills: {},
    attributes: { strength: 18, agility: 18, endurance: 18, intelligence: 10, charisma: 10, perception: 12, willpower: 10, luck: 10 },
    quests: { active: [], completed: [] }, factions: [ADVENTURERS],
  } as unknown as PlayerState;
}

describe("champion jobs are ranked by the festival and the rivals", () => {
  it("a bigger festival or a better rival never ranks lower", () => {
    for (const rival of [0, 3, 6, 10]) {
      expect(idx(championTier({ kind: "city" }, rival))).toBeGreaterThanOrEqual(idx(championTier({ kind: "town" }, rival)));
      expect(idx(championTier({ kind: "capital" }, rival))).toBeGreaterThan(idx(championTier({ kind: "town" }, rival)));
    }
    for (const kind of ["town", "city", "capital"] as const) expect(idx(championTier({ kind }, 10))).toBeGreaterThan(idx(championTier({ kind }, 0)));
  });

  it("over several worlds: capitals rank above towns, every job pays at least its rank's least, and ranks spread from F to C", () => {
    const seen = new Set<string>();
    for (const seed of [1, 2, 3]) {
      const { realm, store } = world(seed);
      const fest = firstFestival();
      postBoardJobs(realm, store, fest - 2);
      const jobs = store.jobs.list((j) => j.kind === "champion");
      expect(jobs.length).toBeGreaterThan(3);
      const avg = (kind: string) => {
        const xs = jobs.filter((j) => realm.settlements[j.site]!.kind === kind).map((j) => idx(j.tier));
        return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
      };
      if (!Number.isNaN(avg("capital")) && !Number.isNaN(avg("town"))) expect(avg("capital")).toBeGreaterThan(avg("town"));
      for (const j of jobs) {
        seen.add(j.tier);
        expect(idx(j.tier)).toBeGreaterThanOrEqual(idx("F"));
        expect(idx(j.tier)).toBeLessThanOrEqual(idx("C"));
        expect(j.reward).toBeGreaterThanOrEqual(PAY_FLOOR[j.tier as keyof typeof PAY_FLOOR]);
      }
    }
    // Not one letter for all of them.
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });

  it("a town too poor to pay a champion at its rank posts none (no 5-copper champions)", () => {
    const { realm, store } = world();
    const fest = firstFestival();
    const towns = Object.values(realm.settlements).filter((s) => s.kind === "town" && !s.way);
    for (const s of towns) s.treasury = 150;
    postBoardJobs(realm, store, fest - 2);
    for (const s of towns) expect(store.jobs.job(`champion:${s.id}:${fest}`)).toBeUndefined();
  });
});

describe("runaway bounties are ranked by the road, the refuge and the runaway", () => {
  it("a long road to a refuge that shelters them ranks above a short road to one that sends them back; a fighter ranks higher", () => {
    const { realm, store } = world();
    const ks = Object.values(realm.kingdoms).filter((k) => !k.fallen).sort((a, b) => a.id.localeCompare(b.id));
    const [home, refK] = [ks[0]!, ks[1]!];
    const from = Object.values(realm.settlements).find((s) => s.kingdom === home.id && !s.way)!;
    const at = (dx: number): Settlement => ({ ...from, id: `test-${dx}`, kingdom: refK.id, pos: { x: from.pos.x + dx, y: from.pos.y } });
    const rows = store.people.loadSite(from.id, "full") as PersonRow[];
    const plain = rows.find((r) => r.job === "farmer" || r.job === "labourer") ?? rows[0]!;
    const fighter = { ...plain, job: "soldier", skill: 6 } as PersonRow;
    setPolicy(realm, refK.id, `runaways:${home.id}`, "return", 2, "a test", undefined, { quiet: true });
    const near = runawayTier(realm, { from, to: at(200), kingdom: home.id, runaway: plain, day: 3 });
    setPolicy(realm, refK.id, `runaways:${home.id}`, "shelter", 3, "a test", undefined, { quiet: true });
    const far = runawayTier(realm, { from, to: at(1200), kingdom: home.id, runaway: plain, day: 4 });
    const farFighter = runawayTier(realm, { from, to: at(1200), kingdom: home.id, runaway: fighter, day: 4 });
    expect(idx(near)).toBeLessThanOrEqual(idx("E"));
    expect(idx(far)).toBeGreaterThan(idx(near));
    expect(idx(farFighter)).toBeGreaterThanOrEqual(idx(far));
    expect(idx(farFighter)).toBeLessThanOrEqual(idx("B"));
  });

  it("the bounty is topped up to its rank's least where the place can afford it, and never cut", () => {
    expect(payForTier("D", 30, 10_000)).toBe(PAY_FLOOR.D);
    expect(payForTier("D", 120, 10_000)).toBe(120);
    expect(payForTier("D", 30, 0)).toBe(30);
    expect(payForTier("F", 30, 10_000)).toBe(30);
  });
});

describe("errands: low-grade work on every board", () => {
  it("over a month the boards carry plenty of G and F errands, each paying at least its rank's least", () => {
    const { realm, store } = world();
    for (let d = 2; d <= 32; d++) {
      takeDownBoardJobs(realm, store, d);
      postBoardJobs(realm, store, d);
    }
    const errands = store.jobs.list((j) => j.kind === ERRAND_JOB);
    const places = Object.values(realm.settlements).filter((s) => !s.way && !s.abandoned).length;
    // About a tenth of places a day post one; allow wide room for the dice and poor hamlets.
    expect(errands.length).toBeGreaterThan(places * 0.5);
    const low = errands.filter((j) => j.tier === "G" || j.tier === "F").length;
    expect(low / errands.length).toBeGreaterThan(0.8);
    for (const j of errands) {
      expect(["G", "F", "E"]).toContain(j.tier);
      expect(j.reward).toBeGreaterThanOrEqual(PAY_FLOOR[j.tier as keyof typeof PAY_FLOOR]);
    }
    // Never a pile of the same errand at one place.
    const open = store.jobs.list((j) => j.kind === ERRAND_JOB && j.status === "open");
    expect(new Set(open.map((j) => `${j.site}:${j.target}`)).size).toBe(open.length);
    // Old ones come down.
    expect(open.every((j) => j.posted >= 32 - ERRAND.lasts)).toBe(true);
  });

  it("the player takes an errand and does it: paid by the place, a grade-G job", () => {
    const { realm, store, ctx } = world();
    const s = Object.values(realm.settlements).filter((x) => x.kind === "town" && !x.way).sort((a, b) => a.id.localeCompare(b.id))[0]!;
    s.treasury = 5000;
    let job;
    for (let d = 2; d <= 80 && !job; d++) {
      postBoardJobs(realm, store, d);
      job = store.jobs.list((j) => j.kind === ERRAND_JOB && j.site === s.id && j.status === "open" && j.target !== "patrol")[0];
    }
    expect(job).toBeDefined();
    const p = player(s.id);
    expect(takeBoardJob(ctx, p, job!.id, job!.posted).ok).toBe(true);
    // Strong and quick, and a die that rolls high: it gets done (and a low die leaves it held).
    const r = playerErrand(ctx, p, s.id, job!.posted, () => 0.5);
    expect(r.ok).toBe(true);
    expect(p.money).toBe(job!.reward);
    expect(store.jobs.job(job!.id)!.status).toBe("done");
  });

  it("NPC parties do errands, and the adventurers' guild takes on hands where its halls are thin", () => {
    const { realm, store } = world();
    const guild = Object.values(realm.factions).find((f) => f.kind === "guild" && f.trade === "adventurers")!;
    const before = guildHands(realm, guild).length;
    const live = new Set(Object.keys(realm.settlements));
    for (let d = 2; d <= 41; d++) {
      realm.day = d;
      withCrowd(realm, store, live, d, () => marketDay(realm, store, d));
    }
    const done = store.jobs.list((j) => j.kind === ERRAND_JOB && j.status === "done" && !!j.holder && j.holder !== "player");
    expect(done.length).toBeGreaterThan(0);
    // A few founders grow into their halls within a season (a quarter chance a day a thin hall takes someone on).
    expect(guildHands(realm, guild).length).toBeGreaterThan(before + 4);
  });
});
