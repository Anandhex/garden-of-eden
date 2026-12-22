/**
 * N22 (the cut playtest pack 1 needs, plans README section 22): `npm run sim:years` runs fresh worlds for years with no
 * model, samples them daily and checks every bound in src/balance/bounds.ts. A deliberately broken stabiliser is caught.
 * The full run (10 seeds × 10 years, everyone living) is `YEARS=10 SEEDS=1..10 LIVE=all npm run sim:years`.
 */
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BOUNDS } from "../src/balance/bounds.js";
import { config } from "../src/config.js";
import { longOnly } from "./long.js";

vi.setConfig({ testTimeout: 600_000 });
afterEach(() => config.balance.break.clear());

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");

describe("N22: long-run balance", () => {
  it("every bound names the phase that added it", () => {
    for (const b of BOUNDS) expect(b.phase).toMatch(/^N\d+/);
    expect(BOUNDS.map((b) => b.id)).toEqual(expect.arrayContaining(["population-band", "food-band", "coin-conserved", "fallen-band", "packs-band"]));
  });

  // The nightly balance jobs (sim:years, ten seeds for ten years) check every bound on a sound world, so this file doesn't live sound
  // worlds again: it proves a broken stabiliser is caught, and that the run then fails, in one five-year run.
  longOnly(it)("with famine relief broken, the food bound fails and sim:years exits 1", () => {
    let code = 0;
    let out = "";
    try {
      out = execFileSync("npx", ["tsx", "packages/server/scripts/sim-years.ts", "--bound", "food-band"], { cwd: root, env: { ...process.env, SEEDS: "1", YEARS: "5", BALANCE_BREAK: "no-famine-relief" }, stdio: "pipe" }).toString();
    } catch (e) {
      code = (e as { status: number }).status;
      out = String((e as { stdout?: Buffer }).stdout ?? "");
    }
    expect(code).toBe(1);
    expect(out).toMatch(/FAIL food-band/);
  });
});
