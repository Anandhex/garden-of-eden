import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { choiceDay } from "../src/game/choice/day.js";
import { menuFor } from "../src/game/choice/registry.js";
import { addGrievance } from "../src/game/chatter/grievance.js";
import { fire } from "../src/game/disaster/day.js";
import { fireMigrationDay, FIRE_LEAVE_AFTER } from "../src/game/disaster/migrate.js";
import { disastersOf } from "../src/game/disaster/model.js";
import { CRIME_EVENTS } from "../src/game/law/justice.js";
import { liveSites } from "../src/game/people/live.js";
import type { LifeCtx } from "../src/game/people/step.js";
import { traitsOfRow } from "../src/game/people/traits.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { pickStartSite } from "../src/game/realm/start.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import type { ChoiceCtx } from "../src/game/choice/types.js";
import { worldAt } from "./worlds.js";

/**
 * N62, the rest: households burned out of a place go to kin or a near place and are tracked by id; `burn` is an NPC choice (rare, with a
 * motive, an arson event and a fire on the record naming them).
 */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

beforeEach(() => {
  config.gossip = true;
  config.chatter = true;
  config.realm = true;
  config.realmSeed = undefined;
  config.society.disasters = true;
  config.choice.mode = "all";
  config.choice.violence = true;
  config.choice.only = [];
});

function world() {
  const { realm, store } = worldAt(1, 1);
  const live = liveSites(realm, pickStartSite(realm, realm.seed), "all");
  const ctx: LifeCtx = { realm, store };
  return { realm, store, live, ctx };
}
const grown = (store: WorldStore, site: string) => (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.job !== "child" && !r.away && r.persona === null && r.death === null).sort((a, b) => (a.id < b.id ? -1 : 1));

describe("N62 migration after a fire", () => {
  it("burned-out free households leave for kin or a near place, tracked by id", () => {
    const w = world();
    const towns = [...w.live].map((id) => w.realm.settlements[id]!).filter((s) => !s.abandoned && !s.way && (s.kind === "town" || s.kind === "city" || s.kind === "capital") && w.store.people.livingCount(s.id) > 60).sort((a, b) => (a.id < b.id ? -1 : 1));
    expect(towns.length).toBeGreaterThan(0);
    const st = disastersOf(w.realm);
    let found: { d: ReturnType<typeof fire>; before: Map<string, string> } | undefined;
    for (let day = 5; day < 60 && !found; day++) {
      for (const s of towns) {
        const d = fire(w.realm, st, s, day, 2, { store: w.store, live: w.live });
        if ((d.houses ?? 0) < 2) continue;
        const before = new Map((w.store.people.loadSite(s.id, "full") as PersonRow[]).map((r) => [r.id, r.site]));
        fireMigrationDay(w.ctx, day + FIRE_LEAVE_AFTER(), w.live, () => undefined);
        if ((d.moved ?? []).length > 0) found = { d, before };
        break;
      }
    }
    expect(found, "a fire that sent households away").toBeDefined();
    const { d, before } = found!;
    // Done once: asking again changes nothing.
    const n = d.moved!.reduce((a, m) => a + m.ids.length, 0);
    fireMigrationDay(w.ctx, d.day + FIRE_LEAVE_AFTER() + 1, w.live, () => undefined);
    expect(d.moved!.reduce((a, m) => a + m.ids.length, 0)).toBe(n);
    expect(d.migrated).toBe(d.day + FIRE_LEAVE_AFTER());
    // Every one is a row that lived in the burned place's burned homes, and is now away on the road or living in the place they went to.
    for (const m of d.moved!) {
      expect(w.realm.settlements[m.to]).toBeDefined();
      expect(m.to).not.toBe(d.site);
      expect(m.ids.length).toBeGreaterThan(0);
      for (const id of m.ids) {
        expect(before.get(id)).toBe(d.site);
        const r = w.store.people.get(id)!;
        expect(r.death).toBeNull();
        expect(r.site !== d.site || r.away !== null).toBe(true);
        // Only the free classes go; the bound stay.
        expect(["serf", "slave"]).not.toContain(r.cls);
      }
    }
    expect(w.realm.stats["fire_migrants"]).toBe(n);
    expect(w.realm.news.some((x) => x.at === d.site && x.text.includes("burned out of"))).toBe(true);
  });

  it("with nothing burned nobody goes", () => {
    const w = world();
    const s = [...w.live].map((id) => w.realm.settlements[id]!).find((x) => !x.abandoned && !x.way)!;
    const st = disastersOf(w.realm);
    st.list.push({ id: "ds-x", kind: "fire", site: s.id, day: 3, cause: "x", burned: [], houses: 0, dead: 0, ended: 3 });
    expect(fireMigrationDay(w.ctx, 6, w.live, () => undefined)).toBe(0);
  });
});

