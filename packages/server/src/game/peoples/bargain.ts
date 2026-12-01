import type { PlayerState } from "../../npc/types.js";
import { config } from "../../config.js";
import { unitFor } from "../dice.js";
import { transfer } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import type { Realm, Treaty } from "../realm/types.js";
import { peopleReputeOf } from "./repute.js";

/**
 * Dragon bargains (N54 D2, the part the first cut left out). A place that pays a dragon tribute can send someone up to its lair to bargain,
 * and the player can go. Old dragons talk, and they bargain as dragons do:
 *
 * - **Buy it off**: a hoard's worth (four tax days of tribute, from the player's own purse) and the dragon lets the place go: the tribute
 *   treaty ends early. A greedy dragon takes it; the coin goes into its hoard (its purse, through the ledger).
 * - **Plead**: words alone, weighed by the player's renown and what dragonkind think of them (reputation by people). Heard, the dragon
 *   halves the tribute; not heard, it breathes on them (half their health) and remembers.
 *
 * Once a season per dragon; every outcome is news.
 */

export interface DragonBargain {
  treaty: string;
  dragon: string;
  dragonName: string;
  place: string;
  amount: number;
}

/** The dragon a place pays tribute to, if any (where the player can go up to bargain). */
export function dragonTributeAt(realm: Realm, site: string, day: number): DragonBargain | null {
  const t = realm.treaties.find((x) => x.kind === "tribute" && !x.broken && x.until >= day && x.a === `s:${site}` && x.b.startsWith("p:") && realm.figures[x.b.slice(2)]?.species === "dragon" && realm.figures[x.b.slice(2)]?.alive);
  if (!t) return null;
  const d = realm.figures[t.b.slice(2)]!;
  return { treaty: t.id, dragon: d.id, dragonName: d.name, place: site, amount: t.amount ?? 0 };
}

/** What buying a dragon off costs. */
export const buyOffPrice = (b: Pick<DragonBargain, "amount">): number => Math.max(80, 4 * b.amount);

const seasonKey = (dragon: string, day: number) => `${dragon}:${Math.floor(day / Math.max(4, Math.round(config.daysPerYear / 4)))}`;

export function bargainWithDragon(realm: Realm, p: PlayerState, site: string, how: "buyoff" | "plead", day: number): { ok: boolean; lines: string[] } {
  const b = dragonTributeAt(realm, site, day);
  if (!b) return { ok: false, lines: ["No dragon holds this place to tribute."] };
  const s = realm.settlements[site]!;
  const asked = ((p.society ??= {}).dragonAsked ??= []) as string[];
  const key = seasonKey(b.dragon, day);
  if (asked.includes(key)) return { ok: false, lines: [`${b.dragonName} will not hear you again this season.`] };
  asked.push(key);
  const t = realm.treaties.find((x) => x.id === b.treaty) as Treaty;
  const dragon = realm.figures[b.dragon]!;
  if (how === "buyoff") {
    const price = buyOffPrice(b);
    if (p.money < price) return { ok: false, lines: [`${b.dragonName} would want ${price} copper for its hoard. You have ${p.money}.`] };
    transfer(realm, "player", `p:${dragon.id}`, price, `bought ${s.name} off from ${dragon.name}`, p, day);
    t.until = day;
    p.renown = Math.min(100, (p.renown ?? 0) + 5);
    realmNews(realm, day, site, "dragon", `A stranger climbed to ${b.dragonName}'s lair and bought ${s.name} free of its tribute.`, 7, [b.dragonName, s.name], { why: `${price} copper for the hoard` });
    tally(realm, "dragon_bargains");
    return { ok: true, lines: [`You climb to the lair and pour ${price} copper onto the hoard. ${b.dragonName} counts it with one eye open, and lets ${s.name} go.`] };
  }
  const repute = peopleReputeOf(p).dragon ?? 0;
  const chance = Math.max(0.05, Math.min(0.8, 0.15 + (p.renown ?? 0) / 200 + repute / 150 - dragon.greed * 0.2));
  const heard = unitFor(realm.seed, "dragon-plead", b.dragon, "player", day) < chance;
  if (heard) {
    t.amount = Math.max(10, Math.round((t.amount ?? 0) / 2));
    peopleReputeOf(p).dragon = Math.min(100, repute + 5);
    realmNews(realm, day, site, "dragon", `${b.dragonName} heard a stranger's plea for ${s.name} and halved its tribute.`, 6, [b.dragonName, s.name], { why: "it was amused" });
    tally(realm, "dragon_bargains");
    return { ok: true, lines: [`${b.dragonName} listens, and is amused. "Half, then. Tell them it was your tongue that saved them."`] };
  }
  p.hp = Math.max(1, Math.floor(p.hp / 2));
  peopleReputeOf(p).dragon = Math.max(-100, repute - 5);
  realmNews(realm, day, site, "dragon", `${b.dragonName} breathed on a stranger who came to plead for ${s.name}.`, 5, [b.dragonName, s.name], { why: "a dragon does not bargain with beggars" });
  return { ok: false, lines: [`${b.dragonName} does not care for your words. The heat of its breath sends you down the mountain half-burned.`] };
}
