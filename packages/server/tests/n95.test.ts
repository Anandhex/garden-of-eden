import { readdirSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { bindTuning, knobList, setTuning, tune } from "../src/catalog/tuning.js";
import { FIRE_YEARLY } from "../src/game/disaster/day.js";
import { worldHash } from "../src/game/hash.js";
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
