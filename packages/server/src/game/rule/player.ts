import type { PlayerState } from "../../npc/types.js";
import type { Rec } from "../../store/recordStore.js";
import type { WorldStore } from "../db.js";
import { titled } from "../realm/figures.js";
import { transfer } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import type { Figure, Kingdom, Realm } from "../realm/types.js";
import { playerKingdom } from "../kingdoms/player.js";
import { seasonDays } from "../weather.js";
import type { BandData } from "../unrest/bands.js";
import { mayChange } from "./change.js";
import { bodiesOf, mayStand, sitting, type Body } from "./council.js";
import { addClaim, claimsOn, ensureRule, peekRuleState, ruleStateOf } from "./model.js";
import { grantCharter, stepFranchise } from "./order.js";
import { pressureOf } from "./pressure.js";
import { formLine } from "./order.js";
import { franchiseWords } from "./words.js";
import { knob } from "../../catalog/tuning.js";

/**
 * The player's part in how the realm is ruled (N77 step 4, decision 5). Each is an op of the `society` action (society/player.ts) and a
 * function here, taking the realm and the player's state:
 *
 * - **petition** for a charter: a crown without one weighs the petition at the season (the player's name and guild count: `weight`);
 * - **vote** where the franchise lets them: a council's coming election is a day with a choice; the player's voice is a few ballots by renown;
 * - **stand** for a council seat: the vote's day decides it by their name and how many they could call on; a seat lets them **move** a widening or
 *   a narrowing of the franchise (their voice is one more seat's);
 * - **back a claimant** in exile or at home: coin to them (by `transfer`) makes the claim stronger (N78's claim wars read it);
 * - **fund a revolution:** coin behind a band (its strength, and the place's treasury: the coin is spent there on arms and bread);
 * - **a coup, for a post-holder:** a captain of the crown's army whom a plot sounds out may join it or refuse and put it down;
 * - the player's own crown **in its court panel**: its form, and a charter or a widening or narrowing of the franchise by decree.
 */
export const PETITION_BASE = knob("rule.petition_base", 6, [0, 24], "The player's part in how the realm is ruled (N77 step 4, decision 5). Each is an op of the `society` action (society/player.ts) and a function here, taking the realm and the player's state: - **petition** for a charter: a crown without...", { int: true });
export const BACK_PER = knob("rule.back_per", 20, [0, 80], "BACK_PER in game/rule/player.ts", { int: true });
export const FUND_MIN = knob("rule.fund_min", 50, [0, 200], "FUND_MIN in game/rule/player.ts", { int: true });
const NEED = { nobles: 5, guilds: 3, freeholders: 2, all_free: 2 } as const;

/** The player's standing as a voter by their name and company: a noble's at renown 50, a burgher's at 10 or in a guild, else a free person's. */
export function playerRank(p: Pick<PlayerState, "renown" | "society">): number {
  const r = p.renown ?? 0;
  return r >= 50 ? 5 : r >= 10 || p.society?.guild || p.society?.mageGuild ? 3 : 2;
}
const kingdomAt = (realm: Realm, site: string): Kingdom | undefined => {
  const id = realm.settlements[site]?.kingdom;
  const k = id ? realm.kingdoms[id] : undefined;
  return k && !k.fallen ? k : undefined;
};
const humanK = (k: Kingdom): boolean => !k.species || k.species === "human";

