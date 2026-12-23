import type { CrowdCast, CrowdDay, CrowdSim, SocietyAction } from "@garden-of-eden/shared";
import { layStage, type Stage, type StageMap } from "@garden-of-eden/shared/view";
import type { PersonRow } from "../../store/peopleStore.js";
import { adjustRel } from "../chatter/rel.js";
import { check, streamFor, type Rng } from "../dice.js";
import { recordEvent } from "../events.js";
import { pickCasualties } from "../people/casualties.js";
import type { LifeCtx } from "../people/step.js";
import { handsFrom } from "../realm/crowd.js";
import { battleDay } from "../realm/diplomacy.js";
import { withLivePlaces } from "../realm/military.js";
import type { SavedWorld } from "../save.js";
import { armiesAtField, sideName, soldiersAt } from "../war/march.js";
import { peekLive, type LiveBattle, type LivePlace } from "./model.js";
import type { LiveOut } from "./player.js";

/**
 * A battle at its hour (N110; everywhere since N121): warsDay leaves it for the time of day, and the player may be there. The attackers come out
 * of their camp and draw up before the place, the soldiers holding it and its own fighting folk come out to meet them, everyone else bars
 * the door, and for an hour the lines stand against each other. The fight is then settled by the same rules (`battleDay`), with what the
 * player did in it weighed in; the dead lie where they fell until the day is over.
 */

/** Minutes the sides take to draw up, and how long the lines stand. */
export const FORMING = 45;
export const FIGHTING = 60;
/** Those of the place who come out to hold it. */
const MILITIA = 16;
const MILITIA_JOBS = ["guard", "knight", "adventurer", "hunter", "smith", "farmer", "labourer"];
/** How near the player must be to have a part in it. */
const NEAR = 16;

const stages = new WeakMap<object, Stage>();
const stageOfMap = (map: StageMap): Stage => stages.get(map) ?? (stages.set(map, layStage(map)), stages.get(map)!);

export interface Ground {
  camp: { x: number; y: number };
  field: { x: number; y: number };
}
/** Where an army camps outside a place, and the ground it fights on between its camp and the houses. */
export function groundOf(map: StageMap): Ground | null {
  const s = stageOfMap(map).spots;
  const mid = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
  if (s.siege && s.battle) return { camp: mid(s.siege), field: mid(s.battle) };
  // A hamlet with no room laid out for a camp: they stand at its edge.
  return map.w > 24 ? { camp: { x: map.w - 6, y: map.h >> 1 }, field: { x: map.w - 14, y: map.h >> 1 } } : null;
}

/** Tiles people can stand on near a point, nearest first. */
function standing(sim: CrowdSim, at: { x: number; y: number }, r: number): Array<{ x: number; y: number }> {
  const out: Array<{ x: number; y: number }> = [];
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (sim.stands(at.x + dx, at.y + dy)) out.push({ x: at.x + dx, y: at.y + dy });
  return out.sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y) || a.y - b.y || a.x - b.x);
}

/** The two lines: each side's places in order, the front ranks face to face. */
function lines(sim: CrowdSim, g: Ground): { attackers: Array<{ x: number; y: number }>; defenders: Array<{ x: number; y: number }>; face: "n" | "e" | "s" | "w" } {
  const dx = g.camp.x - g.field.x;
  const dy = g.camp.y - g.field.y;
  const wide = Math.abs(dx) >= Math.abs(dy);
  const sign = (wide ? dx : dy) >= 0 ? 1 : -1;
  const attackers: Array<{ x: number; y: number }> = [];
  const defenders: Array<{ x: number; y: number }> = [];
  // Along the way they face, how far behind their own front; across it, how far from the middle of the line.
  const deep = (t: { x: number; y: number }) => (wide ? t.x - g.field.x : t.y - g.field.y) * sign;
  const across = (t: { x: number; y: number }) => Math.abs(wide ? t.y - g.field.y : t.x - g.field.x);
  for (const t of standing(sim, g.field, 11)) (deep(t) > 0 ? attackers : defenders).push(t);
  const order = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(deep(a) - 0.5) - Math.abs(deep(b) - 0.5) || across(a) - across(b) || a.y - b.y || a.x - b.x;
  // Attackers look from their camp toward the place.
  return { attackers: attackers.sort(order), defenders: defenders.sort(order), face: wide ? (sign > 0 ? "w" : "e") : sign > 0 ? "n" : "s" };
}
const BACK = { n: "s", s: "n", e: "w", w: "e" } as const;

/** The day is settled at midnight, but this fight is left for its hour. */
export function holdBattle(place: LivePlace, war: string, at: number): void {
  place.battle ??= { war, at, state: "waiting", attackers: [], defenders: [], push: 0, stood: 0, carried: 0 };
}

