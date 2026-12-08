import type { AdminSteering } from "@garden-of-eden/shared";
import { config } from "../config.js";
import { liveNotes } from "../npc/steerNotes.js";
import type { AdminContext } from "./context.js";

/** How many log lines the Steer tab shows. */
export const STEERING_LOG = 60;

/**
 * The Steer tab (`GET /api/admin/steering`): every NPC carrying a whisper, a goal or a call (the admin's or the master's), and the latest
 * pushes with their reasons, the master's refused proposals among them. Read-only, like the rest of admin/.
 */
export function steeringView(ctx: AdminContext): AdminSteering {
  const world = ctx.world();
  const town = ctx.town();
  const npcs: AdminSteering["npcs"] = [];
  for (const [id, a] of Object.entries(town.agents).sort((x, y) => (x[0] < y[0] ? -1 : 1))) {
    const notes = liveNotes(a.state, world.day);
    if (notes.length === 0) continue;
    const site = town.homeSiteOf(id);
    npcs.push({ id, ref: `cast:${id}`, name: a.persona.name, where: site ? (world.realm?.settlements[site]?.name ?? site) : null, notes });
  }
  const entries = (ctx.store?.directorEntries() ?? world.directorLog ?? []).filter((e) => e.kind === "admin-steer" || e.kind === "master-steer");
  const log = entries
    .slice(-STEERING_LOG)
    .reverse()
    .map((e) => ({ day: e.day, by: e.kind === "master-steer" ? ("master" as const) : ("admin" as const), ok: e.ok, text: e.proposal, why: e.reason, people: e.event ? e.event.split(",").filter(Boolean) : [] }));
  return { day: world.day, master: { on: config.master.on, pushes: config.master.pushes }, npcs, log };
}
