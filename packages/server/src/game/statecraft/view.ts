import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { config } from "../../config.js";
import type { Realm } from "../realm/types.js";
import { cultureAt } from "../culture/model.js";
import { campaignAt } from "./elections.js";
import { stubborn } from "./custom.js";
import { criedAt } from "./edicts.js";
import { envoysOf } from "./envoys.js";
import { feudOf } from "./feuds.js";
import { plotAt, plotEndedAt } from "./plots.js";
import { progressAt } from "./progress.js";
import { colourOf, peekStatecraft } from "./state.js";
import { wardsAt } from "./wards.js";
import { companyAt } from "./war/companies.js";
import { knightsAt, tourneyAt } from "./war/errant.js";
import { armiesAtField, sideName } from "../war/march.js";
import { peekLive } from "../live/model.js";
import { siegeAt } from "./war/sieges.js";

/**
 * Politics and war (N101) as it is seen. Read-only: only peeks at the realm (and the marks, for N55's memorial).
 * - A place's `locale.statecraft` (drawn by the client's iso/statecraft.ts): a young ward in home colours at a foreign court (G5); whispers in
 *   the hall and a courtier fleeing by night (G6); elders who will not have the crown's law (G7); envoys riding with banners and a reception
 *   in the hall (G10); a candidate's speech in the square and households in colours (G11); burned barns and retainers riding (G12); the
 *   royal procession and the court in the square (G13); the crier with a new law (G14); villagers under the moot tree (G15); a child with
 *   their true father's hair (F4); the siege camp with engines, smoke, mines and a breach, and the starving within (W1); a free company's
 *   banner and camp, barred gates (W4); burned fields and a refugee column (W5); a knight and squire, tents at a tourney (W6); scaffolds of
 *   rebuilding, prisoners home, the memorial stone (W8); deserters slinking along a back road (W10); a chained gang under guard (W11).
 * - A townsperson's talk lines (npc/depth/facts.ts).
 */
export interface LocaleStatecraft {
  wards?: Array<{ name: string; colour: number; hostage: boolean }>;
  whispers?: { fled: boolean; death: boolean };
  custom?: { crown: number; defied: boolean };
  envoys?: { riding: Array<{ colour: number; out: boolean }>; received?: { colour: number } };
  speech?: { colour: number; crowd: number; name: string };
  colours: Array<{ lot: number; colour: number }>;
  burned: number[];
  retainers?: { colour: number };
  procession?: { colour: number; court: boolean; ruler: string };
  cried?: { words: string };
  moot?: { crowd: number };
  likeness?: { hair: number; owned: boolean };
  siege?: { mines: number; breach: boolean; weeks: number; starving: boolean; sallied: boolean };
  camp?: { name: string; colour: number; men: number };
  fought?: number;
  company?: { name: string; colour: number; men: number; plunder: boolean };
  barred?: boolean;
  scorched?: boolean;
  refugees?: number;
  knights?: number;
  tourney?: boolean;
  rebuild?: boolean;
  returned?: number;
  memorial?: boolean;
  mixed?: boolean;
  deserters?: number;
  gang?: number;
}

