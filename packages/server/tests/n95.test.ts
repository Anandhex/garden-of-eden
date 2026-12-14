import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { bindTuning, knobList, setTuning, tune } from "../src/catalog/tuning.js";
import { FIRE_YEARLY, FLOOD_DAYS } from "../src/game/disaster/day.js";
import { RAID_YEARLY } from "../src/game/realm/diplomacy.js";
import { canonical, worldHash } from "../src/game/hash.js";
import { emotionDef, emotionDefs, traitDefs } from "../src/catalog/kinds.js";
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
import { check, propose } from "../src/game/invent/gate.js";
import { adminDef } from "../src/game/invent/admin.js";
import { inventDay } from "../src/game/invent/day.js";
import { dueToday, livedIn } from "../src/game/liveness/common.js";
import { realmNews } from "../src/game/realm/log.js";
import { seasonDays } from "../src/game/weather.js";
import { TABLES } from "../src/store/schema.js";
import { config } from "../src/config.js";
import { loadWorld, newWorld, saveWorld } from "../src/game/save.js";
import { materialisePeople } from "../src/store/materialise.js";
import { always } from "./helpers.js";
import { addMadeCreatures, blight, checkCreature, deriveCreature, formOf, putCreature } from "../src/game/invent/creatures.js";
import { parseCreature, type CreatureTemplate } from "../src/game/creatures.js";
import { speciesOf } from "../src/world/species.js";
import { seedPack } from "../src/game/realm/beasts.js";
import { diffFrame, madeKinds, SentFrame } from "../src/view/frame.js";
import type { Frame } from "@garden-of-eden/shared/view";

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

