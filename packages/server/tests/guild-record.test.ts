import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { AMBITION_DEFAULTS } from "../src/store/careerStore.js";
import { adventurersGuild, recordOf, recordProgress, recordQualifies } from "../src/game/ambition/record.js";
import { mayStand, type Seat } from "../src/game/ambition/seats.js";
import { rivalsOf } from "../src/game/ambition/words.js";
import { CROWD, TOWN } from "../src/game/office/appoint.js";

/**
 * An adventurers' guild's seats and posts go by a record of jobs and grade (ambition/record.ts); nobody is their own rival; an officer's
 * seat is read as an officer's seat (its id ends in a number).
 */
vi.setConfig({ testTimeout: 300_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.market = true;
});

const seat = (kind: "guild_officer" | "guild_master", fac: string): Seat => ({ id: kind === "guild_master" ? `g:${fac}:x:master` : `g:${fac}:x:officer:1`, site: "x", kind, faction: fac, title: "t", rule: "vote", record: true });

describe("a record of jobs and grade", () => {
  it("an F with no jobs qualifies for nothing; jobs at grade E make an officer; a veteran's grade stands on the first day only", () => {
    expect(recordQualifies({ g: "F", done: 0 }, "officer")).toBe(false);
    expect(recordQualifies({ g: "F", done: 0 }, "officer", true)).toBe(false);
    expect(recordQualifies({ g: "F", done: 10 }, "officer")).toBe(false);
    expect(recordQualifies({ g: "E", done: 3 }, "officer")).toBe(true);
    expect(recordQualifies({ g: "E", done: 3 }, "master")).toBe(false);
    expect(recordQualifies({ g: "D", done: 0 }, "officer")).toBe(false);
    expect(recordQualifies({ g: "D", done: 0 }, "officer", true)).toBe(true);
    expect(recordQualifies({ g: "C", done: 0 }, "master", true)).toBe(true);
    expect(recordProgress({ g: "F", done: 0 }, "officer")).toBe(0);
    expect(recordProgress({ g: "F", done: 9 }, "officer")).toBeLessThan(1);
    expect(recordProgress({ g: "E", done: 3 }, "officer")).toBe(1);
  });

  it("mayStand holds an adventurers' guild's seats to the record, on the first day and after", () => {
    const realm = generateRealm(1, 1);
    const store = new WorldStore(":memory:");
    materialisePeople(realm, store.people, 1);
    const fac = Object.values(realm.factions).find((f) => adventurersGuild(realm, f.id))!;
    const site = fac.seat!;
    const rows = store.people.loadSite(site, "full") as PersonRow[];
    const r = { ...rows.find((x) => x.job !== "child" && x.job !== "elder" && (x.skill ?? 0) >= 0)!, faction: fac.id, skill: 4, born_day: -40 * config.daysPerYear };
    const amb = { who: r.id, kind: "guild_seat", target: fac.id, progress: 1, since: 1, step: 0, ...AMBITION_DEFAULTS };
    const kind = realm.settlements[site]!.kind;
    expect(mayStand(seat("guild_officer", fac.id), r, null, [], 2, kind, false, () => ({ g: "F", done: 0 }))).toBe(false);
    expect(mayStand(seat("guild_officer", fac.id), r, null, [], 2, kind, false, () => ({ g: "D", done: 0 }))).toBe(true);
    expect(mayStand(seat("guild_officer", fac.id), r, amb, [], 30, kind, true, () => ({ g: "F", done: 0 }))).toBe(false);
    expect(mayStand(seat("guild_officer", fac.id), r, amb, [], 30, kind, true, () => ({ g: "E", done: 4 }))).toBe(true);
    expect(mayStand(seat("guild_master", fac.id), r, null, [], 2, kind, false, () => ({ g: "D", done: 0 }))).toBe(false);
  });

  it("nobody who holds the officer's seat is listed as their own rival", () => {
    const realm = generateRealm(1, 1);
    const store = new WorldStore(":memory:");
    materialisePeople(realm, store.people, 1);
    const fac = Object.values(realm.factions).find((f) => adventurersGuild(realm, f.id))!;
    const site = fac.seat!;
    const r = (store.people.loadSite(site, "full") as PersonRow[]).find((x) => x.job !== "child")!;
    store.careers.startJob(r.id, `seat:g:${fac.id}:${site}:officer:1`, site, 2);
    const amb = { who: r.id, kind: "guild_seat", target: fac.id, progress: 1, since: 1, step: 0, ...AMBITION_DEFAULTS };
    expect(rivalsOf(store, r, amb).map((x) => x.id)).not.toContain(r.id);
  });

  it("in a new world, no adventurers' guild post is held by someone without a record", () => {
    for (const seed of [1, 2]) {
      const realm = generateRealm(seed, 1);
      const store = new WorldStore(":memory:");
      materialisePeople(realm, store.people, 1);
      for (const o of Object.values(realm.offices ?? {})) {
        if (!o.inst.startsWith("f:") || !o.post.startsWith("master:") || !adventurersGuild(realm, o.inst.slice(2))) continue;
        if (!o.holder || o.holder === CROWD || o.holder === TOWN) continue;
        const rec = o.row ? recordOf(realm, store, store.people.get(o.holder)!) : recordOf(realm, store, { id: o.holder, figure: o.holder });
        expect(recordQualifies(rec, "officer", true)).toBe(true);
      }
    }
  });
});
