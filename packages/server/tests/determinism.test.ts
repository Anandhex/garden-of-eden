/**
 * The world is the same twice (N18), checked on every push from a fixed world (tests/worlds.ts): two copies of seed 1 at day 10, lived
 * three days more, hash the same, down to every table. One whole-world hash covers every system's dice at once, so the per-system "the
 * same seed gives the same ..." runs (gossip, chatter, careers, families, risings) are nightly only (LONG=1).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { advanceWorld } from "../src/game/people/world.js";
import { hashOf } from "../src/game/share/snapshots.js";
import { TABLES, type TableName } from "../src/store/schema.js";
import { longOnly } from "./long.js";
import { worldAt } from "./worlds.js";

vi.setConfig({ testTimeout: 600_000 });
beforeEach(() => {
  config.peopleLazy = "";
});

describe("the same world twice", () => {
  it("two copies of a fixed world are the same, and stay the same over three more days", () => {
    const a = worldAt(1, 10);
    const b = worldAt(1, 10);
    expect(a.realm.day).toBe(10);
    expect(hashOf(b.realm, b.store)).toBe(hashOf(a.realm, a.store));
    advanceWorld(a.realm, a.store, 13);
    advanceWorld(b.realm, b.store, 13);
    expect(b.realm.day).toBe(13);
    expect(hashOf(b.realm, b.store)).toBe(hashOf(a.realm, a.store));
    // And another seed is another world.
    const c = worldAt(2, 10);
    expect(hashOf(c.realm, c.store)).not.toBe(hashOf(a.realm, a.store));
  });

  // Nightly: a month of the whole realm, everyone living, twice. Any system whose dice slip shows here, so the per-system "same seed
  // twice" runs only remain where they plant a situation that makes their system busy (feuds, risings, gossip after a death).
  longOnly(it)("two copies of a fixed world lived a month, everyone living, are the same down to every table", () => {
    const a = worldAt(2, 10);
    const b = worldAt(2, 10);
    advanceWorld(a.realm, a.store, 40);
    advanceWorld(b.realm, b.store, 40);
    for (const t of Object.keys(TABLES) as TableName[]) expect(JSON.stringify(b.store.dumpTable(t)), t).toBe(JSON.stringify(a.store.dumpTable(t)));
    expect(hashOf(b.realm, b.store)).toBe(hashOf(a.realm, a.store));
  });

  it("a copy is a world of its own: changing one leaves the next copy as it was", () => {
    const a = worldAt(1, 1);
    const before = hashOf(a.realm, a.store);
    const site = Object.keys(a.realm.settlements).sort()[0]!;
    a.realm.settlements[site]!.treasury += 1000;
    const id = a.store.people.loadSite(site, "full")[0]!.id;
    a.store.people.update(id, { job: "beggar" });
    const b = worldAt(1, 1);
    expect(hashOf(b.realm, b.store)).toBe(before);
    expect(hashOf(a.realm, a.store)).not.toBe(before);
  });
});