describe("N95 step 4: the director invents", () => {
  const dread = (over: Record<string, unknown> = {}) => ({ id: "dread_of_howling", name: "dread of the howling", valence: -1, fade: { base: 0.05, forgiveness: 0.2 }, mood: "afraid", moodFrom: 0.4, how: "You dread the howling", colour: "#445566", parts: { travel: -0.2 }, ...over });
  const fresh = () => {
    const store = new WorldStore(":memory:");
    bindCatalog(store.defs);
    return store;
  };

  it("the gate wants a cause, a sound shape, effects the game knows, and no clones", () => {
    fresh();
    const p = (data: unknown, cause = "wolves in the night") => ({ kind: "emotion" as const, data, origin: "director" as const, cause });
    expect(check(p(dread(), ""), 10, { budget: true }).ok).toBe(false);
    expect(check(p(dread({ valence: 3 })), 10, { budget: true }).ok).toBe(false);
    expect(check(p(dread({ parts: { fly_away: 0.2 } })), 10, { budget: true }).ok).toBe(false);
    // A made kind moves a choice only so far; the admin's hand may go further.
    expect(check(p(dread({ parts: { travel: -0.9 } })), 10, { budget: true }).ok).toBe(false);
    expect(check({ ...p(dread({ parts: { travel: -0.9 } })), origin: "admin" }, 10, { budget: false }).ok).toBe(true);
    // A clone of grief under another id.
    expect(check(p(dread({ id: "sorrow_again", name: "Grief" })), 10, { budget: true }).ok).toBe(false);
    // A made trait is never a core one.
    expect(check({ kind: "trait", data: { id: "wolfish", name: "wolfish", core: true, low: "tame", high: "wolfish", about: "Like a wolf.", parts: {} }, origin: "director", cause: "wolves" }, 10, { budget: true }).ok).toBe(false);
    expect(check(p(dread()), 10, { budget: true }).ok).toBe(true);
  });

  it("budgets: so many new kinds a season, and a kingdom's share of them", () => {
    fresh();
    const words = ["ashen", "brittle", "copper", "dusky"];
    const make = (n: number, kingdom: string, day: number) =>
      propose({ kind: "emotion", data: dread({ id: `made_${n}`, name: `${words[n]} unease`, parts: { travel: -0.1 * (n + 1) }, from: { kingdom, place: null } }), origin: "director", cause: "a test" }, day, "director", "a test", { budget: true }).ok;
    expect(make(0, "k1", 10)).toBe(true);
    expect(make(1, "k1", 10)).toBe(false);
    expect(make(2, "k2", 10)).toBe(true);
    expect(make(3, "k3", 10)).toBe(false);
    expect(make(3, "k3", 10 + seasonDays())).toBe(true);
  });

  it("a made kind is the world's own: in the export and the hash, and back again", () => {
    const store = fresh();
    const all = store.defs.count();
    const before = worldHash({ a: 1 }, store);
    expect(store.dumpTable("defs")).toEqual([]);
    expect(propose({ kind: "emotion", data: dread(), origin: "director", cause: "wolves in the night" }, 5, "director", "a test", { budget: true }).ok).toBe(true);
    const rows = store.dumpTable("defs");
    expect(rows.map((r) => r.id)).toEqual(["dread_of_howling"]);
    expect(catalog.own().map((d) => d.id)).toEqual(["dread_of_howling"]);
    expect(worldHash({ a: 1 }, store)).not.toBe(before);
    const other = new WorldStore(":memory:");
    other.replaceTable("defs", TABLES.defs, rows);
    expect(other.defs.count()).toBe(all + 1);
    expect(worldHash({ a: 1 }, other)).toBe(worldHash({ a: 1 }, store));
  });

  it("retire and undo from /admin; the starting kinds stay", () => {
    fresh();
    expect(propose({ kind: "emotion", data: dread(), origin: "director", cause: "wolves in the night" }, 5, "director", "a test", { budget: true }).ok).toBe(true);
    expect(adminDef({ action: "retire", type: "emotions", id: "dread_of_howling", why: "too grim" }, 6).ok).toBe(true);
    expect(emotionDef("dread_of_howling")).toBeUndefined();
    expect(adminDef({ action: "undo", type: "emotions", id: "dread_of_howling" }, 7).ok).toBe(true);
    expect(emotionDef("dread_of_howling")?.name).toBe("dread of the howling");
    expect(adminDef({ action: "retire", type: "emotions", id: "grief" }, 7).ok).toBe(false);
    const grief = JSON.parse(catalogText("emotions", "grief")) as { colour: string };
    expect(adminDef({ action: "edit", kind: "emotion", data: { ...grief, colour: "#000000" }, why: "darker" }, 8).ok).toBe(true);
    expect(emotionDef("grief")?.colour).toBe("#000000");
    expect(adminDef({ action: "undo", type: "emotions", id: "grief" }, 9).ok).toBe(true);
    expect(emotionDef("grief")?.colour).toBe(grief.colour);
  });

  it("a raid's week makes a new dread, and the place's folk feel it", () => {
    const was = { realm: config.realm, seed: config.realmSeed };
    config.realm = true;
    config.realmSeed = undefined;
    try {
      const store = new WorldStore(":memory:");
      const world = newWorld({}, loadCreatureTemplates(), always(0.5), 1);
      const realm = world.realm!;
      materialisePeople(realm, store.people, world.day);
      const s = livedIn(realm).find((x) => store.people.count(x.id) >= 20)!;
      expect(s).toBeDefined();
      let day = world.day + 1;
      while (!dueToday(s.id, day)) day++;
      // The place has been worked out to yesterday (its days ran), so its folk are read.
      store.people.setSeq(s.id, { stepped: day - 1 });
      realmNews(realm, day, s.id, "raid", `Raiders hit ${s.name}.`, 5, [s.name]);
      inventDay(realm, day, { store });
      expect(catalog.any("emotions", "dread_of_raiders")?.origin).toBe("director");
      expect(emotionDef("dread_of_raiders")?.from?.place).toBe(s.id);
      const felt = (store.people.loadSite(s.id) as PersonRow[]).map((r) => store.people.get(r.id)!).filter((r) => feelingsOfRow(r, day).some((f) => f.k === "dread_of_raiders"));
      expect(felt.length).toBeGreaterThan(0);
      expect(realm.news.some((n) => n.kind === "new_kind" && n.at === s.id)).toBe(true);
      // Not again while the place still feels it.
      const n = realm.news.length;
      inventDay(realm, day, { store });
      expect(realm.news.length).toBe(n);
    } finally {
      config.realm = was.realm;
      config.realmSeed = was.seed;
    }
  });
});

