import type { AdminSection } from "@garden-of-eden/shared";
import type { AdminContext } from "./context.js";
import { config } from "../config.js";
import { peekLearning } from "../game/learning/state.js";
import { WAY_KINDS } from "../game/learning/ways.js";

/**
 * Knowledge and the wider world (N103) on the admin page: the Society card's section (counts, schools and readers, libraries, ways known
 * and secret, crazes, healers, apprentices, boats, the last happenings) and a place's rows.
 */
type Row = [string, string, string?];

const counts = (m: Record<string, number>): string =>
  Object.entries(m)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([k, n]) => `${k} ${n}`)
    .join(", ") || "none";

export function learningSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  const title = "Knowledge and the wider world (N103)";
  if (!realm) return [{ title, unavailable: "no realm" }];
  if (!config.society.learning) return [{ title, unavailable: "LEARNING=off" }];
  const d = peekLearning(realm);
  if (!d) return [{ title, unavailable: "no week of learning has run yet" }];
  const place = (id: string) => realm.settlements[id]?.name ?? id;
  const places = Object.entries(d.places);
  const ways: Record<string, number> = {};
  let secrets = 0;
  for (const [, p] of places) for (const w of WAY_KINDS) if (p.ways[w]) {
    ways[w] = (ways[w] ?? 0) + 1;
    if (p.ways[w]!.secret) secrets++;
  }
  const appr = Object.values(d.apprentices);
  const schools = places.filter(([, p]) => p.school);
  const readers = places.length > 0 ? places.reduce((n, [, p]) => n + p.readers, 0) / places.length : 0;
  const rows: Row[] = [
    ["Counts", counts(d.counts)],
    ["Schools and readers (K1)", `${schools.length} schools, ${schools.reduce((n, [, p]) => n + (p.school?.pupils ?? 0), 0)} pupils; readers ${Math.round(readers * 100)}% on average`],
    ["Libraries (K2)", places.filter(([, p]) => p.books > 0).sort((a, b) => b[1].books - a[1].books).slice(0, 8).map(([id, p]) => `${place(id)}: ${p.books} books${p.forbidden ? ` (${p.forbidden} forbidden)` : ""}, ${p.copyists} copyists`).join("; ") || "none"],
    ["Know-how (K3, K4)", `${counts(ways)}; ${secrets} kept as guild secrets`],
    ["Customs (K5)", places.slice().sort((a, b) => b[1].drift - a[1].drift).slice(0, 6).map(([id, p]) => `${place(id)} drift ${p.drift.toFixed(2)}, incomers ${Math.round(p.mixed * 100)}%`).join("; ") || "none"],
    ["Patrons (K7)", places.filter(([, p]) => p.works.length > 0).slice(0, 8).map(([id, p]) => `${place(id)}: ${p.works.map((w) => `${w.kind} for ${w.byName}`).join(", ")}`).join("; ") || "none"],
    ["Healers (K8)", places.filter(([, p]) => p.healer).slice(0, 8).map(([id, p]) => `${place(id)}: ${p.healer!.name} (${p.healer!.method}, skill ${p.healer!.skill}), queue ${p.queue}`).join("; ") || "none"],
    ["Crazes (K9)", places.filter(([, p]) => p.craze).slice(0, 8).map(([id, p]) => `${place(id)}: ${p.craze!.name}`).join("; ") || "none"],
    ["Tongues (K11)", places.filter(([, p]) => p.foreign || p.interpreters > 0).slice(0, 8).map(([id, p]) => `${place(id)}: ${p.interpreters} interpreters${p.foreign ? `, none for ${place(p.foreign)}` : ""}`).join("; ") || "none"],
    ["Apprentices (E8)", `${appr.filter((a) => a.journeyman === undefined).length} bound, ${appr.filter((a) => a.journeyman !== undefined && !a.judged).length} journeymen, ${appr.filter((a) => a.judged?.passed).length} made masters; ${appr.filter((a) => a.hard).length} hard masters`],
    ["Boats (R5)", places.filter(([, p]) => p.boats).slice(0, 8).map(([id, p]) => `${place(id)}: ${p.boats!.fishing} fishing, ${p.boats!.trade} trading${p.boats!.ferry ? ", ferry" : ""}`).join("; ") || "none"],
    ["Letters (R6)", `${places.reduce((n, [, p]) => n + p.letters, 0)} written by townsfolk, ${d.opened.length} opened on the way`],
    ["The world known (R8)", places.slice(0, 8).map(([id, p]) => `${place(id)} knows ${p.known.length}${p.mapmaker ? ` (mapmaker ${p.mapmaker.name})` : ""}`).join("; ")],
    ...d.last.slice(-12).reverse().map((x): Row => [`day ${x.day}, ${place(x.site)}`, x.text]),
  ];
  return [{ title: `${title}: ${schools.length} schools, ${Object.values(ways).reduce((a, b) => a + b, 0)} ways known, ${appr.length} apprentices`, rows }];
}

export function learningPlaceRows(ctx: AdminContext, site: string): Row[] {
  const realm = ctx.world().realm;
  const d = peekLearning(realm);
  if (!realm || !d) return [];
  const pl = d.places[site];
  if (!pl) return [];
  const bits: string[] = [`readers ${Math.round(pl.readers * 100)}%`];
  if (pl.school) bits.push(`${pl.school.kind} school, ${pl.school.pupils} pupils`);
  if (pl.books > 0) bits.push(`${pl.books} books`);
  const ways = WAY_KINDS.filter((w) => pl.ways[w]);
  if (ways.length > 0) bits.push(`ways: ${ways.map((w) => `${w}${pl.ways[w]!.secret ? " (secret)" : ""}`).join(", ")}`);
  bits.push(`drift ${pl.drift.toFixed(2)}`);
  if (pl.healer) bits.push(`healer ${pl.healer.name} (${pl.healer.method})`);
  if (pl.craze) bits.push(`craze: ${pl.craze.name}`);
  if (pl.boats) bits.push(`boats ${pl.boats.fishing}+${pl.boats.trade}${pl.boats.ferry ? ", ferry" : ""}`);
  bits.push(`knows ${pl.known.length} places`);
  if (pl.notices.length > 0) bits.push(`${pl.notices.length} notices`);
  return [["Knowledge and the world (N103)", bits.join(", ")]];
}