/** When the next thing happens in it. */
export const battleNext = (b: LiveBattle): number => (b.state === "waiting" ? b.at - FORMING : b.state === "forming" ? b.at : b.state === "on" ? b.at + FIGHTING : Infinity);

export function battleTick(ctx: LifeCtx, site: string, day: number, minute: number, b: LiveBattle, here: boolean): string[] {
  const { realm, store } = ctx;
  const out: string[] = [];
  const w = realm.wars.find((x) => x.id === b.war);
  const s = realm.settlements[site];
  const town = s?.name ?? "the place";
  const foe = armiesAtField(realm, site).find((a) => a.side === "attackers");
  const host = foe ? sideName(realm, foe) : "the enemy";
  while (battleNext(b) <= minute) {
    if (b.state === "waiting") {
      b.state = "forming";
      const men = soldiersAt(store.people, realm, site, (day - 1) * 1440 + b.at);
      b.attackers = men.filter((m) => m.side === "attackers").map((m) => m.row.id);
      b.defenders = men.filter((m) => m.side === "defenders").map((m) => m.row.id);
      b.militia = handsFrom(store.people.loadSite(site, "full") as PersonRow[], realm.seed, day, { site, n: Math.min(MILITIA, Math.ceil((s?.population ?? 40) / 12)), jobs: MILITIA_JOBS, ref: `battle:${site}` }).map((r) => r.id);
      if (here) out.push(`Horns, from the enemy's camp. The army of ${host} is drawing up before ${town}. Shutters bang down the length of the street, and those who can hold a spear run for the edge of the houses.`);
    } else if (b.state === "forming") {
      b.state = "on";
      if (here) out.push(`The lines meet. The noise of it comes over ${town} like a cart of iron tipped down a hill.`);
    } else {
      b.state = "done";
      if (!w || w.end !== undefined || !s) break;
      const before = realm.casualties.length;
      const known = w.battles.length;
      const live = new Set(Object.keys(realm.settlements).filter((id) => store.people.count(id) > 0));
      withLivePlaces(live, () => battleDay(realm, w, day, streamFor(realm.seed, "live-battle", w.id, day), { push: b.push, saved: b.carried }));
      const r = w.battles[known];
      // Who fell is settled now, not at midnight: they lie there.
      b.fallen = [];
      for (const o of realm.casualties.slice(before)) {
        const rows = (store.people.loadSite(o.site, "full") as PersonRow[]).filter((x) => x.death === null);
        o.who = pickCasualties(realm.seed, rows, o, day);
        b.fallen.push(...o.who);
      }
      if (r) b.won = r.winner;
      if (here && r) {
        const dead = Math.max(r.losses, b.fallen.length);
        const lost = dead === 0 ? "Nobody is dead, by some grace." : `${dead} ${dead === 1 ? "lies" : "lie"} dead.`;
        out.push(r.winner === "attackers" ? `The line before ${town} breaks, and ${host} has the field. ${lost}` : `The line holds. The army of ${host} falls back to its camp. ${lost}`);
        if (s.kingdom && foe?.party === `k:${s.kingdom}`) out.push(`${town} is theirs now. By evening there is another banner on the hall.`);
      }
    }
  }
  return out;
}