describe("N95 step 5: new kinds of creature", () => {
  it("a thorn-wolf is derived from the wolf: a rank up, its own people and look, and it passes the gate once", () => {
    const store = new WorldStore(":memory:");
    bindCatalog(store.defs);
    const d = deriveCreature("wolf", "forest")!;
    expect(d.id).toBe("thorn_wolf");
    expect(d.name).toBe("thorn-wolf");
    expect((d.creature as { tier: string }).tier).toBe("E");
    expect(checkCreature(d, "wolf", "", 10, null, { budget: true }).ok).toBe(false);
    expect(checkCreature(d, "wolf", "a deep barrow by the woods", 10, null, { budget: true }).ok).toBe(true);
    putCreature(d, "wolf", "a deep barrow by the woods", 10, { kingdom: null, place: null });
    expect(catalog.any("creatures", "thorn_wolf")?.origin).toBe("derived");
    expect(catalog.any("creatures", "thorn_wolf")?.parent).toBe("creature:wolf");
    expect(speciesOf("thorn_wolf").adultAge).toBe(speciesOf("wolf").adultAge);
    const t = parseCreature(JSON.parse(catalogText("creatures", "thorn_wolf")));
    expect(t.stats.maxHp).toBeGreaterThan(parseCreature(JSON.parse(catalogText("creatures", "wolf"))).stats.maxHp);
    expect(formOf("thorn_wolf")?.base).toBe("wolf");
    expect(formOf("thorn_wolf")?.features).toContain("thorns");
    const templates: Record<string, CreatureTemplate> = {};
    addMadeCreatures(templates);
    expect(templates.thorn_wolf?.species).toBe("thorn_wolf");
    // Made once: the same kind again is refused.
    expect(checkCreature(d, "wolf", "a deep barrow by the woods", 11, null, { budget: true }).ok).toBe(false);
  });

  it("by a deep, evil dungeon part of a pack changes: the same tracked beasts, in a new pack of the new kind", () => {
    const was = { realm: config.realm, seed: config.realmSeed };
    config.realm = true;
    config.realmSeed = undefined;
    try {
      const store = new WorldStore(":memory:");
      bindCatalog(store.defs);
      const world = newWorld({}, loadCreatureTemplates(), always(0.5), 1);
      const realm = world.realm!;
      const pack = Object.values(realm.packs).find((p) => p.count >= 3 && realm.settlements[p.near] && ["wolf", "bear", "boar", "spider"].includes(p.species))!;
      expect(pack).toBeDefined();
      const s = realm.settlements[pack.near]!;
      realm.dungeons.test_pit = { id: "test_pit", name: "the Black Barrow", near: s.id, pos: { x: s.pos.x, y: s.pos.y - 30 }, tier: "D", depth: 3, danger: 95, treasure: 0, bounty: 0, delves: 0 } as never;
      seedPack(store.beasts, realm, pack, world.day);
      const before = pack.count;
      let day = world.day + 1;
      while (!blight(realm, store, s, day) && day < world.day + 200) day++;
      const made = Object.values(realm.packs).find((p) => p.near === s.id && p.species !== pack.species && p.made === day)!;
      expect(made).toBeDefined();
      expect(catalog.any("creatures", made.species)?.parent).toBe(`creature:${pack.species}`);
      expect(pack.count + made.count).toBe(before);
      const rows = store.beasts.living(made.id);
      expect(rows.length).toBe(made.count);
      expect(rows.every((b) => b.species === made.species && b.id.startsWith(`b-${pack.id}-`))).toBe(true);
      expect(realm.news.some((n) => n.kind === "new_kind" && n.at === s.id)).toBe(true);
    } finally {
      config.realm = was.realm;
      config.realmSeed = was.seed;
    }
  });
});