export function localeStatecraft(realm: Realm | null | undefined, site: string | null | undefined, day: number, store?: Pick<WorldStore, "marks">): LocaleStatecraft | null {
  if (!config.society.statecraft || !realm || !site) return null;
  const st = peekStatecraft(realm);
  if (!st) return null;
  const pl = st.places[site];
  const wk = !!pl && day - pl.week < 7;
  const out: LocaleStatecraft = { colours: wk ? pl!.colours.slice(0, 12) : [], burned: pl ? pl.burned.filter((x) => x.until > day).map((x) => x.lot).slice(0, 6) : [] };
  const wards = wardsAt(realm, site);
  if (wards.length > 0) out.wards = wards.slice(0, 3).map((w) => ({ name: w.name, colour: w.colour, hostage: w.status === "hostage" }));
  const plot = plotAt(realm, site);
  const ended = plotEndedAt(realm, site, day);
  if (plot || ended) out.whispers = { fled: ended?.end?.how === "leaked", death: ended?.end?.how === "struck" };
  if (pl && pl.crown >= 0 && (stubborn(pl.crown) || (pl.defied && day - pl.defied.day < 14))) out.custom = { crown: pl.crown, defied: !!pl.defied && day - pl.defied.day < 14 };
  const env = envoysOf(realm, site, day);
  if (env.riding.length > 0 || env.received) out.envoys = { riding: env.riding.slice(0, 3).map((e) => ({ colour: e.colour, out: e.fromSite === site })), ...(env.received ? { received: { colour: env.received.colour } } : {}) };
  if (wk && pl!.speech) out.speech = { colour: pl!.speech.colour, crowd: pl!.speech.crowd, name: pl!.speech.name };
  else {
    const camp = campaignAt(realm, site);
    if (camp && camp.candidates.length > 0) out.speech = { colour: camp.candidates[0]!.colour, crowd: 3, name: camp.candidates[0]!.name };
  }
  if (wk && pl!.retainers) out.retainers = { colour: pl!.retainers.colour };
  else if (feudOf(realm, site) && out.burned.length > 0) out.retainers = { colour: feudOf(realm, site)!.colourA };
  const pr = progressAt(realm, site);
  if (pr) out.procession = { colour: pr.colour, court: pr.held.includes(site), ruler: pr.rulerName };
  const cried = criedAt(realm, site, day);
  if (cried) out.cried = { words: cried.words };
  if (wk && pl!.moot) out.moot = { crowd: pl!.moot.crowd };
  if (wk && pl!.likeness) out.likeness = { hair: pl!.likeness.hair, owned: !!pl!.likeness.owned };
  const sg = siegeAt(realm, site);
  if (sg) out.siege = { mines: sg.mines, breach: sg.breach !== undefined, weeks: Math.max(1, Math.round((day - sg.since) / 7)), starving: !!pl?.starving, sallied: sg.sallies > 0 };
  // An army camped outside, walls or none, and what a battle left on the ground (N110).
  const host = armiesAtField(realm, site).find((a) => a.side === "attackers");
  if (host) out.camp = { name: sideName(realm, host), colour: colourOf(realm, sideName(realm, host)), men: Object.values(host.raised).reduce((a, b) => a + b, 0) };
  const fight = realm.wars.flatMap((w) => w.battles.filter((b) => b.at === site && b.day <= day && day - b.day < 5)).at(-1);
  if (fight && !(fight.day === day && !peekLive(realm)?.places[site]?.battle?.won && peekLive(realm)?.places[site]?.battle)) out.fought = Math.min(30, fight.losses);
  const co = companyAt(realm, site);
  if (co) out.company = { name: co.name, colour: co.colour, men: Math.min(8, co.men.length + 1), plunder: !co.employer || (co.paidTo ?? 0) < day };
  if (pl?.barred !== undefined && pl.barred > day) out.barred = true;
  if (pl?.scorched !== undefined && pl.scorched > day) out.scorched = true;
  if (pl?.refugees && day - pl.refugees.day < 7) out.refugees = Math.min(12, pl.refugees.n);
  const kn = knightsAt(realm, site).length;
  if (kn > 0) out.knights = Math.min(3, kn);
  if (tourneyAt(realm, site, day)) out.tourney = true;
  if (pl?.rebuild !== undefined && pl.rebuild > day) out.rebuild = true;
  if (wk && pl!.returned) out.returned = Math.min(10, pl!.returned.n);
  if (store && [...store.marks.of(site).values()].some((m) => m.kind === "memorial")) out.memorial = true;
  if (pl?.mixed && pl.mixed.until > day) out.mixed = true;
  if (wk && pl!.deserters) out.deserters = Math.min(6, pl!.deserters.n);
  if (wk && pl!.gang) out.gang = Math.min(12, pl!.gang.n);
  const { colours, burned, ...rest } = out;
  const any = colours.length > 0 || burned.length > 0 || Object.keys(rest).length > 0;
  return any ? out : null;
}

/** What a talking person knows of politics and war about them, as plain lines for their talk sheet. */
/** A people's custom as they would put it: "here we ...". */
const CUSTOM_WORDS: Record<string, string> = {
  guest_right: "never turn a guest from the fire", bow_to_elders: "bow to our elders", bring_bread_to_hosts: "bring bread when we call on someone",
  bare_head_in_temple: "bare our heads in the temple", haggle_before_buying: "haggle before we buy", gift_to_hosts: "never come to a house empty-handed",
  thank_the_hunt: "thank the beast before we eat it", milk_offering: "pour the first milk on the ground", salute_magistrates: "salute a magistrate in the street",
};

