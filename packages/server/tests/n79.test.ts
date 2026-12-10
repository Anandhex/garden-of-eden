import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { regionIdAt } from "../src/game/ecology/model.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { CELL_TILES, gridSize, homeCell } from "../src/game/wild/cells.js";
import { wildOf } from "../src/game/wild/day.js";
import { checkRoster, kindsList, roster } from "../src/game/wild/roster.js";
import { canLive, landOf } from "../src/game/wild/fit.js";

/**
 * N79: a full and tracked wild. Range tests across seeds: the land is cut into cells over the whole map, every kind on the roster
 * can live somewhere, and (later steps) everything that lives, grows or lies in the land is a named record.
 */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

beforeEach(() => {
  config.realm = true;
  config.society.ecology = true;
  config.society.wild = true;
});

const SEEDS = [1, 2, 3, 4, 5];

describe("N79 step 1: land cells and the roster", () => {
  it("the roster's files all load and point at real peoples, fight templates and items", () => {
    expect(checkRoster(roster(), Object.keys(loadCreatureTemplates()))).toEqual([]);
    const groups = new Set(kindsList().map((k) => k.group));
    for (const g of ["game", "predator", "fish", "serpent", "monster", "undead", "mystical"]) expect(groups.has(g as never), g).toBe(true);
    // The kinds the user named are all there.
    for (const id of ["goblin_band", "kobold_clutch", "orc_band", "hobgoblin_band", "skeleton_host", "wild_boar", "bear", "red_deer", "trout", "sea_serpent", "unicorn"]) expect(roster()[id], id).toBeTruthy();
    // Goblin and orc bands can carry a shaman; goblins are led by a hobgoblin.
    expect(roster().goblin_band!.roles?.shaman).toBeGreaterThan(0);
    expect(roster().orc_band!.roles?.shaman).toBeGreaterThan(0);
    expect(roster().goblin_band!.roles?.chief).toBe("hobgoblin");
  });

  it("cuts the whole map into cells once, each standing place has land, and every kind has somewhere it can live, on every seed", () => {
    const { cols, rows } = gridSize();
    for (const seed of SEEDS) {
      const realm = generateRealm(seed, 1);
      const st = wildOf(realm, 1);
      const cells = Object.values(st.cells);
      expect(cells.length, `seed ${seed}`).toBe(cols * rows);
      expect(new Set(cells.map((c) => c.id)).size).toBe(cells.length);
      // Most of the map is wild; the places' land is a fair part of it.
      const owned = cells.filter((c) => c.owner).length;
      expect(owned / cells.length, `seed ${seed} owned share`).toBeGreaterThan(0.05);
      expect(owned / cells.length, `seed ${seed} owned share`).toBeLessThan(0.4);
      // A cell's owner is the place N60 counts its middle in, or a place standing in it.
      for (const c of cells) {
        const mid = regionIdAt(realm, c.cx * CELL_TILES + CELL_TILES / 2, c.cy * CELL_TILES + CELL_TILES / 2);
        if (c.owner) expect(mid === c.owner || c.places.includes(c.owner), `${c.id}`).toBe(true);
        else expect(mid.startsWith("wild:")).toBe(true);
      }
      for (const s of Object.values(realm.settlements)) {
        if (s.abandoned || s.nomadic) continue;
        expect(landOf(st, s.id).length, `${s.id} has land`).toBeGreaterThan(0);
        expect(homeCell(st.cells, s.pos)!.places).toContain(s.id);
      }
      // Water, peaks, caves, barrows and old woods all appear somewhere.
      for (const f of ["water", "caves", "barrow", "deep"]) expect(cells.some((c) => c.features.includes(f as never)), `seed ${seed} ${f}`).toBe(true);
      for (const k of kindsList()) expect(cells.some((c) => canLive(k, c)), `seed ${seed}: ${k.id} has nowhere to live`).toBe(true);
    }
  });

  it("makes the same cells from the same seed", () => {
    const a = wildOf(generateRealm(3, 1), 1);
    const b = wildOf(generateRealm(3, 1), 1);
    expect(JSON.stringify(a.cells)).toBe(JSON.stringify(b.cells));
  });
});
