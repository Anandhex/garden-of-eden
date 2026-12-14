import { shortest, roundPath } from "../paths.js";
import { TRIPS } from "./config.js";
import { activeOf, athome, departureOn, go, sendersOf, take, traveller, tripRng, type TripCtx } from "./common.js";
import { config } from "../../../config.js";
import { holyDay } from "../../faith/life.js";
import { beliefOf, faithOfPlace, peekFaith } from "../../faith/model.js";
import { FAMINE } from "../../realm/economy.js";

/**
 * Pilgrimages beyond the festivals (N74): in a hungry place, on its faith's holy day, a few of the devout (0.6+) set out for the faith's
 * holy site to ask for relief (a fifth of such days), and come home after. Under the same cap as the other pilgrims.
 */
export function reliefPilgrims(ctx: TripCtx): number {
  const { realm, data, day } = ctx;
  if (!config.society.belief) return 0;
  const faiths = peekFaith(realm)?.faiths ?? {};
  let sent = 0;
  for (const s of sendersOf(ctx)) {
    if (s.food >= FAMINE() || activeOf(realm, "pilgrims") >= TRIPS.pilgrims.cap) continue;
    const faith = faithOfPlace(realm, s.id);
    if (!faith || !holyDay(realm, faith, day)) continue;
    const rng = tripRng(ctx, s.id, "relief-pilgrims");
    if (rng() >= 0.2) continue;
    const holy = faiths[faith]?.holy;
    if (!holy || holy === s.id || !realm.settlements[holy]) continue;
    const out = shortest(data, s.id, holy);
    if (!out || out.length > 60) continue;
    const devout = athome(ctx, s.id).filter((r) => beliefOf(r)?.faith === faith && (beliefOf(r)?.devotion ?? 0) >= 0.6);
    const party = take(rng, devout, Math.min(3, devout.length)).map(traveller);
    if (party.length === 0) continue;
    const { path, index } = roundPath(out);
    go(ctx, { kind: "pilgrims", party, path, turn: { index, stay: 720 }, depart: departureOn(day, rng()), purpose: `to ask ${realm.factions[faith]?.name ?? "their faith"} at ${realm.settlements[holy]!.name} for relief from the hunger` });
    sent++;
  }
  return sent;
}
