import { readdirSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { bindTuning, knobList, setTuning, tune } from "../src/catalog/tuning.js";
import { FIRE_YEARLY } from "../src/game/disaster/day.js";
import { worldHash } from "../src/game/hash.js";
import { emotionDefs, traitDefs } from "../src/catalog/kinds.js";
import { withPulls } from "../src/game/choice/registry.js";
import { feel, feelingsOfRow, giveTrait, rowPulls } from "../src/game/people/kinds.js";
import { addEmotion, dailyFade, describeEmotion, emotionMood, isNegative } from "../src/npc/emotions.js";
import type { NpcState } from "../src/npc/types.js";
import type { PeopleStore, PersonRow } from "../src/store/peopleStore.js";
import { bindCatalog, catalog, catalogEntries, catalogText } from "../src/catalog/catalog.js";
import { starterPack } from "../src/catalog/pack.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { WorldStore } from "../src/game/db.js";
import { loadCrops } from "../src/game/farm/crops.js";
import { roster } from "../src/game/wild/roster.js";

/** Every JSON file under src/data, as "type/id" → text. */
function filesOnDisk(): Map<string, string> {
  const root = new URL("../src/data/", import.meta.url);
  const out = new Map<string, string>();
  const walk = (rel: string) => {
    for (const d of readdirSync(new URL(rel, root), { withFileTypes: true })) {
      if (d.isDirectory()) walk(`${rel}${d.name}/`);
      else if (d.name.endsWith(".json")) out.set(`${rel}${d.name.slice(0, -5)}`, readFileSync(new URL(`${rel}${d.name}`, root), "utf8"));
    }
  };
  walk("");
  return out;
}

afterEach(() => {
  bindCatalog(null);
  bindTuning(null);
});

describe("N95 step 1: the catalog lives in the database", () => {
  it("the starting pack is every data file, exactly", () => {
    const disk = filesOnDisk();
    const pack = new Map(starterPack().map((e) => [`${e.type}/${e.id}`, e.text]));
    expect(pack.size).toBe(disk.size);
    for (const [k, text] of disk) expect(pack.get(k), k).toBe(text);
  });

  it("a new world's database holds the whole pack as its catalog, and keeps it through a reset", () => {
    const store = new WorldStore(":memory:");
    const rows = store.defs.all();
    expect(rows.length).toBe(starterPack().length);
    expect(rows.every((r) => r.origin === "base" && r.rev === 0 && r.status === "active")).toBe(true);
    store.reset();
    expect(store.defs.count()).toBe(starterPack().length);
    store.close();
  });

  it("the game reads the catalog, not the files: what the world's catalog gains, the game sees", () => {
    const store = new WorldStore(":memory:");
    bindCatalog(store.defs);
    expect(Object.keys(loadCreatureTemplates()).sort()).toEqual(catalogEntries("creatures").map((e) => e.id));

    const wolf = JSON.parse(catalogText("creatures", "wolf")) as Record<string, unknown>;
    catalog.put({ type: "creatures", id: "thorn_hound", data: { ...wolf, id: "thorn_hound", name: "thorn-hound" }, origin: "director", parent: "creature:wolf", cause: "ev_test" }, 12, "test", "wolves of the thorn wood");
    expect(loadCreatureTemplates().thorn_hound?.name).toBe("thorn-hound");

    // A system that keeps what it parsed parses again when the catalog moves.
    const firstCrop = catalogEntries("crops")[0]!;
    const crop = JSON.parse(firstCrop.text) as Record<string, unknown>;
    const before = loadCrops();
    catalog.put({ type: "crops", id: "moonbarley", data: { ...crop, id: "moonbarley" }, origin: "director" }, 13, "test", "a new grain");
    expect(loadCrops()).not.toBe(before);
    expect(loadCrops().moonbarley).toBeDefined();
    const kinds = roster();
    expect(roster()).toBe(kinds);

    // Stored, with its history; retired, it is gone from the game but not from the table.
    const row = store.defs.all().find((r) => r.type === "creatures" && r.id === "thorn_hound")!;
    expect(row).toMatchObject({ origin: "director", parent: "creature:wolf", cause: "ev_test", born_day: 12, rev: 0 });
    expect(catalog.retire("creatures", "thorn_hound", 20, "test", "hunted out")).toBe(true);
    expect(loadCreatureTemplates().thorn_hound).toBeUndefined();
    expect(store.defs.all().find((r) => r.id === "thorn_hound")?.status).toBe("retired");
    expect(store.defs.history("creatures", "thorn_hound").map((h) => h.status)).toEqual(["active", "retired"]);

    // Another world's catalog is its own.
    const other = new WorldStore(":memory:");
    bindCatalog(other.defs);
    expect(loadCreatureTemplates().thorn_hound).toBeUndefined();
    expect(loadCrops().moonbarley).toBeUndefined();
    store.close();
    other.close();
  });

  it("the pack's own changes reach a world's untouched kinds; the world's own changes are kept", () => {
    const store = new WorldStore(":memory:");
    bindCatalog(store.defs);
    const wolf = JSON.parse(catalogText("creatures", "wolf")) as Record<string, unknown>;
    catalog.put({ type: "creatures", id: "wolf", data: { ...wolf, name: "grey wolf" }, origin: "admin" }, 5, "test", "renamed");
    store.sql("UPDATE defs SET data = '{\"stale\":true}' WHERE type = 'creatures' AND id = 'bear'").run();
    store.defs.seed();
    bindCatalog(store.defs);
    expect(JSON.parse(catalogText("creatures", "wolf")).name).toBe("grey wolf");
    expect(catalogText("creatures", "bear")).toBe(starterPack().find((e) => e.type === "creatures" && e.id === "bear")!.text);
    store.close();
  });
});

describe("N95 step 2: tuning lives in the database", () => {
  it("a knob reads its default until the world sets it, within its range, and the world keeps it", () => {
    const store = new WorldStore(":memory:");
    bindTuning(store.tuning);
    expect(FIRE_YEARLY()).toBe(0.05);
    expect(knobList().find((k) => k.key === "disaster.fire_yearly")).toMatchObject({ def: 0.05, value: 0.05, changed: false });
    const plain = worldHash({ a: 1 }, store);

    expect(setTuning({ key: "disaster.fire_yearly", value: 2 }, 3, "test").ok).toBe(false);
    expect(setTuning({ key: "disaster.no_such", value: 0.1 }, 3, "test").ok).toBe(false);
    expect(setTuning({ key: "disaster.fire_yearly", value: 0.2, why: "a dry age" }, 3, "test").ok).toBe(true);
    expect(FIRE_YEARLY()).toBe(0.2);
    expect(tune("disaster.fire_yearly")).toBe(0.2);
    expect(store.tuning.all()).toEqual([{ key: "disaster.fire_yearly", value: 0.2, day: 3, by: "test", why: "a dry age" }]);
    expect(worldHash({ a: 1 }, store)).not.toBe(plain);

    // Another world (or none) plays by the defaults; binding this one again brings its knob back.
    bindTuning(new WorldStore(":memory:").tuning);
    expect(FIRE_YEARLY()).toBe(0.05);
    bindTuning(store.tuning);
    expect(FIRE_YEARLY()).toBe(0.2);

    // Back to the default: the row goes, the history stays, and the hash is as it was.
    expect(setTuning({ key: "disaster.fire_yearly", value: null }, 4, "test").ok).toBe(true);
    expect(FIRE_YEARLY()).toBe(0.05);
    expect(store.tuning.all()).toEqual([]);
    expect(store.tuning.history("disaster.fire_yearly").map((h) => h.after)).toEqual([null, 0.2]);
    expect(worldHash({ a: 1 }, store)).toBe(plain);

    setTuning({ key: "disaster.fire_yearly", value: 0.3 }, 5, "test");
    store.reset();
    expect(FIRE_YEARLY()).toBe(0.05);
    store.close();
  });
});

/** A people store of one row, enough for the open kinds' functions. */
function oneRow(id: string): Pick<PeopleStore, "get" | "update"> & { row: PersonRow } {
  const row = { id, cls: "commoner", traits: null, death: null } as unknown as PersonRow;
  const get = ((x: string) => (x === id ? row : undefined)) as PeopleStore["get"];
  const update = ((x: string, p: Partial<PersonRow>) => (x === id ? Object.assign(row, p) : null)) as PeopleStore["update"];
  return { row, get, update };
}

describe("N95 step 3: emotions and traits are kinds of the catalog", () => {
  it("the starting emotions behave exactly as the code's old list did", () => {
    expect(emotionDefs().map((d) => d.id).sort()).toEqual(["embarrassment", "gratitude", "grief", "joy", "pride", "resentment", "worry"]);
    expect(traitDefs().filter((d) => d.core).length).toBe(10);
    expect(dailyFade("grief", { forgiveness: 0.5 })).toBeCloseTo(0.3);
    expect(dailyFade("resentment", { forgiveness: 0 })).toBeCloseTo(0.1);
    expect(dailyFade("joy", { forgiveness: 1 })).toBeCloseTo(0.3);
    const st = (kind: string, strength: number) => ({ emotions: [{ kind, strength, about: "x", since: 1 }] }) as unknown as Pick<NpcState, "emotions">;
    expect(emotionMood(st("grief", 0.4))).toBe("sad");
    expect(emotionMood(st("worry", 0.4))).toBe("afraid");
    expect(emotionMood(st("resentment", 0.4))).toBe("annoyed");
    expect(emotionMood(st("joy", 0.4))).toBeNull();
    expect(emotionMood(st("joy", 0.6))).toBe("happy");
    expect(describeEmotion(st("resentment", 0.4))).toBe("You still resent x.");
  });

  it("an emotion the world makes is felt, fades, colours the mood and pulls on choices", () => {
    const store = new WorldStore(":memory:");
    bindCatalog(store.defs);
    catalog.put(
      { type: "emotions", id: "dread", data: { id: "dread", name: "dread", valence: -1, fade: { base: 0.05, forgiveness: 0.1 }, mood: "afraid", moodFrom: 0, how: "You dread", colour: "#402050", parts: { travel: 0.5, gossip: -0.2 } }, origin: "director", cause: "ev_plague" },
      30, "test", "the plague year",
    );
    expect(isNegative("dread")).toBe(true);
    const state = { emotions: [] } as unknown as NpcState;
    addEmotion(state, "dread", 0.8, "the sickness in the market", 30);
    expect(describeEmotion(state)).toBe("You dread the sickness in the market. It weighs on you.");
    expect(emotionMood(state)).toBe("afraid");

    // A townsperson carries it on their row, faded on read; it pulls from the next day on, not the day it was felt.
    const people = oneRow("p_1");
    expect(feel(people, "p_1", "no_such_kind", 0.5, "x", 30)).toBe(false);
    expect(feel(people, "p_1", "dread", 0.8, "the sickness", 30)).toBe(true);
    expect(feelingsOfRow(people.row, 30)[0]).toMatchObject({ k: "dread", now: 0.8 });
    expect(feelingsOfRow(people.row, 40)[0]!.now).toBeLessThan(0.8);
    expect(rowPulls(people.row, 30)).toEqual([]);
    const pulls = rowPulls(people.row, 31);
    expect(pulls.map((p) => p.label)).toEqual(["feeling: dread"]);
    const s = withPulls({ pulls } as never, "travel", { score: 1, parts: [["base", 1]] });
    expect(s.score).toBeGreaterThan(1);
    expect(withPulls({ pulls } as never, "work", { score: 1, parts: [["base", 1]] }).score).toBe(1);

    // A made trait, given to the same person.
    catalog.put({ type: "traits", id: "wolf_hatred", data: { id: "wolf_hatred", name: "wolf-hatred", low: "indifferent to wolves", high: "hates wolves", about: "Hunters of a village the wolves kept bleeding.", parts: { attack: 0.4 } }, origin: "director" }, 31, "test", "the wolf winters");
    expect(giveTrait(people, "p_1", "temper", 0.9)).toBe(false);
    expect(giveTrait(people, "p_1", "wolf_hatred", 0.7)).toBe(true);
    expect(rowPulls(people.row, 32).map((p) => p.label)).toEqual(["trait: wolf-hatred", "feeling: dread"]);
    store.close();
  });

  it("a row with no open kinds keeps its traits exactly", () => {
    const people = oneRow("p_2");
    expect(rowPulls(people.row, 5)).toEqual([]);
    expect(people.row.traits).toBeNull();
  });
});