export function statecraftTalkLines(realm: Realm | null | undefined, row: Pick<PersonRow, "id" | "name" | "site" | "home" | "faction"> | null, day: number): string[] {
  if (!config.society.statecraft || !realm || !row) return [];
  const st = peekStatecraft(realm);
  if (!st) return [];
  const out: string[] = [];
  const pl = st.places[row.site];
  if (pl && pl.crown >= 0 && stubborn(pl.crown)) {
    const custom = CUSTOM_WORDS[cultureAt(realm, row.site)?.customs[0] ?? ""];
    out.push(pl.defied && day - pl.defied.day < 28 ? `The crown has sent us a new law. That's not how we do it here${custom ? `: here we ${custom}` : ""}.` : `The crown's law is all very well in the capital. That's not how we do it here${custom ? `; here we ${custom}` : ""}.`);
  }
  const ward = st.wards[row.id];
  if (ward && ward.status !== "home") out.push(ward.status === "hostage" ? `You are held at ${realm.settlements[ward.host]?.name ?? "a foreign court"}, a hostage now our crowns are at war.` : `You were sent to be fostered at ${realm.settlements[ward.host]?.name ?? "a foreign court"}, a pledge of the peace.`);
  for (const w of wardsAt(realm, row.site).slice(0, 1)) if (w.id !== row.id) out.push(`${w.name}, a ward from ${realm.kingdoms[w.kingdom]?.name ?? "abroad"}, lives at the court here in their own colours.`);
  if (plotAt(realm, row.site)) out.push("There's whispering in the hall. Someone at court is plotting, mark me.");
  const camp = campaignAt(realm, row.site);
  if (camp && camp.candidates.length > 0) out.push(`They're all wearing colours for the vote. ${camp.candidates[0]!.name} promises ${camp.candidates[0]!.promise}.`);
  const kept = Object.values(st.campaigns).find((x) => x.site === row.site && x.remembered && day - x.remembered.day < 96);
  if (kept?.remembered) out.push(`${realm.figures[kept.remembered.who]?.name ?? "The new councillor"} promised ${kept.remembered.promise}. We'll see.`);
  const feud = feudOf(realm, row.site);
  if (feud) out.push(`Our lord and ${realm.figures[feud.a === row.site ? feud.lordB : feud.lordA]?.name ?? "the neighbour"} are at feud over ${feud.why}. Barns burn for it.`);
  const pr = progressAt(realm, row.site);
  if (pr) out.push(`${pr.rulerName} is here on progress. Everyone with a grievance is queuing to be heard.`);
  const cried = criedAt(realm, row.site, day);
  if (cried) out.push(`The crier read out a new law: ${cried.words}.`);
  if (pl?.reeve && pl.reeve.id === row.id) out.push("The moot chose you as reeve under the old tree.");
  else if (pl?.reeve) out.push(`${pl.reeve.name} is our reeve; the moot chose them.`);
  const sg = siegeAt(realm, row.site);
  if (sg) out.push(sg.breach !== undefined ? "They've brought the wall down with their mines. God help us when they come through." : `We've been besieged ${Math.max(1, Math.round((day - sg.since) / 7))} weeks. ${pl?.starving ? "We're eating the rats now." : "The granary holds, for now."}`);
  const co = companyAt(realm, row.site);
  if (co) out.push(`${co.name} are camped outside. Bar the doors.`);
  if (pl?.scorched !== undefined && pl.scorched > day) out.push("The enemy burned our fields. There'll be no harvest this year.");
  const kn = st.knights[row.id];
  if (kn && kn.ended === undefined) out.push(`You ride the roads as a knight errant, ${kn.deeds} win${kn.deeds === 1 ? "" : "s"} at the tourneys so far.`);
  if (pl?.mixed && pl.mixed.until > day) out.push(`We were ${realm.kingdoms[pl.mixed.from]?.name ?? "the old crown"}'s till the war. Half the town still thinks so.`);
  if (pl?.rebuild !== undefined && pl.rebuild > day) out.push("We're rebuilding what the war broke. Every hand is wanted.");
  return out;
}