/** Where everyone in it stands, and everyone in the camps when there is no fight. */
export function warCast(ctx: Pick<LifeCtx, "realm" | "store">, site: string, day: number, sim: CrowdSim, b: LiveBattle | undefined): CrowdCast[] {
  const men = soldiersAt(ctx.store.people, ctx.realm, site, (day - 1) * 1440 + 720).filter((m) => sim.person(m.row.id));
  const g = men.length > 0 || b ? groundOf(sim.map as unknown as StageMap) : null;
  if (!g) return [];
  const out: CrowdCast[] = [];
  const names = new Map(armiesAtField(ctx.realm, site).map((a) => [a.id, sideName(ctx.realm, a)]));
  const inField = b && b.state !== "waiting" ? { a: new Set(b.attackers), d: new Set([...b.defenders, ...(b.militia ?? [])]) } : null;
  const gone = new Set(b?.fallen ?? []);
  const till = b ? (b.state === "done" ? b.at + FIGHTING : 1440) : 0;
  // The camp: a tile each round the tents; asleep there by night, and about its business by day.
  const tents = standing(sim, g.camp, Math.min(16, 7 + Math.ceil(Math.sqrt(men.length) / 2))).filter((t) => Math.hypot(t.x - g.camp.x, t.y - g.camp.y) >= 1.5);
  const CHORES: Array<[string, string | undefined]> = [["on watch in the camp", "spear"], ["warming their hands at the camp fire", undefined], ["mending a strap", undefined], ["eating from the pot", "bowl"], ["cutting stakes", "pick"], ["dicing on a drumhead", undefined]];
  const camped = men.filter((m) => m.side === "attackers" && names.has(m.army));
  camped.forEach((m, k) => {
    const t = tents[(k * 3 + Math.floor((k * 3) / Math.max(1, tents.length))) % Math.max(1, tents.length)];
    if (!t) return;
    const via: [number, number] = [g.camp.x, g.camp.y];
    const [chore, hold] = CHORES[k % CHORES.length]!;
    const at = { id: m.row.id, x: t.x, y: t.y, via };
    const day1 = { ...at, from: 5.5 * 60, to: 21 * 60, doing: `${chore}, with the army of ${names.get(m.army)}`, ...(hold ? { hold } : {}) };
    const watch = k % CHORES.length === 0;
    out.push(watch ? { ...day1, from: -900, to: 2400 } : { ...at, from: -900, to: 5.5 * 60, doing: "asleep in the camp", lying: true }, ...(watch ? [] : [day1, { ...at, from: 21 * 60, to: 2400, doing: "asleep in the camp", lying: true }]));
    // After the fight they go back to it.
    if (inField?.a.has(m.row.id) && b!.state === "done" && !gone.has(m.row.id)) out.push({ ...day1, from: b!.at + FIGHTING, to: Math.max(21 * 60, b!.at + FIGHTING + 1) });
  });
  // Those holding the place stand by its edge in the day, watching the camp.
  const holding = men.filter((m) => m.side === "defenders" && names.has(m.army));
  if (camped.length > 0) {
    const l = lines(sim, g);
    holding.forEach((m, k) => {
      const t = l.defenders[l.defenders.length - 1 - ((k * 2) % Math.max(1, l.defenders.length))];
      if (t) out.push({ id: m.row.id, x: t.x, y: t.y, via: [g.field.x, g.field.y], from: 7 * 60, to: 19 * 60, doing: `holding the edge of the place for ${names.get(m.army)}`, hold: "spear", facing: BACK[l.face] });
    });
  }
  if (!inField || !b) return out;
  const l = lines(sim, g);
  const via: [number, number] = [g.field.x, g.field.y];
  const put = (ids: Iterable<string>, tiles: Array<{ x: number; y: number }>, facing: "n" | "e" | "s" | "w", hold: (k: number) => string) => {
    let k = 0;
    for (const id of ids) {
      const t = sim.person(id) ? tiles[k] : undefined;
      if (!t) continue;
      const at = { id, x: t.x, y: t.y, via, facing, hold: hold(k) };
      out.push({ ...at, from: b.at - FORMING, to: b.at, doing: "drawing up for the fight" });
      if (b.state !== "forming") out.push({ ...at, from: b.at, to: till, doing: "fighting", ...(k < 26 ? { fight: true } : {}) });
      if (gone.has(id)) out.push({ id, x: t.x, y: t.y, via, from: b.at + FIGHTING, to: 2400, doing: "lying dead", lying: true });
      k++;
    }
  };
  put(inField.a, l.attackers, l.face, (k) => (k === 12 ? "banner" : "spear"));
  put(inField.d, l.defenders, BACK[l.face], (k) => (k === 12 ? "banner" : k % 3 === 2 ? "club" : "spear"));
  return out.sort((x, y) => x.from - y.from);
}

/** Everyone with no part in it stays behind a barred door while it lasts. */
export function alarmOf(b: LiveBattle | undefined): CrowdDay["alarm"] {
  return b && b.state !== "waiting" ? { from: b.at - FORMING, to: b.at + FIGHTING + 30 } : undefined;
}

// ---------- the player ----------

function battleNear(ctx: LifeCtx, world: SavedWorld, site: string, map: StageMap | null): { b: LiveBattle; now: number } | null {
  const lv = peekLive(ctx.realm);
  const b = lv && lv.day === world.day ? lv.places[site]?.battle : undefined;
  const at = world.position;
  const g = map ? groundOf(map) : null;
  if (!b || b.state === "waiting" || b.state === "done" || !g || !at || world.player.road || world.player.inside) return null;
  if (Math.abs(at.x - g.field.x) > NEAR || Math.abs(at.y - g.field.y) > NEAR) return null;
  return { b, now: world.hour * 60 + (world.minute ?? 0) };
}

