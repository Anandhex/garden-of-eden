import { isSmith } from "../../npc/actions.js";
import type { Town } from "../town.js";
import type { ForgeCtx } from "./player.js";

/** The smith whose forge it is: a talker of this place who works metal and is fit to sell some. */
export function smithHere(town: Town): ForgeCtx["smith"] {
  const a = town.talkersAt(town.site()).map((id) => town.agents[id]!).find((x) => isSmith(x.persona) && x.persona.buys.includes("iron ore") && !x.isDead && !x.state.outcome && !x.state.dormant);
  return a ? { persona: a.persona, state: a.state } : null;
}

/** What inventing at the forge works with, from the running game. */
export const forgeCtx = (town: Town): ForgeCtx => ({ realm: town.world.realm ?? null, site: town.site(), day: town.world.day, rng: town.actionRng(), smith: smithHere(town) });
