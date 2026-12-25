import { OLD_LANDS } from "@garden-of-eden/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { regionIdAt } from "../src/game/ecology/model.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { CELL_TILES, gridSize, homeCell } from "../src/game/wild/cells.js";
import { wildOf } from "../src/game/wild/day.js";
import { checkRoster, kindsList, roster } from "../src/game/wild/roster.js";
import { canLive, landOf } from "../src/game/wild/fit.js";
import { advanceRealm } from "../src/game/realm/day.js";
import { ecologyOf } from "../src/game/ecology/model.js";
import { playerTake } from "../src/game/ecology/step.js";
import { cellsOfRegion, dueToday, fishIn, HERD_GROUPS, herdsIn, wildCounts, watersIn } from "../src/game/wild/herds.js";
import { peekWild, type WildState } from "../src/game/wild/state.js";
import { bandCounts, bandsList, bandsOf } from "../src/game/wild/bands.js";
import type { Track } from "../src/game/wild/raids.js";
import { depositCounts, landStateOf } from "../src/game/wild/deposits.js";
import { patchesIn, plantCounts, plantsOf, standsIn } from "../src/game/wild/plants.js";
import { closedSeason, renewalCandidates } from "../src/game/wild/renew.js";
import type { Realm } from "../src/game/realm/types.js";
import { longOnly, LONG } from "./long.js";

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

// Three seeds on every push, five nightly.
const SEEDS = LONG ? [1, 2, 3, 4, 5] : [1, 2, 3];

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
      // A kind of the later lands (N131) lives where a world has that land: not every world has a jungle.
      const lands = new Set<string>(cells.map((c) => c.terrain));
      for (const k of kindsList()) if (Object.keys(k.terrains).some((t) => lands.has(t) || (OLD_LANDS as readonly string[]).includes(t))) expect(cells.some((c) => canLive(k, c)), `seed ${seed}: ${k.id} has nowhere to live`).toBe(true);
    }
  });

  it("makes the same cells from the same seed", () => {
    const a = wildOf(generateRealm(3, 1), 1);
    const b = wildOf(generateRealm(3, 1), 1);
    expect(JSON.stringify(a.cells)).toBe(JSON.stringify(b.cells));
  });
});

/** Each region's herds and waters add up to its N60 stocks. */
function countsMatch(realm: Realm, st: WildState): string[] {
  const eco = ecologyOf(realm);
  const bad: string[] = [];
  for (const region of new Set(Object.values(st.cells).map((c) => c.region))) {
    const r = region.startsWith("wild:") ? eco.wild?.[region] : eco.regions[region];
    // The far wild is counted on its day of the week: only regions counted today are checked.
    if (!r || !dueToday(region, realm.day, false)) continue;
    for (const g of HERD_GROUPS) {
      const have = herdsIn(st, region, g).reduce((a, h) => a + h.n, 0);
      if (have !== Math.round(r.stock[g])) bad.push(`${region} ${g}: herds ${have}, stock ${r.stock[g]}`);
    }
    const ws = watersIn(st, region);
    if (ws.length > 0) {
      const fish = ws.reduce((a, w) => a + fishIn(w), 0);
      if (fish !== Math.round(r.stock.fish)) bad.push(`${region} fish: waters ${fish}, stock ${r.stock.fish}`);
    }
  }
  return bad;
}