describe("N95 step 6: the realm lives in the database", () => {
  it("saved with a database, the file keeps no realm; it loads back the same, and the next save writes only what changed", () => {
    const was = { realm: config.realm, seed: config.realmSeed };
    config.realm = true;
    config.realmSeed = undefined;
    try {
      const dir = mkdtempSync(join(tmpdir(), "n95-realm-"));
      const file = join(dir, "world.json");
      const store = new WorldStore(join(dir, "world.db"));
      const world = newWorld({}, loadCreatureTemplates(), always(0.5), 2);
      saveWorld(file, world, store);
      const text = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
      expect(text.realm).toBeUndefined();
      expect(text.realmIn).toBe("db");
      expect(Object.keys(store.readRealm()!.settlements as object).length).toBe(Object.keys(world.realm!.settlements).length);
      // Without a database the realm stays in the file, as before; both load the same realm.
      const plain = join(dir, "plain.json");
      saveWorld(plain, { ...world, saveTick: undefined });
      expect((JSON.parse(readFileSync(plain, "utf8")) as { realm?: unknown }).realm).toBeDefined();
      const fromFile = loadWorld(plain, {}, loadCreatureTemplates());
      const back = loadWorld(file, {}, loadCreatureTemplates(), store);
      expect(canonical(back.realm)).toBe(canonical(fromFile.realm));
      // The maps come back in the order the game made them (the simulation walks them in it, so a replay must too).
      for (const k of ["settlements", "figures", "kingdoms", "dungeons", "packs"] as const) expect(Object.keys(back.realm![k]), k).toEqual(Object.keys(fromFile.realm![k]));
      // One place changes: one row, not the realm.
      const s = Object.values(world.realm!.settlements)[0]!;
      s.treasury += 7;
      expect(store.realmRows.write(world.realm!)).toBe(1);
      store.close();
    } finally {
      config.realm = was.realm;
      config.realmSeed = was.seed;
    }
  });
});

describe("N95 step 7: what the world makes shows in the view", () => {
  const frameWith = (made: ReturnType<typeof madeKinds>): Frame => ({
    map: { id: "m", name: "M", kind: "place", w: 10, h: 10 },
    box: { x0: 0, y0: 0, x1: 9, y1: 9 },
    made,
    actors: { upsert: [], remove: [] },
    player: { id: "player", x: 1, y: 1 },
    ambience: { light: 1, timeOfDay: "day", weather: "clear", season: "spring" },
    prompt: null,
    fight: null,
    stepMs: 200,
  });

  it("the frame carries the newest made kinds, not the pack or the admin's edits, and sends them only when they change", () => {
    const store = new WorldStore(":memory:");
    bindCatalog(store.defs);
    expect(madeKinds()).toEqual([]);
    const wolf = JSON.parse(catalogText("creatures", "wolf")) as Record<string, unknown>;
    catalog.put({ type: "creatures", id: "wolf", data: { ...wolf, name: "grey wolf" }, origin: "admin" }, 3, "test", "renamed");
    catalog.put({ type: "creatures", id: "ash_wolf", data: { ...wolf, id: "ash_wolf", name: "ash-wolf" }, origin: "derived", parent: "creature:wolf", cause: "the burned wood" }, 9, "test", "born of fire");
    const made = madeKinds();
    expect(made).toEqual([{ type: "creatures", id: "ash_wolf", name: "ash-wolf", born: 9, cause: "the burned wood" }]);

    const sent = new SentFrame();
    const solid = () => false;
    expect(diffFrame(sent, frameWith(made), solid).frame.made).toEqual(made);
    const again = diffFrame(sent, frameWith(madeKinds()), solid);
    expect(again.frame.made).toBeUndefined();
    expect(again.empty).toBe(true);
    catalog.retire("creatures", "ash_wolf", 10, "test", "gone");
    const after = diffFrame(sent, frameWith(madeKinds()), solid);
    expect(after.frame.made).toEqual([]);
    expect(after.empty).toBe(false);
    store.close();
  });
});

describe("N95 step 8: the simulation's numbers are knobs", () => {
  it("the swept constants are knobs with their old values, in range, and change live", () => {
    expect(FLOOD_DAYS()).toBe(3);
    expect(RAID_YEARLY()).toBe(0.39);
    const all = knobList();
    expect(all.length).toBeGreaterThan(300);
    expect(new Set(all.map((k) => k.key)).size).toBe(all.length);
    for (const k of all) {
      expect(k.min <= k.def && k.def <= k.max, k.key).toBe(true);
      if (k.int) expect(Number.isInteger(k.def), k.key).toBe(true);
    }
    const store = new WorldStore(":memory:");
    bindTuning(store.tuning);
    expect(setTuning({ key: "disaster.flood_days", value: 5, why: "wetter years" }, 4, "test").ok).toBe(true);
    expect(FLOOD_DAYS()).toBe(5);
    expect(tune("disaster.flood_days")).toBe(5);
    bindTuning(null);
    expect(FLOOD_DAYS()).toBe(3);
    store.close();
  });
});
