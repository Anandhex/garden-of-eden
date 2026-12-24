/** What people are seen to do and hold (view/act.ts): the move is read from the game's own words, and fighters keep to one weapon. */
import type { Actor } from "@garden-of-eden/shared/view";
import { describe, expect, it } from "vitest";
import { actOf, armEveryone, armOf } from "../src/view/act.js";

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
    armEveryone(all, mage, false);
    expect(all.map((a) => a.look.hold)).toEqual([armOf("a", "adventurer"), "magestaff", "torch", "sword", "hammer", undefined, undefined]);
  });
});
