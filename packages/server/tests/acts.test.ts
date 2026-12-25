/** What people are seen to do and hold (view/act.ts): the move is read from the game's own words, and fighters keep to one weapon. */
import type { Actor } from "@garden-of-eden/shared/view";
import { describe, expect, it } from "vitest";
import { ITEMS } from "../src/game/items.js";
import { actOf, armEveryone, armOf, makeOf, shapeOf } from "../src/view/act.js";

const actor = (id: string, look: Partial<Actor["look"]>, more: Partial<Actor> = {}): Actor => ({ id, kind: "folk", x: 0, y: 0, look: { sprite: "people/body", ...look }, label: null, tip: "", flags: [], ...more }) as Actor;

describe("what people are seen to do", () => {
  it("reads the move from the words", () => {
    for (const [doing, act] of [
      ["at the forge", "forge"],
      ["washing linen", "wash"],
      ["sawing and planing", "saw"],
      ["splitting firewood", "chop"],
      ["cutting ore at the mine", "mine"],
      ["mowing the hay, out in the fields", "mow"],
      ["juggling for coins", "juggle"],
      ["minding the stall", "sell"],
      ["shooting at the butts", "shoot"],
      ["asleep", "sleep"],
      ["burying Ada Lowe", "mourn"],
      ["digging Ada Lowe's grave", "dig"],
    ] as const) expect(actOf(doing), doing).toBe(act);
  });

  it("is not misled by the name of an inn or by where someone is off to", () => {
    expect(actOf("drinking at the Dancing Bear", "mug")).toBe("drink");
    expect(actOf("heading to the smithy", "scroll")).toBeUndefined();
    expect(actOf("on the way to the mine", "pick")).toBeUndefined();
    expect(actOf("taking the air")).toBeUndefined();
  });

  it("goes by what is in the hand when the words do not say, or leave it open", () => {
    expect(actOf("fishing at the water's edge", "net")).toBe("net");
    expect(actOf("fishing at the water's edge", "rod")).toBe("fish");
    expect(actOf("tending the temple", "book")).toBe("read");
    expect(actOf("something quite new", "lute")).toBe("lute");
  });
});

describe("who carries what", () => {
  it("a guard keeps to one weapon, and the watch has more than one kind", () => {
    const ids = Array.from({ length: 60 }, (_, i) => `tf:town:${i}`);
    for (const id of ids) expect(armOf(id, "guard")).toBe(armOf(id, "guard"));
    expect(new Set(ids.map((id) => armOf(id, "guard"))).size).toBe(3);
    expect(armOf("tf:town:1", "knight")).toBe("sword");
    expect(armOf("tf:town:1", "baker")).toBeNull();
  });

  it("free hands get their weapon or their staff; full ones keep what they have", () => {
    const mage = (id: string) => id === "m";
    const all = [
      actor("a", { job: "adventurer" }),
      actor("m", { job: "scholar" }),
      actor("g", { job: "guard", hold: "torch" }),
      actor("k", { job: "knight", hold: "spear" }),
      actor("s", { job: "smith", act: "forge", hold: "hammer" }),
      actor("z", { job: "guard", lying: true }),
      actor("b", { job: "guard", act: "drink" }),
    ];
    armEveryone(all, { mage }, false);
    expect(all.map((a) => a.look.hold)).toEqual([armOf("a", "adventurer"), "magestaff", "torch", "sword", "hammer", undefined, undefined]);
  });

  it("adventurers go armed in many ways, spears among them, and each people has its own habit", () => {
    const ids = Array.from({ length: 400 }, (_, i) => `tf:town:${i}`);
    const share = (weapon: string, species?: string) => ids.filter((id) => armOf(id, "adventurer", species) === weapon).length / ids.length;
    for (const weapon of ["sword", "spear", "bow", "axe", "club", "dagger"]) expect(share(weapon), weapon).toBeGreaterThan(0.03);
    expect(share("spear")).toBeGreaterThan(0.12);
    expect(share("axe", "dwarf")).toBeGreaterThan(0.45);
    expect(share("bow", "elf")).toBeGreaterThan(0.45);
    expect(new Set(ids.map((id) => armOf(id, "guard", "elf"))).size).toBe(3);
  });

  it("someone with a piece of their own carries that one, and what it is like is told", () => {
    const own = (id: string) =>
      id === "a" ? { item: "spear [A] #i12", name: "Greyfang's Bane", school: "fire", power: 2 } : id === "g" ? { item: "iron sword [C] (28/112)" } : id === "s" ? { item: "forge hammer [B] #i3" } : id === "b" ? { item: "dagger [B] #i4" } : null;
    const all = [actor("a", { job: "adventurer" }), actor("g", { job: "guard" }), actor("s", { job: "smith", act: "forge", hold: "hammer" }), actor("b", { job: "baker", act: "bake", hold: "ladle" }), actor("k", { job: "knight" }), actor("m", { job: "scholar" })];
    armEveryone(all, { own, mage: (id) => id === "m", school: () => ({ school: "water", power: 3 }) }, false);
    const [a, g, s, b, k, m] = all as [Actor, Actor, Actor, Actor, Actor, Actor];
    expect(a.look).toMatchObject({ hold: "spear", make: { item: "spear", tier: "A", school: "fire", power: 2, name: "Greyfang's Bane" } });
    expect(a.tip).toContain("carries Greyfang's Bane, an enchanted spear");
    expect(g.look).toMatchObject({ hold: "sword", make: { item: "iron sword", tier: "C", worn: 0.75 } });
    expect(s.look.make).toEqual({ item: "forge hammer", tier: "B" });
    expect(b.look.make).toBeUndefined();
    expect(k.look.make).toEqual({ item: "sword", tier: "C" });
    expect(m.look).toMatchObject({ hold: "magestaff", make: { item: "staff", school: "water", power: 3 } });
  });

  it("every weapon has a shape, one with a new name too", () => {
    for (const [item, shape] of [["iron sword [B] #i12", "sword"], ["forge hammer [C]", "hammer"], ["miner's pick", "pick"], ["cudgel", "club"], ["moon glaive [A]", "spear"], ["pickaxe", "pick"], ["skull cracker", "club"]] as const) expect(shapeOf(item), item).toBe(shape);
    ITEMS["moon reaver"] = { value: 100, tier: "C", weapon: { die: 8, skill: "one_handed" }, like: "spear", metal: "#b08d57" };
    try {
      expect(shapeOf("moon reaver [B]")).toBe("spear");
      expect(makeOf({ item: "moon reaver [B]" })).toEqual({ item: "moon reaver", tier: "B", metal: "#b08d57" });
    } finally {
      delete ITEMS["moon reaver"];
    }
    for (const [name, def] of Object.entries(ITEMS)) if (def.weapon) expect(shapeOf(name), name).toBeTruthy();
  });
});