/** Sign a petition for a charter where the player is (a crown that has none and has not just refused). */
export function petitionCharter(realm: Realm, p: PlayerState, site: string, day: number): { ok: boolean; lines: string[] } {
  const k = kingdomAt(realm, site);
  if (!k || !humanK(k)) return { ok: false, lines: ["There's no crown here to petition."] };
  const rule = ensureRule(realm, k);
  if ((rule.form !== "crown" && rule.form !== "elective") || rule.charter) return { ok: false, lines: [rule.charter ? `${k.name} already has a charter.` : `${k.name} is not ruled by a crown: there is no charter to ask for.`] };
  const rs = ruleStateOf(realm);
  const refused = rs.refused?.[k.id];
  if (refused !== undefined && day - refused < 2 * seasonDays()) return { ok: false, lines: [`The crown refused a charter not long ago; nobody will sign again yet.`] };
  const list = (rs.petitions ??= {})[k.id] ?? (rs.petitions[k.id] = []);
  if (list.some((x) => x.who === "player" && day - x.day < seasonDays())) return { ok: false, lines: ["You've put your name to one this season already."] };
  const weight = PETITION_BASE() + Math.min(14, Math.floor((p.renown ?? 0) / 6)) + (p.society?.guild ? 4 : 0);
  list.push({ who: "player", day, weight });
  if (list.length > 12) list.splice(0, list.length - 12);
  tally(realm, "player_petitions");
  const ruler = k.ruler ? realm.figures[k.ruler] : undefined;
  return { ok: true, lines: [`You sign the petition for a charter in ${k.name} and carry it to those who will read it aloud. ${ruler ? `${titled(ruler)} will hear of it,` : "The court will hear of it,"} and so will the nobles and the guilds. It weighs ${weight} on the nobles' and the towns' side when the season's order is weighed.`] };
}

/** The body whose election is near, for the place the player is in. */
function bodyHere(realm: Realm, site: string, day: number): Body | undefined {
  const k = kingdomAt(realm, site);
  return bodiesOf(realm).find((b) => (b.kingdom ? b.kingdom.id === k?.id : b.site === site) && b.h.nextVote !== undefined && b.h.nextVote - day <= 12 && b.h.nextVote >= day);
}

/** Can the player vote or stand under this body's franchise? */
export const mayPlayer = (p: Pick<PlayerState, "renown" | "society">, b: Pick<Body, "h">): boolean => playerRank(p) >= NEED[b.h.franchise ?? "guilds"];

/** Cast the player's vote for someone standing in the council's coming election. */
export function castVote(realm: Realm, p: PlayerState, site: string, who: string, day: number): { ok: boolean; lines: string[] } {
  const b = bodyHere(realm, site, day);
  if (!b) return { ok: false, lines: ["No vote is coming here within a few days."] };
  if (!mayPlayer(p, b)) return { ok: false, lines: [`Only ${franchiseWords(b.h.franchise)} may vote here, and nobody counts you among them yet.`] };
  const f = candidatesOf(realm, b).find((x) => x.id === who || x.name.toLowerCase() === who.toLowerCase());
  if (!f) return { ok: false, lines: ["That is not someone who stands for the council here."] };
  const rs = ruleStateOf(realm);
  const had = rs.playerVotes?.[b.ref];
  (rs.playerVotes ??= {})[b.ref] = { for: f.id, day, weight: 1 + Math.floor((p.renown ?? 0) / 20) };
  tally(realm, "player_votes");
  return { ok: true, lines: [`You give your vote to ${f.name} for the council of ${b.name}, on day ${b.h.nextVote}.${had && had.for !== f.id ? ` (You had meant it for someone else.)` : ""}`] };
}

/** Those who may stand now for a body: grown figures of its kingdom the franchise allows. */
export function candidatesOf(realm: Realm, b: Body): Figure[] {
  const top = Object.values(realm.figures)
    .filter((f) => f.home !== null && realm.settlements[f.home]?.kingdom === (b.kingdom?.id ?? null) && (b.kingdom || f.home === b.site) && mayStand(f, b.h.franchise ?? "guilds"))
    .sort((a, c) => c.renown - a.renown || a.id.localeCompare(c.id))
    .slice(0, 10);
  // Those who sit now may stand again.
  const seated = sitting(realm, b.h);
  return [...seated, ...top.filter((f) => !seated.includes(f))];
}

/** The player puts their name forward for the council's seats in the coming election. */
export function standForSeat(realm: Realm, p: PlayerState, site: string, day: number): { ok: boolean; lines: string[] } {
  const b = bodyHere(realm, site, day);
  if (!b) return { ok: false, lines: ["No vote is coming here within a few days."] };
  if (!mayPlayer(p, b)) return { ok: false, lines: [`Only ${franchiseWords(b.h.franchise)} may sit here, and nobody counts you among them yet.`] };
  const rs = ruleStateOf(realm);
  if (rs.standing?.[b.ref]) return { ok: false, lines: ["Your name is already up."] };
  (rs.standing ??= {})[b.ref] = { day, name: p.name, renown: p.renown ?? 0, friends: Math.min(10, Math.floor((p.money ?? 0) / 100)) };
  tally(realm, "player_candidacies");
  return { ok: true, lines: [`You put your name up for the council of ${b.name}. The vote is on day ${b.h.nextVote}; what your name is worth by then decides it.`] };
}

