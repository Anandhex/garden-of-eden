import { config } from "../../config.js";
import type { Realm } from "../realm/types.js";
import { seasonOf } from "../weather.js";
import { kitShares, kitWords } from "./kit.js";
import { qualityWords } from "./quality.js";
import { mageLight } from "../magic/light.js";
import { band, homeWords, LAMPS } from "./model.js";
import { NE, peekNeeds } from "./state.js";

/**
 * Everything needs something (N105) as it is seen. Read-only: only peeks at the realm.
 * - A place's `locale.needs` (drawn by the client's iso/needs.ts): woodpiles by the doors, growing in autumn and gone in a hard winter;
 *   hay ricks; roofs, walls and frames worn, failing or fallen in, and a ladder where one was mended this week; the lamps out (`dark`); a
 *   cold forge; hungry beasts.
 * - The street lamps go out in the frame's `lights` when the place has no oil or tallow (`lampsDark`).
 * - A home's hover tip (`homeTip`): "the roof leaks, 9 bundles of thatch gone".
 */
export interface LocaleNeeds {
  /** Woodpiles by home lots, 0 (none) .. 3 (stacked to the eaves). */
  woodpiles: Array<{ lot: number; size: number }>;
  /** Hay ricks in the fields, 0..4. */
  hay: number;
  dark?: boolean;
  cold?: boolean;
  forgeCold?: boolean;
  hungry?: boolean;
  /** Homes not sound: each part's band (0 sound, 1 worn, 2 failing, 3 fallen in), and a mend under way this week. */
  homes: Array<{ lot: number; frame: number; walls: number; roof: number; roofOf: string; mending?: boolean }>;
  /** The pier at the quay: its deck's and piles' bands, and down when the deck gave way (second cut). */
  pier?: { deck: number; piles: number; down?: boolean };
  /** The place's carts: the worst band of each, and broken when a wheel gave way. */
  carts?: Array<{ band: number; broken?: boolean }>;
  /** Share of households in rags (0..100). */
  ragged?: number;
  /** Fourth cut. Hides on stretching frames (0..4) and tan pits in use (0..3), at the edge of the place by the water. */
  tannery?: { frames: number; pits: number };
  /** Homes with washing out on the line (where people can wash), an ash heap by the soap kettle, the share going barefoot (0..100). */
  washing?: number[];
  ash?: boolean;
  barefoot?: number;
  /** Homes with tarred timbers, and homes with woodworm (sawdust at the foot of the walls); mice by the stores (0..3). */
  tarred?: number[];
  worm?: number[];
  mice?: number;
  /** Masters' shops (gilt signs) and shops shut for fraud (boards and the town's notice), by building. */
  masters?: number[];
  shut?: number[];
}

