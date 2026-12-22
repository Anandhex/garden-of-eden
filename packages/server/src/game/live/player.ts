import type { SocietyAction } from "@garden-of-eden/shared";
import type { PlayerState } from "../../npc/types.js";
import { siteMap } from "../../web/sites.js";
import { easeGrievances, addGrievance } from "../chatter/grievance.js";
import { adjustRel } from "../chatter/rel.js";
import { check, type Rng } from "../dice.js";
import { recordEvent } from "../events.js";
import { eventRef } from "../gossip/refs.js";
import type { LifeCtx } from "../people/step.js";
import type { SavedWorld } from "../save.js";
import { peekLive, type LivePlace, type LiveScene } from "./model.js";
import { BATTLE_OPS, battleAct, battleOffers } from "./battle.js";
import { callAct, callOffers } from "./callers.js";
import { REACHES, trapped } from "./tick.js";
import { wordsOf } from "./words.js";

/** The player steps in (N108): between two people at each other's throats, or into the line of buckets at a fire. */
export interface LiveOut {
  ok: boolean;
  lines: string[];
  minutes?: number;
}

const no = (line: string): LiveOut => ({ ok: false, lines: [line] });
const reach = (p: { x: number; y: number }, at: { x: number; y: number }, d = REACHES): boolean => Math.abs(p.x - at.x) <= d && Math.abs(p.y - at.y) <= d;

/** The scenes going on now that the player could walk into. */
export function scenesNear(ctx: LifeCtx, world: SavedWorld, site: string): LiveScene[] {
  const lv = peekLive(ctx.realm);
  const at = world.position;
  if (!lv || lv.day !== world.day || !at || world.player.road || world.player.inside) return [];
  const now = world.hour * 60 + (world.minute ?? 0);
  return (lv.places[site]?.scenes ?? []).filter((s) => s.state === "on" && s.deeds && !s.stepped && s.until! > now && s.spot && reach(at, s.spot));
}

function fireNear(ctx: LifeCtx, world: SavedWorld, site: string): { place: LivePlace; building: number } | null {
  const lv = peekLive(ctx.realm);
  const place = lv && lv.day === world.day ? lv.places[site] : undefined;
  const at = world.position;
  const s = ctx.realm.settlements[site];
  if (!place?.fire || place.fire.hour < 0 || !at || !s || world.player.road || world.player.inside) return null;
  const bs = siteMap(s, "village", ctx.realm).buildings;
  const i = Object.keys(place.fire.lit).map(Number).find((k) => {
    const b = bs[k];
    return b && at.x >= b.x - 5 && at.x <= b.x + b.w + 4 && at.y >= b.y - 5 && at.y <= b.y + b.h + 4;
  });
  return i === undefined ? null : { place, building: i };
}

/** What the player can do about what is going on beside them, as buttons on the screen. */
export function liveOffers(ctx: LifeCtx, world: SavedWorld, site: string): { text: string; actions: SocietyAction[] } | null {
  const name = (id: string | undefined) => (id ? (ctx.store.people.get(id)?.name ?? "someone") : "someone");
  const first = (id: string | undefined) => name(id).split(" ")[0]!;
  const s = ctx.realm.settlements[site];
  const war = s && peekLive(ctx.realm)?.places[site]?.battle ? battleOffers(ctx, world, site, siteMap(s, "village", ctx.realm)) : null;
  if (war) return war;
  const f = fireNear(ctx, world, site);
  if (f) {
    const seed = ctx.realm.seed;
    const cry = trapped(seed, site, world.day, f.building) && f.place.fire!.saved === 0;
    return {
      text: cry ? "The fire is roaring, and someone inside is shouting." : "The fire is roaring. They need more hands on the buckets.",
      actions: [
        { id: "live:buckets", label: "Join the bucket line", op: "livebuckets", enabled: true, why: "Half an hour of hauling water. More hands put it out sooner" },
        ...(cry ? [{ id: "live:rescue", label: "Go in for them", op: "liverescue", enabled: true, danger: true, why: "You will be burned. They will die otherwise" }] : []),
      ],
    };
  }
  const sc = scenesNear(ctx, world, site)[0];
  if (!sc || !wordsOf(sc).hot) return callOffers(ctx, world, site);
  const args = { scene: sc.id };
  // Two of the same first name are told apart by the whole of it.
  const same = first(sc.who) === first(sc.target);
  const [doer, other] = [sc.who, sc.target].map((id) => (same ? name(id) : first(id)));
  if (sc.action === "steal") return { text: `${name(sc.who)}'s hand is at ${name(sc.target)}'s belt.`, actions: [{ id: "live:thief", label: "Shout “Thief!”", op: "livethief", args, enabled: true, why: `${first(sc.who)} will know who called out` }] };
  return {
    text: `${name(sc.who)} is ${wordsOf(sc).doing} ${name(sc.target)}.`,
    actions: [
      { id: "live:part", label: "Step between them", op: "livepart", args, enabled: true, why: sc.action === "attack" ? "Pull them apart by strength; you may take a blow" : "Talk them both down" },
      { id: "live:for", label: `Stand by ${other}`, op: "liveside", args: { ...args, who: sc.target! }, enabled: true, why: `Face ${doer} down. They won't thank you` },
      ...(sc.action === "burn" ? [] : [{ id: "live:against", label: `Back ${doer}`, op: "liveside", args: { ...args, who: sc.who }, enabled: true, why: `${other} won't forget it` }]),
    ],
  };
}

