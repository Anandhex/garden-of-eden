/**
 * A realm-only check of N77 (no people store): `SEEDS=1..5 DAYS=960 npx tsx packages/server/scripts/order-check.ts`.
 * Prints, per seed and in all, changes of form by kind, revolutions, coups, wars and thrones taken, and (VERBOSE=1) every change with its why.
 */
import { config } from "../src/config.js";
import { generatePeoples } from "../src/game/peoples/generate.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { realmDay } from "../src/game/realm/day.js";
import { checkRuleBounds } from "../src/game/rule/bounds.js";
import { peekRuleState, ruleOf } from "../src/game/rule/model.js";

config.realm = true;
const seeds = (process.env.SEEDS ?? "1..5").split("..").map(Number);
const days = Number(process.env.DAYS ?? 960);
const total: Record<string, number> = {};
for (let seed = seeds[0]!; seed <= (seeds[1] ?? seeds[0]!); seed++) {
  const realm = generateRealm(seed, 1);
  generatePeoples(realm, 1);
  for (let d = 2; d <= days; d++) realmDay(realm, d);
  const st = Object.entries(realm.stats)
    .filter(([k]) => /^(change_|order_|charters_|franchise_|coups|revolutions|restorations|theocracies|strongmen|church_falls|rebels_with|form_changes|wars$|wars_ended|thrones_taken|pretenders$|risings_at|regents_)/.test(k))
    .sort();
  console.log(`seed ${seed}: forms ${Object.values(realm.kingdoms).filter((k) => !k.fallen).map((k) => `${k.name}=${ruleOf(realm, k).form}`).join(", ")}`);
  console.log("  ", st.map(([k, v]) => `${k}=${v}`).join(" "));
  for (const [k, v] of st) total[k] = (total[k] ?? 0) + v;
  if (process.env.VERBOSE) for (const c of peekRuleState(realm)?.changes ?? []) console.log(`   d${c.day} ${realm.kingdoms[c.k]?.name} ${c.kind} ${c.from} -> ${c.to}: ${c.why}`);
  const bad = checkRuleBounds(realm).filter((b) => !b.ok);
  if (bad.length > 0) console.log("   BOUNDS FAIL:", bad.map((b) => `${b.name}: ${b.detail}`).join(" | "));
}
console.log("TOTAL", Object.entries(total).map(([k, v]) => `${k}=${v}`).join(" "));
