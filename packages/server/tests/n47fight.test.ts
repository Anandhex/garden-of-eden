import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import type { LifeCtx } from "../src/game/people/step.js";
import { advanceWorld } from "../src/game/people/world.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { setPolicy } from "../src/game/realm/policy.js";
import { denFighters, fightDen } from "../src/game/thieves/fight.js";
import { denBrokenRecently, denOf, foundGuilds, guildAt, wantsGuild, type DenData } from "../src/game/thieves/guilds.js";
import type { PlayerState } from "../src/npc/types.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { materialisePeople } from "../src/store/materialise.js";

/**
 * N47: the player fights a thieves' guild. Every fighter is a tracked person: the den's members (rows with ranks) and, in a crackdown,
 * the place's guards. Won, the den is broken and its members dead, taken or scattered by name; lost, the player is beaten and robbed.
 */
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.society.underworld = true;
});

function world(seed = 1, days = 20) {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  const city = Object.values(realm.settlements).filter((s) => wantsGuild(s)).sort((a, b) => b.population - a.population)[0]!;
  const live = new Set([city.id, ...city.roads.filter((r) => !realm.settlements[r]!.way)]);
  advanceWorld(realm, store, days, { live });
  const ctx: LifeCtx = { realm, store };
  return { realm, store, ctx, city: city.id };
}

const player = (o: Partial<PlayerState> = {}): PlayerState =>
  ({ name: "Wren", money: 100, hp: 40, maxHp: 40, level: 5, attributes: { strength: 14 }, skills: {}, inventory: {}, equipment: {}, standing: {}, factions: [], ...o }) as unknown as PlayerState;

describe("N47: the player fights a thieves' guild", () => {
  it("won: the den is broken; each member is a tracked person who died, was taken or ran; the guild isn't refounded for a year", () => {
    const w = world(1, 20);
    const g = guildAt(w.realm, w.city)!;
    const fighters = denFighters(w.ctx, w.city);
    expect(fighters.length).toBeGreaterThan(0);
    for (const f of fighters) expect(w.store.people.get(f.row.id)?.faction).toBe(g.id);
    const p = player();
    const day = w.realm.day;
    const r = fightDen(w.ctx, p, w.city, day, { rng: () => 0.01 });
    expect(r.ok && r.won).toBe(true);
    expect(new Set([...r.dead, ...r.taken, ...r.scattered])).toEqual(new Set(r.members));
    for (const id of r.dead) expect(w.store.people.get(id)!.death).not.toBeNull();
    for (const id of [...r.taken, ...r.scattered]) {
      const row = w.store.people.get(id) as PersonRow;
      expect(row.faction).toBeNull();
      expect(w.store.social.openBetween(id, "player").length).toBeGreaterThan(0);
    }
    const den = denOf(w.store, w.city)!;
    expect(den.ended).toBe(day);
    expect(p.standing![g.id]).toBe(-100);
    expect(w.store.recentEvents({ limit: 500, minImportance: 6 }).some((e) => e.kind === "den-broken" && e.site === w.city)).toBe(true);
    expect(denBrokenRecently(w.realm, w.city, day + 30)).toBe(true);
    // Its seat broken with no branch left, the guild is finished; nobody founds another there this year.
    if (g.seat === w.city || g.dissolved !== undefined) {
      foundGuilds(w.realm, day + 1);
      expect(guildAt(w.realm, w.city)).toBeUndefined();
    }
    expect(fightDen(w.ctx, p, w.city, day, { rng: () => 0.01 }).ok).toBe(false);
  });

  it("lost: the player is beaten and robbed, nobody of the den dies, and the guild remembers", () => {
    const w = world(1, 20);
    const g = guildAt(w.realm, w.city)!;
    const p = player({ money: 100 });
    const r = fightDen(w.ctx, p, w.city, w.realm.day, { rng: () => 0.99 });
    expect(r.ok && r.won === false).toBe(true);
    expect(p.hp).toBeLessThan(40);
    expect(p.money).toBe(70);
    expect(r.dead).toEqual([]);
    expect(denOf(w.store, w.city)!.ended).toBeNull();
    expect(p.standing![g.id]).toBe(-100);
    for (const id of r.members) expect(w.store.people.get(id)!.death).toBeNull();
  });

  it("in a crackdown the place's own guards come with the player, named; the same seed fights the same fight", () => {
    const go = () => {
      const w = world(1, 20);
      setPolicy(w.realm, w.realm.settlements[w.city]!.kingdom!, "crackdown", "on", w.realm.day, "test");
      const r = fightDen(w.ctx, player(), w.city, w.realm.day);
      return { r, w };
    };
    const a = go();
    const b = go();
    expect(a.r).toEqual(b.r);
    for (const id of a.r.guards) expect(a.w.store.people.get(id)!.job).toBe("guard");
    if (a.r.won) expect(a.w.store.records.get<DenData>(`den:${a.w.city}`)!.status).toBe("broken");
  });
});
