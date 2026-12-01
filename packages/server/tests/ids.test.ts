import { describe, expect, it } from "vitest";
import { inSiteDay, newId } from "../src/game/realm/ids.js";
import { RealmFactionSchema, FigureSchema } from "../src/game/realm/types.js";
import type { Realm } from "../src/game/realm/types.js";

// Issue #6: what a place's day makes is named by the place and the day, so a lazy place's late catch-up makes the same ids and
// doesn't renumber what the rest of the realm made meanwhile.
describe("realm ids", () => {
  it("come from the realm's counter outside a place's day", () => {
    const realm = { next: 7 } as Realm;
    expect(newId(realm, "rn")).toBe("rn7");
    expect(newId(realm, "fig-")).toBe("fig-8");
    expect(realm.next).toBe(9);
  });
  it("are the place's own inside its day, and leave the counter alone", () => {
    const realm = { next: 7 } as Realm;
    const ids = inSiteDay("harstead", 21, () => [newId(realm, "fac"), newId(realm, "fig-"), newId(realm, "rn")]);
    expect(ids).toEqual(["fac_harstead_21_0", "fig-harstead_21_1", "rn_harstead_21_2"]);
    expect(realm.next).toBe(7);
    // The same day worked out again (a lazy catch-up) names the same things.
    expect(inSiteDay("harstead", 21, () => [newId(realm, "fac"), newId(realm, "fig-"), newId(realm, "rn")])).toEqual(ids);
  });
  it("nest: a place brought up to date inside another's day, then back", () => {
    const realm = { next: 1 } as Realm;
    const got = inSiteDay("a", 3, () => [newId(realm, "rn"), inSiteDay("b", 2, () => newId(realm, "rn")), newId(realm, "rn")]);
    expect(got).toEqual(["rn_a_3_0", "rn_b_2_0", "rn_a_3_1"]);
    expect(newId(realm, "rn")).toBe("rn1");
  });
  it("pass the realm's id schemas", () => {
    const realm = { next: 1 } as Realm;
    inSiteDay("brookfell_ford", 40, () => {
      expect(RealmFactionSchema.shape.id.safeParse(newId(realm, "fac")).success).toBe(true);
      expect(FigureSchema.shape.id.safeParse(newId(realm, "fig-")).success).toBe(true);
    });
  });
});
