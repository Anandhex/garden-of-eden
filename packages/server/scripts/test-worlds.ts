/**
 * Make the tests' fixed worlds (tests/worlds.ts) ahead of the run, so no test pays for them.
 *
 *   npm run test:worlds            # every world in FIXED_WORLDS
 *   npm run test:worlds -- 1       # only seed 1's (CI makes each seed in its own process, side by side)
 *
 * Kept under node_modules/.cache/test-worlds/<source hash> (or TEST_WORLDS_DIR): run it again after changing the game and it makes them anew.
 */
import "../tests/setup.js";
import { ensureWorld, FIXED_WORLDS, worldsDir } from "../tests/worlds.js";

const seeds = process.argv.slice(2).map(Number).filter((n) => Number.isInteger(n));
for (const { seed, day } of FIXED_WORLDS) {
  if (seeds.length && !seeds.includes(seed)) continue;
  const t = Date.now();
  const file = ensureWorld(seed, day);
  console.log(`seed ${seed} day ${day}: ${file} (${((Date.now() - t) / 1000).toFixed(1)} s)`);
}
console.log(`Fixed worlds in ${worldsDir()}`);
