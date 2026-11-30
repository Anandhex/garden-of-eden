import { CrowdSim } from "@garden-of-eden/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { crowdDayAt } from "../src/game/events-calendar.js";
import type { SiteDay } from "../src/game/people/conditions.js";
import { advanceWorld } from "../src/game/people/world.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { hear, realmNews } from "../src/game/realm/log.js";
import { policyOf } from "../src/game/realm/policy.js";
import { pickStartSite } from "../src/game/realm/start.js";
import { rosterFor } from "../src/game/realm/townsfolk.js";
import type { Realm } from "../src/game/realm/types.js";
import { respond, unrestOf, unrestState } from "../src/game/unrest/memory.js";
import { materialisePeople } from "../src/store/materialise.js";
import { siteMap } from "../src/web/sites.js";

/**
 * N58: kingdoms react to unrest. After a revolt next door, a harsh ruler's kingdom imposes a curfew that the townsfolk's day follows,
 * and grievances there rise faster; a cautious ruler lowers taxes instead and a noble faction forms against them; both fade if unrest
 * stays quiet.
 */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.society.unrest = true;
});

/** Make a kingdom's ruler harsh (no love for their people, bold) or cautious (loyal, steady). */
function temper(realm: Realm, k: string, how: "harsh" | "cautious"): void {
  const f = realm.figures[realm.kingdoms[k]!.ruler!]!;
  if (how === "harsh") Object.assign(f, { loyalty: 0, bravery: 0.9, greed: 0.3, ambition: 0.6 });
  else Object.assign(f, { loyalty: 1, bravery: 0.7, greed: 0.2, ambition: 0.2 });
}

/** Forget the court seers' and wizards' latest readings for these kingdoms. */
function calmTheSeers(realm: Realm, ks: string[]): void {
  const faith = realm.society?.faith as { readings?: Array<{ kingdom: string }> } | undefined;
  if (faith?.readings) faith.readings = faith.readings.filter((r) => !ks.includes(r.kingdom));
  const magic = realm.society?.magic as { divinations?: Array<{ kingdom: string }> } | undefined;
  if (magic?.divinations) magic.divinations = magic.divinations.filter((d) => !ks.includes(d.kingdom));
}

/** Risings in a place of another kingdom, news of which a courier brings to these capitals two days later. */
function risingsNextDoor(realm: Realm, where: string, day: number, capitals: string[], n = 2): string[] {
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const id = `rn${realm.next}`;
    realmNews(realm, day, where, "revolt", `The people of ${realm.settlements[where]!.name} rose against their lord${i ? " again" : ""}.`, 6, [], { why: "a test" });
    ids.push(id);
  }
  for (const c of capitals) for (const id of ids) hear(realm, c, id, day + 2, where, "courier");
  return ids;
}

