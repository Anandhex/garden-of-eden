import { afterEach, describe, expect, it, vi } from "vitest";
import { bindCatalog, catalog } from "../src/catalog/catalog.js";
import { bindTuning, setTuning } from "../src/catalog/tuning.js";
import { madeWeapon, madeWeapons, WEAPON_TYPE } from "../src/catalog/weapons.js";
import { armsDay } from "../src/game/arms/day.js";
import { addWeapon, badName, baseById, BASES, materialById, MATERIALS, rollDesign, strengthOf, tidyName } from "../src/game/arms/design.js";
import { designRecipes, type ForgeCtx, makingView, playerInvent } from "../src/game/arms/player.js";
import { designsAt, learnDesign } from "../src/game/arms/state.js";
import { stockDesigns } from "../src/game/arms/talkers.js";
import { recipeOf, tradeRecipes } from "../src/game/crafting.js";
import { WorldStore } from "../src/game/db.js";
import { estatesPart, purseOfRow } from "../src/game/estates/state.js";
import { playerCraft } from "../src/game/gathering.js";
import { adminDef } from "../src/game/invent/admin.js";
import { itemDef, itemKey, itemValue, ITEMS, parseItem } from "../src/game/items.js";
import { dueToday, grown, homeRows, livedIn } from "../src/game/liveness/common.js";
import { realmNews } from "../src/game/realm/log.js";
import { createNpcState } from "../src/npc/state.js";
import { madeKinds } from "../src/view/frame.js";
import { startKit } from "../src/world/world.js";
import { always, fixtureNpc } from "./helpers.js";
import { worldAt } from "./worlds.js";

/** N130: smiths and the player invent weapon types from a base type, a material and a name, and the game works out the strength. */
vi.setConfig({ testTimeout: 120_000 });

afterEach(() => {
  bindCatalog(null);
  bindTuning(null);
});

const own = () => bindCatalog(new WorldStore(":memory:").defs);
/** Dice that always come up `n` on a d20. */
const d20 = (n: number) => always((n - 0.5) / 20);
const add = (name: string, base = "spear", material = "steel", by = { id: "x", name: "Hale" }) =>
  addWeapon({ base: baseById(base)!, material: materialById(material)!, name, finish: 0, by, from: { kingdom: null, place: null, placeName: "Marl" }, cause: "a test" }, 5);

function atForge(over: Partial<ForgeCtx> = {}) {
  const player = startKit();
  player.place = "forge";
  player.skills.smithing = 4;
  player.inventory = {};
  player.money = 1000;
  const persona = structuredClone(fixtureNpc("brena"));
  const smith = { persona, state: createNpcState(persona) };
  const ctx: ForgeCtx = { realm: null, site: "here", day: 5, rng: d20(12), smith, ...over };
  return { player, smith, ctx };
}

describe("N130 what a design comes to", () => {
  it("every base in every material is a weapon in bounds, worth more than what goes into it", () => {
    for (const b of BASES)
      for (const m of MATERIALS)
        for (const finish of [0, 1, 2] as const) {
          const s = strengthOf(b, m, finish);
          const cost = Object.entries(s.inputs).reduce((n, [item, q]) => n + ITEMS[item]!.value * q, 0);
          expect(s.value, `${b.id} of ${m.id}`).toBeGreaterThan(cost);
          expect(s.die).toBeGreaterThanOrEqual(3);
          expect(s.die).toBeLessThanOrEqual(12);
          expect(s.minLevel).toBeLessThanOrEqual(5);
          expect(ITEMS[s.like]!.weapon!.skill).toBe(s.skill);
        }
    const sword = baseById("sword")!;
    expect(strengthOf(sword, materialById("steel")!).die).toBeGreaterThan(strengthOf(sword, materialById("iron")!).die);
    expect(strengthOf(sword, materialById("bronze")!).durability).toBeGreaterThan(strengthOf(sword, materialById("silver")!).durability);
  });

  it("the smith's hand decides: a bad roll comes to nothing, a master may have a stroke of genius", () => {
    expect(rollDesign(2, d20(3))).toBeNull();
    expect(rollDesign(2, d20(10))).toBe(0);
    expect(rollDesign(5, d20(13))).toBe(1);
    expect(rollDesign(5, d20(19))).toBe(2);
  });

  it("names are tidied, and refused when they are taken, odd or too alike", () => {
    own();
    expect(tidyName("  Moon   Glaive ")).toBe("moon glaive");
    expect(badName("moon glaive")).toBeNull();
    expect(badName("iron sword")).toMatch(/already/);
    expect(badName("x")).toMatch(/3 to 30/);
    expect(badName("blade [S]")).toMatch(/letters/);
    add("moon glaive");
    expect(badName("moon glaive")).toMatch(/already made/);
  });
});

