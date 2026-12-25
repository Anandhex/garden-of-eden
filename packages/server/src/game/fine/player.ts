import type { SocietyAction } from "@garden-of-eden/shared";
import type { SiteMap } from "../../web/sites.js";
import { peekEstates } from "../estates/state.js";
import { ITEMS } from "../items.js";
import { formatMoney } from "../money.js";
import type { PlayerState } from "../../npc/types.js";
import type { Realm, Settlement } from "../realm/types.js";
import type { SavedWorld } from "../save.js";
import { NEAR_DOOR } from "../table/fare.js";
import { stockOf, takeStock } from "../trade/model.js";
import { FINE, fineLine, peekFine, type FineShop } from "./state.js";

/** What of the player's a jeweller gives coin for, and how much of its worth. */
const GEMS = /\b(gem|ruby|sapphire|emerald|diamond|pearl|amber|garnet|opal|topaz|amethyst|necklace|ring|brooch|circlet|barrow gold)\b/i;
const PAYS = 0.7;

/** The fine shop the player is at: the one they are inside, or whose door they stand by. */
export function fineBeside(world: SavedWorld, s: Settlement, map: SiteMap): FineShop | null {
  const p = world.player;
  const all = peekFine(world.realm, s.id)?.shops ?? [];
  if (p.inside) return p.inside.site === s.id ? (all.find((x) => x.lot === p.inside!.building) ?? null) : null;
  const at = world.position;
  if (!at || (p.area && p.area !== "village")) return null;
  const d = (x: FineShop) => {
    const f = map.buildings[x.lot]?.front;
    return f ? Math.abs(f.x - at.x) + Math.abs(f.y - at.y) : Infinity;
  };
  return all.filter((x) => d(x) <= NEAR_DOOR()).sort((a, b) => d(a) - d(b))[0] ?? null;
}

const openAt = (hour: number): boolean => hour >= 8 && hour < 19;
const priceOf = (item: string): number => ITEMS[item]?.value ?? 0;
const sellable = (world: SavedWorld): string[] => Object.keys(world.player.inventory).filter((k) => (world.player.inventory[k] ?? 0) > 0 && GEMS.test(k) && priceOf(k) > 0).sort().slice(0, 4);

export function fineActions(world: SavedWorld, s: Settlement, map: SiteMap): { text: string; actions: SocietyAction[] } | null {
  const x = fineBeside(world, s, map);
  if (!x) return null;
  const open = openAt(world.hour);
  const stocked = stockOf(world.realm!, s.id, "luxuries") >= 0.05;
  const actions: SocietyAction[] = FINE[x.kind].wares.map((item) => {
    const cost = priceOf(item);
    return {
      id: `fine-buy:${x.lot}:${item}`, label: `Buy a ${item} (${formatMoney(cost)})`, op: "fine-buy", args: { lot: x.lot, item }, enabled: open && stocked && world.player.money >= cost,
      why: !open ? "Shut until morning" : !stocked ? "Nothing in the window but dust" : world.player.money < cost ? `You need ${formatMoney(cost)}` : item.startsWith("lantern") ? "It burns no oil" : "A gift for someone, or for yourself",
    };
  });
  if (x.kind === "jeweller") for (const item of sellable(world)) {
    const pays = Math.max(1, Math.round(priceOf(item) * PAYS));
    actions.push({ id: `fine-sell:${x.lot}:${item}`, label: `Sell your ${item} (${formatMoney(pays)})`, op: "fine-sell", args: { lot: x.lot, item }, enabled: open && purseOf(world, s, x) >= pays, why: !open ? "Shut until morning" : purseOf(world, s, x) < pays ? "They haven't the coin for it" : "They weigh it, and name a price" });
  }
  return { text: `At ${fineLine(x)}`, actions };
}

const purseOf = (world: SavedWorld, s: Settlement, x: FineShop): number => peekEstates(world.realm)?.purses[`hh:${s.id}:${x.lot}`]?.coin ?? 0;

export const FINE_OPS = new Set(["fine-buy", "fine-sell"]);
export function fineAct(world: SavedWorld, s: Settlement, map: SiteMap, op: string, args: Record<string, unknown>, pay: (realm: Realm, p: PlayerState, site: string, coin: number, why: string) => void): { ok: boolean; lines: string[]; minutes?: number } {
  const x = fineBeside(world, s, map);
  const p = world.player;
  const item = String(args.item ?? "");
  const purse = x ? peekEstates(world.realm)?.purses[`hh:${s.id}:${x.lot}`] : undefined;
  if (!x || String(x.lot) !== String(args.lot)) return { ok: false, lines: ["There's no such shop here."] };
  if (!openAt(world.hour)) return { ok: false, lines: [`${x.name} is shut until morning.`] };
  if (op === "fine-sell") {
    const pays = Math.max(1, Math.round(priceOf(item) * PAYS));
    if (x.kind !== "jeweller" || !sellable(world).includes(item)) return { ok: false, lines: ["They have no use for that."] };
    if (!purse || purse.coin < pays) return { ok: false, lines: ["They haven't the coin for it."] };
    purse.coin -= pays;
    p.money += pays;
    p.inventory[item]! -= 1;
    if (p.inventory[item] === 0) delete p.inventory[item];
    return { ok: true, lines: [`You sell your ${item} at ${x.name} for ${formatMoney(pays)}.`], minutes: 5 };
  }
  if (!FINE[x.kind].wares.includes(item)) return { ok: false, lines: ["Nobody sells that here."] };
  const cost = priceOf(item);
  if (p.money < cost) return { ok: false, lines: [`That costs ${formatMoney(cost)}.`] };
  if (stockOf(world.realm!, s.id, "luxuries") < 0.05) return { ok: false, lines: ["There's nothing in the window but dust."] };
  takeStock(world.realm!, s.id, "luxuries", 0.05);
  if (purse) p.money -= cost;
  // Before the place's first reckoning a household has no purse yet; the town has the coin.
  if (purse) purse.coin += cost;
  else pay(world.realm!, p, s.id, cost, x.name);
  p.inventory[item] = (p.inventory[item] ?? 0) + 1;
  return { ok: true, lines: [`You buy a ${item} at ${x.name} for ${formatMoney(cost)}.`], minutes: 5 };
}
