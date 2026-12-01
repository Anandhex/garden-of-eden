import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { WorldStore } from "../src/game/db.js";
import { firstImpression, townLearns } from "../src/game/reputation.js";
import { gateRefusal, nextOnTrail, SEEK, walkTrail, workViews } from "../src/game/repute/day.js";
import { noteDeed, reputeOf } from "../src/game/repute/model.js";
import { newWorld } from "../src/game/save.js";
import { checkPlayerWorldBounds } from "../src/game/society/bounds.js";
import { playerWorldDay } from "../src/game/society/playerWorld.js";
import { Town } from "../src/game/town.js";
import type { NpcState } from "../src/npc/types.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { materialisePeople } from "../src/store/materialise.js";
import { FakeProvider } from "./helpers.js";

/**
 * N67: NPCs come to you, and reputation by place. The player is welcome at home and turned away at the gate of a town where they were
 * caught stealing; word of it reaches the next places weaker and later; the mother of a man the player broke out of a cell travels to find
 * them, following their trail, with her thanks; a gang whose man the player killed sends someone, who lies in wait by the gate road.
 */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

beforeEach(() => {
  config.realm = true;
  config.realmSeed = undefined;
  config.director = false;
  config.planning = false;
  config.peopleLazy = "";
  config.firstHour = false;
  config.society.repute = true;
});

function game(seed: number) {
  const templates = loadCreatureTemplates();
  const store = new WorldStore(":memory:");
  const world = newWorld({}, templates, Math.random, seed);
  materialisePeople(world.realm!, store.people, world.day);
  const town = new Town({ personas: {}, creatureTemplates: templates, world, llm: new FakeProvider(), store, stories: false });
  return { town, world, store, realm: world.realm! };
}
const blankState = () => ({ metBefore: false, triggerDay: {}, relationship: 0, fear: 0, respect: 0, affection: 0 }) as unknown as NpcState;