describe("N79 step 2: herds and waters", () => {
  longOnly(it)("counts every region's game into named herds and its fish into waters, which follow the stocks for a year, on every seed", () => {
    const herdKinds = kindsList().filter((k) => k.tracked !== "band").map((k) => k.id);
    for (const seed of SEEDS) {
      const realm = generateRealm(seed, 1);
      advanceRealm(realm, 2);
      const st = peekWild(realm)!;
      expect(st.herdsMade, `seed ${seed}`).toBe(2);
      // Thousands of herds and every water, across the wild as well as the places' land.
      expect(Object.keys(st.herds).length, `seed ${seed} herds`).toBeGreaterThan(4000);
      expect(Object.values(st.herds).filter((h) => st.cells[h.cell]!.owner === null).length).toBeGreaterThan(2000);
      expect(Object.keys(st.waters).length).toBeGreaterThan(500);
      expect(countsMatch(realm, st)).toEqual([]);
      const start = wildCounts(st);
      // Every herd and fish kind lives somewhere on every seed that has its country (sea fish need a coast).
      for (const k of herdKinds) if (Object.values(st.cells).some((c) => canLive(roster()[k]!, c))) expect(start[k] ?? 0, `seed ${seed} ${k}`).toBeGreaterThan(0);
      advanceRealm(realm, 2 + 48);
      expect(countsMatch(realm, st), `seed ${seed} after a year`).toEqual([]);
      const end = wildCounts(st);
      // Nothing that lived at the start is wiped out in a year, and nothing runs away (the N60 cycles stay in their range).
      for (const [k, n] of Object.entries(start)) {
        if (n < 50) continue;
        expect(end[k] ?? 0, `seed ${seed} ${k} kept`).toBeGreaterThan(n * 0.15);
        expect(end[k] ?? 0, `seed ${seed} ${k} bounded`).toBeLessThan(n * 3);
      }
      // Every happening with a taker names a real one: a place (its people), a pack, a fox herd, a person (a lord who planted), a crown, or the player.
      for (const e of st.events) if (e.by) {
        const known = e.by === "player" || realm.settlements[e.by] || realm.packs[e.by] || realm.figures[e.by] || realm.kingdoms[e.by] || e.by.startsWith("h") || e.by.startsWith("s:");
        expect(known, `${JSON.stringify(e)}`).toBeTruthy();
      }
    }
  });

  it("a kill by the player comes off a named herd of the land where it was made, and says so", () => {
    const realm = generateRealm(2, 1);
    advanceRealm(realm, 3);
    const st = peekWild(realm)!;
    // A wild cell with deer in it.
    const h = Object.values(st.herds).find((x) => x.kind === "red_deer" && st.cells[x.cell]!.owner === null && x.n >= 3)!;
    const c = st.cells[h.cell]!;
    const region = c.region;
    const before = herdsIn(st, region, "deer").reduce((a, x) => a + x.n, 0);
    const x = c.cx * 2048 + 1024;
    const y = c.cy * 2048 + 1024;
    playerTake(realm, x, y, "deer", 2, c.terrain);
    advanceRealm(realm, 4);
    const after = herdsIn(st, region, "deer").reduce((a, x) => a + x.n, 0);
    expect(after).toBeLessThan(before + 1);
    const mine = st.events.filter((e) => e.by === "player" && e.day === 4);
    expect(mine.length).toBeGreaterThanOrEqual(1);
    expect(cellsOfRegion(st, region).some((cc) => st.herds[mine[0]!.ref] ? st.herds[mine[0]!.ref]!.cell === cc.id : true)).toBe(true);
  });

  it("a village's hunters take from named herds of its own land", () => {
    const realm = generateRealm(1, 1);
    advanceRealm(realm, 2 + 24);
    const st = peekWild(realm)!;
    const hunted = st.events.filter((e) => e.how === "hunted" && e.by && realm.settlements[e.by]);
    expect(hunted.length).toBeGreaterThan(0);
    for (const e of hunted) {
      const h = st.herds[e.ref];
      if (h) expect(st.cells[h.cell]!.region).toBe(e.by);
    }
  });
});

describe("N79 step 3: bands", () => {
  it("places named bands of every kind that can live on the map, with chiefs for led kinds, on every seed", () => {
    const bandKinds = kindsList().filter((k) => k.tracked === "band");
    for (const seed of SEEDS) {
      const realm = generateRealm(seed, 1);
      advanceRealm(realm, 3);
      const st = peekWild(realm)!;
      const counts = bandCounts(realm);
      expect(counts.wolf?.bands ?? 0, `seed ${seed} wolves`).toBeGreaterThan(50);
      expect(counts.bear?.bands ?? 0, `seed ${seed} bears`).toBeGreaterThan(50);
      for (const k of bandKinds) {
        if (!Object.values(st.cells).some((c) => canLive(k, c))) continue;
        if (k.needs?.includes("barrow")) continue;
        expect(counts[k.id]?.bands ?? 0, `seed ${seed} ${k.id}`).toBeGreaterThan(0);
      }
      const led = new Set<string>();
      for (const p of bandsList(realm)) {
        expect(st.cells[p.cell!], `${p.id} cell`).toBeTruthy();
        expect(roster()[p.kind!], `${p.id} kind`).toBeTruthy();
        if (p.chief) led.add(p.kind!);
      }
      // Kinds with a chief have some bands big enough to be led by one.
      for (const k of bandKinds) if (k.roles?.chief && (counts[k.id]?.members ?? 0) >= 10) expect(led.has(k.id), `seed ${seed} ${k.id} led`).toBe(true);
    }
  });

  it("bands live, breed and die over a year without running away", () => {
    const realm = generateRealm(1, 1);
    advanceRealm(realm, 3);
    const start = bandCounts(realm);
    advanceRealm(realm, 3 + 48);
    const end = bandCounts(realm);
    for (const [k, v] of Object.entries(start)) {
      if (v.members < 30) continue;
      expect(end[k]?.members ?? 0, `${k} kept`).toBeGreaterThan(v.members * 0.2);
      expect(end[k]?.members ?? 0, `${k} bounded`).toBeLessThan(v.members * 4);
    }
  });
});

