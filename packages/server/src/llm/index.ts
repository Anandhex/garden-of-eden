import { config } from "../config.js";
import { AnthropicProvider } from "./anthropic.js";
import { HermesProvider } from "./hermes.js";
import { OllamaProvider } from "./ollama.js";
import type { LLMProvider } from "./provider.js";

/** A provider the game can also warm up (or check) before the first NPC speaks. */
export type GameProvider = LLMProvider & { warmUp(): Promise<void> };

/** The model the NPCs speak through, as LLM_PROVIDER says (config.llmProvider). Each call makes a new one (talk and background work keep their own). */
export function makeProvider(which = config.llmProvider): GameProvider {
  switch (which) {
    case "hermes":
      return new HermesProvider();
    case "anthropic":
      return new AnthropicProvider();
    default:
      return new OllamaProvider();
  }
}

/** Names the model in use, for start-up lines and errors. */
export function providerLabel(which = config.llmProvider): string {
  switch (which) {
    case "hermes":
      return `${config.hermes.provider ? `${config.hermes.provider}/` : ""}${config.hermes.model || "hermes-agent"} through Hermes at ${config.hermes.url}`;
    case "anthropic":
      return `${config.anthropic.model} from the Anthropic API`;
    default:
      return `${config.model} on Ollama at ${config.ollamaHost}`;
  }
}

/** What to tell the player when the model can't be reached. */
export function unreachableMessage(err: unknown, which = config.llmProvider): string {
  const why = (err as Error).message;
  switch (which) {
    case "hermes":
      return `Could not reach Hermes Agent at ${config.hermes.url}. Is \`hermes gateway\` running with API_SERVER_ENABLED=true, and is HERMES_API_KEY its API_SERVER_KEY? (${why})`;
    case "anthropic":
      return `Could not use the Anthropic API. Is ANTHROPIC_API_KEY set? (${why})`;
    default:
      return `Could not reach Ollama at ${config.ollamaHost}. Is it running? (${why})`;
  }
}
