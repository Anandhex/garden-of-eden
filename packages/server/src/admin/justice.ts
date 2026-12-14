import type { AdminSection } from "@garden-of-eden/shared";
import type { AdminContext } from "./context.js";
import { config } from "../config.js";
import { peekJustice } from "../game/justice/state.js";
import { roadsFrom } from "../game/justice/roads.js";

/**
 * Crime and justice (N100) on the admin page: the Society card's section (counts, captives, swindlers, outlaws, stolen goods on stalls,
 * the judges' circuits, the most dangerous roads and the last happenings) and a place's rows (its watch, gaol, strike and roads).
 */
type Row = [string, string, string?];

const counts = (m: Record<string, number>): string =>
  Object.entries(m)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([k, n]) => `${k} ${n}`)
    .join(", ") || "none";

export function justiceSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  const title = "Crime and justice (N100)";
  if (!realm) return [{ title, unavailable: "no realm" }];
  if (!config.society.justice) return [{ title, unavailable: "JUSTICE=off" }];
  const d = peekJustice(realm);
  if (!d) return [{ title, unavailable: "no week of crime and justice has run yet" }];
  const place = (id: string) => realm.settlements[id]?.name ?? id;
  const captives = Object.values(d.captives);
  const swindlers = Object.values(d.swindlers);
  const outlaws = Object.values(d.outlaws);
  const stalls = Object.values(d.stalls);
  const roads = Object.entries(d.roads).sort((a, b) => b[1].danger - a[1].danger || (a[0] < b[0] ? -1 : 1));
  const rows: Row[] = [
    ["Counts", counts(d.counts)],
    ["Captives (C7)", `${captives.filter((k) => !k.fate).length} held; ` + (captives.slice(-8).map((k) => `${k.name} of ${place(k.home)} by ${k.bandName}, ${k.asked} asked${k.fate ? `: ${k.fate}` : ""}`).join("; ") || "none")],
    ["Swindlers (C6)", swindlers.slice(-8).map((x) => `${x.name} (${x.kind}) of ${place(x.home)}${x.fate ? `: ${x.fate}` : ` at ${place(x.at)}`}, ${x.gulled} gulled, ${x.coin} copper`).join("; ") || "none"],
    ["Stolen goods (C4)", stalls.slice(-8).map((x) => `${x.name} from ${x.ownerName} of ${place(x.from)} on a stall at ${place(x.at)}${x.seen ? ", known again" : x.sold ? ", sold" : ""}`).join("; ") || "none"],
    ["Outlaws (G8)", outlaws.slice(-8).map((o) => `${o.name} by ${place(o.near)} (${o.road}), ${o.robbed} robbed, ${o.price} on their head${o.hero ? ", folk hero" : ""}${o.fate ? `: ${o.fate}` : ""}`).join("; ") || "none"],
    ["Judges' circuits (G3)", Object.entries(d.circuits).map(([k, c]) => `${realm.kingdoms[k]?.name ?? k}: ${c.judgeName} at ${place(c.at)} (${c.towns.length} towns)`).join("; ") || "none"],
    ["Roads (R7)", roads.slice(0, 8).map(([id, r]) => `${id.split("~").map(place).join("–")} ${r.danger}${r.patrol !== undefined && r.patrol >= realm.day ? ", patrolled" : ""}${r.gibbet !== undefined ? ", gibbet" : ""}`).join("; ") || "none"],
    ["Informers (C10)", `${Object.values(d.informers).filter((x) => x.side === "watch").length} for the watch, ${Object.values(d.informers).filter((x) => x.side === "gang").length} for the gangs`],
    ...d.last.slice(-12).reverse().map((x): Row => [`day ${x.day}, ${place(x.site)}`, x.text]),
  ];
  return [{ title: `${title}: ${captives.filter((k) => !k.fate).length} captives, ${outlaws.filter((o) => !o.fate).length} outlaws, ${swindlers.filter((x) => !x.fate).length} swindlers`, rows }];
}

export function justicePlaceRows(ctx: AdminContext, site: string): Row[] {
  const realm = ctx.world().realm;
  const d = peekJustice(realm);
  if (!realm || !d) return [];
  const out: Row[] = [];
  const pl = d.places[site];
  if (pl?.captain) out.push(["Watch (N100 C5)", `captain ${pl.captain.name}${pl.captain.crooked ? " (crooked)" : ""}, ${pl.pocketed} copper pocketed this week`]);
  if (pl) out.push(["Crime this week (N100)", `${pl.thugs.length} shops called on, ${pl.smashed.length} windows smashed, ${pl.grate.length} at the grate, ${pl.hungry} hungry, ${pl.waiting} waiting for the judge${pl.strike ? `, ${pl.strike.name} on strike over ${pl.strike.why}` : ""}${pl.black ? `, black market in ${pl.black.goods.join(", ")}` : ""}`]);
  const rd = roadsFrom(realm, site);
  if (rd.length > 0) out.push(["Roads (N100 R7)", rd.map((r) => `${realm.settlements[r.to]?.name ?? r.to} ${r.danger}${r.patrol ? " patrolled" : ""}`).join(", ")]);
  return out;
}