/** A body has just voted: the player's ballot is spent, and where they stood their seat is decided (called by councilDay). */
export function afterVote(realm: Realm, b: Body, day: number): void {
  const rs = peekRuleState(realm);
  if (!rs) return;
  if (rs.playerVotes?.[b.ref]) delete rs.playerVotes[b.ref];
  const st = rs.standing?.[b.ref];
  if (!st) return;
  delete rs.standing![b.ref];
  const size = Math.max(3, (b.h.seats ?? []).length);
  // Their name against the seats: renown and friends, a seat in four or so for a known name.
  const chance = Math.max(0.05, Math.min(0.7, 0.08 + st.renown / 160 + st.friends / 40 - (b.h.franchise === "nobles" ? 0.1 : 0)));
  const won = unitSeat(realm, b.ref, day) < chance * (size > 4 ? 1.2 : 1);
  (rs.seated ??= {})[b.ref] = won ? { day, until: day + (b.h.term ?? 96) } : { day, until: -1 };
  if (won) {
    tally(realm, "player_seats");
    realmNews(realm, day, b.site, "vote", `${st.name}, a stranger who has made a name, was voted onto the council of ${b.name}.`, 5, [b.name], { why: "their name carried the vote" });
  }
}
const unitSeat = (realm: Realm, ref: string, day: number): number => {
  let h = 2166136261 ^ realm.seed;
  for (const c of `seat:${ref}:${day}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 10000) / 10000;
};

/** Does the player hold a seat now on this body? */
export const seatOf = (realm: Realm, ref: string, day: number): boolean => {
  const s = peekRuleState(realm)?.seated?.[ref];
  return !!s && s.until > day;
};

/** A councillor (the player) moves to widen or narrow the franchise: one more voice among the seats. */
export function moveFranchise(realm: Realm, p: PlayerState, site: string, widen: boolean, day: number): { ok: boolean; lines: string[] } {
  const k = kingdomAt(realm, site);
  const b = bodiesOf(realm).find((x) => x.kingdom?.id === k?.id);
  if (!k || !b || !seatOf(realm, b.ref, day)) return { ok: false, lines: ["You hold no seat on a council here."] };
  if (!mayChange(realm, k, day)) return { ok: false, lines: [`${k.name}'s rule has changed lately, or the realm's has this season: the council will not take it up.`] };
  if (sitting(realm, b.h).length < 3) return { ok: false, lines: ["The council has too few seats sitting to vote."] };
  const done = stepFranchise(realm, k, widen, day, pressureOf(realm, k, day), `${p.name} moved it and the council took it up`, { extraYes: 1 });
  return done ? { ok: true, lines: [`The council of ${k.name} votes your motion through: the franchise is ${franchiseWords(k.rule!.franchise)} now.`] } : { ok: false, lines: ["The council votes it down, or there is nowhere further to move it."] };
}

/** Back a claimant to a throne with coin: the claim grows by the coin (BACK_PER copper a point, at most 15 a time). */
export function backClaimant(realm: Realm, p: PlayerState, site: string, who: string, amount: number, day: number): { ok: boolean; lines: string[] } {
  const k = kingdomAt(realm, site) ?? Object.values(realm.kingdoms).find((x) => !x.fallen && claimsOn(realm, x.id).some((c) => c.who === who || realm.figures[c.who]?.name.toLowerCase() === who.toLowerCase()));
  if (!k) return { ok: false, lines: ["There's no claim here to back."] };
  const c = claimsOn(realm, k.id).find((x) => x.who === who || realm.figures[x.who]?.name.toLowerCase() === who.toLowerCase());
  const f = c ? realm.figures[c.who] : undefined;
  if (!c || !f) return { ok: false, lines: [`Nobody with a claim on the throne of ${k.name} by that name.`] };
  const pay = Math.max(BACK_PER(), Math.floor(amount));
  if (p.money < pay) return { ok: false, lines: [`You haven't ${pay} copper to put behind ${f.name}.`] };
  const moved = transfer(realm, "player", `p:${f.id}`, pay, `the player backed ${f.name}'s claim`, p, day);
  if (moved <= 0) return { ok: false, lines: ["The coin would not go."] };
  const gain = Math.min(15, Math.floor(moved / BACK_PER()));
  addClaim(realm, f, k, c.strength + gain, day, c.why);
  tally(realm, "player_backed_claims");
  return { ok: true, lines: [`You put ${moved} copper behind ${f.name}'s claim on the throne of ${k.name}: it stands at ${Math.min(100, c.strength + gain)} now. Those who dislike the crown will hear whose coin it was.`] };
}

/** Put coin behind a band's rising (N57's band, with a form in its creed): its strength grows, and the place spends the coin. */
export function fundRevolution(realm: Realm, store: WorldStore, p: PlayerState, band: Rec<BandData>, amount: number, day: number): { ok: boolean; lines: string[] } {
  if (band.ended !== null || !band.site) return { ok: false, lines: ["That band is no more."] };
  const pay = Math.floor(amount);
  if (pay < FUND_MIN()) return { ok: false, lines: [`It would take at least ${FUND_MIN()} copper to arm anyone.`] };
  if (p.money < pay) return { ok: false, lines: [`You haven't ${pay} copper.`] };
  const moved = transfer(realm, "player", `s:${band.site}`, pay, `the player armed the band at ${band.site}`, p, day);
  if (moved <= 0) return { ok: false, lines: ["The coin would not go."] };
  band.data.funded = (band.data.funded ?? 0) + moved;
  store.records.patch<BandData>(band.id, { data: band.data });
  tally(realm, "player_funded_risings");
  return { ok: true, lines: [`You pay ${moved} copper into the band's hands: bread, pikes and a cart for the day. "${band.data.creed}."`] };
}

/** A plot to seize the throne the player (a sergeant or better on the crown's army roll) has been sounded out about. */
export function plotFor(realm: Realm, p: Pick<PlayerState, "society">, day: number): { k: Kingdom; plotter: Figure; since: number; answer?: string } | null {
  const a = p.society?.army as { army: string; rank: string } | undefined;
  if (!a || !["sergeant", "lieutenant", "captain"].includes(a.rank)) return null;
  const k = realm.kingdoms[a.army.split(":").at(-1) ?? ""];
  const plot = k ? peekRuleState(realm)?.plots?.[k.id] : undefined;
  const plotter = plot ? realm.figures[plot.who] : undefined;
  if (!k || k.fallen || !plot || !plotter?.alive || day - plot.day > 2 * seasonDays()) return null;
  return { k, plotter, since: plot.day, ...(plot.answer ? { answer: plot.answer } : {}) };
}

/** The player joins a coup or refuses it (puts it down: they carry the word to the watch, which pays a little). */
export function answerPlot(realm: Realm, p: PlayerState, answer: "join" | "refuse", day: number): { ok: boolean; lines: string[] } {
  const pl = plotFor(realm, p, day);
  if (!pl) return { ok: false, lines: ["Nobody is sounding you out."] };
  const plot = ruleStateOf(realm).plots![pl.k.id]!;
  if (plot.answer) return { ok: false, lines: [`You have given ${pl.plotter.name} your answer already.`] };
  plot.answer = answer;
  if (answer === "join") {
    const gift = transfer(realm, `p:${pl.plotter.id}`, "player", 120, `${pl.plotter.name}'s coup: coin for those who joined`, p, day);
    p.renown = Math.min(100, (p.renown ?? 0) + 4);
    tally(realm, "player_joined_coups");
    return { ok: true, lines: [`You give ${pl.plotter.name} your word. ${gift > 0 ? `They press ${gift} copper into your hand. ` : ""}The soldiers of ${pl.k.name} will not stand in their way when the season turns, and neither will you.`] };
  }
  p.money += 25;
  tally(realm, "player_refused_coups");
  return { ok: true, lines: [`You tell the captain of the watch what ${pl.plotter.name} has in mind. The plot is as good as put down when the season turns; the captain gives you 25 copper, and ${pl.plotter.name} will remember it.`] };
}

/** The rows of the player's crown in its court panel: the form of rule, its head, a charter, the franchise and the council. */
export function courtFormRows(realm: Realm, day: number): Array<{ text: string; actions: Array<{ id: string; label: string; op: string; args?: Record<string, string>; enabled: boolean; why: string }> }> {
  const k = playerKingdom(realm);
  if (!k) return [];
  const rule = ensureRule(realm, k);
  const head = k.ruler ? realm.figures[k.ruler] : undefined;
  const rows: ReturnType<typeof courtFormRows> = [{ text: `Form of rule: ${formLine(rule)}${rule.franchise ? `, voted by ${franchiseWords(rule.franchise)}` : ""}${head ? `. ${titled(head)} holds the seat${head.legit !== undefined ? ` (legitimacy ${head.legit})` : ""}` : ""}.`, actions: [] }];
  const may = mayChange(realm, k, day);
  const why = may ? "" : "The rule changed lately, or the realm's has this season";
  if ((rule.form === "crown" || rule.form === "elective") && !rule.charter) rows.push({ text: "No charter binds the crown: no council must agree to its wars.", actions: [{ id: "society:grantcharter", label: "Grant a charter", op: "grantcharter", enabled: may, why: why || "A council of the nobles or the guilds must agree to wars; it calms them, and binds you" }] });
  if (rule.form === "council" || rule.charter) {
    rows.push({ text: `The council: ${sitting(realm, rule).length} seats; voted by ${franchiseWords(rule.franchise)}.`, actions: [
      { id: "society:franchise:widen", label: "Widen the vote", op: "franchise", args: { way: "widen" }, enabled: may && rule.franchise !== "all_free", why: why || "One step: nobles, guilds, freeholders, all the free" },
      { id: "society:franchise:narrow", label: "Narrow the vote", op: "franchise", args: { way: "narrow" }, enabled: may && rule.franchise !== "nobles", why: why || "The people will not forget it" },
    ] });
  }
  return rows;
}

/** The player, ruling a crown, grants it a charter by decree. */
export function decreeCharter(realm: Realm, p: PlayerState, day: number): { ok: boolean; lines: string[] } {
  const k = playerKingdom(realm);
  const f = k?.ruler ? realm.figures[k.ruler] : undefined;
  if (!k || !f) return { ok: false, lines: ["You rule no kingdom."] };
  const rule = ensureRule(realm, k);
  if ((rule.form !== "crown" && rule.form !== "elective") || rule.charter) return { ok: false, lines: ["There is nothing to grant: this crown is not one a charter binds."] };
  if (!mayChange(realm, k, day)) return { ok: false, lines: ["The rule of this kingdom has changed lately, or the realm's has this season."] };
  grantCharter(realm, k, f, day, pressureOf(realm, k, day));
  void p;
  return { ok: true, lines: [`By your decree ${k.name} has a charter: a council of ${franchiseWords(rule.franchise)} must agree to its wars.`] };
}

/** The player, ruling a council or a charter crown, widens or narrows the franchise by decree. */
export function decreeFranchise(realm: Realm, p: PlayerState, widen: boolean, day: number): { ok: boolean; lines: string[] } {
  const k = playerKingdom(realm);
  if (!k) return { ok: false, lines: ["You rule no kingdom."] };
  const rule = ensureRule(realm, k);
  if (rule.form !== "council" && !rule.charter) return { ok: false, lines: ["There is no vote to widen or narrow here."] };
  if (!mayChange(realm, k, day)) return { ok: false, lines: ["The rule of this kingdom has changed lately, or the realm's has this season."] };
  const done = stepFranchise(realm, k, widen, day, pressureOf(realm, k, day), `${p.name} decreed it`, { decree: true });
  return done ? { ok: true, lines: [`By your decree ${k.name}'s vote is now ${franchiseWords(k.rule!.franchise)}'.`] } : { ok: false, lines: ["There is nowhere further to move it."] };
}
