import { config } from "../../config.js";
import type { Realm } from "../realm/types.js";
import { seasonOf } from "../weather.js";
import { kitShares, kitWords } from "./kit.js";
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
  return out;
}

/** The street lamps are out for want of oil and tallow (the frame's lamp lights stay dark after nightfall). */
export function lampsDark(realm: Realm | null | undefined, site: string | null | undefined): boolean {
  if (!config.society.supply || !realm || !site) return false;
  const pl = peekNeeds(realm)?.places[site];
  return !!pl && pl.lit < 0.5;
}

/** A home's state for its hover tip, or null when it is sound or not counted. */
export function homeTip(realm: Realm | null | undefined, site: string | null | undefined, lot: number): string | null {
  if (!config.society.supply || !realm || !site) return null;
  const h = peekNeeds(realm)?.places[site]?.homes[String(lot)];
  if (!h) return null;
  const words = [homeWords(h), kitWords(h)].filter((x) => x !== null).join("; ");
  return words ? `${h.mat[1]} walls, ${h.mat[2]} roof: ${words}` : null;
}
