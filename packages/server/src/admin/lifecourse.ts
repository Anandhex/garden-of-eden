import type { AdminSection } from "@garden-of-eden/shared";
import type { PersonRow } from "../store/peopleStore.js";
import type { AdminContext } from "./context.js";
import { config } from "../config.js";
import { peekLife, WOUND_WORDS } from "../game/lifecourse/state.js";
import { lifeTalkLines } from "../game/lifecourse/view.js";

/**
 * A whole life (N93) on the admin page: the Society card's section (counts, mourners, the wounded, bynames, veterans, yards, the poor and
 * the last happenings), a person's rows and a place's rows. Read-only: only peeks at the realm.
 */
type Row = [string, string, string?];

const counts = (m: Record<string, number>): string =>
  Object.entries(m)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([k, n]) => `${k} ${n}`)
    .join(", ") || "none";

export function lifecourseSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  const title = "A whole life (N93)";
  if (!realm) return [{ title, unavailable: "no realm" }];
  if (!config.society.lifecourse) return [{ title, unavailable: "LIFECOURSE=off" }];
  const l = peekLife(realm);
  if (!l) return [{ title, unavailable: "no life-course week has run yet" }];
  const day = realm.day;
  const place = (id: string) => realm.settlements[id]?.name ?? id;
  const name = (id: string) => ctx.store?.people.get(id)?.name ?? id;
  const mourning = Object.entries(l.mourn).filter(([, m]) => m.until > day);
  const widowed = Object.values(l.mourn).filter((m) => (m.widowUntil ?? 0) > day).length;
  const rows: Row[] = [
    ["Counts", counts(l.counts)],
    ["In mourning (P2)", `${mourning.length} now, ${widowed} widowed within the year`],
    ["Lasting wounds (P11)", `${Object.keys(l.wounds).length} people: ${counts(Object.values(l.wounds).flat().reduce<Record<string, number>>((a, w) => ((a[w] = (a[w] ?? 0) + 1), a), {}))}`],
    ["Bynames (P6)", `${Object.keys(l.bynames).length}: ${Object.values(l.bynames).slice(-12).join(", ") || "none yet"}`],
    ["Veterans (W3)", counts(Object.values(l.vets).reduce<Record<string, number>>((a, v) => ((a[v.path] = (a[v.path] ?? 0) + 1), a), {}))],
    ["Fostered (F1)", `${Object.keys(l.fostered).length}; street children ${Object.values(l.places).reduce((a, p) => a + p.street.length, 0)}`],
    ["Graveyards (B11)", Object.entries(l.yards).sort((a, b) => b[1].dug - a[1].dug).slice(0, 8).map(([s, y]) => `${place(s)} ${y.dug} dug, ${y.blocks} block${y.blocks === 1 ? "" : "s"}`).join("; ") || "none"],
    ["The poor (E16)", Object.entries(l.places).filter(([, p]) => p.poor.length).slice(0, 8).map(([s, p]) => `${place(s)}: ${p.poor.length}${p.almshouse ? " (almshouse)" : ""}, alms ${p.alms}`).join("; ") || "none"],
    ...mourning.slice(-10).map(([id, m]): Row => [name(id), `mourning ${m.for} (${m.kind}) till day ${m.until}${m.blame ? `, blames ${name(m.blame)}` : ""}`, `town:${id}`]),
    ...l.last.slice(-15).reverse().map((x): Row => [`day ${x.day}, ${place(x.site)}`, x.text]),
  ];
  return [{ title: `${title}: ${mourning.length} mourning, ${Object.keys(l.bynames).length} bynames`, rows }];
}

export function lifecoursePersonRows(ctx: AdminContext, row: PersonRow): Row[] {
  const realm = ctx.world().realm;
  const l = peekLife(realm);
  if (!realm || !l) return [];
  const out: Row[] = lifeTalkLines(realm, row, realm.day).map((t): Row => ["Life (N93)", t]);
  for (const w of l.wounds[row.id] ?? []) out.push(["Wound (N93)", WOUND_WORDS[w]]);
  return out;
}

export function lifecoursePlaceRows(ctx: AdminContext, site: string): Row[] {
  const realm = ctx.world().realm;
  const pl = peekLife(realm)?.places[site];
  if (!pl) return [];
  const name = (id: string) => ctx.store?.people.get(id)?.name ?? id;
  const out: Row[] = [];
  if (pl.council.length) out.push(["Elders' council (N93)", pl.council.map(name).join(", ")]);
  if (pl.poor.length) out.push(["The poor (N93)", pl.poor.map((p) => `${p.name} (${p.why})`).join(", ")]);
  if (pl.watching.length) out.push(["Handed on (N93)", pl.watching.map((w) => `${name(w.id)}, ${w.trade}`).join(", ")]);
  const rep = Object.entries(pl.repute).filter(([, v]) => v.word);
  if (rep.length) out.push(["Family names (N93)", rep.map(([k, v]) => `the ${k}s: ${v.word}`).join("; ")]);
  return out;
}
