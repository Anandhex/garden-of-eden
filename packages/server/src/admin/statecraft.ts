import type { AdminSection } from "@garden-of-eden/shared";
import type { AdminContext } from "./context.js";
import { config } from "../config.js";
import { peekStatecraft } from "../game/statecraft/state.js";

/**
 * Politics and war (N101) on the admin page: the Society card's section (counts, wards, plots, envoys, campaigns, feuds, progresses,
 * sieges, free companies, knights errant, laws made after events and the last happenings) and a place's rows (custom, reeve, siege state,
 * this week's sights).
 */
type Row = [string, string, string?];

const counts = (m: Record<string, number>): string =>
  Object.entries(m)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([k, n]) => `${k} ${n}`)
    .join(", ") || "none";

export function statecraftSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  const title = "Politics and war (N101)";
  if (!realm) return [{ title, unavailable: "no realm" }];
  if (!config.society.statecraft) return [{ title, unavailable: "STATECRAFT=off" }];
  const d = peekStatecraft(realm);
  if (!d) return [{ title, unavailable: "no week of politics and war has run yet" }];
  const place = (id: string) => realm.settlements[id]?.name ?? id;
  const crown = (id: string) => realm.kingdoms[id]?.name ?? id;
  const wards = Object.values(d.wards);
  const plots = Object.values(d.plots);
  const envoys = Object.values(d.envoys);
  const feuds = Object.values(d.feuds);
  const sieges = Object.values(d.sieges);
  const companies = Object.values(d.companies);
  const knights = Object.values(d.knights);
  const live = <T extends { ended?: number }>(xs: T[]) => xs.filter((x) => x.ended === undefined);
  const rows: Row[] = [
    ["Counts", counts(d.counts)],
    ["Wards and hostages (G5)", wards.filter((w) => w.status !== "home").slice(-8).map((w) => `${w.name} of ${crown(w.kingdom)} at ${place(w.host)} (${w.status})`).join("; ") || "none"],
    ["Plots at court (G6)", plots.slice(-8).map((p) => `${p.plotterName} against ${p.targetName} (${p.aim}, ${p.method}, strength ${p.strength.toFixed(2)})${p.end ? `: ${p.end.how}` : ""}`).join("; ") || "none"],
    ["Envoys (G10)", envoys.slice(-8).map((e) => `${e.name}, ${crown(e.from)} to ${crown(e.to)} (${e.purpose})${e.fate ? `: ${e.fate}` : ", riding"}`).join("; ") || "none"],
    ["Campaigns (G11)", Object.values(d.campaigns).slice(-6).map((c) => `${place(c.site)} day ${c.due}: ${c.candidates.map((x) => `${x.name} (${x.backers} backers, ${x.bought} bought)`).join(" v ")}${c.winner ? `, won by ${realm.figures[c.winner]?.name ?? c.winner}` : ""}`).join("; ") || "none"],
    ["Lords' feuds (G12)", feuds.slice(-8).map((f) => `${place(f.a)} v ${place(f.b)} over ${f.why}, ${f.raids} raids${f.ended !== undefined ? `: ${f.how ?? "ended"}` : ""}`).join("; ") || "none"],
    ["Progresses (G13)", Object.values(d.progress).filter((p) => p.ended === undefined).map((p) => `${p.rulerName} of ${crown(p.k)} at ${place(p.at)} (${p.held.length}/${p.towns.length} towns)`).join("; ") || "none"],
    ["Laws from events (G14)", d.edicts.slice(-6).map((e) => `${crown(e.k)} day ${e.day}: ${e.words}`).join("; ") || "none"],
    ["Sieges (W1)", sieges.slice(-8).map((s) => `${place(s.site)} since day ${s.since}, mines ${s.mines.toFixed(2)}${s.breach !== undefined ? ", breached" : ""}, ${s.sallies} sallies, ${s.starved} starved${s.terms ? `: ${s.terms.kind}` : ""}`).join("; ") || "none"],
    ["Free companies (W4)", companies.slice(-6).map((c) => `${c.name} under ${c.captainName}, ${c.men.length} men at ${place(c.at)}, ${c.employer ? `paid by ${c.employer.startsWith("k:") ? crown(c.employer.slice(2)) : c.employer}` : "unhired"}, ${c.plundered} plundered${c.ended !== undefined ? ", disbanded" : ""}`).join("; ") || "none"],
    ["Knights errant (W6)", `${live(knights).length} on the road; ` + (knights.slice(-6).map((k) => `${k.name} of ${place(k.home)}${k.squireName ? ` with ${k.squireName}` : ""}, ${k.deeds} wins in ${k.tourneys} tourneys${k.wed ? ", wed" : ""}`).join("; ") || "none")],
    ["Ties made (N78)", d.ties.slice(-6).map((t) => `${crown(t.a)}–${crown(t.b)} ${t.n > 0 ? "+" : ""}${t.n}: ${t.words}`).join("; ") || "none"],
    ...d.last.slice(-12).reverse().map((x): Row => [`day ${x.day}, ${place(x.site)}`, x.text]),
  ];
  return [{ title: `${title}: ${sieges.filter((s) => !s.terms).length} sieges, ${live(companies).length} companies, ${plots.filter((p) => !p.end).length} plots, ${live(feuds).length} feuds`, rows }];
}

export function statecraftPlaceRows(ctx: AdminContext, site: string): Row[] {
  const realm = ctx.world().realm;
  const d = peekStatecraft(realm);
  if (!realm || !d) return [];
  const pl = d.places[site];
  if (!pl) return [];
  const out: Row[] = [];
  const day = realm.day;
  const bits: string[] = [];
  if (pl.crown >= 0) bits.push(`crown law ${pl.crown.toFixed(2)}${pl.defied ? `, defied ${pl.defied.law} on day ${pl.defied.day}` : ""}`);
  if (pl.reeve) bits.push(`reeve ${pl.reeve.name}`);
  if (pl.starving) bits.push("starving under siege");
  if (pl.barred !== undefined && pl.barred > day) bits.push("gates barred");
  if (pl.scorched !== undefined && pl.scorched > day) bits.push("fields burned");
  if (pl.rebuild !== undefined && pl.rebuild > day) bits.push("rebuilding");
  if (pl.mixed && pl.mixed.until > day) bits.push(`loyalties mixed (was ${realm.kingdoms[pl.mixed.from]?.name ?? pl.mixed.from})`);
  if (pl.burned.some((b) => b.until > day)) bits.push(`${pl.burned.filter((b) => b.until > day).length} barns burned`);
  if (bits.length > 0) out.push(["Politics and war (N101)", bits.join(", ")]);
  if (day - pl.week < 7) {
    const wk: string[] = [];
    if (pl.speech) wk.push(`${pl.speech.name} spoke to ${pl.speech.crowd}`);
    if (pl.colours.length > 0) wk.push(`${pl.colours.length} households in colours`);
    if (pl.court) wk.push(`${pl.court.ruler} heard ${pl.court.petitions} petitions`);
    if (pl.moot) wk.push(`moot of ${pl.moot.crowd} settled ${pl.moot.settled}`);
    if (pl.gang) wk.push(`${pl.gang.n} in chains at ${pl.gang.work}`);
    if (pl.deserters) wk.push(`${pl.deserters.n} deserters`);
    if (pl.returned) wk.push(`${pl.returned.n} prisoners home`);
    if (pl.refugees) wk.push(`${pl.refugees.n} fled to ${realm.settlements[pl.refugees.to]?.name ?? pl.refugees.to}`);
    if (wk.length > 0) out.push(["This week (N101)", wk.join(", ")]);
  }
  return out;
}
