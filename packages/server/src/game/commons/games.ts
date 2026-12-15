import { config } from "../../config.js";
import { feastOn, FEAST_NAMES } from "../feasts/day.js";
import { realmNews } from "../realm/log.js";
import { ageOf } from "../liveness/common.js";
import { byIdOrder, neighbours, type CoCtx } from "./ctx.js";
import { COM, coUnit, count, note, standingOf } from "./state.js";

/**
 * V3 town against town (N104). Once a year, at Midsummer, a place may play its neighbour: mob football across the fields between them, or a
 * tug of war on a smaller green. The side with more young men has the better of it, with luck. The winners crow about it (pride: an event
 * for their best player), someone may be bruised or have a bone broken (never a death), and a game with hurts sours the neighbours a
 * little while a clean one warms them (V1). Shown: a crowd chasing a ball across the fields between the villages, or two lines on a rope.
 */
export function gamesWeek(c: CoCtx): void {
  const { realm, s, day, pl } = c;
  const feast = Array.from({ length: 7 }, (_, k) => feastOn(day + k)).find((f) => f !== null);
  if (feast !== "midsummer") return;
  if (pl.game && day - pl.game.day < config.daysPerYear / 2) return;
  const ns = neighbours(realm, s);
  if (ns.length === 0 || coUnit(realm, "game", s.id, day) >= COM.game()) return;
  // The neighbour they get on with best, or the one they most want to beat.
  const n = ns.slice().sort((a, b) => Math.abs(standingOf(realm, s.id, b.id)) - Math.abs(standingOf(realm, s.id, a.id)) || byIdOrder(a, b))[0]!;
  const young = c.adults.filter((r) => r.gender === "male" && ageOf(r, day) < 35).sort((a, b) => coUnit(realm, "player", a.id, day) - coUnit(realm, "player", b.id, day) || byIdOrder(a, b));
  if (young.length < 3) return;
  const kind = s.kind === "hamlet" || n.kind === "hamlet" ? "tug" : "football";
  const theirs = Math.max(3, Math.round(n.population * 0.12));
  const won = coUnit(realm, "game-won", s.id, day) < young.length / (young.length + theirs);
  const hurt = (coUnit(realm, "game-hurt-a", s.id, day) < COM.hurt() ? 1 : 0) + (coUnit(realm, "game-hurt-b", s.id, day) < COM.hurt() * 0.5 ? 1 : 0);
  pl.game = { with: n.id, kind, day, won, hurt };
  pl.nudge[n.id] = (pl.nudge[n.id] ?? 0) + (hurt > 0 ? -0.05 * hurt : 0.03);
  count(realm, "town-games");
  const word = kind === "football" ? "the football" : "the tug of war";
  note(realm, day, s.id, `${word} against ${n.name}: ${won ? "won" : "lost"}${hurt > 0 ? `, ${hurt} hurt` : ""}`);
  const best = young[0]!;
  c.evt("town-game", best.id, `game:${s.id}:${day}`, `${s.name} ${won ? "beat" : "lost to"} ${n.name} at ${word} on ${FEAST_NAMES[feast]}${won ? `, ${best.name} the hero of it` : ""}${hurt > 0 ? `; ${hurt} limped home` : ""}`, won ? 2 : 1, { witnesses: young.slice(1, 5).map((r) => r.id) });
  if (won && hurt >= 2) realmNews(realm, day, s.id, "life", `${s.name} beat ${n.name} at ${word}, and both sides have the bruises to show for it.`, 1, [s.name, n.name]);
}
