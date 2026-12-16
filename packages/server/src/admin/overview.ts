import { cartsOnRoads } from "../game/trade/view.js";
import { peekCommons } from "../game/commons/state.js";
import { TILES_PER_UNIT } from "@garden-of-eden/shared";
import { CELL_TILES } from "../game/wild/cells.js";
import type { AdminClock, AdminMapLayer, AdminOverview, ClassCounts } from "@garden-of-eden/shared";
import { isOnTheRoad, partyAt, unitsOf } from "@garden-of-eden/shared";
import { ongoing } from "../game/realm/diplomacy.js";
import { roadDataOf } from "../game/road/generateRoads.js";
import { journeysOf, lineOf } from "../game/road/journeys.js";
import { peekArmies } from "../game/war/armies.js";
import { campOfArmy } from "../game/war/campaign.js";
import type { Party, Realm } from "../game/realm/types.js";
import { describeRealm, realmView } from "../game/realm/view.js";
import type { AdminContext } from "./context.js";
import { classCounts } from "./folk.js";
import { heatLayer } from "./chronicle.js";

/** Settlements whose class counts are worked out per request: a capital's roster is thousands of people. */
const CLASSES_PER_REQUEST = 3;

export function clockOf(ctx: AdminContext): AdminClock {
  const w = ctx.world();
  return { day: w.day, hour: w.hour, minute: w.minute ?? 0, paused: ctx.time?.paused() ?? false };
}

/** Where a party sits on the map: a kingdom's capital, a settlement, a faction's seat, a person's home. */
function seatOf(realm: Realm, p: Party): { x: number; y: number } | null {
  const id = p.slice(2);
  const settlement = p[0] === "k" ? realm.settlements[realm.kingdoms[id]?.capital ?? ""] : p[0] === "s" ? realm.settlements[id] : p[0] === "f" ? realm.settlements[realm.factions[id]?.seat ?? ""] : realm.settlements[realm.figures[id]?.home ?? ""];
  return settlement ? { ...settlement.pos } : null;
}

/** What the map shows besides the places: packs, war fronts, journeys on the road (N26) and armies in the field (N55). */
export function mapLayer(realm: Realm, minute = (realm.day - 1) * 1440): AdminMapLayer {
  const packs = Object.values(realm.packs)
    .filter((p) => p.count > 0 && (realm.settlements[p.near] || p.cell))
    .map((p) => {
      // A band of the wild (N79) is drawn at the middle of its land cell.
      if (!realm.settlements[p.near]) {
        const [cx, cy] = p.cell!.split(":").map(Number);
        return { id: p.id, species: p.species, count: p.count, near: p.near, x: ((cx! + 0.5) * CELL_TILES) / TILES_PER_UNIT, y: ((cy! + 0.5) * CELL_TILES) / TILES_PER_UNIT };
      }
      return { id: p.id, species: p.species, count: p.count, near: p.near, x: realm.settlements[p.near]!.pos.x, y: realm.settlements[p.near]!.pos.y };
    });
  const fronts = ongoing(realm).flatMap((w) => {
    const from = seatOf(realm, w.attackers[0]!);
    const to = seatOf(realm, w.defenders[0]!);
    return from && to ? [{ attackers: w.attackers.join(" & "), defenders: w.defenders.join(" & "), cause: w.cause, score: w.score, from, to }] : [];
  });
  // Journeys on the road now (N26 Part E), each where its formula puts it (the same place the Roads tab gives).
  const data = roadDataOf(realm);
  const caravans = journeysOf(realm)
    .filter((j) => !j.closed && isOnTheRoad(j, minute))
    .map((j) => {
      const lead = partyAt(j, lineOf(data, j), minute)[0] ?? { x: 0, y: 0 };
      return { from: realm.settlements[j.path[0]!]?.name ?? j.path[0]!, to: realm.settlements[j.turn?.site ?? j.path.at(-1)!]?.name ?? "?", x: unitsOf(lead.x), y: unitsOf(lead.y), kind: j.kind, size: j.party.length };
    });
  // Armies in the field (N55): each camp, and the place it marches on.
  const armies = peekArmies(realm).flatMap((a) => {
    const c = campOfArmy(a);
    if (!c || a.status === "disbanded") return [];
    const t = c.target ? realm.settlements[c.target] : undefined;
    return [{ id: a.id, name: `${a.id.split(":").slice(2).join(":")} (${a.side} in ${a.war})${t ? `, bound for ${t.name}` : ""}${c.siege ? `, besieging ${realm.settlements[c.siege.site]?.name ?? c.siege.site}` : ""}`, x: c.pos.x, y: c.pos.y, ...(t ? { target: { ...t.pos } } : {}), siege: !!c.siege }];
  });
  // Loads on the roads (N94): carts, caravans, harvest hands, wrecks.
  for (const c of cartsOnRoads(realm)) caravans.push({ from: c.from, to: c.to, x: c.x, y: c.y, kind: c.kind as (typeof caravans)[number]["kind"], size: c.size });
  return { packs, fronts, caravans, armies, missing: [] };
}

/** The whole realm as it is: the map, the numbers, the people by class where worked out. */
export function overview(ctx: AdminContext): AdminOverview {
  const world = ctx.world();
  const realm = world.realm;
  const clock = clockOf(ctx);
  if (!realm) {
    return { clock, realm: null, layer: { packs: [], fronts: [], caravans: [], missing: [] }, totals: { kingdoms: 0, settlements: 0, population: 0, figuresAlive: 0, figuresDead: 0, factions: 0, wars: 0, treaties: 0 }, classes: {}, classesPending: 0, summary: ["This world has no realm (REALM=off)."] };
  }
  const classes: Record<string, ClassCounts> = {};
  let pending = 0;
  let worked = 0;
  // Smaller places first: they are cheap, so the table fills quickly; the capitals come last.
  const order = Object.values(realm.settlements).filter((s) => !s.abandoned).sort((a, b) => Number(b.id === world.player.site) - Number(a.id === world.player.site) || a.population - b.population);
  for (const s of order) {
    const hit = classCounts(ctx, s.id, true);
    if (hit) classes[s.id] = hit;
    else if (worked < CLASSES_PER_REQUEST) {
      worked++;
      const c = classCounts(ctx, s.id);
      if (c) classes[s.id] = c;
    } else pending++;
  }
  const figures = Object.values(realm.figures);
  const settlements = Object.values(realm.settlements);
  return {
    clock,
    realm: realmView(realm, { sworn: ctx.store?.people.swornByFaction() }),
    // Liveness by place (N92 A9): the map's heat layer.
    layer: { ...mapLayer(realm, (world.day - 1) * 1440 + world.hour * 60 + (world.minute ?? 0)), heat: heatLayer(ctx) },
    totals: {
      kingdoms: Object.keys(realm.kingdoms).length,
      settlements: settlements.length,
      population: settlements.reduce((a, s) => a + s.population, 0),
      figuresAlive: figures.filter((f) => f.alive).length,
      figuresDead: figures.filter((f) => !f.alive).length,
      factions: Object.values(realm.factions).filter((f) => !f.dissolved).length,
      wars: ongoing(realm).length,
      treaties: realm.treaties.filter((t) => !t.broken && t.until >= realm.day).length,
    },
    classes,
    classesPending: pending,
    summary: describeRealm(realm),
    // N104 A6: the realm map year by year, for the admin map's time slider.
    ...(peekCommons(realm)?.history.length ? { history: peekCommons(realm)!.history } : {}),
  };
}
