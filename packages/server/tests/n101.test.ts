import { afterEach, describe, expect, it, vi } from "vitest";
import { WorldStore } from "../src/game/db.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import type { Figure, Realm, War } from "../src/game/realm/types.js";
import { setTuning } from "../src/catalog/tuning.js";
import { config } from "../src/config.js";
import { estatesPart } from "../src/game/estates/state.js";
import { grown } from "../src/game/liveness/common.js";
import { ITEM_TIERS } from "../src/game/items.js";
import { jail } from "../src/game/law/trial.js";
import { policyAt } from "../src/game/realm/policy.js";
import { ruleOf } from "../src/game/rule/model.js";
import type { Army } from "../src/game/war/armies.js";
import { EVENT_KINDS } from "../src/game/events.js";
import { scCtx } from "../src/game/statecraft/ctx.js";
import { placeSc, statecraftPart } from "../src/game/statecraft/state.js";
import { wardsAt, wardsWeek } from "../src/game/statecraft/wards.js";
import { plotAt, plotsWeek } from "../src/game/statecraft/plots.js";
import { customWeek } from "../src/game/statecraft/custom.js";
import { envoysOf, envoysWeek } from "../src/game/statecraft/envoys.js";
import { campaignAt, electionsWeek } from "../src/game/statecraft/elections.js";
import { feudOf, feudsRealmWeek, feudsWeek } from "../src/game/statecraft/feuds.js";
import { progressRealmWeek, progressWeek } from "../src/game/statecraft/progress.js";
import { criedAt, edictsWeek } from "../src/game/statecraft/edicts.js";
import { mootsWeek } from "../src/game/statecraft/moots.js";
import { bastardsWeek, lineHair, trueLine } from "../src/game/statecraft/bastards.js";
import { siegeAt, siegesWeek } from "../src/game/statecraft/war/sieges.js";
import { companiesRealmWeek, companiesWeek, companyAt } from "../src/game/statecraft/war/companies.js";
import { footprintWeek } from "../src/game/statecraft/war/footprint.js";
import { errantRealmWeek, errantWeek, knightsAt } from "../src/game/statecraft/war/errant.js";
import { peaceRealmWeek, peaceWeek } from "../src/game/statecraft/war/peace.js";
import { desertersWeek } from "../src/game/statecraft/war/deserters.js";
import { gangsWeek } from "../src/game/statecraft/war/gangs.js";
import { statecraftDay } from "../src/game/statecraft/day.js";
import { localeStatecraft, statecraftTalkLines } from "../src/game/statecraft/view.js";

/**
 * N101, politics and war (plans/n101-politics-and-war.md). Each item is driven directly on a fresh realm with its people as rows, one part
 * of a place's week (or the realm's week) at a time; people are found by what they are, never by name. Rolls that are rare by design are
 * forced by their tuning knobs.
 */
vi.setConfig({ testTimeout: 120_000 });

const changed: string[] = [];
const knob = (k: string, v: number) => {
  changed.push(k);
  expect(setTuning({ key: `statecraft.${k}`, value: v }, 0, "test").ok).toBe(true);
};
afterEach(() => {
  for (const k of changed.splice(0)) setTuning({ key: `statecraft.${k}`, value: null }, 0, "test");
});

