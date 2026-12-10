import type { AdminSection } from "@garden-of-eden/shared";
import type { AdminContext } from "./context.js";
import { bandCounts, bandsList, bandsOf } from "../game/wild/bands.js";
import { depositCounts } from "../game/wild/deposits.js";
import { fishIn, wildCounts } from "../game/wild/herds.js";
import { plantCounts } from "../game/wild/plants.js";
import type { Track } from "../game/wild/raids.js";
import { renewOf, RENEW_KINDS } from "../game/wild/renew.js";
import { kindOf } from "../game/wild/roster.js";
import { peekWild } from "../game/wild/state.js";

/**
 * The Wilds (N79 decision 23), on the Society card: the land cells, what lives, grows and lies in them, the bands with their leaders,
 * shamans, homes, hoards, raids and hunger, the wild's last happenings and the raiders' tracks, and the director's renewals. Read-only.
 */
type Row = [string, string, string?];

export function wildsSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  const st = realm ? peekWild(realm) : undefined;
  if (!realm || !st) return [{ title: "The wild (N79)", unavailable: "the wild has not run yet (WILD=off, or no ecology)" }];
  const day = ctx.world().day;
  const place = (id: string | undefined) => (id ? (realm.settlements[id]?.name ?? id) : "?");
  const cells = Object.values(st.cells);
  const owned = cells.filter((c) => c.owner !== null).length;
  const counts = wildCounts(st);
  const herds = Object.values(st.herds);
  const summary: Row[] = [
    ["Land cells", `${cells.length}: ${owned} a place's land, ${cells.length - owned} the wild; ${cells.filter((c) => c.features.includes("barrow")).length} barrows, ${cells.filter((c) => c.features.includes("caves")).length} with caves, ${cells.filter((c) => c.features.includes("oldwood")).length} of old wood`],
    ["Herds", `${herds.length} herds, ${herds.reduce((a, h) => a + h.n, 0)} head: ${Object.entries(counts).filter(([k]) => kindOf(k)?.tracked === "herd").sort((a, b) => b[1] - a[1]).map(([k, n]) => `${kindOf(k)?.plural ?? k} ${n}`).join(", ")}`],
    ["Waters", `${Object.keys(st.waters).length} waters, ${Object.values(st.waters).reduce((a, w) => a + fishIn(w), 0)} fish: ${Object.entries(counts).filter(([k]) => kindOf(k)?.tracked === "water").sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ")}`],
  ];
  const bc = bandCounts(realm);
  summary.push(["Bands", Object.entries(bc).sort((a, b) => b[1].members - a[1].members).map(([k, v]) => `${kindOf(k)?.plural ?? k} ${v.members} in ${v.bands}`).join(", ") || "none"]);
  const dens = Object.values(bandsOf(st).dens);
  summary.push(["Dens dug in the wild", dens.length === 0 ? "none" : dens.map((d) => `${d.people} at ${d.cell}`).join(", ")]);
  const dc = depositCounts(st);
  summary.push(["Deposits (loads known / unknown)", Object.entries(dc).sort().map(([k, v]) => `${k} ${v.known}/${v.unknown} (${v.deposits})`).join(", ")]);
  const pc = plantCounts(st);
  summary.push(["Stands", `${pc.stands}: ${Object.entries(pc.trees).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ")}`]);
  summary.push(["Herb patches", `${pc.patches}: ${Object.entries(pc.herbs).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ")}`]);
  summary.push(["Raids", `${realm.stats.wild_raids ?? 0} raids by the wild's bands (${realm.stats.wild_raids_won ?? 0} won); ${realm.stats.wild_hoards_returned ?? 0} hoards brought back`]);
  const out: AdminSection[] = [{ title: "The wild (N79): land, herds, bands, deposits and plants", rows: summary }];
  // The bands that matter most: those that raid, those with names, the biggest.
  const bands = bandsList(realm)
    .filter((p) => p.count > 0)
    .sort((a, b) => (b.raids ?? 0) - (a.raids ?? 0) || (b.alpha ? 1 : 0) - (a.alpha ? 1 : 0) || b.count - a.count || (a.id < b.id ? -1 : 1))
    .slice(0, 40);
  out.push({
    title: `Bands of the wild (${bandsList(realm).filter((p) => p.count > 0).length}; the 40 that matter most)`,
    rows: bands.map((p): Row => {
      const k = kindOf(p.kind ?? "");
      const lead = p.alpha ? realm.figures[p.alpha] : undefined;
      const bits = [
        `${p.count} ${k?.plural ?? p.species} in ${p.cell}`,
        lead ? `led by ${lead.name}${lead.alive ? "" : " (dead)"}` : p.chief ? `a ${p.chief} chief` : "",
        p.shaman ? "with a shaman" : "",
        p.home ? `from ${p.home}` : p.from ? `risen from ${p.from}` : "",
        p.hunger ? `hunger ${p.hunger}` : "",
        p.raids ? `${p.raids} raids, last on ${place(p.foe)}` : "",
        p.loot ? `hoard ${Object.entries(p.loot).map(([s, n]) => `${n}c of ${place(s)}`).join(", ")}` : "",
        p.bounty ? `bounty ${p.bounty}c` : "",
        p.timid !== undefined && day < p.timid ? "timid" : "",
      ].filter(Boolean);
      return [p.id, bits.join("; "), lead ? `person:${lead.id}` : undefined];
    }),
  });
  const tracks = ((bandsOf(st) as { tracks?: Track[] }).tracks ?? []).slice(-15).reverse();
  out.push({ title: "Tracks lately (raiders' trails, which the player can follow)", rows: tracks.map((t): Row => [`Day ${t.day}`, `${t.band} from ${t.cell} toward ${place(t.to)}`, `place:${t.to}`]) });
  out.push({ title: "The wild's last happenings", rows: st.events.slice(-30).reverse().map((e): Row => [`Day ${e.day}`, `${e.ref} (${e.kind}${e.n ? ` ${e.n}` : ""}): ${e.how}${e.by ? `, by ${realm.settlements[e.by]?.name ?? realm.figures[e.by]?.name ?? e.by}` : ""}`]) });
  const renewals = realm.director.filter((p) => (RENEW_KINDS as readonly string[]).includes(p.kind)).slice(-15).reverse();
  const closed = Object.entries(renewOf(st).closed).filter(([, until]) => until > day);
  out.push({
    title: "Renewals by the director (when the wild runs low)",
    rows: [
      ...renewals.map((p): Row => [`Day ${p.day}`, `${p.kind} ${p.target}: ${p.reason}${p.ok ? "" : " (nothing came of it)"}`]),
      ...closed.map(([k, until]): Row => [`Closed season`, `${realm.kingdoms[k]?.name ?? k} until day ${until}`]),
      ["Added by renewals", `game ${realm.stats.wild_renewed_game ?? 0}, fish ${realm.stats.wild_renewed_fish ?? 0}, timber ${realm.stats.wild_renewed_timber ?? 0}, herbs ${realm.stats.wild_renewed_herbs ?? 0}; ${realm.stats.wild_new_seams ?? 0} seams bared, ${realm.stats.wild_renewed_kinds ?? 0} bands renewed`],
    ],
  });
  return out;
}