export const LIVE_OPS = new Set(["livepart", "liveside", "livethief", "livebuckets", "liverescue", "liveanswer", ...BATTLE_OPS]);

export function liveAct(ctx: LifeCtx, world: SavedWorld, site: string, op: string, args: Record<string, unknown>, rng: Rng): LiveOut {
  const p = world.player;
  if (BATTLE_OPS.has(op)) return battleAct(ctx, world, site, op, args, rng, ctx.realm.settlements[site] ? siteMap(ctx.realm.settlements[site]!, "village", ctx.realm) : null);
  if (op === "liveanswer") return callAct(ctx, world, site, String(args.how ?? ""), rng);
  if (op === "livebuckets" || op === "liverescue") return atTheFire(ctx, world, site, op, p, rng);
  const sc = scenesNear(ctx, world, site).find((s) => s.id === args.scene);
  if (!sc || !sc.target) return no("It's over; they've gone their ways.");
  const { store } = ctx;
  const day = world.day;
  const now = world.hour * 60 + (world.minute ?? 0);
  const a = store.people.get(sc.who);
  const b = store.people.get(sc.target);
  if (!a || !b) return no("They've gone.");
  const seen = [...new Set([a.id, b.id, ...(sc.watching ?? []).map((l) => l.id)])];
  const words = wordsOf(sc);
  const note = (kind: "stepped-in" | "threatened", target: string, details: string, importance: number) => {
    const e = recordEvent(world, { kind, actor: "player", target, details, importance, witnesses: seen });
    return eventRef(e.id);
  };
  const end = () => {
    sc.stepped = op;
    sc.until = Math.min(sc.until!, now + 1);
  };
  const hurt = (share: number): number => {
    const n = Math.min(Math.max(1, Math.round(p.maxHp * share)), Math.max(0, p.hp - 1));
    p.hp -= n;
    return n;
  };

  if (op === "livethief") {
    const deed = sc.deeds![0]!;
    note("stepped-in", b.id, `You called out when ${a.name} had a hand on ${b.name}'s purse`, 4);
    adjustRel(store, b.id, "player", { trust: 10, affection: 6, respect: 5 }, day);
    adjustRel(store, a.id, "player", { affection: -15, trust: -8 }, day);
    addGrievance(store, { who: a.id, against: "player", cause: `thief:${sc.id}`, weight: 0.4, day });
    const { coin: _c, ...rest } = deed;
    sc.deeds = [{ ...rest, kind: "theft-caught", details: `${a.name} was caught stealing from ${b.name}`, importance: 4, onTarget: { trust: -20, respect: -10 }, onActor: { respect: -3 }, grievance: 0.45, witnesses: seen.filter((x) => x !== a.id && x !== b.id) }];
    end();
    return { ok: true, minutes: 1, lines: [`“Thief!” ${a.name} snatches the hand back and runs into the arms of the people who turned round. ${b.name} feels for the purse, and finds it, and looks at you.`] };
  }

  if (op === "livepart") {
    const force = sc.action === "attack" || sc.action === "burn";
    // Words for a quarrel, arms for a fight; it is harder with someone who has waited a long time for this.
    const roll = check(rng, force ? p.attributes.strength : p.attributes.charisma, sc.action === "revenge" ? 14 : 11, Math.floor((p.renown ?? 0) / 25));
    if (roll.success) {
      note("stepped-in", b.id, `You stepped between ${a.name} and ${b.name} and sent them both home`, 4);
      easeGrievances(store, a.id, b.id, 0.4, day);
      easeGrievances(store, b.id, a.id, 0.4, day);
      adjustRel(store, b.id, "player", { trust: 8, affection: 6, respect: 8 }, day);
      adjustRel(store, a.id, "player", { trust: 2, respect: 6 }, day);
      sc.deeds = [];
      end();
      p.renown = Math.min(100, (p.renown ?? 0) + 1);
      return { ok: true, minutes: 2, lines: [force ? `You get an arm round ${a.name} and drag them off. They struggle, and then they don't. ${b.name} is shaking, but whole.` : `You step between them. “Not here. Not like this.” ${a.name} looks at the ring of faces, breathes out, and turns away. ${b.name} nods to you.`] };
    }
    const n = force ? hurt(0.1) : 0;
    note("stepped-in", b.id, `You tried to part ${a.name} and ${b.name}, and could not`, 2);
    adjustRel(store, b.id, "player", { trust: 4, affection: 3 }, day);
    adjustRel(store, a.id, "player", { affection: -4 }, day);
    sc.stepped = op;
    return { ok: true, minutes: 1, lines: [force ? `You catch an elbow in the face for your trouble (-${n} HP). ${a.name} doesn't even look round.` : `“This is none of yours,” says ${a.name}, and shoves past your arm. It goes on over your shoulder.`] };
  }

  // liveside
  const forB = args.who === b.id;
  const [friend, foe] = forB ? [b, a] : [a, b];
  adjustRel(store, friend.id, "player", { trust: 10, affection: 9, respect: 5 }, day);
  adjustRel(store, foe.id, "player", { trust: -8, affection: -14, fear: 6 }, day);
  const ref = note("threatened", foe.id, `You stood with ${friend.name} against ${foe.name}`, 4);
  addGrievance(store, { who: foe.id, against: "player", cause: ref, weight: 0.35, day });
  if (!forB) {
    // Backed by a stranger, it goes harder with the other one.
    sc.deeds = sc.deeds!.map((d) => ({ ...d, details: `${d.details}, with a stranger at their back`, grievance: Math.min(1, (d.grievance ?? 0.2) * 1.4) }));
    end();
    return { ok: true, minutes: 2, lines: [`You plant yourself beside ${a.name}. ${b.name} looks from one of you to the other, and all the fight goes out of them.`] };
  }
  const roll = check(rng, Math.max(p.attributes.strength, p.attributes.charisma), sc.action === "attack" || sc.action === "revenge" ? 12 : 9, Math.floor((p.renown ?? 0) / 25));
  if (!roll.success) {
    const n = sc.action === "attack" || sc.action === "revenge" ? hurt(0.12) : 0;
    sc.stepped = op;
    return { ok: true, minutes: 1, lines: [`You stand by ${b.name}, but ${a.name} is past caring who else is there${n > 0 ? `, and swings at you both (-${n} HP)` : ""}.`] };
  }
  sc.deeds = [];
  end();
  return { ok: true, minutes: 2, lines: [`You stand by ${b.name} and say nothing at all. ${a.name} stops ${words.doing.startsWith("having") ? "mid-word" : "short"}, spits, and walks off. “I'll remember your face.”`] };
}

