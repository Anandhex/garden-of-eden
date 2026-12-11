import type { Realm } from "../realm/types.js";
import { GOODS, GOOD_DEFS } from "./goods.js";
import { peekTrade, targetOf, tradeOn, type Shipment } from "./model.js";
import { loadWords } from "./ship.js";

/**
 * What the living economy shows (N94): a place's prices, mill, stacked market, carts coming and going, boarded shops, a riot or a panic for
 * the frame's `locale.trade` (drawn in the 2.5D view, client iso/trade.ts); and the loads on the roads for the realm map.
 */
export interface LocaleTrade {
  prices: Array<{ good: string; price: number; factor: number }>;
  mill?: { kind: "water" | "wind"; lord: boolean };
  stalls: number;
  carts: Array<{ dir: "in" | "out"; good: string; units: number; guards: number; kind: string; wrecked?: boolean }>;
  boarded: number[];
  wage: number;
  riot?: boolean;
  panic?: boolean;
  hoard?: boolean;
  watch?: boolean;
}

export function localeTrade(realm: Realm, site: string): LocaleTrade | null {
  const st = peekTrade(realm);
  const m = st?.places[site];
  const s = realm.settlements[site];
  if (!tradeOn() || !st || !m || !s) return null;
  const day = realm.day;
  const prices = GOODS.map((g) => {
    const price = g === "grain" ? Math.round(GOOD_DEFS.grain.base * Math.max(0.5, Math.min(3, Math.sqrt(50 / Math.max(2.5, s.food)))) * 100) / 100 : (m.price[g] ?? GOOD_DEFS[g].base);
    return { good: g, price: Math.round(price * 10) / 10, factor: Math.round((price / GOOD_DEFS[g].base) * 100) / 100 };
  });
  const stocked = GOODS.filter((g) => g !== "grain" && g !== "flour").map((g) => Math.min(2, (m.stock[g] ?? 0) / targetOf(s, g)));
  const stalls = Math.round((stocked.reduce((a, b) => a + b, 0) / stocked.length / 2) * 100) / 100;
  const carts = st.ships
    .filter((x) => (x.from === site || x.to === site) && (x.status === "road" ? day >= x.depart : x.status === "raided" && x.from === site))
    .slice(-8)
    .map((x) => ({ dir: x.to === site ? ("in" as const) : ("out" as const), good: x.good, units: Math.round(x.units), guards: x.guards.length, kind: x.kind, ...(x.status === "raided" ? { wrecked: true } : {}) }));
  const mill = st.mills[site];
  return {
    prices,
    ...(mill ? { mill: { kind: mill.kind, lord: mill.lord } } : {}),
    stalls,
    carts,
    boarded: (st.boarded[site] ?? []).map((b) => b.lot),
    wage: m.wage,
    ...(m.riot !== undefined && day - m.riot <= 3 ? { riot: true } : {}),
    ...(m.panic !== undefined && m.panic >= day ? { panic: true } : {}),
    ...(m.hoard ? { hoard: true } : {}),
    ...((m.need ?? 0) >= 0.4 ? { watch: true } : {}),
  };
}

/** Where a load is on the realm map today. */
export function cartAt(realm: Realm, x: Shipment, day: number): { x: number; y: number } | null {
  const pts = x.path.map((id) => realm.settlements[id]?.pos).filter((p): p is { x: number; y: number } => !!p);
  if (pts.length === 0) return null;
  const when = x.status === "raided" ? (x.ended ?? day) : day;
  const t = Math.max(0, Math.min(1, (when - x.depart + 0.5) / Math.max(1, x.arrive - x.depart)));
  const segs = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i]!.x, p.y - pts[i]!.y));
  let left = t * segs.reduce((a, b) => a + b, 0);
  for (let i = 0; i < segs.length; i++) {
    if (left <= segs[i]! || i === segs.length - 1) {
      const k = segs[i]! > 0 ? Math.min(1, left / segs[i]!) : 0;
      return { x: Math.round(pts[i]!.x + (pts[i + 1]!.x - pts[i]!.x) * k), y: Math.round(pts[i]!.y + (pts[i + 1]!.y - pts[i]!.y) * k) };
    }
    left -= segs[i]!;
  }
  return pts[0]!;
}

/** The loads on the roads for the realm map: carts, caravans with their guards, harvest hands walking, and wrecks. */
export function cartsOnRoads(realm: Realm, day = realm.day): Array<{ from: string; to: string; x: number; y: number; kind: string; size: number; label: string }> {
  const st = peekTrade(realm);
  if (!tradeOn() || !st) return [];
  const name = (id: string) => realm.settlements[id]?.name ?? id;
  return st.ships
    .filter((x) => (x.status === "road" && day >= x.depart) || (x.status === "raided" && day - (x.ended ?? day) <= 4))
    .flatMap((x) => {
      const at = cartAt(realm, x, day);
      if (!at) return [];
      const kind = x.status === "raided" ? "wreck" : x.kind === "hands" ? "hands" : x.guards.length > 0 ? "caravan" : "cart";
      const label = x.status === "raided" ? `a wrecked caravan, taken by ${x.raider ?? "raiders"}` : x.kind === "hands" ? `${x.units} harvest hands with sickles` : `${x.merchantName ? `${x.merchantName}'s ` : x.kind === "relief" ? "relief " : ""}${x.guards.length > 0 ? "caravan" : "cart"} with ${loadWords(x)}${x.guards.length > 0 ? ` and ${x.guards.length} guard${x.guards.length === 1 ? "" : "s"}` : ""}`;
      return [{ from: name(x.from), to: name(x.to), x: at.x, y: at.y, kind, size: 1 + x.guards.length + (x.hands?.length ?? 0), label }];
    });
}