/** The wild's rows of "Everyone tracked": bands by row, and what must stay at nought. */
export function wildTrackedRows(ctx: AdminContext): Row[] {
  const realm = ctx.world().realm;
  const st = realm ? peekWild(realm) : undefined;
  if (!realm || !st) return [];
  const store = ctx.store;
  const bands = bandsList(realm).filter((p) => p.count > 0);
  const members = bands.reduce((a, p) => a + p.count, 0);
  const rows: Row[] = [];
  if (store) {
    const rowed = bands.reduce((a, p) => a + store.beasts.livingCount(p.id), 0);
    const without = bands.filter((p) => store.beasts.livingCount(p.id) === 0).length;
    rows.push(["Wild bands (N79)", `${bands.length} bands, ${members} members, ${rowed} of them beast rows; bands without rows: ${without}`]);
  } else rows.push(["Wild bands (N79)", `${bands.length} bands, ${members} members (no database: counted)`]);
  const tracks = (bandsOf(st) as { tracks?: Track[] }).tracks ?? [];
  rows.push(["Raids without a band (N79)", `${tracks.filter((t) => !realm.packs[t.band] && !t.band.startsWith("band_")).length}`]);
  const nameless = st.events.filter((e) => ["hunted", "fished", "gathered", "logged"].includes(e.how) && !e.by).length;
  rows.push(["Takes without a taker (N79)", `${nameless}`]);
  return rows;
}