type R = ReturnType<typeof generateRealm>;
function world(seed = 1, pick?: (realm: R, store: WorldStore, id: string) => boolean, min = 120) {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  const site = Object.keys(realm.settlements)
    .sort()
    .find((id) => store.people.count(id) >= min && (!pick || pick(realm, store, id)))!;
  expect(site).toBeDefined();
  const rowsAt = (at: string) => (store.people.loadSite(at, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && !r.captive);
  return { realm, store, site, rowsAt, s: realm.settlements[site]! };
}
type W = ReturnType<typeof world>;
const ctx = (w: W, day: number, at = w.site) => scCtx(w.realm, w.store, w.realm.settlements[at]!, w.rowsAt(at), day);
const adults = (w: W, day = 14, at = w.site) => w.rowsAt(at).filter((r) => grown(r, day) && !r.figure && !r.persona && r.job !== "child");
const kinds = (w: W, kind: string) => w.store.recentEvents({ limit: 5000 }).filter((e) => e.kind === kind);
const purses = (w: W, coin: number, at = w.site) => {
  const e = estatesPart(w.realm);
  for (const r of w.rowsAt(at)) if (r.home !== null) e.purses[`hh:${at}:${r.home}`] = { coin, debt: 0, missed: 0, inc: 0, out: 0, rent: 0, tax: 0, week: 0 };
};
const traits = (w: W, r: PersonRow, t: { honesty?: number; bravery?: number }) =>
  w.store.people.update(r.id, { traits: JSON.stringify({ ambition: 0.5, loyalty: 0.5, greed: 0.5, bravery: t.bravery ?? 0.5, potential: ITEM_TIERS[0], ...(t.honesty !== undefined ? { honesty: t.honesty } : {}) }) });
const isCapital = (realm: R, id: string) => Object.values(realm.kingdoms).some((k) => !k.fallen && k.capital === id);
const kingdomOf = (w: W, at = w.site) => w.realm.kingdoms[w.realm.settlements[at]!.kingdom!]!;
const otherKingdom = (w: W, k: string) =>
  Object.values(w.realm.kingdoms)
    .filter((x) => x.id !== k && !x.fallen && w.realm.settlements[x.capital])
    .sort((a, b) => (a.id < b.id ? -1 : 1))[0]!;
const war = (w: W, attacker: string, defender: string, o: Partial<War> = {}): War => {
  const x: War = { id: `war_t_${w.realm.wars.length}`, attackers: [`k:${attacker}`], defenders: [`k:${defender}`], cause: "a test", start: 7, score: 0, battles: [], ...o };
  w.realm.wars.push(x);
  return x;
};
const army = (w: W, a: Partial<Army> & { war: string; party: Army["party"]; side: Army["side"] }, camp: Partial<NonNullable<Army["camp"]>> = {}): Army => {
  const x = { id: `army_t_${a.war}_${a.side}`, since: 7, levy: {}, raised: {}, status: "fighting", ...a, camp: { pos: { ...w.s.pos }, muster: w.site, target: w.site, supply: 5, morale: 50, marchDays: 0, arrived: true, ...camp } } as Army;
  w.realm.society = { ...(w.realm.society ?? {}), armies: [...((w.realm.society?.armies as Army[] | undefined) ?? []), x] };
  return x;
};
/** The courtiers of a crown, as plots.ts finds them. */
const courtiersOf = (realm: Realm, k: string): Figure[] =>
  Object.values(realm.figures)
    .filter((f) => f.alive && !f.talks && (f.role === "noble" || f.role === "lord") && !!f.home && realm.settlements[f.home]?.kingdom === k)
    .sort((a, b) => (a.id < b.id ? -1 : 1));

describe("N101 G5 hostages and wards", () => {
  it("a crown bound by treaty sends a noble child to the other's court; at war the ward is a hostage; at the peace they come home", () => {
    const w = world(1, (r, _s, id) => isCapital(r, id), 30);
    const k = kingdomOf(w);
    const k2 = otherKingdom(w, k.id);
    w.realm.treaties.push({ id: "tr_t", kind: "non_aggression", a: `k:${k.id}`, b: `k:${k2.id}`, since: 0, until: 99999, why: "a test" });
    const kid = w.rowsAt(w.site).find((r) => !r.figure && !r.persona)!;
    w.store.people.update(kid.id, { cls: "royal", born_day: 14 - 10 * config.daysPerYear });
    knob("ward", 1);
    wardsWeek(ctx(w, 14));
    const ward = Object.values(statecraftPart(w.realm).wards).find((x) => x.home === w.site)!;
    expect(ward).toBeDefined();
    const child = w.store.people.get(ward.id)!;
    expect(ward.status).toBe("ward");
    expect(w.store.people.get(child.id)!.away).toContain("ward");
    expect(wardsAt(w.realm, ward.host).some((x) => x.id === child.id)).toBe(true);
    expect(localeStatecraft(w.realm, ward.host, 14)!.wards!.some((x) => x.name === child.name)).toBe(true);
    expect(kinds(w, "ward-sent").length).toBe(1);
    knob("ward", 0);
    const x = war(w, k.id, ward.hostKingdom, { start: 15 });
    wardsWeek(ctx(w, 21));
    expect(ward.status).toBe("hostage");
    expect(kinds(w, "ward-hostage").length).toBe(1);
    expect(localeStatecraft(w.realm, ward.host, 21)!.wards!.find((y) => y.name === child.name)!.hostage).toBe(true);
    x.end = 22;
    wardsWeek(ctx(w, 28));
    expect(ward.status).toBe("home");
    expect(w.store.people.get(child.id)!.away).toBeNull();
  });
});

describe("N101 G6 plots at court", () => {
  const twoCourtiers = (realm: R, _s: WorldStore, id: string) => {
    const k = Object.values(realm.kingdoms).find((x) => !x.fallen && x.capital === id);
    return !!k && courtiersOf(realm, k.id).filter((f) => f.id !== k.ruler).length >= 2;
  };
  it("an ambitious, disloyal courtier plots (an N46 secret, whispers in the hall); the plot leaks and they flee by night", () => {
    const w = world(1, twoCourtiers, 1);
    const k = kingdomOf(w);
    const court = courtiersOf(w.realm, k.id).filter((f) => f.id !== k.ruler);
    for (const f of court) f.ambition = 0.2;
    const plotter = court[0]!;
    plotter.ambition = 0.99;
    plotter.loyalty = 0.1;
    knob("plot", 1);
    knob("plot_leak", 0);
    plotsWeek(ctx(w, 14));
    const p = plotAt(w.realm, w.site)!;
    expect(p).toBeDefined();
    expect(p.plotter).toBe(plotter.id);
    expect(w.store.records.get(p.secret!)).toBeDefined();
    expect(localeStatecraft(w.realm, w.site, 14)!.whispers).toBeDefined();
    expect(kinds(w, "court-plot").length).toBe(1);
    knob("plot_leak", 1);
    plotsWeek(ctx(w, 21));
    expect(p.end?.how).toBe("leaked");
    expect(kinds(w, "courtier-fled").length).toBe(1);
    expect(localeStatecraft(w.realm, w.site, 21)!.whispers!.fled).toBe(true);
  });
  it("a ripe plot strikes: a rival dies or a forged letter ruins them", () => {
    const w = world(1, twoCourtiers, 1);
    const k = kingdomOf(w);
    const court = courtiersOf(w.realm, k.id).filter((f) => f.id !== k.ruler);
    for (const f of court) f.ambition = 0.2;
    court[0]!.ambition = 0.99;
    court[0]!.loyalty = 0.1;
    knob("plot", 1);
    knob("plot_leak", 0);
    plotsWeek(ctx(w, 14));
    const p = plotAt(w.realm, w.site)!;
    p.strength = 10;
    knob("plot_strike", 1);
    plotsWeek(ctx(w, 21));
    expect(["struck", "ruined"]).toContain(p.end?.how);
    if (p.end?.how === "struck") expect(w.realm.figures[p.target]!.alive).toBe(false);
    expect(kinds(w, "plot-struck").length).toBe(1);
  });
});

describe("N101 G7 local custom against crown law", () => {
  it("a stubborn place forced to keep a new crown law: the lord loses support, the elders grumble, folk say it's not how we do it here", () => {
    const w = world(1, (realm, _s, id) => !!realm.settlements[id]!.kingdom && !isCapital(realm, id), 40);
    const k = kingdomOf(w);
    const pl = placeSc(w.realm, w.site);
    pl.crown = 0.2;
    k.policy = { ...(k.policy ?? {}), granary_law: { value: "kept", since: 10, why: "a test" } };
    const lord = w.s.leader ? w.realm.figures[w.s.leader] : undefined;
    const before = lord?.support ?? 0;
    customWeek(ctx(w, 14));
    expect(pl.defied?.law).toBe("granary_law");
    expect(pl.crown).toBeLessThan(0.5);
    if (lord?.alive) expect(lord.support ?? 0).toBeLessThan(before);
    expect(kinds(w, "custom-defied").length).toBe(1);
    expect(localeStatecraft(w.realm, w.site, 14)!.custom!.defied).toBe(true);
    const r = adults(w)[0]!;
    expect(statecraftTalkLines(w.realm, r, 15).some((l) => l.includes("That's not how we do it here"))).toBe(true);
  });
});

describe("N101 G10 envoys and embassies", () => {
  it("a capital sends an envoy with banners; the host's court receives them; the envoy comes home", () => {
    const w = world(1, (r, _s, id) => isCapital(r, id), 30);
    knob("envoy", 1);
    knob("insult", 0);
    knob("envoy_killed", 0);
    w.store.people.update(adults(w)[0]!.id, { job: "merchant" });
    envoysWeek(ctx(w, 14));
    const e = Object.values(statecraftPart(w.realm).envoys).find((x) => x.fromSite === w.site)!;
    expect(e).toBeDefined();
    expect(w.store.people.get(e.row!)!.away).toContain("envoy");
    expect(envoysOf(w.realm, w.site, 14).riding.length).toBeGreaterThan(0);
    expect(localeStatecraft(w.realm, w.site, 14)!.envoys!.riding[0]!.out).toBe(true);
    knob("envoy", 0);
    const row = e.row!;
    envoysWeek(ctx(w, e.arrives + 1, e.toSite));
    expect(e.fate).toBe("received");
    expect(statecraftPart(w.realm).ties.some((t) => t.a === e.from && t.b === e.to)).toBe(true);
    expect(localeStatecraft(w.realm, e.toSite, e.arrives + 1)!.envoys!.received).toBeDefined();
    envoysWeek(ctx(w, e.arrives + 2));
    expect(w.store.people.get(row)!.away).toBeNull();
  });
});

describe("N101 G11 elections and campaigns", () => {
  const council = (realm: R, _s: WorldStore, id: string) => {
    const k = Object.values(realm.kingdoms).find((x) => !x.fallen && x.capital === id);
    return !!k && Object.values(realm.figures).filter((f) => f.alive && !f.talks && f.home === id && f.life.stage !== "young" && !["bandit", "bandit chief", "beast", "rebel", "child", "apprentice", "adventurer"].includes(f.role)).length >= 2;
  };
  it("candidates speak in the square with a promise, households take colours; after the vote the winner's promise is remembered", () => {
    const w = world(1, council, 30);
    const k = kingdomOf(w);
    k.rule = { ...ruleOf(w.realm, k), form: "council", franchise: "all_free", seats: [], nextVote: 20 };
    electionsWeek(ctx(w, 14));
    const camp = campaignAt(w.realm, w.site)!;
    expect(camp).toBeDefined();
    expect(camp.candidates.length).toBeGreaterThanOrEqual(2);
    expect(placeSc(w.realm, w.site).speech).toBeDefined();
    expect(kinds(w, "campaign-speech").length).toBe(1);
    expect(localeStatecraft(w.realm, w.site, 14)!.speech).toBeDefined();
    k.rule = { ...k.rule, seats: [camp.candidates[0]!.id], nextVote: 400 };
    electionsWeek(ctx(w, 21));
    expect(camp.winner).toBe(camp.candidates[0]!.id);
    expect(camp.remembered?.promise).toBe(camp.candidates[0]!.promise);
    expect(statecraftTalkLines(w.realm, adults(w, 22)[0]!, 22).some((l) => l.includes("promised"))).toBe(true);
  });
});

describe("N101 G12 lords' private feuds", () => {
  it("two neighbouring lords fall out; retainers burn barns (nobody killed); after enough raids the crown steps in", () => {
    const w = world(1, undefined, 1);
    knob("feud", 1);
    feudsRealmWeek(w.realm, 7, new Set());
    const f = Object.values(statecraftPart(w.realm).feuds)[0]!;
    expect(f).toBeDefined();
    const at: W = { ...w, site: f.a, s: w.realm.settlements[f.a]! };
    adults(at, 14, f.a)
      .filter((r) => r.home !== null)
      .slice(0, 3)
      .forEach((r) => w.store.people.update(r.id, { job: "farmer" }));
    const dead = w.store.people.livingCount(f.a);
    knob("feud_raid", 1);
    feudsWeek(ctx(at, 14, f.a));
    const pl = placeSc(w.realm, f.a);
    expect(pl.burned.length).toBeGreaterThan(0);
    expect(pl.retainers).toBeDefined();
    expect(f.raids).toBe(1);
    expect(w.store.people.livingCount(f.a)).toBe(dead);
    expect(kinds(w, "barn-burned").length).toBeGreaterThan(0);
    expect(feudOf(w.realm, f.a)?.id).toBe(f.id);
    expect(localeStatecraft(w.realm, f.a, 14)!.burned.length).toBeGreaterThan(0);
    knob("feud", 0);
    f.raids = 3;
    feudsRealmWeek(w.realm, 21, new Set());
    expect(f.ended).toBe(21);
    expect(f.how).toContain("crown stepped in");
  });
});

describe("N101 G13 the ruler on progress", () => {
  it("a ruler at peace sets out round the towns and holds court where they come; petitions are heard", () => {
    const w = world(1, undefined, 1);
    w.realm.wars = [];
    knob("progress", 1);
    const away = progressRealmWeek(w.realm, 7);
    const p = Object.values(statecraftPart(w.realm).progress)[0]!;
    expect(p).toBeDefined();
    expect(away.has(p.k)).toBe(true);
    const at: W = { ...w, site: p.at, s: w.realm.settlements[p.at]! };
    progressWeek(ctx(at, 14, p.at));
    expect(p.held).toContain(p.at);
    expect(placeSc(w.realm, p.at).court).toBeDefined();
    expect(kinds(w, "royal-progress").length).toBe(1);
    expect(localeStatecraft(w.realm, p.at, 14)!.procession!.court).toBe(true);
  });
});

describe("N101 G14 laws from events", () => {
  it("a famine moves the crown to a granary law, cried in the square", () => {
    const w = world(1, (realm, _s, id) => !!realm.settlements[id]!.kingdom, 40);
    knob("edict", 4);
    w.s.hungrySince = 0;
    w.s.food = 20;
    edictsWeek(ctx(w, 14));
    expect(policyAt(w.realm, w.site, "granary_law", 15)).toBe("kept");
    expect(criedAt(w.realm, w.site, 15)?.words).toContain("granary");
    expect(kinds(w, "edict-cried").length).toBe(1);
    expect(localeStatecraft(w.realm, w.site, 15)!.cried).toBeDefined();
  });
});

describe("N101 G15 village moots", () => {
  it("a village gathers under the moot tree, chooses a reeve and shares out the common work", () => {
    const w = world(1, (realm, _s, id) => realm.settlements[id]!.kind === "village" || realm.settlements[id]!.kind === "hamlet", 20);
    knob("moot", 1);
    mootsWeek(ctx(w, 14));
    const pl = placeSc(w.realm, w.site);
    expect(pl.reeve).toBeDefined();
    expect(pl.moot!.crowd).toBeGreaterThanOrEqual(3);
    expect(kinds(w, "reeve-chosen").length).toBe(1);
    expect(kinds(w, "moot").length).toBe(1);
    pl.week = 14;
    expect(localeStatecraft(w.realm, w.site, 14)!.moot).toBeDefined();
  });
});

describe("N101 F4 children of affairs", () => {
  it("a grown child has their true father's look; the secret is out, and a high-born father owns them", () => {
    const w = world();
    const as = adults(w);
    const child = as.find((r) => r.home !== null)!;
    const father = as.find((r) => r.id !== child.id && r.home !== null && r.home !== child.home)!;
    const raised = as.find((r) => r.id !== child.id && r.id !== father.id)!;
    w.store.people.update(child.id, { father: father.id, claimed_father: raised.id });
    w.store.people.update(father.id, { cls: "noble" });
    w.store.records.put({ id: `sec:bastard:${child.id}`, kind: "secret", site: w.site, a: child.id, b: null, since: 1, status: "open", ended: null, data: { what: "bastard", about: child.id, others: [father.id], text: "a test", weight: 6 } });
    purses(w, 50);
    knob("likeness", 1);
    knob("recognise", 1);
    bastardsWeek(ctx(w, 14));
    expect(trueLine(w.realm, child.id)).toBe(father.name);
    const pl = placeSc(w.realm, w.site);
    expect(pl.likeness?.hair).toBe(lineHair(father.name));
    expect(pl.likeness?.owned).toBe(true);
    expect(kinds(w, "likeness-seen").length).toBe(1);
    expect(kinds(w, "child-recognised").length).toBe(1);
    pl.week = 14;
    expect(localeStatecraft(w.realm, w.site, 14)!.likeness!.owned).toBe(true);
  });
});

describe("N101 W1 sieges that take time", () => {
  it("the granary rations, the miners breach the wall; when the camp goes the town is sacked through the breach", () => {
    const w = world(1, (realm, _s, id) => !!realm.settlements[id]!.kingdom && !isCapital(realm, id), 40);
    w.realm.wars = [];
    const k = kingdomOf(w);
    const foe = otherKingdom(w, k.id);
    const x = war(w, foe.id, k.id);
    const a = army(w, { war: x.id, party: `k:${foe.id}`, side: "attackers" }, { siege: { site: w.site, since: 7 } });
    w.s.buildings.walls = 1;
    w.s.buildings.granary = 1;
    w.s.food = 50;
    w.s.treasury = 300;
    knob("mine", 1);
    siegesWeek(ctx(w, 14));
    const sg = siegeAt(w.realm, w.site)!;
    expect(sg).toBeDefined();
    expect(sg.breach).toBe(14);
    expect(w.s.food).toBeGreaterThanOrEqual(50);
    expect(kinds(w, "walls-breached").length).toBe(1);
    expect(localeStatecraft(w.realm, w.site, 14)!.siege!.breach).toBe(true);
    a.status = "disbanded";
    w.s.kingdom = foe.id;
    siegesWeek(ctx(w, 21));
    expect(sg.terms?.kind).toBe("sack");
    expect(w.s.treasury).toBeLessThan(300);
    expect(kinds(w, "siege-terms").length).toBe(1);
  });
});

describe("N101 W4 free companies", () => {
  it("a captain raises a named company in a time of war; it takes the richest crown's pay; unpaid, it plunders and the gates are barred", () => {
    const w = world(1, (realm, _s, id) => !!realm.settlements[id]!.kingdom && realm.settlements[id]!.kind !== "hamlet", 60);
    w.realm.wars = [];
    const k = kingdomOf(w);
    const foe = otherKingdom(w, k.id);
    war(w, foe.id, k.id);
    w.realm.settlements[k.capital]!.treasury = 1000;
    w.realm.settlements[foe.capital]!.treasury = 400;
    const as = adults(w);
    w.store.people.update(as[0]!.id, { job: "guard" });
    as.slice(1, 6).forEach((r) => w.store.people.update(r.id, { job: "labourer" }));
    knob("company", 1);
    companiesWeek(ctx(w, 14));
    const co = Object.values(statecraftPart(w.realm).companies).find((x) => x.home === w.site)!;
    expect(co).toBeDefined();
    expect(co.men.length).toBeGreaterThanOrEqual(3);
    expect(w.store.people.get(co.captain)!.away).toContain("company");
    expect(kinds(w, "company-hired").length).toBe(1);
    companiesRealmWeek(w.realm, 14);
    expect(co.employer).toBe(`k:${k.id}`);
    expect(co.coin).toBeGreaterThan(0);
    delete co.employer;
    delete co.paidTo;
    co.at = w.site;
    co.arrived = 14;
    w.s.buildings.walls = 1;
    purses(w, 50);
    knob("company_plunder", 1);
    companiesWeek(ctx(w, 21));
    expect(co.plundered).toBe(1);
    expect(placeSc(w.realm, w.site).barred).toBe(28);
    const v = localeStatecraft(w.realm, w.site, 21)!;
    expect(v.company!.plunder).toBe(true);
    expect(v.barred).toBe(true);
    expect(companyAt(w.realm, w.site)?.id).toBe(co.id);
  });
});

describe("N101 W5 war's footprint", () => {
  it("an enemy camp by a place burns its fields; its stores fall; some flee as refugees", () => {
    const w = world(1, (realm, _s, id) => !!realm.settlements[id]!.kingdom, 60);
    w.realm.wars = [];
    const k = kingdomOf(w);
    const foe = otherKingdom(w, k.id);
    const x = war(w, foe.id, k.id);
    army(w, { war: x.id, party: `k:${foe.id}`, side: "attackers" });
    w.s.food = 60;
    knob("scorch", 1);
    footprintWeek(ctx(w, 14));
    const pl = placeSc(w.realm, w.site);
    expect(pl.scorched).toBe(35);
    expect(w.s.food).toBeLessThan(60);
    expect(kinds(w, "fields-burned").length).toBe(1);
    expect(localeStatecraft(w.realm, w.site, 14)!.scorched).toBe(true);
    if (pl.refugees) expect(pl.refugees.n).toBeGreaterThan(0);
  });
});

describe("N101 W6 knights errant", () => {
  it("a landless knight takes to the road with a squire, rides for a tourney, and comes home with renown", () => {
    const w = world(1, (realm, _s, id) => realm.settlements[id]!.roads.some((n) => !realm.settlements[n]!.way), 60);
    const knight = adults(w).find((r) => r.born_day > 14 - 35 * config.daysPerYear)!;
    w.store.people.update(knight.id, { job: "knight" });
    knob("errant", 1);
    knob("wed", 0);
    errantWeek(ctx(w, 14));
    const kn = Object.values(statecraftPart(w.realm).knights).find((x) => x.home === w.site)!;
    expect(kn).toBeDefined();
    expect(w.store.people.get(kn.id)!.away).toContain("errant");
    expect(kinds(w, "knight-errant").length).toBe(1);
    const other = w.s.roads.filter((n) => !w.realm.settlements[n]!.way).sort()[0]!;
    (w.realm as { leisure?: unknown }).leisure = { events: [{ kind: "tournament", site: other, day: 30 }], log: [], done: {} };
    errantRealmWeek(w.realm, 21);
    expect(kn.at).toBe(other);
    expect(knightsAt(w.realm, other).length).toBe(1);
    const v = localeStatecraft(w.realm, other, 21)!;
    expect(v.knights).toBe(1);
    expect(v.tourney).toBe(true);
    errantWeek(ctx(w, 28, other));
    expect(kn.tourneys).toBe(1);
    knob("errant", 0);
    kn.since = 35 - 21 * 7;
    errantWeek(ctx(w, 35));
    expect(kn.ended).toBe(35);
    expect(w.store.people.get(kn.id)!.away).toBeNull();
  });
});

describe("N101 W8 after the war", () => {
  it("a peace sealed by marriage; a raided place rebuilds; its prisoners come home; a town that changed hands talks of it", () => {
    const w = world(1, (realm, _s, id) => !!realm.settlements[id]!.kingdom, 60);
    w.realm.wars = [];
    const k = kingdomOf(w);
    const foe = otherKingdom(w, k.id);
    const x = war(w, foe.id, k.id, { start: 1, end: 10, winner: "defenders" });
    knob("peace_marriage", 1);
    peaceRealmWeek(w.realm, 14);
    expect(statecraftPart(w.realm).peace[x.id]?.marriage).toBeDefined();
    expect(w.realm.treaties.some((t) => t.kind === "marriage_alliance" && [t.a, t.b].includes(`k:${k.id}`) && [t.a, t.b].includes(`k:${foe.id}`))).toBe(true);
    w.s.lastRaided = 5;
    w.s.treasury = 100;
    const back = adults(w)[3]!;
    w.store.records.put({ id: "prisoner:test", kind: "prisoner", site: w.site, a: back.id, b: null, since: 5, status: "exchanged", ended: 12, data: {} });
    peaceWeek(ctx(w, 14));
    const pl = placeSc(w.realm, w.site);
    expect(pl.rebuild).toBeGreaterThan(14);
    expect(pl.returned?.n).toBe(1);
    expect(kinds(w, "rebuilt").length).toBe(1);
    expect(kinds(w, "prisoners-exchanged").length).toBe(1);
    pl.week = 14;
    const v = localeStatecraft(w.realm, w.site, 15)!;
    expect(v.rebuild).toBe(true);
    expect(v.returned).toBe(1);
    pl.mixed = { until: 9999, from: foe.id };
    expect(statecraftTalkLines(w.realm, adults(w, 15)[0]!, 15).some((l) => l.includes("Half the town"))).toBe(true);
  });
});

describe("N101 W10 deserters and scouts", () => {
  it("a soldier of a hungry camp slinks home; an army with no scouts blunders and loses heart", () => {
    const w = world(1, (realm, _s, id) => !!realm.settlements[id]!.kingdom, 60);
    w.realm.wars = [];
    const k = kingdomOf(w);
    const foe = otherKingdom(w, k.id);
    const x = war(w, k.id, foe.id);
    const a = army(w, { war: x.id, party: `k:${k.id}`, side: "attackers" }, { supply: 0, morale: 20, muster: w.site });
    const r = adults(w)[2]!;
    traits(w, r, { bravery: 0, honesty: 0.9 });
    w.store.people.update(r.id, { away: JSON.stringify({ journey: a.id, since: 7, purpose: "war", returns: true }) });
    w.store.records.put({ id: `soldier:${r.id}:${x.id}`, kind: "soldier", site: w.site, a: r.id, b: a.id, since: 7, status: "serving", ended: null, data: { army: a.id, war: x.id, home: w.site, rank: "levy", joined: 7, how: "levy", battles: 0, status: "serving" } });
    knob("desert", 1);
    desertersWeek(ctx(w, 14));
    expect(w.store.records.get<{ status: string }>(`soldier:${r.id}:${x.id}`)!.data.status).toBe("deserted");
    expect(w.store.people.get(r.id)!.away).toBeNull();
    const pl = placeSc(w.realm, w.site);
    expect(pl.deserters?.n).toBe(1);
    expect(kinds(w, "deserted").length).toBe(1);
    expect(statecraftPart(w.realm).scouted[a.id]).toBe(14);
    expect(a.camp!.morale).toBeLessThan(20);
    pl.week = 14;
    expect(localeStatecraft(w.realm, w.site, 14)!.deserters).toBe(1);
  });
});

describe("N101 W11 prisoners at work", () => {
  it("convicts in the gaol work in chains under guard on the place's works", () => {
    const w = world();
    const as = adults(w);
    jail(w.store, as[0]!, 100, 10, "theft");
    jail(w.store, as[1]!, 100, 10, "theft");
    gangsWeek(ctx(w, 14));
    const pl = placeSc(w.realm, w.site);
    expect(pl.gang?.n).toBeGreaterThanOrEqual(2);
    expect(kinds(w, "chain-gang").length).toBe(1);
    pl.week = 14;
    expect(localeStatecraft(w.realm, w.site, 14)!.gang).toBeGreaterThanOrEqual(2);
  });
});

describe("N101 the realm's day, events, switch", () => {
  it("runs the realm's and each place's week without error and keeps its event kinds known", () => {
    for (const k of ["ward-sent", "court-plot", "custom-defied", "envoy-received", "campaign-speech", "barn-burned", "royal-progress", "edict-cried", "moot", "likeness-seen", "walls-breached", "company-hired", "fields-burned", "knight-errant", "rebuilt", "scouted", "chain-gang"]) expect(EVENT_KINDS).toContain(k);
    const w = world();
    for (let d = 7; d <= 21; d++) statecraftDay(w.realm, w.store, d);
    expect(statecraftPart(w.realm).places).toBeDefined();
    expect(config.society.statecraft).toBe(true);
  });
});