describe("N62 `burn` as an NPC choice", () => {
  /** A place with two grown people, the first holding two heavy grudges against the second, a hot head and no honesty. */
  function grudge() {
    const w = world();
    for (const id of [...w.live].sort()) {
      const rows = grown(w.store, id).filter((r) => !r.master_id && r.home !== null);
      if (rows.length < 4 || w.realm.settlements[id]!.abandoned) continue;
      const [me, them] = [rows[0]!, rows[1]!];
      w.store.people.update(me.id, { traits: JSON.stringify({ ...traitsOfRow(me), temper: 1, honesty: 0, bravery: 0.9 }) });
      addGrievance(w.store, { who: me.id, against: them.id, cause: "e:a", weight: 1, day: 1 });
      addGrievance(w.store, { who: me.id, against: them.id, cause: "e:b", weight: 1, day: 1 });
      return { ...w, site: id, me, them };
    }
    throw new Error("no place");
  }

  it("a vengeful townsperson burns the home of the one they hate: a fire naming them, an arson event, a grievance", () => {
    config.choice.only = ["burn"];
    const w = grudge();
    let did = 0;
    for (let day = 3; day < 40 && did === 0; day++) did = choiceDay(w.ctx, { site: w.site }, day, { keep: true }).deeds;
    expect(did).toBeGreaterThan(0);
    const fires = disastersOf(w.realm).list.filter((d) => d.kind === "fire" && d.arson?.by === w.me.id);
    expect(fires).toHaveLength(1);
    expect(fires[0]!.arson!.against).toBe(w.them.name);
    expect(fires[0]!.site).toBe(w.site);
    const ev = w.store.dumpTable("events").filter((e) => e.kind === "arson" && e.actor === w.me.id);
    expect(ev).toHaveLength(1);
    expect(String(ev[0]!.why)).toMatch(/grudge vs/);
    // Counted for whoever did it: with nothing else on the menu a second hot head of the place may have (more people choose since N109).
    expect(w.realm.stats["arson_by_choice"]).toBe(disastersOf(w.realm).list.filter((d) => d.arson).length);
    // Seen by someone, it is a crime before the law (an arson case, weight 5).
    expect(CRIME_EVENTS["arson"]).toBe("arson");
    expect(w.store.social.openAgainst(w.me.id).some((g) => g.who === w.them.id)).toBe(true);
    // And not again the next day: it cools down.
    const again = disastersOf(w.realm).list.filter((d) => d.arson?.by === w.me.id).length;
    for (let day = 40; day < 44; day++) choiceDay(w.ctx, { site: w.site }, day);
    expect(disastersOf(w.realm).list.filter((d) => d.arson?.by === w.me.id).length).toBe(again);
  });

  it("is not on the menu without the violence setting, without fires, or without a hard grudge; and it loses to the ordinary day", () => {
    const w = grudge();
    const base = (over: Partial<ChoiceCtx>): ChoiceCtx => ({
      who: w.me.id, name: w.me.name, kind: "townsperson", grain: "day", day: 5, hour: 12, site: w.site,
      habit: { activity: "work", place: "square" }, workPlace: "square", eatPlace: "inn", rank: 2,
      traits: { bravery: 0.5, temper: 0.5, honesty: 0.5, sociability: 0.5, forgiveness: 0.5, greed: 0.5, ambition: 0.5 },
      hunger: 0, fatigue: 0.2, mood: 0, money: 0, broke: false, stock: 0, festival: false, storm: false,
      present: [{ id: "x", name: "Odo", place: "square", rank: 2, hate: 1.2, trust: 0, affection: 0, fear: 0, protected: false, carries: false, suitable: false, sameFaction: false, sells: false, restless: false }],
      absent: [], gatherings: [], recruiter: false, wantsToLeave: false, violence: true, fires: true, last: {}, streak: null, fights: { place: 0, hour: 0 },
      ...over,
    });
    const burns = (c: ChoiceCtx) => menuFor(c).filter((o) => o.action === "burn");
    expect(burns(base({}))).toHaveLength(1);
    expect(burns(base({ violence: false }))).toHaveLength(0);
    expect(burns(base({ fires: false }))).toHaveLength(0);
    expect(burns(base({ present: [{ ...base({}).present[0]!, hate: 0.3 }] }))).toHaveLength(0);
    expect(burns(base({ fights: { place: 2, hour: 0 } }))).toHaveLength(0);
    // An ordinary person with that grudge doesn't do it; only a hot, dishonest, desperate one scores it above nothing.
    expect(burns(base({}))[0]!.score).toBeLessThan(0);
    const hard = base({ traits: { bravery: 0.9, temper: 1, honesty: 0, sociability: 0.5, forgiveness: 0, greed: 0.5, ambition: 0.5 }, hunger: 0.8, broke: true, mood: -2 });
    expect(burns(hard)[0]!.score).toBeGreaterThan(burns(base({}))[0]!.score + 0.5);
    expect(burns(hard)[0]!.parts.some(([l]) => l === "desperate")).toBe(true);
  });
});