export function battleOffers(ctx: LifeCtx, world: SavedWorld, site: string, map: StageMap | null): { text: string; actions: SocietyAction[] } | null {
  const near = battleNear(ctx, world, site, map);
  if (!near) return null;
  const town = ctx.realm.settlements[site]?.name ?? "the place";
  const foe = armiesAtField(ctx.realm, site).find((a) => a.side === "attackers");
  const host = foe ? sideName(ctx.realm, foe) : "the enemy";
  const spent = world.player.hp < world.player.maxHp * 0.25;
  const side = near.b.side;
  const stand = (who: "defenders" | "attackers", name: string): SocietyAction[] =>
    side && side !== who ? [] : [{ id: `battle:${who}`, label: side ? "Hold the line" : `Stand with ${name}`, op: "battlestand", args: { side: who }, enabled: !spent, danger: true, why: spent ? "You are too hurt to stand in the line" : "A quarter of an hour in the line. You will be hit" }];
  return {
    text: near.b.state === "forming" ? `The army of ${host} is drawing up before ${town}.` : `The lines of ${host} and ${town} are locked together.`,
    actions: [
      ...stand("defenders", town),
      ...stand("attackers", host),
      ...(near.b.state === "on" ? [{ id: "battle:carry", label: "Drag the wounded clear", op: "battlecarry", enabled: true, why: "Whoever you get out in time will live" } as SocietyAction] : []),
    ],
  };
}

export const BATTLE_OPS = new Set(["battlestand", "battlecarry"]);

export function battleAct(ctx: LifeCtx, world: SavedWorld, site: string, op: string, args: Record<string, unknown>, rng: Rng, map: StageMap | null): LiveOut {
  const near = battleNear(ctx, world, site, map);
  if (!near) return { ok: false, lines: ["There's no fight here to join."] };
  const { b } = near;
  const p = world.player;
  const town = ctx.realm.settlements[site]?.name ?? "the place";
  const own = [...b.defenders, ...(b.militia ?? [])];
  const hurt = (share: number): number => {
    const n = Math.min(Math.max(1, Math.round(p.maxHp * share)), Math.max(0, p.hp - 1));
    p.hp -= n;
    return n;
  };
  if (op === "battlecarry") {
    if (b.state !== "on") return { ok: false, lines: ["Nobody is down yet."] };
    const roll = check(rng, Math.max(p.attributes.strength, p.attributes.endurance), 9);
    const n = roll.success ? 0 : hurt(0.1);
    if (roll.success) b.carried++;
    if (b.carried === 1 && roll.success) recordEvent(world, { kind: "stepped-in", actor: "player", target: "", details: `You dragged the wounded clear in the battle of ${town}`, importance: 5, witnesses: own.slice(0, 8) });
    for (const id of own.slice(0, 12)) adjustRel(ctx.store, id, "player", { trust: 4, affection: 4, respect: 2 }, world.day);
    p.renown = Math.min(100, (p.renown ?? 0) + (roll.success ? 1 : 0));
    return { ok: true, minutes: 10, lines: [roll.success ? "You get your hands under somebody's arms and pull. They are heavier than anyone has a right to be, and they are breathing when you set them down behind the houses." : `You are nearly to them when the line swings round over you both. You come out of it on your hands and knees (-${n} HP), alone.`] };
  }
  const side = args.side === "attackers" ? "attackers" : "defenders";
  if (b.side && b.side !== side) return { ok: false, lines: ["You have chosen your side today."] };
  if (p.hp < p.maxHp * 0.25) return { ok: false, lines: ["Your legs won't carry you back into it."] };
  const first = !b.side;
  b.side = side;
  b.stood++;
  const roll = check(rng, Math.max(p.attributes.strength, p.attributes.agility), 11, Math.floor((p.level ?? 1) / 3));
  // One more good fighter tells in a line of forty, not in a battle of hundreds.
  const weight = Math.min(0.12, 0.02 + (p.level ?? 1) * 0.008) * (roll.success ? 1 : 0.25);
  b.push = Math.max(-0.4, Math.min(0.4, b.push + (side === "attackers" ? weight : -weight)));
  const n = hurt(roll.success ? 0.08 : 0.2);
  p.renown = Math.min(100, (p.renown ?? 0) + (roll.success ? 2 : 1));
  const [mine, theirs] = side === "defenders" ? [own, b.attackers] : [b.attackers, own];
  for (const id of mine.slice(0, 20)) adjustRel(ctx.store, id, "player", { trust: 6, respect: 7, affection: 4 }, world.day);
  for (const id of theirs.slice(0, 20)) adjustRel(ctx.store, id, "player", { trust: -8, affection: -10, fear: 6 }, world.day);
  if (first) recordEvent(world, { kind: "stepped-in", actor: "player", target: "", details: side === "defenders" ? `You stood in the line for ${town} the day it was attacked` : `You fought against ${town} the day it was attacked`, importance: 7, witnesses: [...mine, ...theirs].slice(0, 12) });
  return { ok: true, minutes: 15, lines: [roll.success ? `Shoulder to shoulder, there is only the one in front of you, and then the next one. Your side of the line goes forward a step (-${n} HP).` : `Something hits you hard enough that you don't hear it. Hands haul you up again by the belt (-${n} HP).`] };
}
