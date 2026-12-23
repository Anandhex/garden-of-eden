import { orderBoardJob } from "../boardjobs/faction.js";
import { afterDig, playerCure, playerErrand, playerPlea, playerRescue, takeBoardJob } from "../boardjobs/player.js";
import { boardJobRows } from "../boardjobs/view.js";
import type { SocietyAction, SocietyRow, SocietyView } from "@garden-of-eden/shared";
import { config } from "../../config.js";
import type { NpcPersona, NpcState, PlayerState } from "../../npc/types.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { customsAt, breakTaboo, keepCustom, tonguePenalty } from "../culture/day.js";
import { cultureById } from "../culture/model.js";
import type { WorldStore } from "../db.js";
import { unitFor, type Rng } from "../dice.js";
import { beliefOf, faithOfPlace, peekFaith } from "../faith/model.js";
import { bribeJudge, breakOut, openPlayerCase, playerCases, tryPlayer } from "../law/player.js";
import { crimes } from "../law/sentence.js";
import type { CaseData } from "../law/trial.js";
import { jailedNow } from "../law/trial.js";
import { BOOKS, booksOf, readBook, BLESS_FEE, enchantByWitch, learnSpell, playerCast, teacherAt, witchEnchantOffer, wontTeach, type PlayerMagic } from "../magic/player.js";
import { guildTrial, guildWork, hireMage, hireOffers, JOIN_FEE, joinGuild as joinMageGuild, memberHere, trialOffer, TRIAL_FEE, WORK_PAY } from "../magic/guildPlayer.js";
import { bestRank, mageGuildAt, mageRank } from "../magic/guild.js";
import { seasonDays } from "../weather.js";
import { forbiddenHere, giftOf, rollGift, schoolById, spellById, spells } from "../magic/model.js";
import { formatMoney } from "../money.js";
import type { LifeCtx } from "../people/step.js";
import { peoplesOf } from "../peoples/generate.js";
import { BEFRIEND_CAP, befriendPeople, peopleReputeOf } from "../peoples/repute.js";
import type { SavedWorld } from "../save.js";
import type { SecretData } from "../secrets/model.js";
import { blackmailBy, exposeBy, pry, secretsOfPlayer, sellSecret } from "../secrets/player.js";
import { comeHome, escapeSlavery, helperFor, recoverPack } from "../setback/setback.js";
import { CLAIM_WEIGHT, frame, payVoice, playerPlants } from "../shaping/rumours.js";
import { blackMarket, buyBlack, informOn, joinGuild, trusted } from "../thieves/day.js";
import { denOf, guildAt } from "../thieves/guilds.js";
import { denFighters, denOdds, fightDen } from "../thieves/fight.js";
import { ENCHANT_WORDS, enchantmentOf } from "../magic/enchant.js";
import { enlist, peekArmies, RANK_AT, RANKS, type SoldierData } from "../war/armies.js";
import { policyAt, policyOf } from "../realm/policy.js";
import { lastQuarrelWords } from "../faith/crown.js";
import { powerWords, statePower } from "../faith/power.js";
import { bandsAt, informOnBand, joinBand, type BandData } from "../unrest/bands.js";
import { answerPlot, backClaimant, BACK_PER, castVote, courtFormRows, decreeCharter, decreeFranchise, fundRevolution, FUND_MIN, mayPlayer, moveFranchise, petitionCharter, plotFor, seatOf, standForSeat } from "../rule/player.js";
import { bodiesOf } from "../rule/council.js";
import { claimsOn, peekRuleState } from "../rule/model.js";
import { peekPlayerUnrest } from "../unrest/encounters.js";
import { nurse, nurseRefusal, playerSicknessRows } from "../epidemic/player.js";
import { diseaseOf, gatesShut, outbreakAt } from "../epidemic/model.js";
import { arson, rescueMiners } from "../disaster/day.js";
import { openCollapse } from "../disaster/model.js";
import { declareWarOn, suePeace, warRefusal, warRows } from "../kingdoms/court.js";
import { courtRows, crownOffer, crownRefusal, declineCrown, decree, playerKingdom, takeCrown } from "../kingdoms/player.js";
import { siteMap } from "../../web/sites.js";
import { orderDefend, orderFree, orderRumour, orderTrade, orderWar } from "../unrest/orders.js";
import { catchRunaway, helpRunaway, RUNAWAY_JOB, runawaysBound, takeBounty } from "../unrest/bounty.js";
import { caughtBy } from "../unrest/runaways.js";
import { bargainWithDragon, buyOffPrice, dragonTributeAt } from "../peoples/bargain.js";
import { cleanStreets, petitionHead, payForStreets } from "../upkeep/player.js";
import { careOf, careWords } from "../upkeep/model.js";
import { LIVE_OPS, liveAct } from "../live/player.js";
import { bodyAct, BODY_OPS, bodyRows, type BodyHours } from "../body/day.js";
import { deedAct, deedOffers, DEED_OPS, personDeeds } from "./deeds.js";
import { startFire } from "../live/tick.js";
import { isLifeOp, playerWorldAct, playerWorldArrive } from "./playerWorld.js";
import { askToJoin, foundPlayerFaction, orderRaid, payWages, PLAYER_KINDS, playerFactionView, promote, RANKS as FACTION_RANKS, type PlayerKind } from "../unrest/player.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Society in play (N70): every player action of N46–N55 behind one `society` action (`act` with `op` and its arguments), offered only
 * where it can be done, with the same offer-then-confirm as every other costly action; the player's own court day, the exits of a slave's
 * chapter, coming home after a setback; and the panels' rows (the snapshot's `society`). No new rules: each op calls its phase's function.
 *
 * Costly ops (coin, freedom, a lie sworn to) are offered first: the price and the risk go on the player as an offer (`society.offer`), and
 * the `confirm` op does it. The server, the CLI and the tests all go through `societyAct`.
 */
export interface SocietyHost {
  world: SavedWorld;
  store?: WorldStore | undefined;
  agents: Record<string, { persona: NpcPersona; state: NpcState; isDead?: boolean }>;
  site(): string;
  presentAt(place: SavedWorld["player"]["place"]): Array<{ persona: { id: string } }>;
  arriveAt(to: string): string[];
  actionRng(): Rng;
  /** What the player's companions add in a fight (Town.companionPower). */
  companionPower?(): number;
}

export interface SocietyResult {
  ok: boolean;
  lines: string[];
  /** Hours the deed takes (the caller passes them). */
  hours?: number;
  /** How the player's body spends them (N113): awake unless said. */
  how?: BodyHours;
  /** Minutes it takes, for something shorter. */
  minutes?: number;
  /** Where in the place it is done (`front:<building>`): the player is stood there. */
  spot?: string;
  /** Waiting for the player's yes. */
  confirm?: string;
}

/** Ops that cost coin or freedom: offered, then confirmed (design rule 4). */
const COSTLY = new Set(["backclaim", "fundrising", "bribejudge", "blackmail", "buy", "learn", "voice", "frame", "enlist", "ransom", "inform", "fightden", "enchant", "dragonbuyoff", "dragonplead", "paystreets", "burn", "takecrown", "declarewar", "joinmages", "trial", "hiremage", "readbook"]);
/** How often a place's court sits (every so many days, from a day of its own). */
export const COURT_EVERY = knob("society.court_every", 6, [0, 24], "How often a place's court sits (every so many days, from a day of its own).", { int: true });
/** Court days a player may stay away from their case before it's heard without them. */
export const MISSED_COURT_DAYS = knob("society.missed_court_days", 2, [0, 8], "Court days a player may stay away from their case before it's heard without them.", { int: true });
/** Taboos a person can simply do (the rest are broken by doing the thing: eating, killing). */
const DEEDS: Record<string, string> = { whistling_at_night: "Whistle", whistling_aboard: "Whistle", spilling_salt: "Spill the salt", spilling_milk: "Spill the milk", stepping_on_threshold: "Step on the threshold", speaking_ill_of_the_dead: "Speak ill of the dead" };
/** What eating a thing breaks: horse meat, gull. */
const FOOD_TABOOS: Array<[RegExp, string]> = [
  [/horse/, "eating_horse"],
  [/gull/, "eating_gulls"],
];
/** Who can be paid to say it for you: the innkeeper's evening crowd (the bard), the priest's sermon, the clerk's proclamation. */
const VOICE_OF: Record<string, "bard" | "priest" | "crier"> = { innkeeper: "bard", priest: "priest", clerk: "crier" };

const words = (id: string) => id.replace(/_/g, " ");
const p_ = (h: SocietyHost) => h.world.player;
const ctxOf = (h: SocietyHost): LifeCtx | null => (h.world.realm && h.store ? { realm: h.world.realm, store: h.store } : null);

/** The day a place's court sits. */
export const courtDayAt = (seed: number, site: string, day: number): boolean => (day + Math.floor(unitFor(seed, "court-day", site) * COURT_EVERY())) % COURT_EVERY() === 0;
/** The next court day at a place, from a day (inclusive). */
export function nextCourtDay(seed: number, site: string, from: number): number {
  for (let d = from; d < from + COURT_EVERY(); d++) if (courtDayAt(seed, site, d)) return d;
  return from;
}

/** A person of the people table the player can deal with: a talker who is a live row of the place the player is in. */
function rowOf(h: SocietyHost, id: unknown): PersonRow | null {
  const r = typeof id === "string" && id ? h.store?.people.get(id) : undefined;
  return r && r.death === null ? r : null;
}

/** Who sees what the player does here: the people of the table standing in the same spot (talkers present who are rows). */
export function onlookers(h: SocietyHost, except: string[] = []): string[] {
  const p = p_(h);
  if (!h.store || p.road) return [];
  return h
    .presentAt(p.place)
    .map((a) => a.persona.id)
    .filter((id) => !except.includes(id) && !h.agents[id]?.isDead && rowOf(h, id) !== null)
    .sort();
}

/** Someone named in a few words, among the grown people of the place ("Hal Webb", "hal"). */
function findByName(h: SocietyHost, text: string, site: string): PersonRow | null {
  const t = text.toLowerCase();
  const rows = (h.store!.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && r.job !== "child");
  return rows.find((r) => t.includes(r.name.toLowerCase())) ?? rows.find((r) => t.includes(r.name.split(" ")[0]!.toLowerCase()) && r.name.split(" ")[0]!.length > 2) ?? null;
}

/** "Hal Webb stole the grain money": the subject and the claim (CLAIM_WEIGHT's words), and what follows as the detail. */
function parseClaim(h: SocietyHost, text: string, site: string): { subject: PersonRow; claim: string; detail?: string } | null {
  const subject = findByName(h, text, site);
  if (!subject) return null;
  const t = text.toLowerCase();
  const claim = Object.keys(CLAIM_WEIGHT).find((c) => new RegExp(`\\b${c}`).test(t)) ?? (/\bthie|steal/.test(t) ? "stole" : /cheat/.test(t) ? "cheats" : /plot/.test(t) ? "plots" : null);
  if (!claim) return null;
  const after = t.split(new RegExp(`\\b${claim}`))[1]?.trim();
  return { subject, claim, ...(claim === "stole" && after ? { detail: after } : {}) };
}

const kingdomOf = (h: SocietyHost) => {
  const realm = h.world.realm;
  return realm?.settlements[h.site()]?.kingdom ?? null;
};

