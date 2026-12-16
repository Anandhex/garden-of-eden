import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { AdminSeeds, AdminSeedYear } from "@garden-of-eden/shared";
import { config } from "../config.js";

/**
 * N104 A7, seeds side by side: the yearly numbers of the last `npm run sim:years` (saves/balance-report.json, next to the save file), for
 * each seed, so a balance change shows at a glance. Read from the file only: the server never runs a sim for it. A report from before
 * N104 has no yearly numbers: its last day stands alone.
 */
export function seedsView(): AdminSeeds {
  const file = join(dirname(config.saveFile), "balance-report.json");
  if (!existsSync(file)) return { file: null, years: 0, live: "", seeds: [] };
  try {
    const j = JSON.parse(readFileSync(file, "utf8")) as { years?: number; live?: string; report?: Array<Record<string, unknown>> };
    const seeds = (j.report ?? []).map((r) => {
      const last = r.last as { day: number; population: number; food: { mean: number }; prosperity: { mean: number }; wars: number; factions: number; abandoned: number; fallen: number; coin: { total: number }; journeys: number; starving: string[] } | undefined;
      const yearly = (r.yearly as AdminSeedYear[] | undefined) ?? (last ? [{ day: last.day, population: last.population, food: Math.round(last.food.mean), prosperity: Math.round(last.prosperity.mean), wars: last.wars, factions: last.factions, abandoned: last.abandoned, fallen: last.fallen, coin: last.coin.total, journeys: last.journeys, starving: last.starving.length }] : []);
      const failed = ((r.bounds as Array<{ id: string; ok: boolean }> | undefined) ?? []).filter((b) => !b.ok).map((b) => b.id);
      return { seed: Number(r.seed), hash: String(r.hash ?? ""), failed, yearly };
    });
    return { file, years: j.years ?? 0, live: j.live ?? "", seeds };
  } catch {
    return { file, years: 0, live: "", seeds: [] };
  }
}
