import { peekPart } from "../../liveness/common.js";
import { FEAST_NAMES, feastOn, feastWill } from "../../feasts/day.js";
import type { LeisureState } from "../../leisure/events.js";
import type { Settlement } from "../../realm/types.js";
import { fairDay } from "../../works/civic.js";
import { DAY_TILES, placesWithin, roundPath, shortest } from "../paths.js";
import { athome, departureOn, go, sendersOf, take, traveller, tripRng, type TripCtx } from "./common.js";

/** How far people walk to a feast, a fair or a tournament (days), what share of a place goes, and how many come to one of them in all. */
export const CROWD = { reach: 2.3, band: 8, bands: 3, most: 120, share: { feast: 0.14, fair: 0.14, tournament: 0.2 } } as const;

interface Big {
  kind: keyof typeof CROWD.share;
  day: number;
  words: string;
}

/** What a town holds on a day that people from round about would walk to. */
function bigOn(ctx: TripCtx, s: Settlement, day: number): Big | null {
  const { realm } = ctx;
  const ev = (peekPart<LeisureState>(realm, "leisure")?.events ?? []).find((e) => e.site === s.id && e.day === day && e.kind !== "contest_day");
  if (ev?.kind === "tournament") return { kind: "tournament", day, words: `going to see the tournament at ${s.name}` };
  if (ev || fairDay(realm, s, day)) return { kind: "fair", day, words: `going to the fair at ${s.name}` };
  const feast = feastOn(day);
  if (feast && feastWill(realm, s, ctx.day).how === "full") return { kind: "feast", day, words: `going to keep ${FEAST_NAMES[feast]} at ${s.name}` };
  return null;
}

/**
 * People on their way to something big (N122): some mornings before (or that morning, from near by) they set out from the villages round
 * about, in bands of neighbours, each when it is ready, so the roads into a town fill as the day comes on; and they go home when it is over. The further off, the fewer go.
 */
export function crowdTrips(ctx: TripCtx): void {
  const { realm, data, day } = ctx;
  const senders = new Map(sendersOf(ctx).map((s) => [s.id, s]));
  for (const s of senders.values()) {
    if (!["town", "city", "capital"].includes(s.kind)) continue;
    const ahead = [0, 1, 2, 3].map((d) => bigOn(ctx, s, day + d));
    if (ahead.every((x) => !x)) continue;
    let came = 0;
    for (const [id, tiles] of placesWithin(data, s, CROWD.reach, (x) => senders.has(x) && !["city", "capital"].includes(senders.get(x)!.kind))) {
      if (came >= CROWD.most) break;
      const far = tiles / DAY_TILES;
      const days = far < 0.45 ? 0 : Math.ceil(far);
      const big = ahead[days];
      if (!big) continue;
      const out = shortest(data, id, s.id);
      if (!out) continue;
      const rng = tripRng(ctx, id, "crowd", s.id);
      const folk = athome(ctx, id).filter((r) => !r.captive && !["guard", "priest", "innkeeper", "beggar"].includes(r.job));
      const goers = take(rng, folk, Math.min(CROWD.band * CROWD.bands, CROWD.most - came, Math.round((folk.length * CROWD.share[big.kind] * (0.6 + rng() * 0.8)) / Math.max(1, days))));
      const { path, index } = roundPath(out);
      for (let at = 0; at < goers.length; ) {
        const left = goers.length - at;
        const size = 2 + Math.floor(rng() * (CROWD.band - 1));
        const n = left - size < 2 ? left : size;
        // They stay for the day of it and into the evening; from further off, for the night too.
        const j = go(ctx, { kind: "crowd", party: goers.slice(at, at + n).map(traveller), path, turn: { index, stay: days === 0 ? 360 + Math.floor(rng() * 240) : 1500 }, depart: departureOn(day, rng()), purpose: big.words });
        at += n;
        if (j) came += n;
      }
    }
  }
}