/** What a costly op will cost and risk, in words, for the offer. Null when it can't be done (the op itself says why). */
function priceOf(h: SocietyHost, op: string, a: Record<string, unknown>): string | null {
  const realm = h.world.realm!;
  const p = p_(h);
  switch (op) {
    case "bribejudge":
      return `Offer the judge ${formatMoney(Number(a.amount) || 0)} to drop the case? An honest judge will charge you with bribery as well.`;
    case "blackmail": {
      const s = h.store?.records.get<SecretData>(String(a.secret ?? ""));
      const who = s ? h.store?.people.get(s.data.about) : undefined;
      return who ? `Tell ${who.name} what you know and name a price? They may pay, refuse, run, or come after you.` : null;
    }
    case "buy": {
      const o = blackMarket(ctxOf(h)!, h.site(), h.world.day).find((x) => x.id === a.offer);
      return o ? `Buy ${o.what} for ${formatMoney(o.price)}? Carrying it is a crime where it's banned.` : null;
    }
    case "learn": {
      const sp = spellById(String(a.spell ?? ""));
      return sp ? `Pay ${formatMoney(20 * sp.rank)} to be taught ${sp.name}?${spellForbiddenWords(h, sp.school)}` : null;
    }
    case "voice": {
      const v = rowOf(h, a.npc);
      const kind = v ? VOICE_OF[v.job] : undefined;
      return v && kind ? `Pay ${v.name} ${formatMoney(kind === "crier" ? 80 : kind === "priest" ? 50 : 25)} to spread it? If the watch traces it to you, it's slander.` : null;
    }
    case "frame": {
      const w = rowOf(h, a.npc);
      return w ? `Pay ${w.name} ${formatMoney(Number(a.bribe) || 40)} to swear to it? If it comes out, the case turns on you.` : null;
    }
    case "enlist": {
      const k = kingdomOf(h);
      return k ? `Put your mark to ${realm.kingdoms[k]?.name ?? "the crown"}'s roll? A soldier goes where the army goes.` : null;
    }
    case "ransom": {
      const price = slavePrice(p);
      return `Buy your freedom for ${formatMoney(price)}${p.money < price ? " (a friend would have to pay it)" : ""}?`;
    }
    case "inform":
      return "Name the guild's members to the watch? Those you can't name will remember who talked.";
    case "burn": {
      const b = burnTarget(h, a);
      return b ? `Set fire to ${b.words}? Fire spreads where it likes, people may die, and arson is a hanging crime if you're seen.` : null;
    }
    case "takecrown": {
      const why = crownRefusal(realm, p, h.site(), h.world.day);
      return why ? null : `Take the crown of ${realm.settlements[h.site()]?.name ?? "this place"}? Its old liege will want it back, and a crown is not easily put down.`;
    }
    case "declarewar": {
      const t = realm.kingdoms[String(a.target ?? "")];
      return t && !warRefusal(realm, t.id, h.world.day) ? `Declare war on ${t.name}? Blood will be spilled, and a war once begun is ended only by victory, defeat or a peace they will accept.` : null;
    }
    case "fightden": {
      const g = guildAt(realm, h.site());
      if (!g || !knowsDen(h, h.site())) return null;
      const o = denOdds(ctxOf(h)!, p, h.site(), h.world.day, h.companionPower?.() ?? 0);
      if (o.members === 0) return null;
      const chance = Math.round((100 * o.ours) / (o.ours + o.theirs));
      return `Go down into ${g.name}'s den and fight? ${o.members} of them are there${o.guards > 0 ? `; ${o.guards} of the watch will come with you` : ""}. You'd give yourself about ${chance} in 100. Win or lose, the guild won't forget.`;
    }
    case "joinmages": {
      const g = mageGuildAt(realm, h.site());
      return g ? `Pay ${formatMoney(JOIN_FEE())} to join ${g.name}? Its masters teach their own, and it hires its members out.` : null;
    }
    case "trial": {
      const o = trialOffer(ctxOf(h)!, p, h.site(), String(a.school ?? ""));
      return o ? `Pay ${formatMoney(TRIAL_FEE())} to sit the trial for ${mageRank(o.rank)} in ${schoolById(String(a.school))?.words ?? a.school}, before ${o.examiner.name}? Fail, and the fee is gone; you may try again next season.` : null;
    }
    case "hiremage": {
      const o = hireOffers(ctxOf(h)!, h.site()).find((x) => x.spell.id === a.spell);
      return o ? `Pay ${o.mage.name} ${formatMoney(o.fee)} to work ${o.spell.name} on you? Magic can miss.` : null;
    }
    case "readbook": {
      const sc = BOOKS[String(a.book ?? "")];
      return sc && (p.inventory?.[String(a.book)] ?? 0) > 0 ? `Read the book of ${schoolById(sc)?.words ?? sc}? What's in it can be learned by the gifted, and it leaves a mark on whoever does.${forbiddenHere(realm, h.site(), sc, h.world.day) ? " It's a crime here: don't be seen." : ""}` : null;
    }
    case "enchant": {
      const o = witchEnchantOffer(ctxOf(h)!, p, h.site());
      return o ? `Pay ${o.teacher.name} ${formatMoney(BLESS_FEE())} to work ${schoolById(o.school)?.words ?? o.school} into your ${o.slot === "weapon" ? "weapon" : "armour"}?` : null;
    }
    case "dragonbuyoff": {
      const b = dragonTributeAt(realm, h.site(), h.world.day);
      return b ? `Climb to ${b.dragonName}'s lair and offer ${formatMoney(buyOffPrice(b))} for its hoard, to let this place go?` : null;
    }
    case "dragonplead": {
      const b = dragonTributeAt(realm, h.site(), h.world.day);
      return b ? `Climb to ${b.dragonName}'s lair and plead for this place? If it isn't moved, it will burn you.` : null;
    }
    case "paystreets": {
      const n = Math.max(0, Math.floor(Number(a.amount) || 0));
      return n > 0 ? `Pay ${formatMoney(n)} for the streets here to be mended?` : null;
    }
    case "backclaim": {
      const n = Math.max(BACK_PER(), Math.floor(Number(a.amount) || BACK_PER() * 5));
      const c = claimsOn(realm, realm.settlements[h.site()]?.kingdom ?? "").find((x) => x.who === a.who);
      const f = c ? realm.figures[c.who] : undefined;
      return f ? `Put ${formatMoney(n)} behind ${f.name}'s claim on the throne? The crown's friends will hear whose coin it was.` : null;
    }
    case "fundrising": {
      const b = h.store?.records.get<BandData>(String(a.band ?? ""));
      const n = Math.floor(Number(a.amount) || 0);
      return b && b.ended === null && n >= FUND_MIN() ? `Put ${formatMoney(n)} behind the band sworn against ${b.data.targetName}? If it is found out, the watch will want to know whose coin it was.` : null;
    }
  }
  return null;
}

/** The building the player would set alight: the one they're inside here, or one named by its index on the place's map. */
function burnTarget(h: SocietyHost, a: Record<string, unknown>): { index: number; words: string } | null {
  const realm = h.world.realm!;
  const p = p_(h);
  const site = h.site();
  const s = realm.settlements[site];
  if (!s || p.road) return null;
  const m = siteMap(s, "village", realm);
  const index = p.inside?.site === site ? p.inside.building : a.building !== undefined ? Math.floor(Number(a.building)) : -1;
  const b = m.buildings[index];
  if (!b) return null;
  return { index, words: `the ${(b.kind ?? "building").replace(/_/g, " ")}${b.kind === "house" ? " you're in" : ""}` };
}

const spellForbiddenWords = (h: SocietyHost, school: string): string =>
  forbiddenHere(h.world.realm!, h.site(), school, h.world.day) ? " It's forbidden here: being seen working it is sorcery." : "";

/** What freedom costs a slave: half again what they were sold for. */
export function slavePrice(p: PlayerState): number {
  const sold = (p.society?.setbacks ?? []).filter((s: { kind: string }) => s.kind === "sold").at(-1) as { price?: number } | undefined;
  return Math.round((sold?.price ?? 120) * 1.5);
}

/** Friends who would pay for the player (talkers who like them and have the coin): N26J's ransom friends. */
function friendsOf(h: SocietyHost): Array<{ name: string; money: number; pay: (n: number) => void }> {
  return Object.values(h.agents)
    .filter((a) => !a.isDead && a.state.relationship >= 40 && a.state.money > 0)
    .sort((a, b) => b.state.money - a.state.money || a.persona.id.localeCompare(b.persona.id))
    .map((a) => ({ name: a.persona.name, money: a.state.money, pay: (n: number) => void (a.state.money -= n) }));
}

/** The free player heads home: when they next arrive there, the story goes ahead of them (N49 step 5). */
function homeward(p: PlayerState, home: string, day: number): void {
  (p.society ??= {}).homeward = { home, day };
}

/**
 * One society op. `args.confirm` (sent by the `confirm` op) does a costly one; without it the price is offered. Refusals come back with
 * `ok: false` and the reason.
 */