describe("N130 an invented type is an item like any other", () => {
  it("its keys are read back, with its base's shape and its own metal", () => {
    own();
    add("moon glaive");
    const p = parseItem(itemKey("moon glaive", "B", 3, "i12"))!;
    expect(p).toMatchObject({ name: "moon glaive", tier: "B", durability: 3 });
    expect(p.def).toMatchObject({ like: "spear", weapon: { skill: ITEMS.spear!.weapon!.skill } });
    expect(p.def.metal).toMatch(/^#[0-9a-f]{6}$/);
    expect(itemValue(itemKey("moon glaive"))).toBe(itemDef("moon glaive")!.value);
    expect(madeKinds().map((k) => k.name)).toContain("moon glaive");
  });

  it("retired, nobody makes it, and the ones about stay as they are", () => {
    own();
    const kind = add("moon glaive");
    expect(adminDef({ action: "retire", type: WEAPON_TYPE, id: kind.id }, 6).ok).toBe(true);
    expect(madeWeapons()).toEqual([]);
    expect(madeWeapon("moon glaive")?.retired).toBe(true);
    expect(parseItem("moon glaive [B]")).toBeDefined();
    expect(badName("moon glaive")).not.toBeNull();
  });
});

describe("N130 the player at the forge", () => {
  it("invents a type: the smith sells what is missing, and the first piece is theirs", () => {
    own();
    const { player, smith, ctx } = atForge();
    player.inventory[itemKey("iron ore")] = 1;
    const before = player.money + smith.state.money;
    const r = playerInvent(player, { base: "spear", material: "steel", name: "Moon Glaive" }, ctx);
    expect(r).toMatchObject({ ok: true, hours: 3 });
    expect(madeWeapon("moon glaive")).toMatchObject({ by: { id: "player" }, base: "spear", material: "steel" });
    expect(Object.keys(player.inventory).some((k) => parseItem(k)?.name === "moon glaive")).toBe(true);
    expect(player.inventory[itemKey("iron ore")]).toBeUndefined();
    expect(player.money).toBeLessThan(1000);
    // Coin moves, it isn't made.
    expect(player.money + smith.state.money).toBe(before);
  });

  it("a bad roll spoils the metal and leaves the name free", () => {
    own();
    const { player, ctx } = atForge({ rng: d20(1) });
    player.inventory[itemKey("iron ore")] = 2;
    const r = playerInvent(player, { base: "spear", material: "iron", name: "moon glaive" }, ctx);
    expect(r).toMatchObject({ ok: true, hours: 3 });
    expect(player.inventory).toEqual({});
    expect(madeWeapons()).toEqual([]);
    expect(badName("moon glaive")).toBeNull();
  });

  it("is refused, and costs nothing, away from the forge, without the skill, the coin or the wyvern's scale", () => {
    own();
    const tries: Array<[RegExp, (x: ReturnType<typeof atForge>) => void, string]> = [
      [/need the forge/, (x) => void (x.player.place = "square"), "iron"],
      [/Train first/, (x) => void (x.player.skills.smithing = 1), "iron"],
      [/you have/, (x) => void (x.player.money = 0), "iron"],
      [/no smith here/, (x) => void (x.ctx.smith = null), "iron"],
      [/no smith sells that/, () => undefined, "wyvern"],
    ];
    for (const [why, set, material] of tries) {
      const x = atForge();
      set(x);
      const money = x.player.money;
      const r = playerInvent(x.player, { base: "spear", material, name: "moon glaive" }, x.ctx);
      expect(r.ok).toBe(false);
      expect(r.message).toMatch(why);
      expect(x.player.money).toBe(money);
    }
    expect(madeWeapons()).toEqual([]);
  });

  it("makes it again as any recipe, and only their own designs or those the place knows", () => {
    own();
    const { player, ctx } = atForge();
    add("moon glaive", "spear", "iron", { id: "player", name: "You" });
    add("marl mace", "club", "iron");
    const designs = designRecipes(null, "here");
    expect(designs.map((r) => r.output)).toEqual(["moon glaive"]);
    player.inventory[itemKey("iron ore")] = 2;
    expect(playerCraft(player, "marl mace", ctx.rng, 6, designs).ok).toBe(false);
    expect(playerCraft(player, "moon glaive", ctx.rng, 6, designs).ok).toBe(true);
    const v = makingView(player, ctx, true);
    expect(v.rows.find((r) => r.item === "moon glaive")).toMatchObject({ by: "your own design", why: expect.stringMatching(/2 more iron ore/) });
    expect(v.bases.map((b) => b.id)).toEqual(BASES.map((b) => b.id));
    expect(makingView(player, ctx, false).bases).toEqual([]);
  });
});

describe("N130 townsfolk smiths", () => {
  /** A place with a smith of skill 5, on its day of the week, worked out to yesterday. */
  function smithy() {
    const w = worldAt(1, 10);
    bindCatalog(w.store.defs);
    bindTuning(w.store.tuning);
    for (const s of livedIn(w.realm)) {
      let day = 11;
      while (!dueToday(s.id, day)) day++;
      if (w.store.people.count(s.id) === 0) continue;
      w.store.people.setSeq(s.id, { stepped: day - 1 });
      const smith = homeRows(w.realm, w.store, s.id, day).filter((r) => r.job === "smith" && grown(r, day)).sort((a, b) => (b.skill ?? 0) - (a.skill ?? 0) || (a.id < b.id ? -1 : 1))[0];
      if (!smith) continue;
      w.store.people.update(smith.id, { skill: 5 });
      return { ...w, s, day, smith };
    }
    throw new Error("no smith in the realm");
  }

  it("a week of raids sets one thinking: a new type, with its cause, news and a first piece in the smith's hands", () => {
    const { realm, store, s, day } = smithy();
    setTuning({ key: "arms.invent", value: 1 }, day, "test");
    setTuning({ key: "arms.sound_at", value: 0 }, day, "test");
    realm.news = realm.news.filter((n) => n.at !== s.id);
    realmNews(realm, day, s.id, "raid", `Raiders hit ${s.name}.`, 5, [s.name]);
    armsDay(realm, store, day);
    const kind = madeWeapons().find((k) => k.from.place === s.id)!;
    expect(kind).toBeDefined();
    expect(["sword", "spear", "club"]).toContain(kind.base);
    expect(catalog.any(WEAPON_TYPE, kind.id)).toMatchObject({ origin: "derived", cause: expect.stringContaining("Raiders") });
    expect(designsAt(realm, s.id).map((d) => d.kind.id)).toContain(kind.id);
    expect(store.notables.heldBy(kind.by.id).map((r) => r.base)).toContain(kind.name);
    expect(realm.news.some((n) => n.kind === "new_kind" && n.at === s.id && n.text.includes(kind.name))).toBe(true);
    // One a season in the whole realm.
    expect(madeWeapons()).toHaveLength(1);
  });

  it("a design spreads down the road", () => {
    const { realm, store, s, day } = smithy();
    setTuning({ key: "arms.invent", value: 0 }, day, "test");
    setTuning({ key: "arms.copy", value: 1 }, day, "test");
    const kind = add("moon glaive");
    const from = Object.values(realm.settlements).find((x) => x.id !== s.id)!;
    if (!s.roads.includes(from.id)) s.roads.push(from.id);
    learnDesign(realm, from.id, kind.id, day - 1);
    armsDay(realm, store, day);
    expect(designsAt(realm, s.id).map((d) => d.kind.id)).toContain(kind.id);
  });

  it("one who lives by arms buys one, and the coin goes from their household to the smith's", () => {
    const { realm, store, s, day, smith } = smithy();
    setTuning({ key: "arms.invent", value: 0 }, day, "test");
    setTuning({ key: "arms.buy", value: 1 }, day, "test");
    const kind = add("moon glaive");
    learnDesign(realm, s.id, kind.id, day - 1);
    const purseFor = (r: { site: string; home: number | null }) => (estatesPart(realm).purses[`hh:${r.site}:${r.home}`] ??= { coin: 10, debt: 0, missed: 0, inc: 0, out: 0, rent: 0, tax: 0, week: day });
    const till = purseFor(smith);
    const armed = new Set(store.notables.list((r) => r.holder !== null).map((r) => r.holder));
    const buyer = homeRows(realm, store, s.id, day).find((r) => grown(r, day) && r.home !== null && r.home !== smith.home && r.job !== "smith" && !armed.has(r.id))!;
    store.people.update(buyer.id, { job: "guard" });
    purseFor(buyer).coin = 100_000;
    const purses = new Set(homeRows(realm, store, s.id, day).map((r) => purseOfRow(realm, r)).filter((p) => p !== undefined));
    const total = () => [...purses].reduce((n, p) => n + p.coin, 0);
    const before = { total: total(), till: till.coin };
    armsDay(realm, store, day);
    const sold = store.notables.list((r) => r.base === kind.name);
    expect(sold).toHaveLength(1);
    expect(sold[0]!.holder).not.toBe(smith.id);
    expect(till.coin).toBeGreaterThan(before.till);
    expect(total()).toBeCloseTo(before.total, 6);
  });

  it("a smith you talk to forges and sells the newest designs they are up to", () => {
    const { realm, s } = smithy();
    const persona = structuredClone(fixtureNpc("brena"));
    for (const [i, name] of ["moon glaive", "marl mace", "old partisan"].entries()) learnDesign(realm, s.id, add(name, i === 1 ? "club" : "spear", "iron").id, 5 + i);
    stockDesigns(realm, s.id, persona);
    expect(Object.keys(persona.prices).filter((k) => madeWeapon(k)).sort()).toEqual(["marl mace", "old partisan"]);
    expect(tradeRecipes(persona).map((r) => r.output)).toContain("marl mace");
    expect(tradeRecipes(persona).map((r) => r.output)).not.toContain("moon glaive");
    expect(recipeOf(madeWeapon("marl mace")!).inputs).toEqual({ "iron ore": 2 });
  });
});