export function localeNeeds(realm: Realm | null | undefined, site: string | null | undefined, day: number): LocaleNeeds | null {
  if (!config.society.supply || !realm || !site) return null;
  const pl = peekNeeds(realm)?.places[site];
  if (!pl) return null;
  const homes = Object.entries(pl.homes);
  const per = homes.length > 0 ? pl.wood / homes.length / Math.max(0.1, NE.hearth()) : 0;
  // A household's pile follows the place's store, a little more or less by the lot (some cut more than others).
  const size = (lot: number) => Math.max(0, Math.min(3, Math.round(per / 4 + (((lot * 7919) % 5) - 2) * 0.25)));
  const s = realm.settlements[site];
  const out: LocaleNeeds = {
    woodpiles: homes.map(([lot]) => ({ lot: Number(lot), size: size(Number(lot)) })).filter((w) => w.size > 0).slice(0, 60),
    hay: Math.max(0, Math.min(4, Math.round(pl.hay / 25))),
    homes: homes
      .map(([lot, h]) => {
        const b = h.c.map((c, k) => (h.fell !== undefined && h.fellPart === k ? 3 : band(c)));
        return { lot: Number(lot), frame: b[0]!, walls: b[1]!, roof: b[2]!, roofOf: h.mat[2], ...(h.mended && day - h.mended.day < 7 ? { mending: true } : {}) };
      })
      .filter((h) => h.frame + h.walls + h.roof > 0 || h.mending)
      // Empty houses stripped for their beams and stone: roofless shells (N105 third cut).
      .concat((pl.stripped ?? []).map((lot) => ({ lot, frame: 2, walls: 2, roof: 3, roofOf: "thatch" })))
      .slice(0, 80),
  };
  if (pl.lit < 0.5 && s && LAMPS[s.kind] > 0) out.dark = true;
  if (pl.warm < 0.6 && seasonOf(day) === "winter") out.cold = true;
  if (!pl.forge) out.forgeCold = true;
  if (pl.fed < 0.6) out.hungry = true;
  const pier = pl.things?.pier;
  if (pier) out.pier = { deck: pier.broken !== undefined && pier.brokenPart === 1 ? 3 : band(pier.c[1]!), piles: pier.broken !== undefined && pier.brokenPart === 0 ? 3 : band(pier.c[0]!), ...(pier.broken !== undefined ? { down: true } : {}) };
  const carts = Object.entries(pl.things ?? {}).filter(([, t]) => t.kind === "cart").sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (carts.length) out.carts = carts.map(([, t]) => ({ band: Math.max(...t.c.map(band)), ...(t.broken !== undefined ? { broken: true } : {}) }));
  const { ragged } = kitShares(pl.homes);
  if (ragged > 0) out.ragged = ragged;
  // Fourth cut: by-products, pests, quality and fraud.
  const inPits = (pl.pits ?? []).reduce((a, p) => a + p.n, 0);
  if (inPits > 0 || (pl.hides ?? 0) >= 1) out.tannery = { frames: Math.min(4, Math.ceil((pl.hides ?? 0) / 3) + (inPits > 0 ? 1 : 0)), pits: Math.min(3, Math.ceil(inPits / 6)) };
  const lots = homes.map(([lot]) => Number(lot));
  // Washing out at a share of the homes, as many as can wash (every third home at most, picked by lot).
  const washed = pl.washed ?? 1;
  if (washed > 0.2 && seasonOf(day) !== "winter") {
    const w = lots.filter((lot) => ((lot * 2654435761) >>> 0) % 100 < washed * 33).slice(0, 12);
    if (w.length) out.washing = w;
  }
  if ((pl.ash ?? 0) >= 4) out.ash = true;
  const shoes = homes.filter(([, h]) => h.shoes !== undefined);
  if (shoes.length) {
    const bare = Math.round((shoes.filter(([, h]) => h.shoes! < 15).length / shoes.length) * 100);
    if (bare > 0) out.barefoot = bare;
  }
  const tarred = homes.filter(([, h]) => h.tarred !== undefined && day - h.tarred < 364).map(([lot]) => Number(lot)).slice(0, 40);
  if (tarred.length) out.tarred = tarred;
  const worm = homes.filter(([, h]) => h.worm).map(([lot]) => Number(lot)).slice(0, 40);
  if (worm.length) out.worm = worm;
  const mice = Math.min(3, Math.floor((pl.mice ?? 0) * 4));
  if (mice > 0) out.mice = mice;
  if (pl.masters?.length) out.masters = pl.masters;
  const shut = (pl.caught ?? []).filter((x) => x.shop !== null && day - x.day < 28).map((x) => x.shop!);
  if (shut.length) out.shut = [...new Set(shut)];
  return out;
}

/** The street lamps are out for want of oil and tallow (the frame's lamp lights stay dark after nightfall). */
export function lampsDark(realm: Realm | null | undefined, site: string | null | undefined): boolean {
  if (!config.society.supply || !realm || !site) return false;
  const pl = peekNeeds(realm)?.places[site];
  return !!pl && pl.lit < 0.5 && mageLight(realm, site) === 0;
}

/** A home's state for its hover tip, or null when it is sound or not counted. */
export function homeTip(realm: Realm | null | undefined, site: string | null | undefined, lot: number): string | null {
  if (!config.society.supply || !realm || !site) return null;
  const h = peekNeeds(realm)?.places[site]?.homes[String(lot)];
  if (!h) return null;
  const words = [homeWords(h), kitWords(h), qualityWords(h), h.worm ? "woodworm in the timbers" : null, h.shoes !== undefined && h.shoes < 15 ? "they go barefoot" : null].filter((x) => x !== null).join("; ");
  return words ? `${h.mat[1]} walls, ${h.mat[2]} roof: ${words}` : null;
}