describe("N79 step 4: hunting and raiding", () => {
  it("bands eat from named herds, raid places for a reason, and every raid names its band, on every seed", () => {
    let raidsAll = 0;
    for (const seed of SEEDS) {
      const realm = generateRealm(seed, 1);
      advanceRealm(realm, 2);
      const st = peekWild(realm)!;
      const seen = new Map<string, Track>();
      for (let d = 12; d <= 2 + 96; d += 10) {
        advanceRealm(realm, d);
        for (const t of (bandsOf(st) as { tracks?: Track[] }).tracks ?? []) seen.set(`${t.band}:${t.day}`, t);
      }
      // Beasts eat from herds: the draws of the land name the bands' hunting.
      const eco = ecologyOf(realm);
      const eaten = [...Object.values(eco.regions), ...Object.values(eco.wild ?? {})].reduce((a, r) => a + (r.draws["eaten by beasts"] ?? 0), 0);
      expect(eaten, `seed ${seed} eaten by bands`).toBeGreaterThan(0);
      raidsAll += realm.stats.wild_raids ?? 0;
      for (const t of seen.values()) {
        expect(t.band.startsWith("band_"), JSON.stringify(t)).toBe(true);
        expect(realm.settlements[t.to], JSON.stringify(t)).toBeTruthy();
      }
      // No place is raided by the wild more than once a fortnight.
      const byPlace = new Map<string, number[]>();
      for (const t of seen.values()) (byPlace.get(t.to) ?? byPlace.set(t.to, []).get(t.to)!).push(t.day);
      for (const [site, days] of byPlace) {
        days.sort((a, b) => a - b);
        for (let i = 1; i < days.length; i++) expect(days[i]! - days[i - 1]!, `seed ${seed} ${site}`).toBeGreaterThanOrEqual(14);
      }
    }
    // Across the seeds' two years of the wild, warbands do raid.
    expect(raidsAll).toBeGreaterThan(0);
  });
});

describe("N79 step 5: deposits and soil", () => {
  it("every map holds deposits of stone, clay and ores by its country, most unknown, and each mine is one of them, on every seed", () => {
    for (const seed of SEEDS) {
      const realm = generateRealm(seed, 1);
      advanceRealm(realm, 3);
      const st = peekWild(realm)!;
      const counts = depositCounts(st);
      const all = Object.values(counts).reduce((a, x) => a + x.deposits, 0);
      expect(all, `seed ${seed} deposits`).toBeGreaterThan(1500);
      for (const k of ["stone", "clay", "iron"]) expect(counts[k]?.deposits ?? 0, `seed ${seed} ${k}`).toBeGreaterThan(0);
      // Ores start unknown (but for the mines' own).
      expect(counts.iron!.unknown, `seed ${seed} iron unknown`).toBeGreaterThan(0);
      const eco = ecologyOf(realm);
      const mines = Object.values(landStateOf(st).deposits).filter((d) => d.mine);
      for (const site of Object.keys(eco.deposits)) expect(mines.some((d) => d.mine === site), `seed ${seed} mine ${site}`).toBe(true);
      // Every known deposit names who found it.
      for (const d of Object.values(landStateOf(st).deposits)) if (d.known) expect(d.finder, d.id).toBeTruthy();
    }
  });

  it("building digs stone or clay from the place's own land", () => {
    const realm = generateRealm(1, 1);
    advanceRealm(realm, 2 + 96);
    const st = peekWild(realm)!;
    expect(realm.stats.deposit_loads ?? 0).toBeGreaterThan(0);
    const worked = Object.values(landStateOf(st).deposits).filter((d) => (d.kind === "stone" || d.kind === "clay") && d.known && d.left < d.size);
    expect(worked.length).toBeGreaterThan(0);
  });
});

