import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { addGrievance } from "../src/game/chatter/grievance.js";
import type { LifeCtx } from "../src/game/people/step.js";
import { traitsOfRow } from "../src/game/people/traits.js";
import { advanceWorld } from "../src/game/people/world.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { pickStartSite } from "../src/game/realm/start.js";
import { askToJoin, foundPlayerFaction, orderRaid, playerFactionOf, PLAYER, promote } from "../src/game/unrest/player.js";
import type { PlayerState } from "../src/npc/types.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { materialisePeople } from "../src/store/materialise.js";

/**
 * N57: player-led factions. The player founds a rebel band in the start town, recruits aggrieved serfs who join for their own reasons,
 * leads a raid on the lord's granary, and an ambitious lieutenant later betrays the band to the lord when wages stop.
 */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.society.unrest = true;
});

describe("N57: the player leads a band of their own", () => {
  it("founds a rebel band, recruits aggrieved serfs, raids the granary, and is sold out by a lieutenant when the wages stop", () => {
    const realm = generateRealm(1, 1);
    const store = new WorldStore(":memory:");
    materialisePeople(realm, store.people, 1);
    const ctx: LifeCtx = { realm, store };
    const start = pickStartSite(realm, realm.seed);
    const s = realm.settlements[start]!;
    const live = new Set([start]);
    advanceWorld(realm, store, 2, { live });
    const p = { name: "Wren", money: 400, renown: 0, society: {} } as unknown as PlayerState;

    // Step 1: founding.
    const f = foundPlayerFaction(ctx, p, { kind: "rebels", name: "the Free Hands", creed: "No lord over us", seat: start }, 2);
    expect(f.ok).toBe(true);
    expect(realm.factions[f.faction!.id]!.leader).toBe(PLAYER);
    expect(realm.factions[f.faction!.id]!.kind).toBe("rebels");
    expect(playerFactionOf(realm, p)).toBeTruthy();

    // Step 2: the head has wronged some serfs; asked, those join for their own reasons, and some of the rest refuse.
    const head = realm.figures[s.leader!]!;
    const rows = (store.people.loadSite(start, "full") as PersonRow[]).filter((r) => r.death === null && r.job !== "child" && !r.away);
    const serfs = rows.filter((r) => r.cls === "serf").slice(0, 16);
    const wronged = serfs.slice(0, 8);
    for (const r of wronged) for (let i = 0; i < 2; i++) addGrievance(store, { who: r.id, against: head.id, cause: `seized:${i}`, weight: 0.6, day: 2 });
    const asked = serfs.map((r) => ({ r, a: askToJoin(ctx, p, r, 3, 2) }));
    const joined = asked.filter((x) => x.a.joined);
    expect(joined.length).toBeGreaterThanOrEqual(3);
    expect(joined.some((x) => x.a.parts.some(([k]) => k === `grievance vs ${head.name}`))).toBe(true);
    expect(asked.some((x) => !x.a.joined)).toBe(true);

    const st = playerFactionOf(realm, p)!;

    // Step 4: the raid on the head's granary: those loyal enough go, and fight its guards.
    const food = s.food;
    let raid = orderRaid(ctx, p, start, 3);
    for (let d = 4; !raid.won && d < 10 && Object.keys(st.members).length > 0; d++) raid = orderRaid(ctx, p, start, d);
    expect(raid.won).toBe(true);
    expect(raid.went.length).toBeGreaterThan(0);
    expect(s.food).toBeLessThan(food);
    expect(st.stores).toBeGreaterThan(0);
    expect(st.bounty?.by).toBe(head.id);

    // Step 3: a lieutenant, the most ambitious of those who came through the raid alive (whoever falls in it can't sell the band later).
    const lt = joined.filter((x) => st.members[x.r.id]).sort((a, b) => traitsOfRow(b.r).ambition - traitsOfRow(a.r).ambition)[0]!.r;
    promote(ctx, p, lt.id, "lieutenant", realm.day);
    expect(st.members[lt.id]!.rank).toBe("lieutenant");
    const afterRaid = Object.fromEntries(Object.entries(st.members).map(([id, m]) => [id, m.loyalty]));

    // Step 5: the wages stop. Two weeks unpaid wear every member's loyalty down; the lieutenant sells the band to the head.
    advanceWorld(realm, store, realm.day + 16, { live });
    for (const [id, m] of Object.entries(st.members)) expect(m.loyalty).toBeLessThan(afterRaid[id]!);
    const end = realm.day + 40;
    for (let d = realm.day + 1; !st.betrayed && d < end; d++) advanceWorld(realm, store, d, { live });
    expect(st.betrayed).toBeTruthy();
    expect(st.betrayed!.by).toBe(lt.id);
    expect(st.betrayed!.why).toMatch(/unpaid wages/);
    expect(st.betrayed!.why).toMatch(/bounty/);
    expect(st.betrayed!.parts.some(([k]) => k === "ambition")).toBe(true);
    expect(realm.news.some((n) => /raided the hideout of the Free Hands/.test(n.text))).toBe(true);
  });
});
