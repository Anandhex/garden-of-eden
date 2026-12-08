/**
 * One short line through the model the game is set to use (LLM_PROVIDER), to check the connection:
 * `npm run model:check` (reads .env). With LLM_PROVIDER=hermes it asks Hermes Agent to run HERMES_MODEL.
 */
import { makeProvider, providerLabel, unreachableMessage } from "../src/llm/index.js";

const llm = makeProvider();
console.log(`Checking ${providerLabel()}...`);
try {
  await llm.warmUp();
  const r = await llm.chat(
    { kind: "talk", system: "You are Bram, a gruff village blacksmith. Answer in one short sentence.", messages: [{ role: "user", content: "Good morning! What are you making?" }] },
    (d) => process.stdout.write(d),
  );
  const answered = "lastModel" in llm && llm.lastModel ? `, answered by ${String(llm.lastModel)}` : "";
  console.log(`\n\nOK: ${r.stats?.inputTokens ?? "?"} tokens in, ${r.stats?.outputTokens ?? "?"} out, ${Math.round(r.stats?.durationMs ?? 0)} ms${answered}.`);
} catch (err) {
  console.error(unreachableMessage(err));
  process.exit(1);
}
