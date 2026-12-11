import type { Realm } from "../realm/types.js";
import { GOOD_DEFS, GOODS, type Good } from "./goods.js";
import { peekTrade, priceFactorAt, priceOf, tradeOn } from "./model.js";

/**
 * What a place's talkers say of prices (N94, "Shown"): the dearest and cheapest goods, a riot or a panic at the market, the pay, and where a
 * trader would carry the dearest good. One line for an NPC's prompt (npc/persona.ts), only when something is out of the ordinary.
 */
export function tradeLine(realm: Realm, site: string, day: number): string | null {
  if (!tradeOn()) return null;
  const s = realm.settlements[site];
  const m = peekTrade(realm)?.places[site];
  if (!s || !m) return null;
  const ranked = GOODS.filter((g) => g !== "flour").map((g) => ({ g, f: priceFactorAt(realm, site, g) }));
  const dear = ranked.filter((x) => x.f >= 1.4).sort((a, b) => b.f - a.f || a.g.localeCompare(b.g)).slice(0, 2);
  const cheap = ranked.filter((x) => x.f <= 0.75).sort((a, b) => a.f - b.f || a.g.localeCompare(b.g)).slice(0, 2);
  const parts: string[] = [];
  const say = (g: Good, f: number) => `${GOOD_DEFS[g].word} is ${f >= 2 ? "very dear" : "dear"} (${Math.round(priceOf(realm, site, g))} copper a ${GOOD_DEFS[g].unit}, ${f >= 1.9 ? "twice" : "well over"} what it was)`;
  if (dear.length > 0) parts.push(dear.map((x) => say(x.g, x.f)).join(", and "));
  if (cheap.length > 0) parts.push(`${cheap.map((x) => GOOD_DEFS[x.g].word).join(" and ")} ${cheap.length === 1 ? "is" : "are"} cheap this season`);
  if (m.riot !== undefined && day - m.riot <= 14) parts.push(`there was a bread riot at the granary on day ${m.riot}`);
  else if (m.hoard) parts.push("folk grumble that the granary owners are holding flour back");
  if (m.panic !== undefined && m.panic >= day) parts.push("people are buying up flour and salt for fear of what is coming");
  if (m.wage >= 2.8) parts.push(`hands can ask ${m.wage.toFixed(1)} copper a day, there are so few of them`);
  else if (m.wage <= 1.6) parts.push("work is scarce and the pay poor");
  // Where the dearest good is cheaper, a road away (what a merchant would tell you).
  const top = dear[0];
  if (top) {
    const elsewhere = s.roads
      .map((id) => realm.settlements[id])
      .filter((x) => !!x && !x.abandoned)
      .map((x) => ({ name: x!.name, p: priceOf(realm, x!.id, top.g) }))
      .sort((a, b) => a.p - b.p)[0];
    if (elsewhere && elsewhere.p < priceOf(realm, site, top.g) * 0.8) parts.push(`traders say ${GOOD_DEFS[top.g].word} is cheaper in ${elsewhere.name}`);
  }
  return parts.length > 0 ? `In ${s.name}'s market: ${parts.join("; ")}.` : null;
}

/** For a talker's prompt: the line for where the player is. */
export function tradeLineHere(world: object): string | null {
  const w = world as { realm?: Realm | null; player?: { site?: string }; day?: number };
  if (!w.realm || !w.player?.site) return null;
  return tradeLine(w.realm, w.player.site, w.day ?? w.realm.day);
}
