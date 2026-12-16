import { config } from "../../config.js";
import { peekTrade } from "../trade/model.js";
import type { CoCtx } from "./ctx.js";

/**
 * E20 pay in kind (built in N94: trade/seasonal.ts `payInKind`, a village pays its debts and hands in grain carried to the payee, a town in
 * coin). N104 only shows it: a week in which a load of grain set out from this place as payment is marked, and the view draws a farmer
 * handing a sack of grain to the one he owes.
 */
export function inKindWeek(c: CoCtx): void {
  const { realm, s, day, pl } = c;
  if (!config.society.trade) return;
  const paid = (peekTrade(realm)?.ships ?? []).some((x) => x.kind === "pay" && x.from === s.id && x.depart > day - 7 && x.depart <= day + 7);
  if (paid) pl.inKind = day;
  else if (pl.inKind !== undefined && day - pl.inKind > 14) delete pl.inKind;
}