describe("N58: kingdoms react to unrest", () => {
  it("a revolt next door counts only once its news has reached the capital", () => {
    const realm = generateRealm(1, 1);
    const [a, b] = Object.keys(realm.kingdoms).sort();
    const where = Object.values(realm.settlements).find((s) => s.kingdom === b && s.kind === "village")!.id;
    const id = `rn${realm.next}`;
    realmNews(realm, 5, where, "revolt", "A rising.", 6);
    expect(unrestOf(realm, a!, 6).score).toBe(0);
    hear(realm, realm.kingdoms[a!]!.capital, id, 7, where, "traveller");
    expect(unrestOf(realm, a!, 6).score).toBe(0);
    expect(unrestOf(realm, a!, 7).score).toBeGreaterThan(0);
    expect(unrestOf(realm, a!, 7).refs[0]!.id).toBe(id);
  });

  it("on the same unrest a harsh ruler represses and a cautious one concedes", () => {
    const realm = generateRealm(1, 1);
    const ks = Object.keys(realm.kingdoms).sort();
    const [harsh, cautious, other] = ks;
    temper(realm, harsh!, "harsh");
    temper(realm, cautious!, "cautious");
    const where = Object.values(realm.settlements).find((s) => s.kingdom === other && s.kind === "village")!.id;
    risingsNextDoor(realm, where, 4, [realm.kingdoms[harsh!]!.capital, realm.kingdoms[cautious!]!.capital], 4);
    const u1 = unrestOf(realm, harsh!, 6);
    const u2 = unrestOf(realm, cautious!, 6);
    expect(respond(realm, realm.kingdoms[harsh!]!, u1, 6)).toBe("repress");
    expect(respond(realm, realm.kingdoms[cautious!]!, u2, 6)).toBe("concede");
    expect(policyOf(realm, harsh!, "curfew", 6)).toBe("dusk");
    expect(policyOf(realm, cautious!, "tax_relief", 6)).toBe("lowered");
    // The why names the unrest.
    expect(realm.kingdoms[harsh!]!.policy!.curfew!.why).toMatch(/rose against their lord/);
  });

  it("a weak ruler does nothing: the nobles hire their own guards, and the crown signs a pact against risings", () => {
    const realm = generateRealm(1, 1);
    const ks = Object.keys(realm.kingdoms).sort();
    const [weak, other] = ks;
    Object.assign(realm.figures[realm.kingdoms[weak!]!.ruler!]!, { loyalty: 0.9, bravery: 0.02, greed: 0.9, ambition: 0 });
    for (const f of Object.values(realm.figures)) if (f.alive && (f.role === "noble" || f.role === "lord") && f.home && realm.settlements[f.home]?.kingdom === weak) f.wealth = Math.max(f.wealth, 500);
    const where = Object.values(realm.settlements).find((s) => s.kingdom === other && s.kind === "village")!.id;
    risingsNextDoor(realm, where, 4, [realm.kingdoms[weak!]!.capital], 4);
    expect(respond(realm, realm.kingdoms[weak!]!, unrestOf(realm, weak!, 6), 6)).toBe("ignore");
    expect(policyOf(realm, weak!, "curfew", 6)).toBe("none");
    expect(realm.news.some((n) => /nobles hire their own guards/.test(n.text))).toBe(true);
    expect(realm.treaties.some((t) => t.kind === "revolt_pact" && (t.a === `k:${weak}` || t.b === `k:${weak}`))).toBe(true);
  });

  it("after a revolt next door a harsh ruler's curfew empties the streets at dusk and grievances rise faster; a cautious ruler lowers taxes and the nobles band against them; both fade", () => {
    const realm = generateRealm(1, 1);
    const store = new WorldStore(":memory:");
    materialisePeople(realm, store.people, 1);
    const start = pickStartSite(realm, realm.seed);
    const harsh = realm.settlements[start]!.kingdom!;
    const cautious = Object.keys(realm.kingdoms).sort().find((k) => k !== harsh && !realm.kingdoms[k]!.laws.slavery)!;
    const other = Object.keys(realm.kingdoms).sort().find((k) => k !== harsh && k !== cautious)!;
    temper(realm, harsh, "harsh");
    temper(realm, cautious, "cautious");
    const live = new Set([start, realm.kingdoms[harsh]!.capital, realm.kingdoms[cautious]!.capital]);
    // A season of ordinary days first, to count the grievances an ordinary week leaves.
    advanceWorld(realm, store, 13, { live });
    const grievancesIn = (from: number, to: number) => store.social.openAt(start).filter((g) => g.since >= from && g.since <= to).length + store.social.grievancesBefore(to + 1, 100000).filter((g) => g.since >= from && store.people.get(g.who)?.site === start && g.settled !== null).length;
    const before = grievancesIn(6, 13);
    // Risings next door, heard at both courts; the kingdoms weigh their unrest on day 14.
    const where = Object.values(realm.settlements).find((s) => s.kingdom === other && s.kind === "village")!.id;
    risingsNextDoor(realm, where, 12, [realm.kingdoms[harsh]!.capital, realm.kingdoms[cautious]!.capital], 4);
    const taxed = Object.values(realm.settlements).find((s) => s.kingdom === cautious && s.taxRate > 0)!;
    const taxBefore = taxed.taxRate;
    // No omen read at either court this season to sway them (N50/N51 readings would: that is tested where they are built).
    calmTheSeers(realm, [harsh, cautious]);
    advanceWorld(realm, store, 14, { live });
    expect(policyOf(realm, harsh, "curfew", 14)).toBe("dusk");
    expect(policyOf(realm, harsh, "crackdown", 14)).toBe("on");
    expect(policyOf(realm, cautious, "tax_relief", 14)).toBe("lowered");
    expect(policyOf(realm, cautious, "curfew", 14)).toBe("none");

    // The townsfolk's day follows the curfew: after dusk no free townsperson is out but the watch.
    expect(store.people.siteDay<SiteDay>(start, 14)!.curfew).toBe(true);
    const world = { day: 15, realm, player: { site: start }, recentEvents: [] } as never;
    const d = crowdDayAt(world, start);
    expect(d.curfew).toBe(true);
    const map = siteMap(realm.settlements[start]!, "village", realm);
    const roster = rosterFor(realm, start, map, 15)!;
    const sim = new CrowdSim({ id: map.id, w: map.w, h: map.h, tiles: map.tiles, buildings: map.buildings, zones: map.zones }, roster);
    const evening = (d.set ?? 19 * 60) + 60;
    const outside = (curfew: boolean) => sim.all(15, evening, { ...d, curfew }).filter((p, i) => p.visible && roster.people[i]!.job !== "guard");
    expect(outside(false).length).toBeGreaterThan(0);
    expect(outside(true).length).toBe(0);

    // Grievances there rise faster: a week of curfew leaves more than a week before it did.
    advanceWorld(realm, store, 21, { live });
    const during = grievancesIn(14, 21);
    expect(during).toBeGreaterThan(before);
    expect(store.social.openAt(start).some((g) => g.cause_ref.startsWith("curfew:"))).toBe(true);

    // The cautious ruler lowered taxes, and the nobles who lose by it have banded against the crown.
    expect(taxed.taxRate).toBeLessThan(taxBefore);
    const nobleFac = unrestState(realm).nobles?.[cautious];
    expect(nobleFac).toBeTruthy();
    expect(realm.factions[nobleFac!]!.kind).toBe("association");
    expect(realm.factions[nobleFac!]!.stances[realm.kingdoms[cautious]!.crown]).toBeLessThan(0);

    // Quiet: no more unrest, and both lapse (the curfew lifted, the taxes back as they were).
    advanceWorld(realm, store, 60, { live });
    expect(policyOf(realm, harsh, "curfew", 60)).toBe("none");
    expect(policyOf(realm, cautious, "tax_relief", 60)).toBe("none");
    expect(taxed.taxRate).toBe(taxBefore);
    // The lifting was told (the news may since have given way to weightier news in the realm's short memory).
    expect(unrestState(realm).inForce?.[harsh]?.curfew).toBeUndefined();
    expect(realm.kingdoms[harsh]!.policy!.curfew!.why).toMatch(/ran out/);
    expect(store.people.siteDay<SiteDay>(start, 60)?.curfew).toBeUndefined();
  });
});