describe("N79 step 6: stands and patches", () => {
  it("the woods are stands of trees by species and the herbs patches by herb, counted to the land's timber and herbs, on every seed", () => {
    for (const seed of SEEDS) {
      const realm = generateRealm(seed, 1);
      advanceRealm(realm, 3);
      const st = peekWild(realm)!;
      const counts = plantCounts(st);
      expect(counts.stands, `seed ${seed} stands`).toBeGreaterThan(2000);
      expect(counts.patches, `seed ${seed} patches`).toBeGreaterThan(2000);
      for (const t of ["oak", "pine", "ash", "birch"]) expect(counts.trees[t] ?? 0, `seed ${seed} ${t}`).toBeGreaterThan(0);
      for (const h of ["wild herbs", "feverfew", "yarrow"]) expect(counts.herbs[h] ?? 0, `seed ${seed} ${h}`).toBeGreaterThan(0);
      advanceRealm(realm, 3 + 48);
      // Each region's stands hold its timber and its patches its herbs.
      const eco = ecologyOf(realm);
      for (const [id, r] of [...Object.entries(eco.regions), ...Object.entries(eco.wild ?? {})]) {
        // The far wild is counted on its day of the week: only regions counted today are checked.
        if (!dueToday(id, realm.day, false)) continue;
        const wood = standsIn(st, id).reduce((a, s) => a + s.n, 0);
        const herbs = patchesIn(st, id).reduce((a, p) => a + p.n, 0);
        if (standsIn(st, id).length > 0) expect(Math.abs(wood - Math.round(r.stock.timber)), `seed ${seed} ${id} wood`).toBeLessThanOrEqual(1);
        if (patchesIn(st, id).length > 0) expect(Math.abs(herbs - Math.round(r.stock.herbs)), `seed ${seed} ${id} herbs`).toBeLessThanOrEqual(1);
      }
      // Woodcutters' cuts name their place.
      const cut = Object.values(plantsOf(st).stands).filter((s) => s.cut);
      expect(cut.length, `seed ${seed} cut`).toBeGreaterThan(0);
      for (const s of cut) expect(realm.settlements[s.cut!.by] || s.cut!.by === "player", s.id).toBeTruthy();
    }
  });
});

describe("N79 step 7: renewal and the admin", () => {
  it("when the realm's game is near its end the director renews it, with a cause, and a closed season can be proclaimed", () => {
    const realm = generateRealm(3, 1);
    advanceRealm(realm, 4);
    const eco = ecologyOf(realm);
    for (const r of [...Object.values(eco.regions), ...Object.values(eco.wild ?? {})]) for (const g of ["deer", "boar", "small_game"] as const) r.stock[g] = r.cap[g] * 0.05;
    const cands = renewalCandidates(realm, 5);
    const game = cands.find((c) => c.kind === "renew_game" && c.target === "wild:game")!;
    expect(game).toBeTruthy();
    expect(game.score).toBeGreaterThanOrEqual(20);
    const before = Object.values(eco.wild ?? {}).reduce((a, r) => a + r.stock.deer, 0);
    expect(game.run()).toBe(true);
    expect(Object.values(eco.wild ?? {}).reduce((a, r) => a + r.stock.deer, 0)).toBeGreaterThan(before);
    const closed = cands.find((c) => c.kind === "closed_season")!;
    expect(closed).toBeTruthy();
    closed.run();
    expect(closedSeason(realm, closed.target)).toBe(true);
  });

  it("a world left to run renews little: what pushes add stays a small part of the wild", () => {
    const realm = generateRealm(1, 1);
    advanceRealm(realm, 2 + 96);
    const added = (realm.stats.wild_renewed_game ?? 0) + (realm.stats.wild_renewed_fish ?? 0);
    const eco = ecologyOf(realm);
    const game = [...Object.values(eco.regions), ...Object.values(eco.wild ?? {})].reduce((a, r) => a + r.stock.deer + r.stock.boar + r.stock.small_game + r.stock.fish, 0);
    expect(added).toBeLessThan(game * 0.15);
  });
});
