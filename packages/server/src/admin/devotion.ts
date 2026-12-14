import type { AdminSection } from "@garden-of-eden/shared";
import type { AdminContext } from "./context.js";
import { config } from "../config.js";
import { peekDevotion, saintsAt } from "../game/devotion/state.js";

/**
 * Faith lived (N99) on the admin page: the Society card's section (counts, saints, religious houses, hunts, preachers, clergy, minorities,
 * holy places, orders of knights and the last happenings) and a place's rows (its shrine, house, holy place, minority and this week).
 */
type Row = [string, string, string?];

const counts = (m: Record<string, number>): string =>
  Object.entries(m)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([k, n]) => `${k} ${n}`)
    .join(", ") || "none";

export function devotionSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  const title = "Faith lived (N99)";
  if (!realm) return [{ title, unavailable: "no realm" }];
  if (!config.society.devotion) return [{ title, unavailable: "DEVOTION=off" }];
  const d = peekDevotion(realm);
  if (!d) return [{ title, unavailable: "no week of faith has run yet" }];
  const place = (id: string) => realm.settlements[id]?.name ?? id;
  const name = (id: string) => ctx.store?.people.get(id)?.name ?? id;
  const fac = (id: string) => realm.factions[id]?.name ?? id;
  const saints = Object.values(d.saints);
  const clergy = Object.entries(d.clergy);
  const rows: Row[] = [
    ["Counts", counts(d.counts)],
    ["Saints (H1)", saints.slice(-10).map((s) => `${s.name} (${s.kind}, ${fac(s.faith)}) at ${place(s.shrine)}: ${s.cures} cures, ${s.pilgrims} pilgrims, ${s.offerings} copper${s.stolen ? `, stolen from ${place(s.stolen.from)}` : ""}${s.fakes ? `, ${s.fakes} fakes sold` : ""}`).join("; ") || "none"],
    ["Religious houses (H2)", Object.values(d.houses).map((h) => `${h.name} (${h.kind}): ${h.members.length} members, ${h.coin} coin, ${h.land} land, ${h.books} books, ${h.pupils} pupils${h.plundered ? `, plundered day ${h.plundered}` : ""}`).join("; ") || "none"],
    ["Hunts (H3)", Object.values(d.hunts).slice(-8).map((h) => `${place(h.site)}: ${h.name} as ${h.as} for ${h.why}: ${h.outcome} (day ${h.day})`).join("; ") || "none"],
    ["Preachers (H4)", Object.values(d.preachers).slice(-8).map((p) => `${p.name} of ${place(p.home)}${p.fate ? `: ${p.fate}` : ` at ${place(p.at)}`}, ${p.followers.length} followers`).join("; ") || "none"],
    ["Clergy (H9)", `${clergy.filter(([, c]) => c.rank === "canon" && !c.stripped).length} canons, ${clergy.filter(([, c]) => c.rank === "bishop" && !c.stripped).length} bishops, ${clergy.filter(([, c]) => c.vice && !c.stripped).length} with a hidden vice, ${clergy.filter(([, c]) => c.stripped).length} stripped`],
    ["Minorities (H10)", Object.entries(d.minorities).map(([site, m]) => `${place(site)}: ${m.people} of ${fac(m.faith)}, ${m.treat}${m.temple ? ", own temple" : ""}${m.fled ? `, ${m.fled} fled` : ""}${m.taxed ? `, ${m.taxed} taxed` : ""}`).slice(0, 12).join("; ") || "none"],
    ["Holy places (H8)", `${Object.keys(d.sacred).length} known; ${Object.values(d.sacred).filter((s) => s.church === "blessed").length} blessed, ${Object.values(d.sacred).filter((s) => s.church === "banned").length} banned, ${Object.values(d.sacred).filter((s) => s.desecrated).length} desecrated`],
    ["Orders of knights (H11)", Object.values(d.orders).map((o) => `${o.name} (${fac(o.church)}) at ${place(o.castle)}: ${o.knights.length} knights under ${name(o.master)}, ${o.coin} coin, ${o.escorts} escorts, ${o.fought} fights${o.feared ? ", feared" : ""}${o.suppressed ? ", put down" : ""}`).join("; ") || "none"],
    ...d.last.slice(-12).reverse().map((x): Row => [`day ${x.day}, ${place(x.site)}`, x.text]),
  ];
  return [{ title: `${title}: ${saints.length} saints, ${Object.keys(d.houses).length} houses, ${Object.keys(d.orders).length} orders`, rows }];
}

export function devotionPlaceRows(ctx: AdminContext, site: string): Row[] {
  const realm = ctx.world().realm;
  const d = peekDevotion(realm);
  if (!realm || !d) return [];
  const out: Row[] = [];
  const pl = d.places[site];
  for (const s of saintsAt(realm, site)) out.push([`Shrine (N99 H1)`, `${s.name}: ${s.cures} cures, ${s.pilgrims} pilgrims`]);
  const h = d.houses[site];
  if (h) out.push(["Religious house (N99 H2)", `${h.name}: ${h.members.length} members`]);
  const sp = d.sacred[site];
  if (sp) out.push(["Holy place (N99 H8)", `${sp.name} (${sp.kind}), ${sp.offerings} offerings${sp.church ? `, ${sp.church}` : ""}${sp.desecrated ? `, desecrated day ${sp.desecrated}` : ""}`]);
  const m = d.minorities[site];
  if (m) out.push(["Minority (N99 H10)", `${m.people} of ${realm.factions[m.faith]?.name ?? m.faith}, ${m.treat}`]);
  if (pl) out.push(["Faith this week (N99)", `luck ${pl.luck}, ${pl.confessed} confessed, ${pl.pardons} pardons${pl.fast ? ", fasting" : ""}${pl.saintDay ? `, ${pl.saintDay} at the saint's day` : ""}`]);
  return out;
}