export function societyAct(h: SocietyHost, op: string, args: Record<string, unknown> = {}): SocietyResult {
  const realm = h.world.realm;
  const ctx = ctxOf(h);
  const p = p_(h);
  if (!realm || !ctx) return { ok: false, lines: ["There's no wider world here for that."] };
  const day = h.world.day;
  const hour = h.world.hour;
  const site = h.site();
  if (op === "cancel") {
    if (p.society?.offer) delete p.society.offer;
    return { ok: true, lines: ["You think better of it."] };
  }
  if (op === "confirm") {
    const o = p.society?.offer as { op: string; args: Record<string, unknown> } | undefined;
    if (!o) return { ok: false, lines: ["There's nothing waiting on your word."] };
    delete p.society!.offer;
    return societyAct(h, o.op, { ...o.args, confirm: true });
  }
  // The player's own life (N66): its own ops, with the same offer-then-confirm.
  if (isLifeOp(op)) return playerWorldAct(h, op, args);
  if (COSTLY.has(op) && args.confirm !== true) {
    const text = priceOf(h, op, args);
    if (!text) return { ok: false, lines: ["That can't be done here."] };
    (p.society ??= {}).offer = { op, args: { ...args }, text, day };
    return { ok: true, lines: [text], confirm: text };
  }
  const held = p.chapter && ["captive", "slave", "prisoner"].includes(p.chapter.kind);
  const free = ["escape", "ransom", "cancel", "confirm", "taboo", "custom", "recover", "bribejudge"];
  if (held && !free.includes(op)) return { ok: false, lines: ["Not while you're held."] };
  // Stepping into what is going on beside them (N108).
  if (LIVE_OPS.has(op)) return liveAct(ctx, h.world, site, op, args, h.actionRng());
  // A meal, a fire, a cloak (N113).
  if (BODY_OPS.has(op)) return bodyAct(h.world, site, op, args);
  // A hand in what is going on in the place (N112).
  if (DEED_OPS.has(op)) return p.road ? { ok: false, lines: ["You're on the road."] } : deedAct({ ctx, world: h.world, site }, op, args, h.actionRng(), onlookers(h));
  const npc = rowOf(h, args.npc);
  const needNpc = (): SocietyResult | null => (npc && npc.site === site ? null : { ok: false, lines: ["They aren't here, or aren't someone you can deal with that way."] });
  const res = (lines: string[], ok = true, hours?: number): SocietyResult => ({ ok, lines, ...(hours ? { hours } : {}) });
  switch (op) {
    // ---- Secrets (N46) ----
    case "pry": {
      if (!config.society.secrets) return res(["Nobody here keeps secrets worth prying into."], false);
      const no = needNpc();
      if (no) return no;
      return res(pry(ctx, p, npc!, day, hour), true, 2);
    }
    case "sellsecret": {
      const no = needNpc();
      if (no) return no;
      const lines = sellSecret(ctx, p, String(args.secret ?? ""), npc!, day);
      return res(lines, /pays you/.test(lines[0] ?? ""));
    }
    case "blackmail":
      return res(blackmailBy(ctx, p, String(args.secret ?? ""), day));
    case "expose": {
      const lines = exposeBy(ctx, p, String(args.secret ?? ""), day, hour, onlookers(h));
      return res(lines, !/don't know/.test(lines[0] ?? ""));
    }
    // ---- The underworld (N47) ----
    case "market": {
      const g = guildAt(realm, site);
      if (!g || !trusted(p, g.id)) return res(["Nobody here knows what you're talking about."], false);
      const offers = blackMarket(ctx, site, day);
      return res(offers.length > 0 ? offers.map((o) => `${o.what}: ${formatMoney(o.price)}`) : ["Nothing to be had just now."]);
    }
    case "buy": {
      const lines = buyBlack(ctx, p, site, String(args.offer ?? ""), day);
      const ok = /^You buy/.test(lines[0] ?? "");
      // What was bought is carried: a banned book is a grimoire the toll can find (N51).
      if (ok && args.offer === "grimoire") p.inventory["grimoire_necromancy"] = (p.inventory["grimoire_necromancy"] ?? 0) + 1;
      if (ok && args.offer === "papers") p.inventory["forged_papers"] = (p.inventory["forged_papers"] ?? 0) + 1;
      if (ok && args.offer === "stolen") p.inventory["stolen_ring"] = (p.inventory["stolen_ring"] ?? 0) + 1;
      return res(lines, ok);
    }
    case "joinguild": {
      if (!config.society.underworld) return res(["There's no guild of thieves here."], false);
      const g = guildAt(realm, site);
      if (!g) return res(["There's no guild of thieves here, or none that will own to it."], false);
      if (!knowsDen(h, site)) return res(["You'd have to know who to ask first."], false);
      return res(joinGuild(ctx, p, site, day));
    }
    case "inform": {
      if (!knowsDen(h, site)) return res(["You know of no guild here to inform on."], false);
      return res(informOn(ctx, p, site, day));
    }
    case "fightden": {
      if (!config.society.underworld || !knowsDen(h, site)) return res(["You know of no den here to go after."], false);
      const r = fightDen(ctx, p, site, day, { companions: h.companionPower?.() ?? 0, rng: h.actionRng() });
      return res(r.lines, r.ok, r.ok ? 2 : undefined);
    }
    // ---- The law (N48) ----
    case "breakout": {
      const no = needNpc();
      if (no) return no;
      const lines = breakOut(ctx, p, npc!, day, hour);
      return res(lines, /^You get/.test(lines[0] ?? ""), 2);
    }
    case "bribejudge": {
      const r = bribeJudge(ctx, p, String(args.case ?? ""), Math.max(0, Math.floor(Number(args.amount) || 0)), day);
      return res(r.lines, r.ok);
    }
    // ---- Magic (N51) ----
    case "learn": {
      if (!config.society.magic) return res(["Nobody here teaches that."], false);
      const lines = learnSpell(ctx, p, site, String(args.spell ?? ""), day);
      const ok = / teaches you /.test(lines[0] ?? "");
      return res(lines, ok, ok ? 8 : undefined);
    }
    case "enchant": {
      if (!config.society.magic) return res(["Nobody here works such things."], false);
      const lines = enchantByWitch(ctx, p, site, day);
      const ok = / now\.$/.test(lines[0] ?? "");
      return res(lines, ok, ok ? 6 : undefined);
    }
    case "joinmages": {
      if (!config.society.magic) return res(["There's no such guild here."], false);
      const lines = joinMageGuild(ctx, p, site, day);
      return res(lines, /put your name/.test(lines[0] ?? ""), 2);
    }
    case "trial": {
      if (!config.society.magic) return res(["There's no such guild here."], false);
      const r = guildTrial(ctx, p, site, String(args.school ?? ""), day, h.actionRng());
      return res(r.lines, r.ok, r.ok ? 6 : undefined);
    }
    case "guildwork": {
      if (!config.society.magic) return res(["There's no such guild here."], false);
      const r = guildWork(ctx, p, site, day);
      return res(r.lines, r.ok, r.ok ? 8 : undefined);
    }
    case "hiremage": {
      if (!config.society.magic) return res(["Nobody here works such things."], false);
      const r = hireMage(ctx, p, site, String(args.spell ?? ""), day, h.actionRng());
      return res(r.lines, r.ok, r.ok ? 1 : undefined);
    }
    case "readbook": {
      if (!config.society.magic) return res(["It's only a book."], false);
      const r = readBook(ctx, p, String(args.book ?? ""), site, day, onlookers(h), h.actionRng());
      return res(r.lines, r.ok, r.ok ? 8 : undefined);
    }
    case "cast": {
      const r = playerCast(ctx, p, String(args.spell ?? ""), site, day, hour, onlookers(h), null, h.actionRng());
      return res(r.lines, r.ok, r.minutes >= 60 ? Math.round(r.minutes / 60) : undefined);
    }
    // ---- Shaping what people believe (N52) ----
    case "plant": {
      const no = needNpc();
      if (no) return no;
      const c = parseClaim(h, String(args.text ?? ""), site);
      if (!c) return res([`Say who, and what: "Hal Webb stole the tax money". (${Object.keys(CLAIM_WEIGHT).join(", ")})`], false);
      if (c.subject.id === npc!.id) return res(["Not to their own face."], false);
      return res(playerPlants(ctx, p, npc!, { id: c.subject.id, name: c.subject.name }, c.claim, day, c.detail));
    }
    case "voice": {
      const no = needNpc();
      if (no) return no;
      const kind = VOICE_OF[npc!.job];
      if (!kind) return res([`${npc!.name} has nobody's ear but their own.`], false);
      const c = parseClaim(h, String(args.text ?? ""), site);
      if (!c) return res([`Say who, and what: "Hal Webb stole the tax money".`], false);
      const lines = payVoice(ctx, p, kind, npc!, { subject: c.subject.id, subjectName: c.subject.name, claim: c.claim, ...(c.detail ? { detail: c.detail } : {}) }, site, day);
      return res(lines, /takes your coin/.test(lines[0] ?? ""));
    }
    case "frame": {
      const no = needNpc();
      if (no) return no;
      const target = findByName(h, String(args.text ?? ""), site);
      if (!target || target.id === npc!.id) return res(["Frame whom? Name them."], false);
      const r = frame(ctx, p, target, npc!, Math.max(1, Math.floor(Number(args.bribe) || 40)), day);
      return res(r.lines, r.ok);
    }
    // ---- Customs and taboos (N53) ----
    case "custom": {
      if (!config.society.cultures) return res(["Nobody here minds."], false);
      const lines = keepCustom(ctx, p, site, String(args.custom ?? ""), onlookers(h), day);
      return lines.length > 0 ? res(lines) : res(["That's not a custom here."], false);
    }
    case "taboo": {
      if (!config.society.cultures) return res(["Nobody here minds."], false);
      const t = String(args.taboo ?? "");
      const lines = breakTaboo(ctx, p, site, t, onlookers(h), day, hour);
      return lines.length > 0 ? res(lines) : res([`You ${(DEEDS[t] ?? words(t)).toLowerCase()}. Nobody here minds.`]);
    }
    // ---- War (N55) ----
    case "enlist": {
      if (!config.society.armies) return res(["There's no army raising men here."], false);
      const k = kingdomOf(h);
      if (!k) return res(["There's no crown here to enlist with."], false);
      if (p.society?.army) return res(["You're already on an army's roll."], false);
      const lines = enlist(realm, p, k, day);
      return res(lines, !!p.society?.army);
    }
    // ---- Peoples (N54 D3) ----
    case "befriend": {
      if (!config.society.peoples) return res(["There's nobody of another people here."], false);
      const sp = String(args.species ?? "");
      const here = (peoplesOf(realm)?.residents ?? []).filter((x) => x.site === site && x.species === sp && ctx.store?.people.get(x.id)?.death === null);
      if (here.length === 0) return res(["There's nobody of that people living here."], false);
      const before = peopleReputeOf(p)[sp] ?? 0;
      const after = befriendPeople(p, sp);
      const who = ctx.store!.people.get(here[0]!.id)!;
      return { ok: true, lines: [after > before ? `You pass an hour with ${who.name} and their neighbours. They'll speak well of you to their own kind.` : `${who.name} is glad of the company, but you're as well thought of among their people as an hour can make you.`], hours: 1 };
    }
    // ---- A setback's chapter (N49) ----
    case "escape": {
      if (p.chapter?.kind !== "slave") return res(["You're nobody's slave."], false);
      if (p.society?.escapeTried === day) return res(["Not again today: they're watching you too closely."], false);
      (p.society ??= {}).escapeTried = day;
      const home = p.chapter.home;
      const r = escapeSlavery(ctx, p, day, h.actionRng());
      if (!r.ok || !r.to) return res(r.lines, false);
      homeward(p, home, day);
      const lines = [...r.lines, ...h.arriveAt(r.to)];
      if (r.to === home) lines.push(...arrivedHome(h, home));
      return res(lines);
    }
    case "ransom": {
      const c = p.chapter;
      if (c?.kind !== "slave") return res(["You're nobody's slave."], false);
      const price = slavePrice(p);
      const master = h.store!.people.get(c.holder);
      let how: string;
      if (p.money >= price) {
        // The master keeps no purse the realm counts: the coin leaves the books with the player's, as a framing witness's bribe does (N52).
        p.money -= price;
        how = `You count out ${formatMoney(price)} for ${master?.name ?? "your master"}, and they sign the paper.`;
      } else {
        const friend = friendsOf(h).find((f) => f.money >= price);
        if (!friend) return res([`${master?.name ?? "Your master"} wants ${formatMoney(price)} for you. Nobody has sent it yet.`], false);
        friend.pay(price);
        how = `Word reaches ${friend.name}, who sends ${formatMoney(price)} to buy you free.`;
      }
      const home = c.home;
      delete p.chapter;
      p.society ??= {};
      p.society.cls = "commoner";
      const last = (p.society.setbacks ?? []).at(-1);
      if (last) last.escaped = day;
      homeward(p, home, day);
      return res([how, "You walk out of the gate a free person. Home is a long road from here."]);
    }
    // ---- Bands and the player's own faction (N56, N57) ----
    case "joinband": {
      const b = bandsAt(ctx, site).find((x) => x.id === args.band) ?? bandsAt(ctx, site)[0];
      if (!b) return res(["Nobody here is plotting anything you know of."], false);
      return res(joinBand(ctx, b.id, day));
    }
    case "informband": {
      const b = bandsAt(ctx, site).find((x) => x.id === args.band) ?? bandsAt(ctx, site)[0];
      if (!b) return res(["You know of no band here to tell of."], false);
      const r = informOnBand(ctx, b.id, day);
      p.money += r.reward;
      return res(r.lines, true, 1);
    }
    case "found": {
      const kind = String(args.kind ?? "rebels") as PlayerKind;
      if (!PLAYER_KINDS.includes(kind)) return res(["Found what?"], false);
      const r = foundPlayerFaction(ctx, p, { kind, name: String(args.name ?? `${p.name}'s band`), creed: String(args.creed ?? "Our own way"), seat: site }, day);
      return res(r.lines, r.ok, 2);
    }
    case "recruit": {
      const no = needNpc();
      if (no) return no;
      const r = askToJoin(ctx, p, npc!, Math.max(0, Math.round(Number(args.wage ?? 3))), day);
      return res(r.lines, r.joined, 1);
    }
    case "promote": {
      const rank = String(args.rank ?? "lieutenant") as (typeof FACTION_RANKS)[number];
      if (!FACTION_RANKS.includes(rank)) return res(["No such rank."], false);
      return res(promote(ctx, p, String(args.npc ?? ""), rank, day));
    }
    case "paywages":
      return res(payWages(ctx, p, day));
    case "raid": {
      const r = orderRaid(ctx, p, String(args.site ?? site), day);
      return res(r.lines, r.ok, 4);
    }
    case "recover":
      return res(recoverPack(ctx, p, site, day), packHere(h));
    // ---- A changing world (N61–N64) ----
    case "nurse": {
      if (!config.society.epidemics || p.road) return res(["There's nobody to nurse here."], false);
      const r = nurse(realm, p, site, day);
      return res(r.lines, r.ok, r.ok ? 4 : undefined);
    }
    case "burn": {
      if (!config.society.disasters) return res(["It won't catch."], false);
      const b = burnTarget(h, args);
      if (!b) return res(["Set fire to what? Go inside the building first."], false);
      const s = realm.settlements[site]!;
      const seen = onlookers(h);
      const live = ctx.store.people.count(site) > 0 ? new Set([site]) : new Set<string>();
      // Where the day is lived by the clock (N108) it catches now and burns by the hour, in front of everyone.
      if (startFire(ctx, site, day, hour * 60 + (h.world.minute ?? 0), b.index, { by: "player", name: p.name })) {
        if (p.inside?.site === site) delete p.inside;
        const lines = [`You set ${b.words} alight. The flame runs up the wall faster than you thought it would.`];
        if (seen.length > 0) {
          openPlayerCase(ctx, p, "arson", site, day, seen);
          lines.push(`${seen.length === 1 ? "Someone" : `${seen.length} people`} saw you do it. There will be a case.`);
        }
        return { ...res(lines), minutes: 2 };
      }
      const d = arson(realm, s, b.index, day, { id: "player", name: p.name }, { store: ctx.store, live });
      const lines = [`You set ${b.words} alight.${(d.burned?.length ?? 0) > 1 ? ` The fire takes ${d.burned!.length} buildings before it's beaten out${d.dead > 0 ? `, and ${d.dead} die in it` : ""}.` : (d.burned?.length ?? 0) === 1 ? " It burns to a shell before the buckets put it out." : " The flames die before they take hold."}`];
      if (p.inside?.site === site) delete p.inside;
      if (seen.length > 0) {
        openPlayerCase(ctx, p, "arson", site, day, seen);
        lines.push(`${seen.length === 1 ? "Someone" : `${seen.length} people`} saw you do it. There will be a case.`);
      }
      return res(lines, true, 1);
    }
    case "dig": {
      if (!config.society.disasters) return res(["Nobody is trapped here."], false);
      const r = rescueMiners(realm, ctx.store, p, day, h.actionRng());
      // Holding the rescue job off the board, it's paid when someone is brought out (boardjobs/).
      return res([...r.lines, ...afterDig(ctx, p, site, r.saved.length, day)], r.ok, 8);
    }
    case "takecrown": {
      const r = takeCrown(realm, p, site, day);
      return res(r.lines, r.ok, r.ok ? 2 : undefined);
    }
    case "declinecrown": {
      const r = declineCrown(realm, site, day);
      return res(r.lines, r.ok);
    }
    case "declarewar": {
      const r = declareWarOn(realm, p, String(args.target ?? ""), day);
      return res(r.lines, r.ok, r.ok ? 1 : undefined);
    }
    case "suepeace": {
      const r = suePeace(realm, p, day);
      return res(r.lines, r.ok, r.ok ? 1 : undefined);
    }
    case "decree": {
      const r = decree(realm, p, String(args.key ?? ""), String(args.value ?? ""), day);
      return res(r.lines, r.ok, r.ok ? 1 : undefined);
    }
    // ---- The rest of N57: a player faction's other orders ----
    case "trade": {
      const r = orderTrade(ctx, p, site, day);
      return res(r.lines, r.ok, 6);
    }
    case "warservice": {
      const k = String(args.kingdom ?? kingdomOf(h) ?? "");
      const r = orderWar(ctx, p, k, day);
      return res(r.lines, r.ok, 2);
    }
    case "rumour": {
      const r = orderRumour(ctx, p, site, day);
      return res(r.lines, r.ok, 3);
    }
    case "defend": {
      const r = orderDefend(ctx, p, day);
      return res(r.lines, r.ok, 1);
    }
    case "freeslaves": {
      const r = orderFree(ctx, p, site, day);
      return res(r.lines, r.ok, 6);
    }
    // ---- The rest of the realm's troubles on the boards (boardjobs/): cures, rescues, champions, a faction's job ----
    case "boardjob": {
      const r = takeBoardJob(ctx, p, String(args.job ?? ""), day);
      return res(r.lines, r.ok);
    }
    case "cure": {
      const r = playerCure(ctx, p, site, day);
      return res(r.lines, r.ok, r.ok ? 1 : undefined);
    }
    case "rescue": {
      const r = playerRescue(ctx, p, site, day, h.actionRng());
      return res(r.lines, r.ok, 6);
    }
    case "errand": {
      const r = playerErrand(ctx, p, site, day, h.actionRng());
      return res(r.lines, r.ok, 5);
    }
    case "plea": {
      const r = playerPlea(ctx, p, site, day, h.actionRng());
      return res(r.lines, r.ok, 5);
    }
    case "factionjob": {
      const r = orderBoardJob(ctx, p, String(args.job ?? ""), site, day);
      return res(r.lines, r.ok, 6);
    }
    // ---- Runaways (N59): the bounty, catching and helping ----
    case "takebounty": {
      const r = takeBounty(ctx, String(args.job ?? ""), day);
      return res(r.lines, r.ok);
    }
    case "catchrunaway": {
      const r = catchRunaway(ctx, p, String(args.run ?? ""), site, day, (run, why) => caughtBy(ctx, run, day, why));
      return res(r.lines, r.ok, 4);
    }
    case "helprunaway": {
      const r = helpRunaway(ctx, String(args.run ?? ""), site, day, onlookers(h));
      return res(r.lines, r.ok, 4);
    }
    // ---- A dragon's tribute (N54 D2): bargains at the lair ----
    case "dragonbuyoff":
    case "dragonplead": {
      if (!config.society.peoples) return res(["No dragon holds this place."], false);
      const r = bargainWithDragon(realm, p, site, op === "dragonbuyoff" ? "buyoff" : "plead", day);
      return res(r.lines, r.ok, 12);
    }
    // ---- The streets (N71) ----
    case "paystreets": {
      if (!config.society.upkeep) return res(["Nobody here takes coin for the streets."], false);
      const r = payForStreets(realm, p, site, Number(args.amount) || 0, day);
      return res(r.lines, r.ok);
    }
    // ---- When the order changes (N77 step 4) ----
    case "petitioncharter": {
      const r = petitionCharter(realm, p, site, day);
      return res(r.lines, r.ok, r.ok ? 2 : undefined);
    }
    case "vote": {
      const r = castVote(realm, p, site, String(args.who ?? ""), day);
      return res(r.lines, r.ok, r.ok ? 1 : undefined);
    }
    case "stand": {
      const r = standForSeat(realm, p, site, day);
      return res(r.lines, r.ok, r.ok ? 2 : undefined);
    }
    case "motion": {
      const r = moveFranchise(realm, p, site, args.way !== "narrow", day);
      return res(r.lines, r.ok, r.ok ? 1 : undefined);
    }
    case "backclaim": {
      const r = backClaimant(realm, p, site, String(args.who ?? ""), Number(args.amount) || BACK_PER() * 5, day);
      return res(r.lines, r.ok, r.ok ? 1 : undefined);
    }
    case "fundrising": {
      const b = h.store?.records.get<BandData>(String(args.band ?? ""));
      if (!b) return res(["There's no band here to put coin behind."], false);
      const r = fundRevolution(realm, ctx.store, p, b, Number(args.amount) || 0, day);
      return res(r.lines, r.ok, r.ok ? 1 : undefined);
    }
    case "plotjoin":
    case "plotrefuse": {
      const r = answerPlot(realm, p, op === "plotjoin" ? "join" : "refuse", day);
      return res(r.lines, r.ok, r.ok ? 1 : undefined);
    }
    case "grantcharter": {
      const r = decreeCharter(realm, p, day);
      return res(r.lines, r.ok, r.ok ? 1 : undefined);
    }
    case "franchise": {
      const r = decreeFranchise(realm, p, args.way !== "narrow", day);
      return res(r.lines, r.ok, r.ok ? 1 : undefined);
    }
    case "petition": {
      if (!config.society.upkeep) return res(["Nobody here takes petitions about the streets."], false);
      const r = petitionHead(realm, p, site, day);
      return res(r.lines, r.ok, 2);
    }
    case "clean": {
      if (!config.society.upkeep) return res(["The streets here aren't anyone's business."], false);
      const r = cleanStreets(realm, p, site, day);
      return res(r.lines, r.ok, r.ok ? 8 : undefined);
    }
  }
  return res([`No such thing to do: ${op}.`], false);
}

/** Whether the player knows where the den is: shown it, a member, or talking to one of the guild. */
function knowsDen(h: SocietyHost, site: string): boolean {
  const realm = h.world.realm!;
  const g = guildAt(realm, site);
  if (!g) return false;
  const den = h.store ? denOf(h.store, site) : undefined;
  return trusted(p_(h), g.id) || (den?.data.found ?? []).includes("player") || onlookers(h).some((id) => h.store!.people.get(id)?.faction === g.id);
}

const packHere = (h: SocietyHost): boolean => !!h.store?.records.open("pack", (r) => r.a === "player" && r.site === h.site()).length;

/** Coming home after a setback: the story goes ahead (N49's `comeHome`), once. */
function arrivedHome(h: SocietyHost, to: string): string[] {
  const p = p_(h);
  const hw = p.society?.homeward as { home: string; day: number } | undefined;
  const ctx = ctxOf(h);
  if (!hw || hw.home !== to || !ctx) return [];
  delete p.society!.homeward;
  return comeHome(ctx, p, to, h.world.day);
}

/** The player arrives somewhere (Town.arriveAt): home after a setback, or where they fell with their pack still lying there. */
export function societyArrive(h: SocietyHost, to: string): string[] {
  // What the player sees of the place, their trail and their name here (N65, N67).
  playerWorldArrive(h, to);
  const out = arrivedHome(h, to);
  if (packHere(h)) out.push("What you carried when you fell still lies here. (Recover it from the World tab.)");
  return out;
}

/**
 * The player's part of each day (Town.realmNights): their cases heard on the court day of the place they were opened in (with them there,
 * or after two court days without them, in their absence), a day's warning before, a lock-up served out.
 */
export function societyPlayerDay(h: SocietyHost, day: number): string[] {
  const ctx = ctxOf(h);
  const p = p_(h);
  if (!ctx || !config.society.trials) return [];
  const { realm, store } = ctx;
  const out: string[] = [];
  const here = p.road ? null : h.site();
  // A cell's term served.
  if (p.chapter?.kind === "prisoner" && p.chapter.until !== undefined && day >= p.chapter.until) {
    delete p.chapter;
    out.push("The cell door is opened: your time is served.");
  }
  for (const id of playerCases(ctx)) {
    const c = store.records.get<CaseData & { missed?: number; warned?: number }>(id)!;
    if (!c.site || c.since >= day) continue;
    const place = realm.settlements[c.site]?.name ?? "the court";
    if (!courtDayAt(realm.seed, c.site, day)) {
      if (here === c.site && courtDayAt(realm.seed, c.site, day + 1) && c.data.warned !== day) {
        store.records.patch(id, { data: { warned: day } });
        out.push(`Your case (${crimes()[c.data.crime]?.words ?? c.data.crime}) is to be heard at ${place}'s court tomorrow.`);
      }
      continue;
    }
    const absent = here !== c.site;
    if (absent && (c.data.missed ?? 0) + 1 < MISSED_COURT_DAYS()) {
      store.records.patch(id, { data: { missed: (c.data.missed ?? 0) + 1 } });
      continue;
    }
    const r = tryPlayer(ctx, p, id, day, absent ? { absent: true } : {});
    out.push(absent ? `${place}'s court heard the case against you without you: ${r.verdict.guilty ? "guilty" : "not guilty"}.` : `You're brought before ${place}'s court for ${crimes()[c.data.crime]?.words ?? c.data.crime}: ${r.verdict.guilty ? "guilty" : "not guilty"}.`);
    if (r.sentence) {
      out.push(...r.sentence.lines);
      // A lock-up is a chapter in the cell, served day by day (the cell's door is the exit).
      if (r.sentence.sentence.kind === "lockup" && !absent && !p.chapter) {
        const until = Math.max(day + 1, r.sentence.sentence.until ?? day + 1);
        p.chapter = { kind: "prisoner", holder: r.verdict.judge ?? "", site: c.site, since: day, exits: [], watch: 0, worked: 0, home: c.site, until };
      }
    }
  }
  return out;
}

/** What eating something breaks here (N53: taboos are raised by doing the thing). */
export function eatTaboo(h: SocietyHost, item: string): string[] {
  const ctx = ctxOf(h);
  if (!ctx || !config.society.cultures) return [];
  const t = FOOD_TABOOS.find(([re]) => re.test(item))?.[1];
  return t ? breakTaboo(ctx, p_(h), h.site(), t, onlookers(h), h.world.day, h.world.hour) : [];
}

// ---------- The panels' rows ----------

/** The player's magic as the panels read it: never written here (a view must not change the world). */
const peekMagicOf = (seed: number, p: PlayerState): PlayerMagic => (p.society?.magic as PlayerMagic | undefined) ?? { gift: rollGift(seed, "player"), schools: {} };

const btn = (id: string, label: string, op: string, o: { args?: Record<string, string | number>; enabled?: boolean; why?: string; danger?: boolean; input?: { arg: string; placeholder: string } } = {}): SocietyAction => ({
  id: `society:${id}`,
  label,
  op,
  enabled: o.enabled ?? true,
  ...(o.args ? { args: o.args } : {}),
  ...(o.why ? { why: o.why } : {}),
  ...(o.danger ? { danger: true } : {}),
  ...(o.input ? { input: o.input } : {}),
});

/** The snapshot's `society`: the place, the player, the people about (by talker id). */
export function societyView(h: SocietyHost, npcIds: string[]): SocietyView | null {
  const ctx = ctxOf(h);
  if (!ctx) return null;
  const { realm, store } = ctx;
  const p = p_(h);
  const day = h.world.day;
  const site = h.site();
  const onRoad = !!p.road;
  const held = !!p.chapter && ["captive", "slave", "prisoner"].includes(p.chapter.kind);
  const sections: SocietyView["sections"] = [];

  // ---- The player's own: a chapter and its exits, cases, record, tongues, spells, secrets, a soldier's roll ----
  const me: SocietyRow[] = [];
  const c = p.chapter;
  if (c?.kind === "slave") {
    const master = store.people.get(c.holder);
    const helper = helperFor(ctx, p, day);
    const price = slavePrice(p);
    me.push({ text: `You're a slave of ${master?.name ?? "a master"} at ${realm.settlements[c.site]?.name ?? "their house"}, ${day - c.since} days now.${helper ? ` ${helper.name} knows a way out.` : " Win a fellow slave's trust, one who hates the master, and they may show you the way out."}` });
    me.push({
      text: "Ways out",
      actions: [
        btn("escape", "Run for it", "escape", { enabled: p.society?.escapeTried !== day, why: p.society?.escapeTried === day ? "Not again today" : helper ? `With ${helper.name}'s help` : "Alone, it's a long chance", danger: true }),
        btn("ransom", `Buy freedom (${formatMoney(price)})`, "ransom", { enabled: p.money >= price || friendsOf(h).some((f) => f.money >= price), why: p.money >= price ? "Your own coin" : "Only if a friend has the coin" }),
      ],
    });
  } else if (c?.kind === "prisoner") me.push({ text: `You're in ${realm.settlements[c.site]?.name ?? "the"} cell${c.until !== undefined ? ` until day ${c.until}` : ""}.` });
  const hw = p.society?.homeward as { home: string } | undefined;
  if (hw) me.push({ text: `Free again. Home (${realm.settlements[hw.home]?.name ?? "home"}) is waiting to hear where you've been.` });
  for (const id of playerCases(ctx)) {
    const k = store.records.get<CaseData>(id)!;
    if (!k.site) continue;
    const at = realm.settlements[k.site]?.name ?? "the court";
    const next = nextCourtDay(realm.seed, k.site, Math.max(day, k.since + 1));
    const canBribe = !held && site === k.site && !onRoad;
    me.push({
      text: `A case against you at ${at}: ${crimes()[k.data.crime]?.words ?? k.data.crime}. To be heard on day ${next}${site === k.site ? "" : " (be there, or it's heard without you)"}.`,
      actions: [btn(`bribe:${id}`, "Offer the judge…", "bribejudge", { args: { case: id }, enabled: canBribe, why: canBribe ? "Coin to forget the case; an honest judge will charge you for it" : `Only at ${at}`, danger: true, input: { arg: "amount", placeholder: "copper" } })],
    });
  }
  const record = (p.sentences ?? []).slice(-4);
  if (record.length > 0) me.push({ text: `Your record: ${record.map((s) => `${s.kind} for ${crimes()[s.crime]?.words ?? s.crime} at ${realm.settlements[s.place]?.name ?? s.place} (day ${s.day})`).join("; ")}.` });
  if (config.society.cultures) {
    const t = (p.society?.tongues ?? {}) as Record<string, number>;
    const known = Object.entries(t).map(([id, v]) => `${cultureById(realm, id)?.tongue.id ?? id} ${v >= 1 ? "(fluent)" : `(${Math.round(v * 100)}%)`}`);
    const pen = Object.keys(t).length > 0 ? tonguePenalty(realm, p, site) : 0;
    if (known.length > 0) me.push({ text: `Tongues: ${known.join(", ")}.${pen >= 0.3 ? " You barely share a language with the people here: talking anyone round is harder." : ""}` });
  }
  if (config.society.magic) {
    const m = peekMagicOf(realm.seed, p);
    const learned = Object.entries(m.schools).flatMap(([sc, rank]) => spells().filter((s) => s.school === sc && s.rank <= rank));
    if (learned.length > 0)
      me.push({
        text: `Spells (MP ${p.mp ?? 0}): ${learned.map((s) => s.name).join(", ")}.`,
        actions: learned.map((s) => btn(`cast:${s.id}`, `Cast ${s.name}`, "cast", { args: { spell: s.id }, enabled: !held && (p.mp ?? 0) >= s.cost.mp, why: schoolById(s.school)?.forbidden ? "Forbidden in some places: don't be seen" : `${s.cost.mp} MP`, danger: !!schoolById(s.school)?.forbidden })),
      });
  }
  if (config.society.magic) {
    const books = booksOf(p);
    if (books.length > 0) {
      const m = peekMagicOf(realm.seed, p) as PlayerMagic & { readBook?: number };
      const resting = m.readBook !== undefined && h.world.day - m.readBook < seasonDays();
      me.push({
        text: `In your pack: ${books.map((b) => `a forbidden book of ${schoolById(BOOKS[b]!)?.words ?? BOOKS[b]}`).join(", ")}.`,
        actions: books.map((b) => btn(`readbook:${b}`, `Read the book of ${schoolById(BOOKS[b]!)?.words ?? BOOKS[b]}`, "readbook", { args: { book: b }, enabled: !held && !resting, why: resting ? "You've taken what you can from it this season" : "It leaves a mark on whoever reads it", danger: true })),
      });
    }
  }
  if (config.society.magic) {
    const worn = [p.equipment?.weapon, p.equipment?.armor].filter((k): k is string => !!k && !!enchantmentOf(realm, k));
    if (worn.length > 0) me.push({ text: `Enchanted: ${worn.map((k) => { const e = enchantmentOf(realm, k)!; return `${k.replace(/\s*#i\d+$/, "")} (${ENCHANT_WORDS[e.kind as keyof typeof ENCHANT_WORDS]}, ${schoolById(e.school)?.words ?? e.school} ${e.power}, by ${e.byName})`; }).join("; ")}.` });
  }
  const mine = secretsOfPlayer(ctx, p);
  for (const s of mine.slice(0, 8)) {
    const who = store.people.get(s.data.about);
    const here = who && who.site === site && who.death === null && !onRoad;
    me.push({
      text: `You know: ${s.data.text}.`,
      actions: here
        ? [btn(`blackmail:${s.id}`, "Blackmail", "blackmail", { args: { secret: s.id }, enabled: !held, why: `Name ${who!.name} a price for your silence`, danger: true }), btn(`expose:${s.id}`, "Tell everyone", "expose", { args: { secret: s.id }, enabled: !held, why: "Out loud, where people can hear", danger: true })]
        : [],
    });
  }
  const army = p.society?.army as { army: string; rank: string; joined: number } | undefined;
  if (army) {
    // The player rises as a soldier does (N55 decision 8): by the army's battles lived through since they joined.
    const w = realm.wars.find((x) => x.id === (army as { war?: string }).war);
    const fought = w ? w.battles.filter((b) => b.day > army.joined).length : 0;
    let rank = army.rank;
    for (const r of RANKS) if (RANKS.indexOf(r) > RANKS.indexOf(rank as (typeof RANKS)[number]) && fought >= RANK_AT[r]) rank = r;
    me.push({ text: `On the roll of ${army.army.split(":").at(-1) ? (realm.kingdoms[army.army.split(":").at(-1)!]?.name ?? "the crown") : "the crown"}'s army, a ${rank}, since day ${army.joined}${fought > 0 ? `; ${fought} battle${fought === 1 ? "" : "s"} lived through` : ""}${w?.end !== undefined ? ". The war is over: you may go home" : ""}.` });
  }
  // A plot to seize the throne that sounds out a sergeant or better of the crown's army (N77 step 4).
  const plot = plotFor(realm, p, day);
  if (plot && !plot.answer)
    me.push({
      text: `${plot.plotter.name} has taken you aside: the throne of ${plot.k.name} is weak, the soldiers have lost their loyalty to it, and at the season's turn ${plot.plotter.name} means to take it. Will you stand with them?`,
      actions: [btn("plotjoin", "Join them", "plotjoin", { enabled: !held, why: "Coin now, and a name among the new ruler's friends; if it fails, you hang", danger: true }), btn("plotrefuse", "Tell the watch", "plotrefuse", { enabled: !held, why: "The plot is put down; the plotter will remember who told", danger: true })],
    });
  const guild = p.society?.guild as { id: string; rank: string } | undefined;
  if (guild) me.push({ text: `Of ${realm.factions[guild.id]?.name ?? "a thieves' guild"}, a ${guild.rank}.` });
  // A band of this place that sounded the player out, or that they're sworn to (N56, N58): join it or tell the watch.
  if (config.society.unrest && !onRoad) {
    const asked = peekPlayerUnrest(p).approached ?? {};
    for (const b of bandsAt(ctx, site).filter((x) => asked[x.id] || x.data.members.includes("player"))) {
      const sworn = b.data.members.includes("player");
      me.push({
        text: `${sworn ? "You're sworn to" : `${store.people.get(asked[b.id]!.by)?.name ?? "Someone"} asked you into`} a band of ${b.data.members.filter((m) => m !== "player").length} here sworn against ${b.data.targetName}: "${b.data.creed}."`,
        actions: [
          ...(sworn ? [] : [btn(`joinband:${b.id}`, "Swear yourself to it", "joinband", { args: { band: b.id }, enabled: !held, why: "One more for the rising; the watch may come for you", danger: true })]),
          btn(`informband:${b.id}`, "Tell the watch", "informband", { args: { band: b.id }, enabled: !held, why: "A little coin from the head; the band lies low, and won't forget", danger: true }),
          ...(sworn ? [btn(`fundrising:${b.id}`, `Put ${formatMoney(100)} behind it`, "fundrising", { args: { band: b.id, amount: 100 }, enabled: !held && p.money >= 100, why: b.data.aim ? `It would set up ${b.data.aim.form === "council" ? "a council" : b.data.aim.form === "old" ? "the old laws" : b.data.aim.form === "church" ? "the church's rule" : "a new crown"}; coin arms it, and the place spends it` : "Coin arms it; the place spends it", danger: true })] : []),
        ],
      });
    }
    const stops = (peekPlayerUnrest(p).stopped ?? []).filter((x) => day - x.day <= 2);
    if (stops.length > 0) me.push({ text: `The watch has stopped you ${stops.length} time${stops.length === 1 ? "" : "s"} lately (${stops.at(-1)!.why}).` });
  }
  // Your own band (N57): its members and their loyalty, wages owed, what it holds; pay, or lead a raid.
  const band = config.society.unrest ? playerFactionView(realm, store, p) : null;
  const hereK = realm.settlements[site]?.kingdom;
  const slaveryHere = !!(hereK && realm.kingdoms[hereK]?.laws.slavery);
  if (band) {
    const avg = band.members.length > 0 ? Math.round(band.members.reduce((a, m) => a + m.loyalty, 0) / band.members.length) : 0;
    me.push({
      text: `You lead ${band.name} (${band.seat}): ${band.members.length} sworn, loyalty ${avg} on the whole${band.owed > 0 ? `; ${band.owed} copper owed in wages` : ""}${band.stores > 0 ? `; stores taken: ${band.stores}` : ""}${band.bounty ? `; a price of ${band.bounty} on the band` : ""}.`,
      actions: [
        btn("paywages", `Pay wages (${band.owed})`, "paywages", { enabled: !held && band.owed > 0 && p.money >= band.owed, why: band.owed > 0 ? "Paid on time, they stay loyal" : "Nobody is owed anything" }),
        ...(band.kind === "rebels" || band.kind === "liberation"
          ? [
              btn(`raid:${site}`, "Raid the granary here", "raid", { args: { site }, enabled: !held && !onRoad && band.members.length > 0, why: "Those loyal enough will come; the guards will fight", danger: true }),
              btn(`rumour:${site}`, "Talk against the head here", "rumour", { enabled: !held && !onRoad && band.members.length > 0, why: "Your people in the taverns: some who hear will turn" }),
            ]
          : []),
        ...(band.kind === "liberation" && slaveryHere
          ? [btn(`freeslaves:${site}`, "Free the slaves here", "freeslaves", { enabled: !held && !onRoad && band.members.length > 0, why: "By night, against the watch about: those freed join you", danger: true })]
          : []),
        btn("defend", "Stand guard over the seat", "defend", { enabled: !held && band.members.length > 0, why: "Those loyal enough at the seat guard it for eight days: a raid on it is fought" }),
        ...(band.kind === "trading_house" ? [btn(`trade:${site}`, "Trade here", "trade", { enabled: !held && !onRoad && band.members.length > 0, why: "The house's profit, out of this market" })] : []),
        ...(band.kind === "company"
          ? peekArmies(realm)
              .filter((a) => a.party.startsWith("k:") && a.status !== "disbanded")
              .slice(0, 3)
              .map((a) => btn(`warservice:${a.party}`, `Hire out to ${realm.kingdoms[a.party.slice(2)]?.name ?? "a crown"}`, "warservice", { args: { kingdom: a.party.slice(2) }, enabled: !held && band.members.length > 0, why: "Its signing money to the company; your people to its war", danger: true }))
          : []),
      ],
    });
  } else if (config.society.unrest && !onRoad && !held)
    me.push({
      text: "You lead no band of your own.",
      actions: [
        btn("found", "Found a rebel band here", "found", { args: { kind: "rebels" }, enabled: p.money >= 20, why: "20 copper to start; in secret", danger: true, input: { arg: "name", placeholder: "its name" } }),
        btn("found:liberation", "Found a liberation group here", "found", { args: { kind: "liberation" }, enabled: p.money >= 20 && Object.values(realm.kingdoms).some((k) => !k.fallen && k.laws.slavery), why: "20 copper; to free the slaves of the realm", danger: true, input: { arg: "name", placeholder: "its name" } }),
        btn("found:company", "Found a sellsword company", "found", { args: { kind: "company" }, enabled: p.money >= 150 && (p.renown ?? 0) >= 10, why: "150 copper, and a name people know", input: { arg: "name", placeholder: "its name" } }),
        btn("found:house", "Found a trading house", "found", { args: { kind: "trading_house" }, enabled: p.money >= 300, why: "300 copper to start", input: { arg: "name", placeholder: "its name" } }),
      ],
    });
  if (config.society.epidemics) for (const line of playerSicknessRows(realm, p)) me.push({ text: line });
  if (me.length > 0) sections.push({ title: "You", rows: me });

  // ---- Your court (N64 step 6): the laws of the player's kingdom, each with the values they can decree ----
  const realmK = config.society.newKingdoms ? playerKingdom(realm) : null;
  if (realmK) {
    const steward = realmK.ruler ? realm.figures[realmK.ruler] : undefined;
    const court: SocietyRow[] = [{ text: `You rule ${realmK.name} from ${realm.settlements[realmK.capital]?.name ?? realmK.capital}${steward ? `; ${steward.name} holds the seat for you as steward` : ""}. Laws you leave alone, the council keeps.` }];
    // The form of rule it has now (N77 step 4), and what a crown may do about it.
    for (const r of courtFormRows(realm, day)) court.push({ text: r.text, actions: r.actions.map((a) => btn(a.id.replace(/^society:/, ""), a.label, a.op, { ...(a.args ? { args: a.args } : {}), enabled: !held && a.enabled, why: a.why })) });
    // War and peace (N64): the war the crown is in, with a plea for peace, and the crowns it could fight.
    const wr = warRows(realm, day);
    if (wr.war) court.push({ text: `${realmK.name} is at war with ${wr.war.enemy}, ${wr.war.days} days in, and it is ${wr.war.words}.`, actions: [btn("suepeace", "Sue for peace", "suepeace", { enabled: !held, why: "Ask the enemy to lay down arms: one that is beaten or worn out will; one that is winning will want tribute" })] });
    else if (wr.targets.length > 0) court.push({ text: "War: you may call the banners against a crown.", actions: wr.targets.map((t) => btn(`declarewar:${t.id}`, `War on ${t.name}`, "declarewar", { args: { target: t.id }, enabled: !held && !t.why, why: t.why ?? `${realmK.name} is ${t.odds}`, danger: true })) });
    for (const r of courtRows(realm, day)) court.push({ text: `${r.key.replace(/_/g, " ")}: ${r.words}.`, actions: r.options.map((o) => btn(`decree:${r.key}:${o.value}`, o.value.replace(/_/g, " "), "decree", { args: { key: r.key, value: o.value }, enabled: !held, why: o.words })) });
    sections.push({ title: `The court of ${realmK.name}`, rows: court });
  }

  // ---- The place: customs and taboos, the faith, the den if known, the court, the cells, a teacher, the war ----
  if (!onRoad) {
    const place: SocietyRow[] = [];
    // What is going on here that a stranger could put a hand to (N112).
    if (!held) {
      const body = bodyRows(h.world, site);
      if (body.length > 0) sections.push({ title: "Food, bed and warmth", rows: body });
      const deeds = deedOffers({ ctx, world: h.world, site });
      if (deeds.length > 0) sections.push({ title: `Going on in ${realm.settlements[site]?.name ?? "the place"}`, rows: deeds });
    }
    const name = realm.settlements[site]?.name ?? "this place";
    if (config.society.cultures) {
      const cu = customsAt(realm, site);
      if (cu.culture) {
        place.push({ text: `Here they keep ${cu.culture.name}.`, actions: cu.customs.map((x) => btn(`custom:${x}`, words(x), "custom", { args: { custom: x }, enabled: !held, why: "Keep the custom where people see: it's liked" })) });
        const known = new Set((p.society?.learnedTaboos ?? []) as string[]);
        place.push({ text: `Not done here: ${cu.taboos.map((x) => `${words(x)}${known.has(`${cu.culture!.id}:${x}`) ? " (you learned that the hard way)" : ""}`).join(", ")}.`, actions: cu.taboos.filter((x) => DEEDS[x]).map((x) => btn(`taboo:${x}`, DEEDS[x]!, "taboo", { args: { taboo: x }, why: `Here, ${words(x)} is not done`, danger: true })) });
      }
    }
    if (config.society.belief) {
      const f = faithOfPlace(realm, site);
      const fac = f ? realm.factions[f] : undefined;
      const faith = f ? peekFaith(realm)?.faiths[f] : undefined;
      if (fac) place.push({ text: `The faith here: ${fac.name}${faith ? `, who worship ${faith.deity}` : ""}.` });
      // N76: the crown's own faith, or none, and how far the church's word carries with it.
      const crown = realm.settlements[site]?.kingdom ? realm.kingdoms[realm.settlements[site]!.kingdom!] : undefined;
      if (crown && !crown.fallen) {
        const state = policyOf(realm, crown.id, "state_faith", day);
        const power = statePower(realm, crown.id, day);
        place.push({ text: state === "none" ? `${crown.name} keeps no state faith.` : `${crown.name} keeps ${realm.factions[state]?.name ?? "a faith"} as its own: ${powerWords(power)}.` });
        // N76 step 4: the last quarrel between the crown and its church, if there has been one.
        const quarrel = lastQuarrelWords(realm, crown.id);
        if (quarrel) place.push({ text: `The church and the crown: ${quarrel}` });
      }
    }
    if (config.society.underworld) {
      const g = guildAt(realm, site);
      const den = denOf(store, site);
      if (g && den && den.ended === null && knowsDen(h, site)) {
        const member = trusted(p, g.id);
        const offers = member ? blackMarket(ctx, site, day) : [];
        const here = denFighters(ctx, site).length;
        const fightBtn = btn("fightden", "Go in and break them", "fightden", { enabled: !held && here > 0, why: here > 0 ? `${here} of them in the den today; they'll fight` : "Nobody's in the den today", danger: true });
        place.push({
          text: member ? `${g.name} keep a den here, and they know you.` : `${g.name} keep a den here. You know who to ask.`,
          actions: member
            ? [...offers.map((o) => btn(`buy:${o.id}`, `${o.what} (${formatMoney(o.price)})`, "buy", { args: { offer: o.id }, enabled: !held && p.money >= o.price, why: o.kind === "banned" ? "Banned: carrying it is a crime" : "No questions asked", danger: o.kind !== "stolen" })), btn("inform", "Inform on them", "inform", { why: "The watch takes those you can name; the rest won't forget", danger: true }), fightBtn]
            : [btn("joinguild", "Ask to join", "joinguild", { why: "Footpads start at the bottom" }), btn("inform", "Inform on them", "inform", { why: "The watch takes those you can name; the rest won't forget", danger: true }), fightBtn],
        });
      }
    }
    if (config.society.trials) {
      const cases = store.records.openAt<CaseData>("case", site, (x) => x.data.accused !== "player");
      if (cases.length > 0) place.push({ text: `Before ${name}'s court (next sitting day ${nextCourtDay(realm.seed, site, day)}): ${cases.slice(0, 6).map((x) => `${store.people.get(x.data.accused)?.name ?? "someone"} for ${crimes()[x.data.crime]?.words ?? x.data.crime}`).join("; ")}.` });
      const cells = store.records.open<{ until: number; why: string }>("jail", (j) => j.site === site && j.data.until > day);
      for (const j of cells.slice(0, 6)) {
        const r = j.a ? store.people.get(j.a) : undefined;
        if (r) place.push({ text: `In the cell: ${r.name}, for ${j.data.why}, until day ${j.data.until}.`, actions: [btn(`breakout:${r.id}`, "Break them out", "breakout", { args: { npc: r.id }, enabled: !held, why: "If the watch sees you, there's a case for aiding an escape", danger: true })] });
      }
    }
    if (config.society.magic) {
      const t = teacherAt(ctx, site);
      if (t) {
        const g = giftOf(t);
        const m = peekMagicOf(realm.seed, p);
        const bless = witchEnchantOffer(ctx, p, site);
        const teach = spells().filter((s) => (g?.schools[s.school] ?? 0) >= s.rank && (m.schools[s.school] ?? 0) < s.rank);
        const isGuild = g?.role === "guild";
        const as = isGuild ? `a ${mageRank(bestRank(g))} of ${realm.factions[t.faction ?? ""]?.name ?? "the mages' guild"}` : realm.settlements[site]?.species && realm.settlements[site]?.species !== "human" ? "their people's wise one" : "a hedge witch";
        place.push({
          text: `${t.name} is ${as}: ${teach.length > 0 ? (isGuild && !memberHere(ctx, p, site) ? "the guild teaches its own." : "they could teach you, for coin.") : "nothing more they can teach you."}`,
          actions: [...teach.slice(0, 6).map((s) => {
            const no = wontTeach(ctx, p, t, s.school);
            return btn(`learn:${s.id}`, `Learn ${s.name} (${formatMoney(20 * s.rank)})`, "learn", { args: { spell: s.id }, enabled: !held && !no && p.money >= 20 * s.rank && m.gift > 0 && s.rank <= m.gift + 1, why: no ?? (m.gift <= 0 ? "You'd need the gift: they'll tell you if you have it" : s.rank > m.gift + 1 ? "Beyond your gift" : p.money < 20 * s.rank ? "Not enough coin" : `${schoolById(s.school)?.words ?? s.school}, rank ${s.rank}`) });
          }), ...(bless ? [btn("enchant", `Have your ${bless.slot === "weapon" ? "weapon" : "armour"} enchanted (${formatMoney(BLESS_FEE())})`, "enchant", { enabled: !held && p.money >= BLESS_FEE(), why: `${schoolById(bless.school)?.words ?? bless.school}: it ${bless.slot === "weapon" ? "bites deeper" : "turns blows"} in a fight` })] : [])],
        });
      }
    }
    // A mages' guild (N51): join, sit a trial, take its work; and a mage of the place to hire for healing.
    if (config.society.magic) {
      const g = mageGuildAt(realm, site);
      const m = peekMagicOf(realm.seed, p) as PlayerMagic & { guild?: string; lastTrial?: number; lastWork?: number };
      if (g) {
        const member = m.guild === g.id;
        const trials = Object.keys(m.schools).map((sc) => ({ sc, o: member ? trialOffer(ctx, p, site, sc) : null })).filter((x) => x.o);
        place.push({
          text: `${g.name} has its hall here${g.charter ? " (still gathering its charter)" : ""}.${member ? ` You are of it: a ${mageRank(Math.max(1, bestRank(m)))}.` : ""}`,
          actions: member
            ? [
                ...trials.slice(0, 4).map(({ sc, o }) => btn(`trial:${sc}`, `Sit the trial for ${mageRank(o!.rank)} in ${schoolById(sc)?.words ?? sc} (${formatMoney(TRIAL_FEE())})`, "trial", { args: { school: sc }, enabled: !held && p.money >= TRIAL_FEE() && (m.lastTrial === undefined || day - m.lastTrial >= seasonDays()), why: m.lastTrial !== undefined && day - m.lastTrial < seasonDays() ? "One trial a season" : `Before ${o!.examiner.name}` })),
                btn("guildwork", `Take the guild's work (${formatMoney(WORK_PAY() * Math.max(1, bestRank(m)))})`, "guildwork", { enabled: !held && m.lastWork !== day, why: m.lastWork === day ? "Done for today" : "Eight hours, hired out where the guild is wanted" }),
              ]
            : [btn("joinmages", `Join (${formatMoney(JOIN_FEE())})`, "joinmages", { enabled: !held && p.money >= JOIN_FEE() && m.gift > 0, why: m.gift <= 0 ? "They take only the gifted" : `Its masters teach their own, and it finds them work` })],
        });
      }
      const hires = hireOffers(ctx, site);
      if (hires.length > 0) place.push({ text: `Mages for hire here: ${[...new Set(hires.map((o) => o.mage.name))].join(", ")}.`, actions: hires.map((o) => btn(`hiremage:${o.spell.id}`, `Pay ${o.mage.name} for ${o.spell.name} (${formatMoney(o.fee)})`, "hiremage", { args: { spell: o.spell.id }, enabled: !held && p.money >= o.fee && (o.spell.effect.kind !== "cure" || !!p.illness), why: o.spell.effect.kind === "cure" ? (p.illness ? "Drives out a fever" : "You've nothing to cure") : "Closes wounds" })) });
    }
    if (config.society.armies) {
      const k = realm.settlements[site]?.kingdom;
      const a = k ? peekArmies(realm).find((x) => x.party === `k:${k}` && x.status !== "disbanded") : undefined;
      if (a && k) {
        const w = realm.wars.find((x) => x.id === a.war);
        const levied = store.records.listAt<SoldierData>("soldier", site, (s) => s.data.war === a.war).length;
        const heavy = policyAt(realm, site, "levy", day) === "heavy";
        place.push({ text: `${realm.kingdoms[k]?.name ?? "The crown"} is at war${w ? ` (${w.cause})` : ""}. ${name} owes ${a.levy[site] ?? 0} to the levy and has sent ${levied}.${heavy && !army ? " The levy is heavy here: a summons is read out in the square, and those it names who stay home answer to the law." : ""}`, actions: [btn("enlist", "Enlist", "enlist", { enabled: !held && !army, why: army ? "You're already on the roll" : "A soldier, who rises with the battles they live through", danger: true })] });
      }
    }
    // The streets (N71): pay, petition, sweep.
    if (config.society.upkeep) {
      const sx = realm.settlements[site];
      if (sx && !sx.way) place.push({ text: `${name}'s streets are ${careWords(careOf(sx))} (${Math.round(careOf(sx))}).`, actions: [btn("paystreets", "Pay for the streets", "paystreets", { enabled: !held && p.money > 0, why: "Your coin buys days of the works", input: { arg: "amount", placeholder: "copper" } }), btn("petition", "Petition the head", "petition", { enabled: !held, why: "Once a season: a generous head will spend" }), btn("clean", "A day's sweeping", "clean", { enabled: !held, why: "Eight hours; a head who spends on the works pays a wage" })] });
    }
    // A dragon's tribute (N54 D2): bargain at the lair.
    if (config.society.peoples) {
      const b = dragonTributeAt(realm, site, day);
      if (b) place.push({ text: `${name} pays ${b.dragonName} the dragon ${b.amount} copper each tax day.`, actions: [btn("dragonbuyoff", `Buy it off (${formatMoney(buyOffPrice(b))})`, "dragonbuyoff", { enabled: !held && p.money >= buyOffPrice(b), why: "A hoard's worth, and it lets the place go", danger: true }), btn("dragonplead", "Plead with it", "dragonplead", { enabled: !held, why: "If your words don't move it, it will burn you", danger: true })] });
    }
    // Runaways (N59): bounties on this board, and runaways making for here.
    if (config.society.runaways) {
      for (const j of store.jobs.list((x) => x.kind === RUNAWAY_JOB && x.site === site && (x.status === "open" || (x.status === "held" && x.holder === "player"))).slice(0, 4)) {
        place.push({ text: `On the board: ${j.title}, ${formatMoney(j.reward)}${j.holder === "player" ? " (yours)" : ""}.`, actions: j.status === "open" ? [btn(`takebounty:${j.id}`, "Take the bounty", "takebounty", { args: { job: j.id }, enabled: !held, why: "Catch them where they're making for, before they get there", danger: true })] : [] });
      }
      for (const r of runawaysBound(store, site).slice(0, 4)) {
        const mine = store.jobs.job(`bounty:${r.run}`)?.holder === "player";
        place.push({ text: `Word is a runaway, ${r.name}, is making for ${name}, due about day ${r.arrives}.`, actions: [btn(`catchrunaway:${r.run}`, "Take them on the road", "catchrunaway", { args: { run: r.run }, enabled: !held && day <= r.arrives, why: mine ? "The bounty is yours" : "Nobody will pay you: the bounty isn't yours", danger: true }), btn(`helprunaway:${r.run}`, "Help them in", "helprunaway", { args: { run: r.run }, enabled: !held && day <= r.arrives, why: "No catcher will find them; where slavery is law, it's a crime if seen", danger: true })] });
      }
    }
    // The rest of the realm's troubles on this board (boardjobs/): take one, do one you hold, or send your own people.
    if (config.market && !onRoad) place.push(...boardJobRows(h, site, held));
    if (packHere(h)) place.push({ text: "What you carried when you fell still lies here.", actions: [btn("recover", "Take it back", "recover")] });
    // A changing world (N61–N64): the sick to nurse, a fallen mine to dig at, a crown offered, a fire to set.
    if (config.society.epidemics) {
      const ob = outbreakAt(realm, site);
      if (ob && ob.share > 0) {
        const why = nurseRefusal(realm, p, site);
        place.push({ text: `${name} is sick with ${diseaseOf(ob.disease).name}: about ${Math.max(1, Math.round(ob.share * (realm.settlements[site]?.population ?? 0)))} lie ill${gatesShut(realm, site) ? ", and the gates are shut" : ""}.`, actions: [btn("nurse", "Nurse the sick", "nurse", { enabled: !held && !why, why: why ?? "Four hours among them: fewer will die, and you may catch it", danger: true })] });
      }
    }
    if (config.society.disasters) {
      const c = openCollapse(realm, site);
      if (c) place.push({ text: `The mine has fallen in: ${c.trapped ? c.trapped.filter((x) => !c.rescued!.includes(x) && !c.lost!.includes(x)).map((x) => store.people.get(x)?.name ?? x).join(", ") : `${c.trappedCount ?? 0} miners`} still below.`, actions: [btn("dig", "Dig with them", "dig", { enabled: !held, why: "A day's hard digging; the rock may come down on you" })] });
      const b = burnTarget(h, {});
      if (b) place.push({ text: `You're inside ${b.words.replace(/^the /, "a ")}.`, actions: [btn("burn", "Set it alight", "burn", { enabled: !held, why: "Arson: fire spreads, and it's a hanging crime if you're seen", danger: true })] });
    }
    if (config.society.newKingdoms && crownOffer(realm, site, day)) {
      const why = crownRefusal(realm, p, site, day);
      place.push({ text: `${name} has held out long enough to stand as a kingdom, and its people look to your band for a crown.`, actions: [btn("takecrown", "Take the crown", "takecrown", { enabled: !held && !why, why: why ?? "You'll rule; the place's head holds the seat for you", danger: true }), btn("declinecrown", "Refuse it", "declinecrown", { enabled: !held, why: "The head will be crowned instead" })] });
    }
    // How this place's kingdom is ruled, and what the player may do about it (N77 step 4).
    {
      const hereKing = realm.settlements[site]?.kingdom ? realm.kingdoms[realm.settlements[site]!.kingdom!] : undefined;
      if (hereKing && !hereKing.fallen && config.society.unrest) {
        const rule = hereKing.rule;
        if (rule && (rule.form === "crown" || rule.form === "elective") && !rule.charter && (!hereKing.species || hereKing.species === "human")) {
          const signed = (peekRuleState(realm)?.petitions?.[hereKing.id] ?? []).some((x) => x.who === "player" && day - x.day < seasonDays());
          place.push({ text: `${hereKing.name} is ruled by ${rule.form === "elective" ? "an elected" : "a"} crown with no charter: the nobles and the guilds have no say in its wars and its taxes.`, actions: [btn("petitioncharter", "Sign the petition for a charter", "petitioncharter", { enabled: !held && !signed, why: signed ? "You've signed this season" : "The nobles and the towns will weigh it; a weak crown may give way" })] });
        }
        const body = bodiesOf(realm).find((b) => b.kingdom?.id === hereKing.id);
        if (body && body.h.nextVote !== undefined && body.h.nextVote - day <= 12 && body.h.nextVote >= day) {
          const may = mayPlayer(p, body);
          const cands = (body.h.seats ?? []).map((id) => realm.figures[id]).filter((f) => !!f?.alive).slice(0, 4);
          place.push({
            text: `The council of ${hereKing.name} is voted on day ${body.h.nextVote}${may ? "" : `: only ${body.h.franchise === "nobles" ? "nobles" : "burghers and better"} vote, and nobody counts you among them`}.`,
            actions: [...cands.map((f) => btn(`vote:${f!.id}`, `Vote for ${f!.name}`, "vote", { args: { who: f!.id }, enabled: !held && may, why: "One ballot among a sample of many; a known name carries a few voices" })), btn("stand", "Stand for a seat", "stand", { enabled: !held && may, why: "What your name is worth by the vote decides it" })],
          });
        }
        if (body && seatOf(realm, body.ref, day)) place.push({ text: `You hold a seat on the council of ${hereKing.name}.`, actions: [btn("motion:widen", "Move to widen the vote", "motion", { args: { way: "widen" }, enabled: !held && body.h.franchise !== "all_free", why: "The seats vote it, with yours among them" }), btn("motion:narrow", "Move to narrow the vote", "motion", { args: { way: "narrow" }, enabled: !held && body.h.franchise !== "nobles", why: "The people will remember who moved it", danger: true })] });
        const claims = claimsOn(realm, hereKing.id).slice(0, 3);
        for (const c of claims) {
          const f = realm.figures[c.who];
          if (f) place.push({ text: `${f.name} has a claim on the throne of ${hereKing.name} (${c.strength}): ${c.why}.`, actions: [btn(`backclaim:${f.id}`, `Back ${f.name}'s claim (${formatMoney(BACK_PER() * 5)})`, "backclaim", { args: { who: f.id, amount: BACK_PER() * 5 }, enabled: !held && p.money >= BACK_PER() * 5, why: "A hundred copper makes the claim stronger; the crown's friends will hear whose coin it was", danger: true })] });
        }
      }
    }
    const residents = (peoplesOf(realm)?.residents ?? []).filter((x) => x.site === site);
    if (residents.length > 0) {
      const kinds = [...new Set(residents.map((x) => x.species))].sort();
      const rep = peopleReputeOf(p);
      place.push({
        text: `Living here among the people: ${residents.length} of other kinds (${kinds.map((k) => `${k.replace(/_/g, " ")}${rep[k] ? `, who think ${rep[k]! > 0 ? "well" : "ill"} of you (${rep[k]})` : ""}`).join("; ")}).`,
        actions: kinds.map((k) => btn(`befriend:${k}`, `Spend an hour with the ${k.replace(/_/g, " ")}s`, "befriend", { args: { species: k }, enabled: !held && (rep[k] ?? 0) < BEFRIEND_CAP(), why: (rep[k] ?? 0) >= BEFRIEND_CAP() ? "They already count you a friend" : "Their people will hear of it" })),
      });
    }
    if (place.length > 0) sections.push({ title: `Among the people of ${name}`, rows: place });
  }

  // ---- The people about: what the player knows of each, and what can be done with them ----
  const people: SocietyView["people"] = {};
  if (!onRoad)
    for (const id of npcIds) {
      const r = rowOf(h, id);
      if (!r || r.site !== site) continue;
      const lines: string[] = [];
      const tools: SocietyAction[] = [];
      const known = mine.filter((s) => s.data.about === r.id || (s.data.others ?? []).includes(r.id));
      for (const s of known.slice(0, 3)) lines.push(`you know: ${s.data.text}`);
      const b = beliefOf(r);
      if (b && config.society.belief) lines.push(`${realm.factions[b.faith]?.name ?? "a faith"}${b.devotion >= 0.7 ? ", devout" : b.devotion < 0.3 ? ", lukewarm" : ""}`);
      const gift = giftOf(r);
      if (gift && gift.gift > 0 && gift.shown !== undefined && !gift.hidden) lines.push(`has the gift${gift.role ? ` (${gift.role === "hedge" ? "a hedge witch" : `a ${gift.role} mage`})` : ""}`);
      if (r.species && r.species !== "human") lines.push(`one of the ${r.species} folk`);
      if (jailedNow(store, r.id, day)) lines.push("held in the cell");
      if (config.society.secrets) tools.push(btn(`pry:${r.id}`, "Pry", "pry", { args: { npc: r.id }, enabled: !held, why: "Watch them and ask about them: a secret, by chance, and they may notice" }));
      // Sell what you know about someone they hate (the buyer decides if it's worth coin).
      for (const s of mine.filter((x) => x.data.about !== r.id).slice(0, 3)) {
        const hate = store.social.openBetween(r.id, s.data.about).length > 0;
        if (hate) tools.push(btn(`sell:${s.id}:${r.id}`, `Sell what you know of ${store.people.get(s.data.about)?.name.split(" ")[0] ?? "them"}`, "sellsecret", { args: { secret: s.id, npc: r.id }, enabled: !held, why: "They have no love for them" }));
      }
      tools.push(btn(`plant:${r.id}`, "Whisper…", "plant", { args: { npc: r.id }, enabled: !held, why: "Tell them something that isn't true about someone: it spreads", danger: true, input: { arg: "text", placeholder: "who, and what they did" } }));
      if (!held) tools.push(...personDeeds({ ctx, world: h.world, site }, r));
      const voice = VOICE_OF[r.job];
      if (voice) tools.push(btn(`voice:${r.id}`, voice === "bard" ? "Pay for a song…" : voice === "priest" ? "Pay for a sermon…" : "Pay for a proclamation…", "voice", { args: { npc: r.id }, enabled: !held, why: "Everyone at the venue hears it at once", danger: true, input: { arg: "text", placeholder: "who, and what they did" } }));
      tools.push(btn(`frame:${r.id}`, "Pay to swear…", "frame", { args: { npc: r.id, bribe: 40 }, enabled: !held && p.money >= 40, why: "40 copper for them to swear they saw someone steal", danger: true, input: { arg: "text", placeholder: "whom to frame" } }));
      const g = config.society.underworld ? guildAt(realm, site) : undefined;
      if (g && r.faction === g.id && !trusted(p, g.id)) tools.push(btn(`joinguild:${r.id}`, `Ask to join ${g.name}`, "joinguild", { enabled: !held, why: "They're one of them" }));
      if (band && r.job !== "child") {
        const sworn = band.members.find((m) => m.id === r.id);
        if (!sworn) tools.push(btn(`recruit:${r.id}`, "Ask them to join your band", "recruit", { args: { npc: r.id }, enabled: !held, why: "They'll weigh the pay, their own wrongs and you", danger: true, input: { arg: "wage", placeholder: "copper a day" } }));
        else if (sworn.rank === "member") tools.push(btn(`promote:${r.id}`, "Make them your lieutenant", "promote", { args: { npc: r.id, rank: "lieutenant" }, enabled: !held, why: "More pay and more say; the ambitious passed over will mind" }));
      }
      if (lines.length > 0 || tools.length > 0) people[id] = { lines, tools };
    }

  const offer = p.society?.offer as { text: string } | undefined;
  return { offer: offer ? { text: offer.text } : null, sections, people };
}
