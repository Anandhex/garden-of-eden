import type { AdminCard, AdminSection } from "@garden-of-eden/shared";
import { config } from "../config.js";
import { stories } from "../game/stories/detect.js";
import { dramaLog } from "../game/stories/drama.js";
import { livenessAverages, livenessDays } from "../game/stories/liveness.js";
import type { AdminContext } from "./context.js";
import { refOfId } from "./refs.js";

/**
 * Stories and liveness (N20) as a card (ref `stories`), drawn by the generic card renderer in its own tab: the best stories the code
 * found in chains of events that caused each other, how alive each of the last days was, and the drama manager's nudges. Until now
 * these were only at `/api/admin/stories`, which nothing on the page read. Read-only.
 */
type Row = [string, string, string?];

export function storiesCard(ctx: AdminContext): AdminCard | null {
  const store = ctx.store;
  const day = ctx.world().day;
  const sections: AdminSection[] = [];
  if (!store) sections.push({ title: "Stories", unavailable: "no database" });
  else {
    const days = livenessDays(store, 30);
    const avg = livenessAverages(days);
    sections.push({
      title: `How alive the world is (N20): last ${days.length} days`,
      rows: [
        ["Average", `${avg.distinctActions} distinct actions, ${avg.events} events, ${avg.storiesGrew} long stories grew, ${avg.namedMoved} about named people, ${avg.reachedPlayer} reached the player, ${avg.quietHours} quiet hours near the player`],
        ...[...days].reverse().slice(0, 14).map((d): Row => [`Day ${d.day}`, `${d.distinctActions} actions, ${d.events} events, ${d.storiesGrew} stories grew, ${d.namedMoved} named, ${d.reachedPlayer} reached the player, ${d.quietHours} quiet hours`]),
      ],
    });
    const best = stories(store, 40);
    sections.push({
      title: `Stories (N20): ${best.filter((s) => s.open).length} still going, best first`,
      rows: best.map((s): Row => {
        const who = s.people.map((p) => refOfId(ctx, p)).find((r): r is string => !!r);
        return [`${s.title}`, `${s.summary} (days ${s.firstDay}–${s.lastDay}, ${s.refs.length} steps, score ${Math.round(s.score)}${s.deaths ? `, ${s.deaths} dead` : ""}${s.open ? ", still going" : ""}${s.worded === "model" ? "" : ", template words"})`, who ?? (s.places[0] ? `place:${s.places[0]}` : undefined)];
      }),
    });
    const nudges = dramaLog(store, 30);
    sections.push(
      config.drama || nudges.length > 0
        ? { title: `The drama manager (N20): ${nudges.length} nudges`, rows: nudges.map((n): Row => [`Day ${n.day}`, `${n.action} (${n.thread}): ${n.reason}`]) }
        : { title: "The drama manager (N20)", unavailable: "off (DRAMA=on turns it on): it keeps a thread brewing near the player" },
    );
  }
  return { ref: "stories", kind: "stories", name: "Stories", subtitle: "Stage 1, N20: stories found in the chains of events, how alive the days are, and the drama manager", alive: true, site: null, siteName: null, doing: `day ${day}`, sections };
}
