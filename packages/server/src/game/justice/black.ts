import { gangsAtPlace } from "../gangs/day.js";
import { guildAt } from "../thieves/guilds.js";
import { atWar } from "../realm/economy.js";
import { priceFactorAt } from "../trade/model.js";
import { GOOD_DEFS, type Good } from "../trade/goods.js";
import { config } from "../../config.js";
import type { WeekCtx } from "./ctx.js";
import { byIdOrder, purseToHolder, purseToPurse } from "./ctx.js";
import { count, JUS, jusDice, note } from "./state.js";
import { watchArmed } from "../supply/extras.js";

const WATCHED: Good[] = ["bread", "salt", "iron"];

/**
 * C11 wartime black markets (N100). When bread, salt or iron run dear (N94 prices at `black_at` times their base or more), or the place's
 * kingdom is at war (iron for blades), a black market opens: the place's gang (N88) runs it, or a merchant where there is none, selling at
 * night from the back doors of shops. A few households buy at a mark-up (their purses to the guild's coffer or the merchant's household),
 * and the watch now and then catches the runner (a smuggling case, N48). Shown: figures trading at the back doors of shops at night, with a
 * lantern and sacks.
 */
export function blackWeek(c: WeekCtx): void {
  const { realm, store, s, day, pl } = c;
  delete pl.black;
  const war = atWar(realm, s);
  const dear = config.society.trade ? WATCHED.filter((g) => priceFactorAt(realm, s.id, g) >= JUS.blackAt() || (war && g === "iron")) : war ? (["iron"] as Good[]) : [];
  if (dear.length === 0) return;
  const gang = gangsAtPlace(store, s.id)[0];
  const guild = guildAt(realm, s.id);
  const runner = gang ? c.byId.get(gang.data.leader) : c.adults.filter((r) => r.job === "merchant").sort(byIdOrder)[0];
  if (!runner) return;
  const rng = jusDice(realm, "black", s.id, day);
  const buyers = c.adults.filter((r) => r.id !== runner.id && r.home !== null && (c.purseOf(r)?.coin ?? 0) > 10).sort(byIdOrder);
  const n = Math.min(buyers.length, 2 + Math.floor(rng() * 5));
  let sold = 0;
  for (let k = 0; k < n; k++) {
    const b = buyers[Math.floor(rng() * buyers.length)]!;
    const g = dear[Math.floor(rng() * dear.length)]!;
    const price = Math.max(1, Math.round(GOOD_DEFS[g].base * (config.society.trade ? priceFactorAt(realm, s.id, g) : 1) * JUS.markup()));
    sold += gang && guild ? purseToHolder(realm, c.purseOf(b), `f:${guild.id}`, price, `${GOOD_DEFS[g].word} sold at the back door`, day) : purseToPurse(c.purseOf(b), c.purseOf(runner), price);
  }
  if (sold <= 0) return;
  const lots = [runner.home, ...c.adults.filter((r) => r.shop !== null && r.shop !== undefined).map((r) => r.shop!)].filter((x): x is number => x !== null && x !== undefined).slice(0, 3);
  pl.black = { goods: dear.map((g) => GOOD_DEFS[g].word), lots, by: gang ? "gang" : "merchant" };
  c.evt("black-trade", runner.id, `black:${s.id}:${day}`, `${runner.name} sold ${dear.map((g) => GOOD_DEFS[g].word).join(" and ")} at the back doors of ${s.name} by night, for ${sold} copper`, 2, { why: war ? "the war" : "the dearth" });
  count(realm, "black-markets");
  note(realm, day, s.id, `black market in ${dear.join(", ")}: ${sold} copper`);
  if (rng() < JUS.blackCaught() * watchArmed(realm, s.id)) {
    store.records.put({ id: `case:black:${runner.id}:${day}`, kind: "case", site: s.id, a: null, b: runner.id, since: day, status: "open", ended: null, data: { crime: "smuggling", accused: runner.id, text: "selling on the black market" } });
    count(realm, "black-caught");
  }
}
