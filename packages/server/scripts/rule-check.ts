/**
 * A quick realm-only check of N75 (no people store): `npx tsx packages/server/scripts/rule-check.ts` (SEEDS=1..3 DAYS=480).
 * Prints each realm's forms of rule, the reigns, the votes and any capital outside its own kingdom.
 */
import { config } from "../src/config.js";
import { generatePeoples } from "../src/game/peoples/generate.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { realmDay } from "../src/game/realm/day.js";
import { peekRuleState, ruleOf } from "../src/game/rule/model.js";

config.realm = true;
const seeds = (process.env.SEEDS ?? "1..3").split("..").map(Number);
const days = Number(process.env.DAYS ?? 480);
for (let seed = seeds[0]!; seed <= (seeds[1] ?? seeds[0]!); seed++) {
  const realm = generateRealm(seed, 1);
  generatePeoples(realm, 1);
  const t0 = Date.now();
  for (let d = 2; d <= days; d++) realmDay(realm, d);
  const rs = peekRuleState(realm)!;
  const forms = Object.values(realm.kingdoms).filter((k) => !k.fallen).map((k) => `${k.name}: ${ruleOf(realm, k).form}${k.ruler ? ` (${realm.figures[k.ruler]?.name}, ${ruleOf(realm, k).how}, legit ${realm.figures[k.ruler]?.legit})` : " (headless)"}`);
  const outside = Object.values(realm.kingdoms).filter((k) => !k.fallen && realm.settlements[k.capital]?.kingdom !== k.id).map((k) => k.name);
  const headless = Object.values(realm.kingdoms).filter((k) => !k.fallen && !k.ruler).map((k) => k.name);
  console.log(`seed ${seed}: ${Date.now() - t0}ms`);
  console.log("  forms:", forms.join(" | "));
  console.log("  reigns:", rs.reigns.length, "ended:", rs.reigns.filter((r) => r.to !== undefined).length, "claims:", rs.claims.length, "votes:", rs.votes.length, "late votes:", rs.votes.filter((v) => Math.abs(v.held - v.due) > 7).length);
  console.log("  stats:", Object.entries(realm.stats).filter(([k]) => /reign|pretend|council|regent|duel|thrones|house_|rule_|votes|successions|heirs/.test(k)).map(([k, v]) => `${k}=${v}`).join(" "));
  console.log("  capitals outside own kingdom:", outside.join(", ") || "none", "| headless kingdoms:", headless.join(", ") || "none");
  console.log("  news:", realm.news.filter((n) => n.kind === "vote" || n.kind === "succession").slice(-6).map((n) => `d${n.day} ${n.text}`).join("\n        "));
}
