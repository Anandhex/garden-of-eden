import type { AdminSection } from "@garden-of-eden/shared";
import { budgetOf, quietDays } from "../game/realm/director.js";
import type { AdminContext } from "./context.js";

type Row = [string, string, string?];

/**
 * The director's day on the admin page (N72 decision 9): each kingdom's budget and what it spent, every push of the last day with its
 * reason, and the places longest without news (the ones it pushes first).
 */
export function directorCardSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  if (!realm) return [];
  const day = ctx.world().day;
  const last = Math.max(0, ...realm.director.map((p) => p.day));
  const today = realm.director.filter((p) => p.day === last);
  const placeOf = (target: string): string | undefined => (realm.settlements[target] ? target : (realm.packs[target]?.near ?? realm.dungeons[target]?.near ?? realm.figures[target]?.home ?? undefined));
  const kingdomOf = (target: string): string => {
    const s = realm.settlements[placeOf(target) ?? ""];
    return s ? (s.kingdom ?? "") : realm.kingdoms[target] ? target : "";
  };
  const kingdoms = [...Object.values(realm.kingdoms).filter((k) => !k.fallen).map((k) => [k.id, k.name] as const), ["", "free places"] as const];
  const budgets: Row[] = kingdoms
    .map(([id, name]) => [id, name, budgetOf(realm, id)] as const)
    .filter(([, , b]) => b > 0)
    .map(([id, name, b]): Row => [name, `${today.filter((p) => kingdomOf(p.target) === id).length} of ${b} pushes on day ${last}`]);
  const pushes: Row[] = today.map((p): Row => {
    const site = placeOf(p.target);
    return [`${p.kind.replace(/_/g, " ")}${p.ok ? "" : " (fell through)"}`, `${site ? `${realm.settlements[site]?.name ?? site}: ` : ""}${p.reason}`, site ? `place:${site}` : undefined];
  });
  const quiet: Row[] = Object.values(realm.settlements)
    .filter((s) => !s.abandoned && !s.fallen)
    .map((s) => [s, quietDays(realm, s.id, day)] as const)
    .sort((a, b) => b[1] - a[1] || a[0].id.localeCompare(b[0].id))
    .slice(0, 10)
    .map(([s, d]): Row => [s.name, d >= 30 ? "no news of note on record" : `${d} days without news of note`, `place:${s.id}`]);
  // The day's one log for all three directors (N72 decision 8): the morning's pushes, the master's nudges, the night's chronicles.
  const log = realm.directorDay;
  const name = (id: string) => ctx.town().personas[id]?.name ?? ctx.store?.people.get(id)?.name ?? realm.figures[id]?.name ?? id;
  const directors: Row[] = log
    ? [
        ...log.pushes.map((p): Row => [`morning: ${p.kind.replace(/_/g, " ")}${p.ok ? "" : " (fell through)"}`, `${p.place ? `${realm.settlements[p.place]?.name ?? p.place}: ` : ""}${p.why}`, p.place ? `place:${p.place}` : undefined]),
        ...log.nudges.map((n): Row => [`day: master ${n.kind}`, `${name(n.who)}${n.why ? `: ${n.why}` : ""}`]),
        ...log.chronicled.map((c): Row => [`night: ${c.kind.replace(/_/g, " ")}${c.ok ? "" : " (refused)"}`, `${c.kingdom ? (realm.kingdoms[c.kingdom]?.name ?? c.kingdom) : "the player's town"}: ${c.why}`]),
      ]
    : [];
  return [
    { title: `Directors, day ${log?.day ?? "-"}: ${log?.pushes.length ?? 0} pushes, ${log?.nudges.length ?? 0} nudges, ${log?.chronicled.filter((c) => c.ok).length ?? 0} chronicled`, rows: directors.length > 0 ? directors : [["None", "nothing logged yet today"]] },
    { title: `Director (N72): budgets, ${today.length} pushes on day ${last}`, rows: budgets.length > 0 ? budgets : [["None", "no kingdom has people"]] },
    { title: "Director's pushes, last day", rows: pushes.length > 0 ? pushes : [["None", "nothing pushed"]] },
    { title: "Quietest places (pushed first)", rows: quiet },
  ];
}