function atTheFire(ctx: LifeCtx, world: SavedWorld, site: string, op: string, p: PlayerState, rng: Rng): LiveOut {
  const near = fireNear(ctx, world, site);
  if (!near) return no("There's no fire here to fight.");
  const f = near.place.fire!;
  const grateful = (k: number) => {
    for (const r of ctx.store.people.loadSite(site, "full")) {
      const row = r as { id: string; home?: number | null; death: unknown };
      if (row.death === null && row.home === near.building) adjustRel(ctx.store, row.id, "player", { trust: 6 * k, affection: 6 * k, respect: 5 * k }, world.day);
    }
    for (const id of f.line ?? []) adjustRel(ctx.store, id, "player", { respect: 3, trust: 2 }, world.day);
  };
  if (op === "livebuckets") {
    f.hands += 1 + Math.max(0, Math.round((p.attributes.strength - 10) / 4));
    f.helped++;
    if (f.helped === 1) {
      recordEvent(world, { kind: "stepped-in", actor: "player", target: "", details: `You carried water at the fire in ${ctx.realm.settlements[site]?.name ?? "the place"}`, importance: 4, witnesses: f.line ?? [] });
      p.renown = Math.min(100, (p.renown ?? 0) + 1);
      grateful(1);
    }
    return { ok: true, minutes: 30, lines: ["You take your place between two strangers. Full bucket left, empty bucket right, until your arms are somebody else's."] };
  }
  if (!trapped(ctx.realm.seed, site, world.day, near.building) || f.saved > 0) return no("There is nobody left inside.");
  const n = Math.min(Math.round(p.maxHp * 0.25), Math.max(0, p.hp - 1));
  p.hp -= n;
  const roll = check(rng, Math.max(p.attributes.endurance, p.attributes.agility), 9);
  if (!roll.success) return { ok: true, minutes: 5, lines: [`You get as far as the stairs. The smoke has hands of its own, and it puts you out again on your knees (-${n} HP).`] };
  f.saved++;
  recordEvent(world, { kind: "stepped-in", actor: "player", target: "", details: `You went into a burning house in ${ctx.realm.settlements[site]?.name ?? "the place"} and brought someone out`, importance: 7, witnesses: f.line ?? [] });
  p.renown = Math.min(100, (p.renown ?? 0) + 4);
  grateful(3);
  return { ok: true, minutes: 5, lines: [`You go in low, with your sleeve across your mouth, and come out with someone over your shoulder (-${n} HP). For a moment nobody says anything. Then everybody does.`] };
}
