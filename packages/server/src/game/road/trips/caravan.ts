import { WALK_PACE } from "@garden-of-eden/shared";
import { tradeTreaties } from "../../realm/economy.js";
import { pick } from "../../realm/names.js";
import { nearby, roundPath, shortest } from "../paths.js";
import { REACH_DAYS, TRIPS } from "./config.js";
import { unknownRoadIds } from "../../explore/roads.js";
import { shunnedRoads } from "../../justice/roads.js";
import { hire } from "../../roles/hire.js";
import { travelDays } from "../../realm/generate.js";
import { activeOf, athome, departureOn, go, sameWay, sendersOf, take, traveller, tripRng, type TripCtx } from "./common.js";

const GOODS: Array<[string, [number, number]]> = [["turnips", [20, 50]], ["bread loaf", [15, 40]], ["eggs", [20, 60]], ["wool", [8, 24]], ["ale", [8, 20]], ["horseshoe", [6, 18]], ["iron ore", [6, 16]]];

/** A merchant of a town, with carters of the same town and guards hired from it, taking goods where trade goes and coming back. */
export function caravanTrips(ctx: TripCtx): void {
  const { realm, data, day } = ctx;
  for (const s of sendersOf(ctx)) {
    if (s.kind === "hamlet" || (s.kind === "village" && (s.buildings.market ?? 0) <= 0)) continue;
    if (activeOf(realm, "caravan") >= TRIPS.caravan.cap) return;
    const rng = tripRng(ctx, s.id, "caravan");
    const p = TRIPS.caravan.chance + 0.04 * Math.min(2, tradeTreaties(realm, s, day)) + (s.prosperity > 55 ? 0.03 : 0);
    if (rng() >= p) continue;
    const folk = athome(ctx, s.id);
    const merchants = folk.filter((r) => r.job === "merchant" || r.job === "stallholder");
    if (merchants.length === 0) continue;
    const to = nearby(data, s, rng, (id) => realm.settlements[id]!.kind !== "hamlet" && !realm.settlements[id]!.abandoned, REACH_DAYS.caravan);
    // A deadly road on the way (N100 R7) keeps the caravan home rather than sending it the long way round.
    const known = unknownRoadIds(realm, data, s.id, day);
    const out = to ? shortest(data, s.id, to, known) : null;
    if (!to || !out || !sameWay(out, shortest(data, s.id, to, shunnedRoads(realm, known)))) continue;
    const merchant = take(rng, merchants, 1)[0]!;
    // N73: the merchant hires the hands for the trip (their guild pays, if they are sworn to one): porters and labourers to carry, and
    // guards (off their beat) or sellswords to keep the road. Hands who worked for them before are asked first.
    const days = 2 * travelDays(realm, s.id, to) + 1;
    const guild = merchant.faction && realm.factions[merchant.faction]?.trade === "merchants" ? `f:${merchant.faction}` : null;
    const why = `the caravan to ${realm.settlements[to]!.name}`;
    const nCarry = 1 + Math.floor(rng() * 2);
    const nGuard = rng() < 0.7 ? 1 + Math.floor(rng() * 3) : 0;
    const carters = hire(realm, ctx.store, { employer: merchant, inst: guild, role: "porter", pool: folk.filter((r) => r.id !== merchant.id && (r.job === "porter" || r.job === "labourer")), n: nCarry, days, day, why, rng, site: s.id, now: true });
    const guards = hire(realm, ctx.store, { employer: merchant, inst: guild, role: "caravan guard", pool: folk.filter((r) => r.job === "guard" || r.job === "sellsword"), n: Math.min(nGuard, TRIPS.caravan.party - 1 - carters.length), days, day, why, rng, site: s.id, now: true });
    const cargo: Record<string, number> = {};
    for (const [item, [lo, hi]] of [pick(rng, GOODS), pick(rng, GOODS)]) cargo[item] = (cargo[item] ?? 0) + lo + Math.floor(rng() * (hi - lo));
    const { path, index } = roundPath(out);
    go(ctx, { kind: "caravan", party: [merchant, ...carters, ...guards].slice(0, TRIPS.caravan.party).map(traveller), path, turn: { index, stay: 480 }, depart: departureOn(day, rng()), pace: WALK_PACE * 0.85, purpose: `carrying ${Object.keys(cargo).join(" and ")} to ${realm.settlements[to]!.name}`, cargo, guards: guards.length });
  }
}
