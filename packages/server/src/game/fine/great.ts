import type { GreatKind, SocietyAction } from "@garden-of-eden/shared";
import type { SiteMap } from "../../web/sites.js";
import { formatMoney } from "../money.js";
import type { PlayerState } from "../../npc/types.js";
import { needsOf } from "../road/needs.js";
import type { Realm, Settlement } from "../realm/types.js";
import type { SavedWorld } from "../save.js";
import { NEAR_DOOR } from "../table/fare.js";

/** What a visitor can do at a great building (N135): bathe, see a play, be tended, hear a lecture. The coin is the place's. */
interface Use { label: string; cost: number; hours: number; from: number; to: number; done: string; why: string }
export const USES: Partial<Record<GreatKind, Use>> = {
  baths: { label: "Bathe", cost: 6, hours: 1, from: 8, to: 21, done: "You steam, and are scraped, and sit in the hot pool until your bones are warm.", why: "Warm again, and rested" },
  theatre: { label: "See the play", cost: 4, hours: 2, from: 14, to: 22, done: "You stand among the crowd in the pit and forget your feet for two hours.", why: "Two hours off your feet and out of your cares" },
  hospice: { label: "Be tended", cost: 0, hours: 2, from: 6, to: 21, done: "The acolytes wash and bind your hurts and ask for nothing.", why: "They tend anyone who comes" },
};

export function greatBeside(world: SavedWorld, s: Settlement, map: SiteMap): { lot: number; kind: GreatKind; name: string; use: Use } | null {
  const p = world.player;
  const of = (lot: number) => {
    const b = map.buildings[lot];
    const use = b ? USES[b.kind as GreatKind] : undefined;
    return b && use ? { lot, kind: b.kind as GreatKind, name: b.name, use } : null;
  };
  if (p.inside) return p.inside.site === s.id ? of(p.inside.building) : null;
  const at = world.position;
  if (!at || (p.area && p.area !== "village")) return null;
  for (const [lot, b] of map.buildings.entries()) if (b.front && Math.abs(b.front.x - at.x) + Math.abs(b.front.y - at.y) <= NEAR_DOOR()) {
    const g = of(lot);
    if (g) return g;
  }
  return null;
}
const openNow = (u: Use, hour: number) => hour >= u.from && hour < u.to;

export function greatActions(world: SavedWorld, s: Settlement, map: SiteMap): { text: string; actions: SocietyAction[] } | null {
  const g = greatBeside(world, s, map);
  if (!g) return null;
  const p = world.player;
  const { use } = g;
  const well = g.kind === "hospice" && p.hp >= p.maxHp;
  return {
    text: `At the ${g.name.toLowerCase()} of ${s.name}`,
    actions: [{ id: `great-use:${g.lot}`, label: `${use.label}${use.cost > 0 ? ` (${formatMoney(use.cost)})` : ""}`, op: "great-use", args: { lot: g.lot }, enabled: openNow(use, world.hour) && p.money >= use.cost && !well, why: !openNow(use, world.hour) ? `Open from ${use.from}:00 to ${use.to}:00` : well ? "You're not hurt" : p.money < use.cost ? `You need ${formatMoney(use.cost)}` : use.why }],
  };
}

export function greatAct(world: SavedWorld, s: Settlement, map: SiteMap, args: Record<string, unknown>, pay: (realm: Realm, p: PlayerState, site: string, coin: number, why: string) => void): { ok: boolean; lines: string[]; hours?: number } {
  const g = greatBeside(world, s, map);
  const p = world.player;
  if (!g || String(g.lot) !== String(args.lot)) return { ok: false, lines: ["Not here."] };
  if (!openNow(g.use, world.hour)) return { ok: false, lines: [`The ${g.name.toLowerCase()} is shut now.`] };
  if (p.money < g.use.cost) return { ok: false, lines: [`That costs ${formatMoney(g.use.cost)}.`] };
  if (g.kind === "hospice" && p.hp >= p.maxHp) return { ok: false, lines: ["You're not hurt."] };
  if (g.use.cost > 0) pay(world.realm!, p, s.id, g.use.cost, `the ${g.name.toLowerCase()}`);
  const n = needsOf(p, ((world.day - 1) * 24 + world.hour) * 60);
  if (g.kind === "baths") n.warm = 100;
  if (g.kind === "baths" || g.kind === "theatre") n.rest = Math.min(100, n.rest + 20);
  if (g.kind === "hospice") p.hp = Math.min(p.maxHp, p.hp + 20);
  return { ok: true, lines: [g.use.done], hours: g.use.hours };
}