describe("N67 steps 1–2: reputation by place, and the gate", () => {
  it("welcome at home, turned away at the gate of the town where they were caught stealing, and word of it weaker a road away", () => {
    const { world, store, realm } = game(1);
    const p = world.player;
    const home = p.site!;
    const there = realm.settlements[home]!.roads.map((id) => realm.settlements[id]!).find((s) => !s.abandoned && s.roads.length > 1)!;
    // Good work at home, seen by many.
    for (let i = 0; i < 6; i++) townLearns(p, { actor: "player", kind: "quest-done", id: `q${i}`, site: home, day: 2 });
    // Caught stealing in the next town, in front of six people.
    for (let i = 0; i < 6; i++) townLearns(p, { actor: "player", kind: "theft-caught", id: "theft1", site: there.id, day: 3 });
    const r = reputeOf(p);
    expect(r.at[home]!.trust).toBeGreaterThan(0);
    expect(r.at[there.id]!.trust).toBeLessThanOrEqual(-25);
    expect(r.deeds.filter((d) => d.id === "theft1")).toHaveLength(1);
    expect(gateRefusal(realm, store, p, home, 4)).toBeNull();
    expect(gateRefusal(realm, store, p, there.id, 4)).toMatch(/won't let you in/);
    // A place a road beyond the theft, with no deeds of its own: nothing on day 3 (word hasn't travelled), then weaker.
    const beyond = there.roads.find((id) => id !== home && !realm.settlements[home]!.roads.includes(id) && realm.settlements[id])!;
    workViews(realm, p, 3);
    expect(r.view[beyond]).toBeUndefined();
    workViews(realm, p, 10);
    expect(r.view[beyond]!.trust).toBeLessThan(0);
    expect(Math.abs(r.view[beyond]!.trust)).toBeLessThan(Math.abs(r.at[there.id]!.trust));
    // A stranger meets them with their own place's view: warmer at home than where they stole.
    expect(r.view[home]!.trust).toBeGreaterThan(r.view[there.id]!.trust);
    p.site = home;
    const atHome = blankState();
    firstImpression(atHome, p, 10);
    p.site = there.id;
    const atThere = blankState();
    firstImpression(atThere, p, 10);
    expect(atHome.relationship).toBeGreaterThan(atThere.relationship);
    expect(atThere.relationship).toBeLessThan(0);
    for (const b of checkPlayerWorldBounds(realm, p).filter((x) => x.phase === "N67")) expect(b.ok, `${b.name}: ${b.detail}`).toBe(true);
  });
});

describe("N67 step 3: someone travels to find the player", () => {
  it("the mother of a man the player broke out of a cell travels to where they were, follows their trail, and finds them with her thanks", () => {
    const { town, world, store, realm } = game(1);
    const p = world.player;
    const home = p.site!;
    // A grown man of a town beyond the next ones, and an older woman of the same town as his mother (the first people of a place have no
    // parents on record: families are made in play).
    const far = Object.values(realm.settlements)
      .filter((s) => !s.abandoned && !s.way && s.kind !== "hamlet" && s.id !== home && !realm.settlements[home]!.roads.includes(s.id))
      .sort((a, b) => a.id.localeCompare(b.id))[0]!;
    const folk = (store.people.loadSite(far.id, "full") as PersonRow[]).filter((r) => r.death === null && !r.away).sort((a, b) => a.id.localeCompare(b.id));
    const son0 = folk.find((r) => r.gender === "male" && world.day - r.born_day > 18 * 48 && world.day - r.born_day < 30 * 48)!;
    const mum = folk.find((r) => r.gender === "female" && r.born_day < son0.born_day - 18 * 48)!;
    store.people.update(son0.id, { mother: mum.id });
    const son = store.people.get(son0.id)!;
    expect(son.mother).toBe(mum.id);
    const mother = store.people.get(son.mother!)!;
    // The player broke him out of the cell at home (he was held there); then the player moves on to the next town.
    const day = world.day;
    noteDeed(p, { id: "jb1", kind: "jailbreak", site: home, day, target: son.id });
    walkTrail(reputeOf(p), home, day);
    const next = realm.settlements[home]!.roads[0]!;
    const money = p.money;
    const lines: string[] = [];
    for (let d = day + 1; d <= day + 40; d++) {
      world.day = d;
      if (d === day + 1) {
        p.site = next;
        walkTrail(reputeOf(p), next, d);
      }
      lines.push(...playerWorldDay(town, d));
      if (reputeOf(p).seekers[0]?.status !== "travelling") break;
    }
    const s = reputeOf(p).seekers[0]!;
    expect(s.who).toBe(mother.id);
    expect(s.why).toBe("reward");
    expect(s.status).toBe("found");
    // She went first to where the deed was, asked, and followed the trail.
    expect(s.tries).toBeGreaterThanOrEqual(1);
    expect(nextOnTrail(reputeOf(p), home)).toBe(next);
    expect(lines.join(" ")).toMatch(new RegExp(`${mother.name}.*You freed my son`));
    expect(p.money).toBeGreaterThanOrEqual(money);
    expect(p.journal?.some((j) => j.id === `seeker:${s.id}`)).toBe(true);
  });

  it("a seeker who can't find the player gives up after a few tries; at most a few set out in a week", () => {
    const { town, world, store, realm } = game(3);
    const p = world.player;
    const home = p.site!;
    const site2 = Object.values(realm.settlements).filter((s) => !s.abandoned && !s.way && s.kind !== "hamlet" && s.id !== home).sort((a, b) => a.id.localeCompare(b.id))[0]!;
    const folk = (store.people.loadSite(site2.id, "full") as PersonRow[]).filter((r) => r.death === null && !r.away).sort((a, b) => a.id.localeCompare(b.id));
    const mums = folk.filter((r) => r.gender === "female").slice(0, 6);
    const kids = folk.filter((r) => r.gender === "male").slice(0, 6);
    kids.forEach((k, i) => store.people.update(k.id, { mother: mums[i]!.id }));
    for (const [i, k] of kids.entries()) noteDeed(p, { id: `jb${i}`, kind: "jailbreak", site: home, day: world.day, target: k.id });
    // The player is on the road the whole time: nobody finds them.
    p.road = { from: home } as never;
    const start = world.day;
    for (let d = start + 1; d <= start + 60; d++) {
      world.day = d;
      playerWorldDay(town, d);
    }
    const r = reputeOf(p);
    expect(r.seekers.length).toBeGreaterThan(0);
    expect(r.seekers.every((s) => s.status === "gave_up" || s.status === "dead")).toBe(true);
    for (const b of checkPlayerWorldBounds(realm, p).filter((x) => x.name === "visitors-bounded")) expect(b.ok, b.detail).toBe(true);
    expect(SEEK.perWeek).toBeLessThanOrEqual(2);
  });
});

describe("N67 step 4: a gang sends someone", () => {
  it("a gang whose man the player killed sends another of them, who comes to the player's town and lies in wait by the gate road", () => {
    const { town, world, realm } = game(1);
    const p = world.player;
    const home = p.site!;
    const gang = Object.values(realm.factions).find((f) => f.kind === "gang" && !f.dissolved && f.members.filter((id) => realm.figures[id]?.alive).length >= 2)!;
    expect(gang).toBeTruthy();
    const [victim, avenger] = gang.members.filter((id) => realm.figures[id]?.alive && !realm.figures[id]!.away).sort((a, b) => realm.figures[b]!.renown - realm.figures[a]!.renown || a.localeCompare(b));
    realm.figures[victim!]!.alive = false;
    noteDeed(p, { id: `kill:${victim}`, kind: "killed", site: home, day: world.day, target: victim! });
    const lines: string[] = [];
    const start = world.day;
    for (let d = start + 1; d <= start + 30; d++) {
      world.day = d;
      lines.push(...playerWorldDay(town, d));
      if (reputeOf(p).seekers[0]?.status !== "travelling") break;
    }
    const s = reputeOf(p).seekers[0]!;
    expect(s.why).toBe("threaten");
    expect(s.who).not.toBe(victim);
    expect(gang.members).toContain(s.who);
    void avenger;
    expect(s.status).toBe("found");
    expect(lines.join(" ")).toMatch(/haven't forgotten who killed/);
    const rules = world.sites[home]!.rules as Array<{ ambush?: boolean; who?: Array<{ figure?: string }> }>;
    expect(rules.some((x) => x.ambush && x.who?.[0]?.figure === s.who)).toBe(true);
  });
});
