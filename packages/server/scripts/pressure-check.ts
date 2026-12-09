/**
 * What the pressures (N77 step 1) read in a realm-only run: `SEEDS=1..5 DAYS=480 npx tsx packages/server/scripts/pressure-check.ts`.
 * Prints every kingdom's six pressures each year, and the highest each reached, to set the thresholds from.
 */
import { config } from "../src/config.js";
import { generatePeoples } from "../src/game/peoples/generate.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { realmDay } from "../src/game/realm/day.js";
import { PRESSURE_KEYS, peekPressure } from "../src/game/rule/pressure.js";
import { ruleOf } from "../src/game/rule/model.js";

config.realm = true;
const seeds = (process.env.SEEDS ?? "1..5").split("..").map(Number);
const days = Number(process.env.DAYS ?? 480);
const every = Number(process.env.EVERY ?? config.daysPerYear * 2);
const all: Record<string, number[]> = {};
for (let seed = seeds[0]!; seed <= (seeds[1] ?? seeds[0]!); seed++) {
  const realm = generateRealm(seed, 1);
  generatePeoples(realm, 1);
  for (let d = 2; d <= days; d++) {
    realmDay(realm, d);
    if (d % 12 !== 0) continue;
    for (const k of Object.values(realm.kingdoms)) {
      if (k.fallen || k.species) continue;
      const p = peekPressure(realm, k.id);
      if (!p) continue;
      for (const key of PRESSURE_KEYS) (all[key] ??= []).push(p[key]);
      if (d % every === 0) console.log(`seed ${seed} d${d} ${k.name} ${ruleOf(realm, k).form} legit ${realm.figures[k.ruler ?? ""]?.legit}: ${PRESSURE_KEYS.map((x) => `${x} ${p[x]}`).join(", ")}`);
    }
  }
}
for (const key of PRESSURE_KEYS) {
  const xs = [...(all[key] ?? [])].sort((a, b) => a - b);
  const q = (f: number) => xs[Math.min(xs.length - 1, Math.floor(f * xs.length))];
  console.log(`${key}: n ${xs.length} min ${xs[0]} p25 ${q(0.25)} median ${q(0.5)} p75 ${q(0.75)} p90 ${q(0.9)} max ${xs.at(-1)}`);
}
