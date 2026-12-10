/**
 * Who belongs and who goes out: the share of working townsfolk sworn to a trade body (guild or association), and expeditions a year
 * (N63), over seeds. For balance of membership and exploration.
 *
 *   SEEDS=1,2,3 YEARS=2 LIVE=all npm run sim:belong
 */
import { runYears } from "../src/balance/run.js";
import { belongingShare, expeditionsPerYear } from "../src/game/society/belonging.js";

const seeds = (process.env.SEEDS ?? "1,2,3").split(",").map(Number);
const years = Number(process.env.YEARS ?? 2);
const live = process.env.LIVE ?? "all";
for (const seed of seeds) {
  const t0 = Date.now();
  const r = runYears({ seed, years, live });
  const b = belongingShare(r.realm, r.store);
  const ex = expeditionsPerYear(r.realm, years);
  console.log(`seed ${seed} (${((Date.now() - t0) / 1000).toFixed(0)} s): ${JSON.stringify(b)}`);
  console.log(`  expeditions a year ${JSON.stringify(ex)}`);
}
