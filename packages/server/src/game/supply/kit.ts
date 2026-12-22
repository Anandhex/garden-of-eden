import { priceOf, stockOf, takeStock, tradeOn } from "../trade/model.js";
import { seasonOf } from "../weather.js";
import { clamp, count, NE, neUnit, r1, type Home } from "./state.js";
import { bought, qWear } from "./quality.js";
import { craftHousehold, homeFor, pay, wetDays, type NeedsCtx } from "./week.js";

/**
 * N105 second cut: things people use, and keeping stores.
 *
 * Kit: every household's tools and clothes wear (tools faster when it works a trade, clothes faster in winter). When either falls under
 * 35, the household buys new from the market (N94: a set of tools, half a bolt of cloth), and the coin goes to the place's smith or
 * weaver. A household that can't pay works with worn tools and goes ragged.
 *
 * Keeping: in a wet week the hay moulders and some of the place's stores go off. Salt from the market keeps them, and leaking roofs
 * make it worse.
 */

const WORKING = new Set(["smith", "carpenter", "farmer", "farmhand", "labourer", "miner", "mason", "woodcutter", "fisher", "boatman", "herder", "weaver", "tanner", "baker", "brewer", "miller"]);

/** A household's kit, made on first sight from how well off its home is. */
export function kitOf(c: NeedsCtx, h: { key: string; lot: number }, home: Home): [number, number] {
  if (home.kit) return home.kit;
  const u = neUnit(c.realm, "kit", c.s.id, h.lot);
  return (home.kit = [Math.round(50 + u * 45), Math.round(50 + ((u * 61) % 1) * 45)]);
}

export function kitWeek(c: NeedsCtx): void {
  const { realm, s, day } = c;
  const winter = seasonOf(day) === "winter";
  const toolsPrice = priceOf(realm, s.id, "tools");
  const clothPrice = priceOf(realm, s.id, "cloth") * 0.5;
  for (const h of c.households) {
    const home = homeFor(c, h);
    const kit = kitOf(c, h, home);
    const works = h.rows.some((r) => WORKING.has(r.job ?? ""));
    kit[0] = Math.max(0, r1(kit[0] - NE.kitWear() * (works ? 1.5 : 0.5) * qWear(home.q?.[0])));
    kit[1] = Math.max(0, r1(kit[1] - NE.kitWear() * (winter ? 1.3 : 1) * qWear(home.q?.[1])));
    const purse = c.purse(h.key);
    if (!purse || !tradeOn()) continue;
    if (kit[0] < 35 && purse.coin >= toolsPrice * 2 && stockOf(realm, s.id, "tools") >= 1) {
      takeStock(realm, s.id, "tools", 1);
      const smith = craftHousehold(c, "smith");
      pay(c, purse, smith?.hh, Math.ceil(toolsPrice * bought(c, home, 0, smith?.row.job === "smith" ? smith.row : undefined)));
      kit[0] = 90;
      count(realm, "tools-bought");
    }
    if (kit[1] < 35 && purse.coin >= clothPrice * 2 && stockOf(realm, s.id, "cloth") >= 0.5) {
      takeStock(realm, s.id, "cloth", 0.5);
      const weaver = craftHousehold(c, "weaver");
      pay(c, purse, weaver?.hh, Math.ceil(clothPrice * bought(c, home, 1, weaver?.row.job === "weaver" || weaver?.row.job === "tailor" ? weaver.row : undefined)));
      kit[1] = 90;
      count(realm, "clothes-bought");
    }
  }
}

/** Ragged households (clothes under 20) as a share 0..100, and those with worn-out tools, for the view and the admin. */
export function kitShares(homes: Record<string, Home>): { ragged: number; worn: number } {
  const hs = Object.values(homes).filter((h) => h.kit);
  if (hs.length === 0) return { ragged: 0, worn: 0 };
  return { ragged: Math.round((hs.filter((h) => h.kit![1] < 20).length / hs.length) * 100), worn: Math.round((hs.filter((h) => h.kit![0] < 20).length / hs.length) * 100) };
}

/** Kit in words for a home's tip, or null when it is fine. */
export function kitWords(home: Home): string | null {
  if (!home.kit) return null;
  const bits = [home.kit[0] < 20 ? "their tools are worn out" : home.kit[0] < 35 ? "their tools are worn" : null, home.kit[1] < 20 ? "they go in rags" : home.kit[1] < 35 ? "their clothes are threadbare" : null].filter((x) => x !== null);
  return bits.length ? bits.join(", ") : null;
}

/** Keeping: hay moulders and stores go off in a wet week; salt keeps them; leaking roofs let the wet in. */
export function spoilWeek(c: NeedsCtx, leaking: Set<number>): void {
  const { realm, s, day, pl } = c;
  const wet = wetDays(realm, s, day);
  if (wet === 0) return;
  const mould = pl.hay * NE.mould() * wet;
  pl.hay = r1(Math.max(0, pl.hay - mould));
  const want = (Math.max(5, s.population) / 100) * NE.saltWeek();
  const got = tradeOn() && want > 0 ? takeStock(realm, s.id, "salt", Math.min(want, stockOf(realm, s.id, "salt"))) : 0;
  const cover = want > 0 ? clamp(got / want) : 1;
  const leaky = c.households.length > 0 ? leaking.size / c.households.length : 0;
  const rot = NE.rot() * wet * (1 - 0.6 * cover) * (1 + leaky);
  s.food = Math.max(0, Math.round((s.food - rot) * 10) / 10);
  if (mould + rot > 0.5) count(realm, "spoiled-weeks");
}
