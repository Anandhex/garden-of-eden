import type { AdminCard, AdminSection } from "@garden-of-eden/shared";
import { config } from "../config.js";
import { stories } from "../game/stories/detect.js";
import { dramaLog } from "../game/stories/drama.js";
import { livenessAverages, livenessDays } from "../game/stories/liveness.js";
import type { AdminContext } from "./context.js";
import { refOfId } from "./refs.js";
import { callbacks } from "../game/stories/callbacks.js";
import { storyRef } from "../game/gossip/refs.js";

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
        // Told as a rumour (N20 step 4): how many people know the tale now.
        const tellers = store.knowledge.holders(storyRef(s.id)).length;
        return [`${s.title}`, `${s.summary} (days ${s.firstDay}–${s.lastDay}, ${s.refs.length} steps, score ${Math.round(s.score)}${s.deaths ? `, ${s.deaths} dead` : ""}${s.open ? ", still going" : ""}${s.worded === "model" ? "" : ", template words"}; ${tellers === 0 ? "nobody tells it" : `told by ${tellers} ${tellers === 1 ? "person" : "people"}`})`, who ?? (s.places[0] ? `place:${s.places[0]}` : undefined)];
      }),
    });
    // N21: the player's choices traced to what they led to, waiting to be told or told (by whom).
    const cbs = callbacks(store).slice(0, 30);
    const nameOf = (id: string) => ctx.town().personas[id]?.name ?? store.people.get(id)?.name ?? ctx.world().realm?.figures[id]?.name ?? id;
    sections.push(
      cbs.length > 0
        ? {
            title: `Callbacks (N21): ${cbs.filter((c) => !c.told).length} waiting, ${cbs.filter((c) => c.told).length} told`,
            rows: cbs.map((c): Row => {
              const choice = store.eventById(c.choice);
              const outcome = store.eventById(c.outcome);
              const path = c.path.map((id) => store.eventById(id)?.kind ?? "?").join(" → ");
              const told = c.told ? (c.told.by === "npc" ? `told on day ${c.told.day} by ${nameOf(c.told.npc ?? "")}` : `in the journal on day ${c.told.day}`) : "waiting for the player to learn how it ended, or for someone who knows both ends";
              return [`Day ${c.found}`, `${choice?.details ?? c.choice} → ${outcome?.details ?? c.outcome} (${path}); ${told}`, c.told?.npc ? (refOfId(ctx, c.told.npc) ?? undefined) : undefined];
            }),
          }
        : { title: "Callbacks (N21)", unavailable: "none yet: a notable event that traces back to something the player chose shows here" },
    );
    // N23: the input journal (or the replay of one).
    const j = ctx.journal?.({ hash: false }) as { mode: string; entries: number; applied: number; checks: number; done: boolean; diverged: string | null; day: number } | undefined;
    if (j) {
      sections.push({
        title: `The input journal (N23): ${j.mode}`,
        rows:
          j.mode === "replay"
            ? [["Replay", `${j.applied} of ${j.entries} inputs played, ${j.checks} checks matched${j.done ? ", done" : ""}`], ["Diverged", j.diverged ?? "no"]]
            : j.mode === "recording"
              ? [["Recording", `${j.entries} inputs since this session began; export the world (Health tab) and run npm run world:replay to watch it again`]]
              : [["Off", "JOURNAL=off: a played world can't be replayed"]],
      });
    }
    const nudges = dramaLog(store, 30);
    sections.push(
      config.drama || nudges.length > 0
        ? { title: `The drama manager (N20): ${nudges.length} nudges`, rows: nudges.map((n): Row => [`Day ${n.day}`, `${n.action} (${n.thread}): ${n.reason}`]) }
        : { title: "The drama manager (N20)", unavailable: "off (DRAMA=on turns it on): it keeps a thread brewing near the player" },
    );
  }
  return { ref: "stories", kind: "stories", name: "Stories", subtitle: "Stage 1, N20, N21, N23: stories and who tells them, how alive the days are, the player's choices traced to what they led to, the input journal, and the drama manager", alive: true, site: null, siteName: null, doing: `day ${day}`, sections };
}
