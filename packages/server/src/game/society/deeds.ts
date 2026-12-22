import type { SocietyAction, SocietyRow } from "@garden-of-eden/shared";
import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import { addGrievance, easeGrievances } from "../chatter/grievance.js";
import { adjustRel } from "../chatter/rel.js";
import { devotionPart, peekDevotion, saintsAt } from "../devotion/state.js";
import { check, unitFor, type Rng } from "../dice.js";
import { bandWords, dreamOf, DREAM_WORDS, type DreamData } from "../dreams/day.js";
import { estatesPart, peekEstates, purseOfRow } from "../estates/state.js";
import { recordEvent, type EventKind } from "../events.js";
import { FEAST_NAMES, peekFeasts } from "../feasts/day.js";
import { gangsAtPlace, openWanted, type GangData, type WantedData } from "../gangs/day.js";
import { peekHusbandry, placeHu } from "../husbandry/state.js";
import { free } from "../justice/kidnap.js";
import { justicePart, peekJustice } from "../justice/state.js";
import { swindlerAt } from "../justice/swindlers.js";
import { ageOf, mourningOf, peekLife, placeLife } from "../lifecourse/state.js";
import { inner, peekMind } from "../mind/state.js";
import { formatMoney } from "../money.js";
import { fill, needsOf } from "../road/needs.js";
import type { LifeCtx } from "../people/step.js";
import { mint, sink, transfer } from "../realm/ledger.js";
import { realmNews } from "../realm/log.js";
import type { SavedWorld } from "../save.js";
import { campaignAt } from "../statecraft/elections.js";
import { plotAt } from "../statecraft/plots.js";
import { progressAt } from "../statecraft/progress.js";
import { peekStatecraft, placeSc } from "../statecraft/state.js";
import { companyAt } from "../statecraft/war/companies.js";
import { peekTribes } from "../tribes/day.js";
import { rivalriesOf, type RivalryData } from "../rivals/day.js";
import { JOB_OPS, jobAct, jobRows } from "./steadyJob.js";
import { WORK_WORDS } from "../works/model.js";
import { siteLabel, sitesAt } from "../works/sites.js";

/**
 * A hand in things (N112). The systems of N82-N102 (justice, politics, faith, money, the inner life, the land, building, feasts, gangs,
 * tribes, rivals, dreams) ran for the townsfolk only: the player could watch a bailiff empty a house, a gang smash a window or a preacher
 * draw a crowd, and do nothing. Here is what a stranger could do about each: every deed changes the same state the townsfolk's own weeks
 * read (a debt paid is a purse without a debt, a swindler called out is a case before the court), so what follows is the systems' own.
 *
 * `deedOffers` gives the rows of what is going on in the place now, `personDeeds` what can be done for one person, `deedAct` does it. All go
 * through `societyAct`. Most can be done once a day (`once`); they take the time they would take.
 */
export interface DeedOut {
  ok: boolean;
  lines: string[];
  hours?: number;
  minutes?: number;
  /** Where in the place it is done (`front:<building>`): the player is stood there. */
  spot?: string;
}

interface Here {
  ctx: LifeCtx;
  world: SavedWorld;
  site: string;
}

const no = (line: string): DeedOut => ({ ok: false, lines: [line] });
const first = (name: string): string => name.split(" ")[0]!;
const act = (op: string, label: string, args: Record<string, string | number>, why: string, o: { enabled?: boolean; danger?: boolean } = {}): SocietyAction => ({
  id: `deed:${op}:${Object.values(args).join(":")}`,
  label,
  op,
  args,
  enabled: o.enabled ?? true,
  why,
  ...(o.danger ? { danger: true } : {}),
});

/** Deeds done, by key: the day (so a day's work is one a day). Old ones are dropped. */
const doneOf = (world: SavedWorld): Record<string, number> => ((world.player.society ??= {}).deeds ??= {}) as Record<string, number>;
const did = (world: SavedWorld, key: string, days = 1): boolean => {
  const d = (world.player.society?.deeds as Record<string, number> | undefined)?.[key];
  return d !== undefined && world.day - d < days;
};
function once(world: SavedWorld, key: string): void {
  const d = doneOf(world);
  for (const k of Object.keys(d)) if (world.day - d[k]! > 60) delete d[k];
  d[key] = world.day;
}

/** One of a few ways to say it, the same for the same person. */
const pickFor = (id: string, ways: readonly string[]): string => ways[Math.floor(unitFor(0, "deed-words", id) * ways.length)]!;

/** Work goes by daylight: too late in the day to start one. */
const workNow = (world: SavedWorld): { enabled: boolean; why?: string } => (did(world, "daywork") ? { enabled: false, why: "You've done a day's work" } : world.hour < 5 || world.hour > 14 ? { enabled: false, why: "They start in the morning" } : { enabled: true });

const COST = { gaol: 4, alms: 5, candle: 3, ribbon: 1, refugees: 12, dream: 30, company: 80, tribe: 60, votes: 20 } as const;

const peopleAt = (h: Here): PersonRow[] => (h.ctx.store.people.loadSite(h.site, "full") as PersonRow[]).filter((r) => r.death === null);
const home = (h: Here, no: number): PersonRow[] => peopleAt(h).filter((r) => r.home === no);
/** Households the bailiffs are at, or that are weeks behind with a lender: the worst first. */
function debtors(h: Here): Array<{ home: number; debt: number; name: string }> {
  const e = peekEstates(h.ctx.realm);
  if (!config.society.estates || !e) return [];
  const pl = e.places[h.site];
  const out: Array<{ home: number; debt: number; name: string; bad: number }> = [];
  for (const no of new Set(pl?.bailiff ?? [])) {
    const p = e.purses[`hh:${h.site}:${no}`];
    if (!p || p.debt <= 0) continue;
    const who = home(h, no).find((r) => r.job !== "child");
    if (who) out.push({ home: no, debt: p.debt, name: who.name, bad: p.missed });
  }
  return out.sort((a, b) => b.bad - a.bad || a.home - b.home).slice(0, 1);
}
const gangHere = (h: Here) => (h.ctx.store.records ? gangsAtPlace(h.ctx.store, h.site)[0] : undefined);
const wantedHere = (h: Here) => openWanted(h.ctx.store).filter((w) => w.data.at === h.site && h.ctx.store.people.get(w.data.who)?.site === h.site);

/** What is going on in the place that the player can put a hand to, as rows of the society panel. */
export function deedOffers(h: Here): SocietyRow[] {
  const { realm } = h.ctx;
  const { world, site } = h;
  const p = world.player;
  const day = world.day;
  const s = realm.settlements[site];
  if (!s || p.road) return [];
  const rows: SocietyRow[] = [];
  const work = workNow(world);
  const can = (n: number) => p.money >= n;
  const short = (n: number) => (can(n) ? undefined : `You need ${formatMoney(n)}`);

  // ---- Crime and justice (N100, N88) ----
  const js = config.society.justice ? peekJustice(realm) : undefined;
  if (js) {
    const pl = js.places[site];
    const week = !!pl && day - pl.week < 7;
    for (const k of Object.values(js.captives).filter((k) => !k.fate && k.home === site).slice(0, 2))
      rows.push({ text: `${k.bandName} hold ${k.name}, and ask ${formatMoney(k.asked)} for them. The family can't pay it.`, actions: [act("ransomfor", `Pay the ransom (${formatMoney(k.asked)})`, { who: k.id }, short(k.asked) ?? `${first(k.name)} comes home; the band has your coin`, { enabled: can(k.asked) })] });
    const sw = swindlerAt(js, site);
    if (sw && sw.arrived < day) rows.push({ text: `${sw.name}, a ${sw.kind}, has a crowd round the cart in the square.`, actions: [act("callout", "Call them out before the crowd", { who: sw.id }, did(world, `callout:${sw.id}`) ? "You've had your say today" : "If they believe you, it's the watch for them", { enabled: !did(world, `callout:${sw.id}`) })] });
    if (week && pl!.hungry > 0) rows.push({ text: `${pl!.hungry === 1 ? "A prisoner" : `${pl!.hungry} prisoners`} in the cells with nobody to bring food.`, actions: [act("feedgaol", `Bring them bread (${formatMoney(COST.gaol)})`, {}, short(COST.gaol) ?? "They won't forget who came to the grate", { enabled: can(COST.gaol) })] });
    const g = week && pl!.thugs.length > 0 ? gangHere(h) : undefined;
    if (g) rows.push({ text: `${g.data.name} make their rounds of the shops here, and take their coin for “safety”.`, actions: [act("facegang", "Stand in the shop door", { gang: g.id }, did(world, "facegang", 7) ? "They've gone for this week" : "Three of them, and one of you. The shops will remember it, and so will they", { enabled: !did(world, "facegang", 7) && p.hp > 5, danger: true })] });
  }
  for (const w of config.society.underworld ? wantedHere(h).slice(0, 1) : []) {
    const told = w.data.knownAt.includes(site) && did(world, `inform:${w.id}`, 28);
    rows.push({ text: `There is ${formatMoney(w.data.price)} on the head of ${w.data.name}, who is somewhere in ${s.name}.`, actions: [act("telltale", "Look for them, and tell the watch", { who: w.data.who }, told ? "You've told the watch what you know" : "Half a day of asking. The gang will know whose tongue it was", { enabled: !told, danger: true })] });
  }

  // ---- Politics (N101) ----
  const sc = config.society.statecraft ? peekStatecraft(realm) : undefined;
  if (sc) {
    const pl = sc.places[site];
    const week = !!pl && day - pl.week < 7;
    if (week && pl!.moot) rows.push({ text: `The moot sits under the old tree this week: ${pl!.moot.crowd} of them, and the work to share out.`, actions: [act("speakmoot", "Speak at the moot", {}, did(world, `moot:${site}`, 7) ? "You've spoken" : "A stranger may speak. Whether they listen is another matter", { enabled: !did(world, `moot:${site}`, 7) })] });
    const camp = campaignAt(realm, site);
    if (camp && camp.due >= day)
      rows.push({
        text: `They vote on day ${camp.due}: ${camp.candidates.map((c) => `${c.name} (${c.promise})`).join("; ")}.`,
        actions: camp.candidates.map((c) => act("canvass", `Speak for ${c.name}`, { who: c.id }, did(world, `canvass:${camp.key}`, 2) ? "Your voice is hoarse; tomorrow" : "Two hours from door to door", { enabled: !did(world, `canvass:${camp.key}`, 2) })),
      });
    const pr = progressAt(realm, site);
    if (pr)
      rows.push({
        text: `${pr.rulerName} is here on progress, and hears whoever has a grievance.`,
        actions: [
          act("petitionruler", `Ask for lower taxes on ${s.name}`, { ask: "tax" }, did(world, `petition:${pr.k}`, 28) ? "You've been heard" : "The whole place would thank you", { enabled: !did(world, `petition:${pr.k}`, 28) }),
          act("petitionruler", "Ask for coin for the poor", { ask: "alms" }, did(world, `petition:${pr.k}`, 28) ? "You've been heard" : "From the crown's own purse, if it opens", { enabled: !did(world, `petition:${pr.k}`, 28) }),
        ],
      });
    const plot = plotAt(realm, site);
    if (plot) {
      const known = (p.society?.plotsHeard as Record<string, number> | undefined)?.[plot.id] !== undefined;
      rows.push(
        known
          ? { text: `You know it: ${plot.plotterName} means to bring down ${plot.targetName}.`, actions: [act("warnplot", `Warn ${plot.targetName}`, { plot: plot.id }, "The plotter will run, and somebody at court will owe you", {}), act("sellplot", `Go to ${plot.plotterName} instead`, { plot: plot.id }, "Your silence has a price, and it is a dangerous thing to sell", { danger: true })] }
          : { text: "There's whispering in the hall, and it stops when you come near.", actions: [act("listenplot", "Linger and listen", {}, did(world, "listenplot") ? "They'd notice you again today" : "Two hours by a pillar with a cup in your hand", { enabled: !did(world, "listenplot") })] },
      );
    }
    if (week && pl!.refugees) rows.push({ text: `${pl!.refugees.n} people out of a burned country are on the road here, with what they could carry.`, actions: [act("feedrefugees", `Buy them bread (${formatMoney(COST.refugees)})`, {}, short(COST.refugees) ?? "They have eaten nothing today", { enabled: can(COST.refugees) && !did(world, "feedrefugees") })] });
    const co = companyAt(realm, site);
    if (co && (!co.employer || (co.paidTo ?? 0) < day)) rows.push({ text: `${co.name} are camped outside without pay, and looking at the barns.`, actions: [act("paycompany", `Pay them to leave the place be (${formatMoney(COST.company)})`, { who: co.id }, short(COST.company) ?? "A fortnight's quiet", { enabled: can(COST.company) })] });
    if (pl?.rebuild !== undefined && pl.rebuild > day) rows.push({ text: "They're putting the place back together after the war.", actions: [act("rebuild", "Give a day to it", {}, work.why ?? ("Eight hours, for thanks"), { enabled: work.enabled })] });
  }

  // ---- Faith (N99) ----
  const dv = config.society.devotion ? peekDevotion(realm) : undefined;
  if (dv) {
    const saint = saintsAt(realm, site)[0];
    if (saint) rows.push({ text: `${saint.name}'s bones lie in the temple here.`, actions: [act("candle", `Light a candle (${formatMoney(COST.candle)})`, { saint: saint.id }, short(COST.candle) ?? "For someone, or for yourself", { enabled: can(COST.candle) && !did(world, `candle:${saint.id}`) })] });
    const pre = Object.values(dv.preachers).find((x) => !x.fate && x.at === site);
    if (pre && pre.id !== undefined) rows.push({ text: `${pre.name} is preaching from a cart, and ${pre.crowd > 12 ? "half the place has" : "some have"} come to hear.`, actions: [act("heedpreacher", "Stand and listen", { who: pre.id }, did(world, `preach:${pre.id}`) ? "You've heard today's" : "People follow a crowd; it grows by one", { enabled: !did(world, `preach:${pre.id}`) }), act("heckle", "Shout them down", { who: pre.id }, did(world, `preach:${pre.id}`) ? "You've heard today's" : "Their followers won't love you for it", { enabled: !did(world, `preach:${pre.id}`), danger: true })] });
    const holy = dv.sacred[site];
    if (holy && holy.desecrated === undefined) rows.push({ text: `${holy.name}, where people here have always left something.`, actions: [act("ribbon", "Tie a ribbon there", {}, holy.church === "banned" ? "The church has forbidden it. People do it anyway" : "Everyone does", { enabled: can(COST.ribbon) && !did(world, `ribbon:${site}`) })] });
    const hunt = dv.hunts[site];
    if (hunt && day - hunt.day < 28 && (hunt.outcome === "spared" || hunt.outcome === "trial") && h.ctx.store.people.get(hunt.target)?.death === null) rows.push({ text: `They blamed ${hunt.name} for ${hunt.why}, and there's a mark on the door still.`, actions: [act("speakfor", `Speak up for ${first(hunt.name)}`, { who: hunt.target }, did(world, `speakfor:${hunt.target}`, 28) ? "You've said it" : "In the square, where all of them can hear", { enabled: !did(world, `speakfor:${hunt.target}`, 28) })] });
  }

  // ---- Money (N97) and the poor (N93) ----
  for (const d of debtors(h)) rows.push({ text: `The bailiffs are carrying ${d.name}'s things out of the house: ${formatMoney(d.debt)} owed.`, actions: [act("paydebt", `Pay what they owe (${formatMoney(d.debt)})`, { home: d.home }, short(d.debt) ?? "The bailiffs put it all back", { enabled: can(d.debt) })] });
  const life = config.society.lifecourse ? peekLife(realm)?.places[site] : undefined;
  if (life && life.poor.length > 0) rows.push({ text: `${life.poor.slice(0, 3).map((x) => `${x.name} (${x.why})`).join(", ")}${life.poor.length > 3 ? ` and ${life.poor.length - 3} more` : ""} wait on the temple steps.`, actions: [act("alms", `Give them something (${formatMoney(COST.alms)})`, {}, did(world, `alms:${site}`) ? "You've given today" : (short(COST.alms) ?? "A meal for each of them"), { enabled: can(COST.alms) && !did(world, `alms:${site}`) })] });

  // ---- The land (N102) ----
  const hu = config.society.husbandry ? peekHusbandry(realm)?.places[site] : undefined;
  if (hu) {
    if (hu.pest && hu.pest.until > day) {
      const k = hu.pest.kind;
      const words = { murrain: ["There's murrain in the cattle.", "Help drag out and burn the dead beasts"], rats: ["There are rats in the granary.", "Go in after the rats"], blight: ["The blight is in the crop.", "Help pull the black stalks and burn them"], locusts: ["The locusts have come down on the fields.", "Beat them off with the others"] }[k];
      rows.push({ text: words[0]!, actions: [act("pestwork", words[1]!, {}, work.why ?? ("Half a day. It'll be over the sooner"), { enabled: work.enabled })] });
    }
    if (hu.door && day - hu.door.day < 7) rows.push({ text: `The ${hu.door.kind === "wolf" || hu.door.kind === "wolves" ? "wolves" : "beasts"} came to the edge of the houses and took ${hu.door.took}.`, actions: [act("nightwatch", "Stand watch tonight", {}, did(world, "nightwatch", 3) ? "You've had your night of it" : world.hour < 17 && world.hour > 4 ? "Come back toward dark" : "A fire, a spear, and no sleep", { enabled: !did(world, "nightwatch", 3) && (world.hour >= 17 || world.hour <= 4), danger: true })] });
    if (hu.scrub > 0.2) rows.push({ text: "Thorn and birch are over the old fields.", actions: [act("scrub", "Help cut it back", {}, work.why ?? ("Eight hours with a billhook"), { enabled: work.enabled })] });
  }

  // ---- Steady work (N120) ----
  rows.push(...jobRows(h, work));

  // ---- Building and defences (N91, N96) ----
  const works = s.works?.job;
  if (works) rows.push({ text: `They're ${WORK_WORDS[works.kind]} ${s.name}: ${Math.round((100 * works.done) / Math.max(1, works.need))}% done.`, actions: [act("workday", "Take a spade", { what: "works" }, work.why ?? ("Eight hours, for a labourer's wage"), { enabled: work.enabled })] });
  for (const x of sitesAt(realm, site).filter((x) => x.done < x.need && x.stopped !== "no coin").slice(0, works ? 1 : 2))
    rows.push({ text: `${x.by.name} ${x.by.kind === "townsfolk" ? "are" : "is"} building ${siteLabel(x)}: ${Math.round((100 * x.done) / Math.max(1, x.need))}% done, ${x.count} at it.`, actions: [act("workday", "Give a day to it", { what: x.id }, work.why ?? (x.by.kind === "townsfolk" || x.by.kind === "family" ? "Eight hours, for thanks and supper" : "Eight hours, for a labourer's wage"), { enabled: work.enabled })] });

  // ---- A feast today (N87) ----
  const feast = peekFeasts(realm)?.last.find((f) => f.site === site && f.day === day && f.how !== "none");
  if (feast)
    rows.push({
      text: `${FEAST_NAMES[feast.kind]}: tables in the street${feast.champion ? `, and ${feast.champion.name} is champion at ${feast.champion.game}` : ""}.`,
      actions: [
        act("feasteat", "Sit down with them", {}, did(world, "feasteat") ? "You couldn't eat another thing" : "Food, and talk, and the news of the country", { enabled: !did(world, "feasteat") }),
        ...(feast.champion ? [act("feastgame", `Try ${first(feast.champion.name)} at ${feast.champion.game}`, {}, did(world, "feastgame") ? "You've had your turn" : "Everyone will watch", { enabled: !did(world, "feastgame") })] : []),
        act("feastdance", "Join the dancing", {}, did(world, "feastdance") ? "Your feet have had enough" : "Badly or well", { enabled: !did(world, "feastdance") }),
      ],
    });

  // ---- Tribes (N85) ----
  const wl = peekTribes(realm)?.warlord;
  if (wl && !wl.ended && wl.target === site)
    rows.push({
      text: `${wl.name} is gathering the ${wl.people} of ${wl.tribes.length} tribes, and they say it's ${s.name} the host will march on.`,
      actions: [act("buywarlord", `Ride out with gifts (${formatMoney(COST.tribe * wl.tribes.length)})`, {}, short(COST.tribe * wl.tribes.length) ?? "Two days there and back. They may take the gifts, and go home; they may take the gifts", { enabled: can(COST.tribe * wl.tribes.length) && !did(world, "buywarlord", 12), danger: true })],
    });
  return rows;
}

/** What can be done for (or about) one person: grief, strain, a rivalry, a dream. */
export function personDeeds(h: Here, r: PersonRow): SocietyAction[] {
  const { realm, store } = h.ctx;
  const { world } = h;
  const day = world.day;
  const out: SocietyAction[] = [];
  const m = config.society.lifecourse ? mourningOf(realm, r.id, day) : null;
  if (m) out.push(act("condole", `Say you're sorry about ${first(m.for)}`, { npc: r.id }, "They are in black for them", { enabled: !did(world, `condole:${r.id}`, 30) }));
  const i = config.society.mind ? peekMind(realm)?.people[r.id] : undefined;
  if (i && (i.s >= 0.55 || i.mad)) out.push(act("sitwith", "Sit with them a while", { npc: r.id }, i.mad ? "Others cross the street" : `They look worn through${i.why ? `: ${i.why}` : ""}`, { enabled: !did(world, `sit:${r.id}`) }));
  for (const v of rivalriesOf(store, r.id).filter((v) => !v.a!.startsWith("f:")).slice(0, 1)) {
    const other = store.people.get(v.a === r.id ? v.b! : v.a!);
    if (!other || other.death !== null) continue;
    const spent = did(world, `rival:${v.id}`, 14);
    out.push(act("easerival", `Talk them round about ${other.name}`, { npc: r.id, rival: v.id }, spent ? "You've said your piece" : `They're rivals: ${v.data.why}`, { enabled: !spent }), act("stokerival", `Take their side against ${first(other.name)}`, { npc: r.id, rival: v.id }, spent ? "You've said your piece" : `${first(other.name)} will hear of it`, { enabled: !spent, danger: true }));
  }
  const d = dreamOf(store, r.id);
  if (d) {
    const spent = did(world, `dream:${r.id}`, 14);
    out.push(
      act("backdream", `Help them on (${formatMoney(COST.dream)})`, { npc: r.id }, spent ? "You've done what you can for now" : `They have set their heart ${d.data.kind === "found" ? DREAM_WORDS.found.replace(/^to /, "on ").replace("found a", "a") : `on it: ${d.data.target ? `${DREAM_WORDS[d.data.kind]} ${d.data.targetName}` : "to make a name of their own"}`}`, { enabled: !spent && world.player.money >= COST.dream }),
      act("talkdown", "Tell them to let it go", { npc: r.id }, spent ? "You've done what you can for now" : "It may save their life. They won't thank you", { enabled: !spent }),
    );
  }
  return out;
}

export const DEED_OPS = new Set([...JOB_OPS, "ransomfor", "callout", "feedgaol", "facegang", "telltale", "speakmoot", "canvass", "petitionruler", "listenplot", "warnplot", "sellplot", "feedrefugees", "paycompany", "rebuild", "candle", "heedpreacher", "heckle", "ribbon", "speakfor", "paydebt", "alms", "pestwork", "nightwatch", "scrub", "workday", "feasteat", "feastgame", "feastdance", "buywarlord", "condole", "sitwith", "easerival", "stokerival", "backdream", "talkdown"]);

/** Do one. Offers are checked again here: the client may be a moment behind. */
export function deedAct(h: Here, op: string, args: Record<string, unknown>, rng: Rng, seen: string[]): DeedOut {
  const { realm, store } = h.ctx;
  const { world, site } = h;
  const p = world.player;
  const day = world.day;
  const s = realm.settlements[site]!;
  const offered = [...deedOffers(h).flatMap((r) => r.actions ?? []), ...(typeof args.npc === "string" && store.people.get(args.npc)?.site === site && store.people.get(args.npc)?.death === null ? personDeeds(h, store.people.get(args.npc)!) : [])];
  const a = offered.find((x) => x.op === op && Object.entries(x.args ?? {}).every(([k, v]) => String(args[k]) === String(v)));
  if (!a) return no("That's past. There's nothing to be done about it now.");
  if (!a.enabled) return no(a.why ? `${a.why}.` : "Not now.");
  const strength = Math.max(1, 1 + Math.round((p.attributes.strength - 10) / 4));
  const bonus = Math.floor((p.renown ?? 0) / 25);
  const pay = (n: number, why: string): number => sink(realm, "player", n, why, p, day);
  const told = (kind: EventKind, target: string, details: string, importance: number, more: string[] = []) => recordEvent(world, { kind, actor: "player", target, details, importance, witnesses: [...new Set([...seen, ...more])] });
  const like = (ids: Iterable<string>, x: { trust?: number; affection?: number; respect?: number; fear?: number }) => {
    if (config.chatter) for (const id of ids) adjustRel(store, id, "player", x, day);
  };
  const famed = (n: number) => (p.renown = Math.min(100, (p.renown ?? 0) + n));
  const hurt = (share: number): number => {
    const n = Math.min(Math.max(1, Math.round(p.maxHp * share)), Math.max(0, p.hp - 1));
    p.hp -= n;
    return n;
  };
  const minute = (day - 1) * 1440 + world.hour * 60 + (world.minute ?? 0);
  const person = typeof args.npc === "string" ? store.people.get(args.npc)! : undefined;

  switch (op) {
    // ---- Steady work ----
    case "takejob":
    case "gotowork":
    case "quitjob": {
      if (op === "gotowork") once(world, "daywork");
      return jobAct(h, op, args, seen);
    }
    // ---- Crime and justice ----
    case "ransomfor": {
      const k = justicePart(realm).captives[String(args.who)]!;
      const row = store.people.get(k.id);
      if (!row || row.death !== null || !row.captive) return no("Too late. Nobody knows where they are now.");
      pay(k.asked, `a ransom for ${k.name}`);
      free({ store, day }, row, k, "ransomed");
      const kin = row.home === null ? [] : home(h, row.home).map((r) => r.id);
      like([row.id, ...kin], { trust: 25, affection: 25, respect: 15 });
      told("stepped-in", row.id, `You paid ${k.asked} copper to ${k.bandName} for ${row.name}, who came home to ${s.name}`, 7, [row.id, ...kin]);
      realmNews(realm, day, site, "crime", `A stranger paid the ransom of ${row.name} of ${s.name}.`, 3, [s.name, row.name], { people: [row.id] });
      famed(3);
      return { ok: true, hours: 4, lines: [`You leave the bag where the note says, and wait. Toward the end of it ${row.name} comes out of the trees, barefoot, walking very carefully, as if it could still be taken back.`] };
    }
    case "callout": {
      const sw = justicePart(realm).swindlers[String(args.who)]!;
      once(world, `callout:${sw.id}`);
      const r = check(rng, Math.max(p.attributes.charisma, p.attributes.intelligence), 12, bonus);
      if (!r.success) {
        like([sw.id], { affection: -10, trust: -10 });
        return { ok: true, minutes: 20, lines: [`${sw.name} lets you finish, and then asks the crowd, kindly, whether anybody knows this person. The crowd laughs. They sell four more before you've got out of the square.`] };
      }
      sw.fate = "caught";
      sw.ended = day;
      const marks = peopleAt(h).filter((x) => x.job !== "child").slice(0, 3).map((x) => x.id);
      store.records.put({ id: `case:swindle:${sw.id}:${day}`, kind: "case", site, a: marks[0] ?? null, b: sw.id, since: day, status: "open", ended: null, data: { crime: "theft", accused: sw.id, ...(marks[0] ? { accuser: marks[0], witnesses: marks } : {}), text: `swindling as a ${sw.kind}` } });
      if (config.chatter) addGrievance(store, { who: sw.id, against: "player", cause: `callout:${sw.id}`, weight: 0.5, day });
      told("stepped-in", sw.id, `You showed the square of ${s.name} that ${sw.name} was a ${sw.kind} and a cheat`, 4);
      realmNews(realm, day, site, "crime", `A ${sw.kind}, ${sw.name} of ${realm.settlements[sw.home]?.name ?? "elsewhere"}, was shown up in the square of ${s.name} and handed to the watch.`, 2, [s.name, sw.name]);
      famed(1);
      return { ok: true, minutes: 20, lines: [sw.kind === "quack" ? `You ask ${sw.name} to drink a bottle of it. All of it. There's a long quiet, and then someone at the back asks for their money.` : `You say it slowly, step by step, how it's done. ${sw.name} is over the tail of the cart before you've finished, but the crowd is on both sides of it.`] };
    }
    case "feedgaol": {
      pay(COST.gaol, "bread for the prisoners");
      const pl = justicePart(realm).places[site]!;
      pl.hungry = 0;
      const held = store.records.open<{ until: number }>("jail", (j) => j.site === site && j.data.until > day).map((j) => j.a!).filter(Boolean);
      like(held, { trust: 12, affection: 15 });
      told("gift", held[0] ?? "", `You brought bread to the prisoners of ${s.name}`, 3, held);
      return { ok: true, minutes: 30, lines: ["Hands come through the grate before you've got the cloth off the basket. One of them holds on to your sleeve a moment, and says nothing."] };
    }
    case "facegang": {
      once(world, "facegang");
      const g = store.records.get<GangData>(String(args.gang))!;
      const pl = justicePart(realm).places[site]!;
      const lots = new Set(pl.thugs);
      const keepers = peopleAt(h).filter((r) => r.shop !== null && r.shop !== undefined && lots.has(r.shop)).map((r) => r.id);
      const r = check(rng, Math.max(p.attributes.strength, p.attributes.agility), 13, bonus);
      if (config.chatter) addGrievance(store, { who: g.data.leader, against: "player", cause: `facegang:${g.id}:${day}`, weight: r.success ? 0.6 : 0.3, day });
      like([g.data.leader], { affection: -20, respect: r.success ? 8 : -2 });
      like(keepers, { trust: r.success ? 18 : 8, respect: r.success ? 15 : 5, affection: r.success ? 12 : 6 });
      told("stepped-in", g.data.leader, r.success ? `You stood in the door against ${g.data.name} and they went away empty-handed` : `You stood in the door against ${g.data.name}, and they beat you for it`, r.success ? 5 : 3, keepers);
      if (!r.success) return { ok: true, minutes: 30, lines: [`They don't hurry. It's done quite carefully (-${hurt(0.3)} HP). When you can stand, the keeper is counting coins into a hand, and not looking at you, and there's a cup of water by your head.`] };
      pl.thugs = [];
      store.records.patch<GangData>(g.id, { data: { heat: Math.min(1, g.data.heat + 0.15) } });
      famed(2);
      return { ok: true, minutes: 30, lines: [`The first one puts a hand on your chest. You break two of its fingers (-${hurt(0.08)} HP). After that they talk about it among themselves, and find they have somewhere else to be.`] };
    }
    case "telltale": {
      const w = store.records.get<WantedData>(`wanted:${String(args.who)}`)!;
      const r = check(rng, Math.max(p.attributes.intelligence, p.attributes.charisma), 12, bonus);
      if (!r.success) return { ok: true, hours: 5, lines: [`You ask in the right places, and the right places are very sorry, they never heard of any ${first(w.data.name)}.`] };
      once(world, `inform:${w.id}`);
      if (!w.data.knownAt.includes(site)) store.records.patch<WantedData>(w.id, { data: { knownAt: [...w.data.knownAt, site].sort() } });
      const g = store.records.get<GangData>(w.data.gang);
      if (g && g.ended === null) store.records.patch<GangData>(g.id, { data: { heat: Math.min(1, g.data.heat + 0.25) } });
      if (config.chatter) for (const id of [w.data.who, ...(g?.data.members ?? []).slice(0, 3)]) addGrievance(store, { who: id, against: "player", cause: `inform:${w.id}`, weight: 0.5, day });
      const got = transfer(realm, `s:${site}`, "player", Math.round(w.data.price * 0.4), `word of ${w.data.name}`, p, day);
      told("stepped-in", w.data.who, `You told the watch of ${s.name} where ${w.data.name} sleeps`, 5);
      return { ok: true, hours: 5, lines: [`Third alley past the tanner's, up the outside stair. The sergeant writes it down${got > 0 ? ` and counts you out ${formatMoney(got)}` : ""}. The rest when they have them. On the way out somebody across the street stops whistling.`] };
    }

    // ---- Politics ----
    case "speakmoot": {
      once(world, `moot:${site}`);
      const r = check(rng, p.attributes.charisma, 11, bonus);
      const crowd = peopleAt(h).filter((x) => x.job !== "child").slice(0, 16);
      if (!r.success) return { ok: true, hours: 1, lines: ["You speak well enough. An old man thanks you, and then they go on as if there'd been a bird."] };
      const job = sitesAt(realm, site).find((x) => x.done < x.need);
      const pl = placeSc(realm, site);
      if (job) job.done = Math.min(job.need, job.done + Math.max(3, Math.round(crowd.length / 2)));
      else s.prosperity = Math.min(100, s.prosperity + 1);
      if (pl.moot) pl.moot.settled++;
      const sore = store.social.openAt(site).filter((g) => g.weight < 0.6 && g.against !== "player").sort((x, y) => y.weight - x.weight || x.id - y.id)[0];
      if (sore) store.social.settle(sore.id, day);
      like(crowd.map((x) => x.id), { respect: 5, trust: 3 });
      told("stepped-in", pl.reeve?.id ?? "", `You spoke at the moot of ${s.name}, and they listened`, 4, crowd.map((x) => x.id));
      return { ok: true, hours: 1, lines: [`${job ? `You say that ${siteLabel(job)} won't finish itself, and that you've seen what comes to places where it didn't.` : "You say what you've seen in other places, and what they did about it."} They grumble, and they do it.${sore ? ` And ${store.people.get(sore.who)?.name ?? "somebody"} shakes hands with ${store.people.get(sore.against)?.name ?? "somebody"}, which nobody had expected to see.` : ""}`] };
    }
    case "canvass": {
      const camp = campaignAt(realm, site)!;
      const c = camp.candidates.find((x) => x.id === args.who)!;
      once(world, `canvass:${camp.key}`);
      const r = check(rng, p.attributes.charisma, 10, bonus);
      const won = r.success ? 3 + bonus : 1;
      c.backers += won;
      const f = realm.figures[c.id];
      if (f) f.renown = Math.min(100, f.renown + (r.success ? 2 : 1));
      if (f?.person) like([f.person], { trust: 6, affection: 6 });
      const pl = placeSc(realm, site);
      const homes = [...new Set(peopleAt(h).map((x) => x.home).filter((x): x is number => x !== null))].filter((lot) => !pl.colours.some((x) => x.lot === lot)).slice(0, won);
      pl.colours = [...pl.colours, ...homes.map((lot) => ({ lot, colour: c.colour }))].slice(-12);
      told("stepped-in", f?.person ?? c.id, `You went from door to door in ${s.name} for ${c.name}`, 3);
      return { ok: true, hours: 2, lines: [r.success ? `By the end of the street you can say “${c.promise}” in your sleep, and there's ${c.name}'s colour on ${won === 1 ? "a door" : `${won} doors`} where there was none.` : "Doors open, and are polite, and close."] };
    }
    case "petitionruler": {
      const pr = progressAt(realm, site)!;
      once(world, `petition:${pr.k}`);
      const ruler = realm.figures[pr.ruler];
      const r = check(rng, p.attributes.charisma, 13, bonus + Math.round(((ruler?.loyalty ?? 0.5) - 0.5) * 2));
      if (!r.success) return { ok: true, hours: 3, lines: [`You kneel in a line of people kneeling. ${pr.rulerName} hears you, or seems to, and a clerk says “Next.”`] };
      const folk = peopleAt(h).filter((x) => x.job !== "child").slice(0, 20).map((x) => x.id);
      let line: string;
      if (args.ask === "tax") {
        const was = s.taxRate ?? 0;
        s.taxRate = Math.max(0, Math.round(was * 0.8 * 100) / 100);
        line = `${pr.rulerName} looks along the line of faces behind you. “A fifth off, then,” to the clerk. “Until I hear they've grown fat on it.”`;
      } else {
        const got = transfer(realm, `k:${pr.k}`, `s:${site}`, 60, `${pr.rulerName}'s alms at ${s.name}`, undefined, day);
        placeLife(realm, site).alms += got;
        line = got > 0 ? `${pr.rulerName} takes a ring off, thinks better of it, and has ${formatMoney(got)} counted out on the table for the poor of ${s.name}.` : `${pr.rulerName} would, and gladly. The clerk coughs. There is nothing in the chest.`;
      }
      like(folk, { respect: 8, trust: 6, affection: 4 });
      told("petition", ruler?.person ?? pr.ruler, `You knelt before ${pr.rulerName} for the people of ${s.name}, and were heard`, 5, folk);
      famed(2);
      return { ok: true, hours: 3, lines: [line] };
    }
    case "listenplot": {
      once(world, "listenplot");
      const plot = plotAt(realm, site)!;
      const r = check(rng, Math.max(p.attributes.agility, p.attributes.intelligence), 12);
      if (!r.success) return { ok: true, hours: 2, lines: ["You hear a great deal about a horse. When you move closer it is still about the horse, but louder."] };
      ((p.society ??= {}).plotsHeard ??= {} as Record<string, number>)[plot.id] = day;
      return { ok: true, hours: 2, lines: [`“…before the month is out,” says ${plot.plotterName}, “and ${plot.targetName} will never know whose hand it was.” You study the bottom of your cup until they've gone.`] };
    }
    case "warnplot": {
      const plot = plotAt(realm, site)!;
      const plotter = realm.figures[plot.plotter];
      const target = realm.figures[plot.target];
      const away = Object.values(realm.kingdoms).filter((x) => x.id !== plot.k && !x.fallen && realm.settlements[x.capital]).sort((x, y) => (x.id < y.id ? -1 : 1))[0];
      plot.end = { day, how: "leaked", ...(away ? { fled: away.capital } : {}) };
      if (plot.secret) store.records.end(plot.secret, day, "exposed");
      if (plotter) {
        if (away) plotter.home = away.capital;
        plotter.renown = Math.max(-100, plotter.renown - 10);
        if (config.chatter) addGrievance(store, { who: plotter.person ?? plotter.id, against: "player", cause: `plot:${plot.id}`, weight: 0.8, day });
      }
      if (target) like([target.person ?? target.id], { trust: 30, affection: 20, respect: 15 });
      const got = target ? transfer(realm, `p:${target.id}`, "player", 80, "thanks for a warning", p, day) : 0;
      told("stepped-in", target?.person ?? plot.target, `You warned ${plot.targetName} of ${plot.plotterName}'s plot`, 7);
      realmNews(realm, day, site, "plot", `${plot.plotterName}'s plot against ${plot.targetName} is out: they fled ${s.name} by night${away ? ` for ${away.name}` : ""}.`, 3, [plot.plotterName, plot.targetName], { why: "somebody talked" });
      famed(3);
      return { ok: true, hours: 1, lines: [`${plot.targetName} listens to all of it without moving. “Thank you,” at last, and then, to the servant, “Leave the wine.” By morning ${plot.plotterName}'s house is open to the wind.${got > 0 ? ` A purse is brought to you: ${formatMoney(got)}.` : ""}`] };
    }
    case "sellplot": {
      const plot = plotAt(realm, site)!;
      const plotter = realm.figures[plot.plotter];
      const got = plotter ? transfer(realm, `p:${plotter.id}`, "player", 120, "for silence", p, day) : 0;
      delete (p.society!.plotsHeard as Record<string, number>)[plot.id];
      if (got <= 0) return { ok: true, hours: 1, lines: [`${plot.plotterName} smiles all the way through it. “And who would believe you?”`] };
      plot.strength += 1;
      if (plotter) like([plotter.person ?? plotter.id], { fear: 15, trust: -10, affection: -10 });
      return { ok: true, hours: 1, lines: [`${plot.plotterName} counts out ${formatMoney(got)}, coin by coin, watching your face and not the money.`] };
    }
    case "feedrefugees": {
      once(world, "feedrefugees");
      pay(COST.refugees, "bread for the refugees");
      told("gift", "", `You bought bread for the refugees at ${s.name}`, 4);
      famed(1);
      return { ok: true, hours: 1, lines: ["You give it out from the back of the baker's cart. A woman breaks hers in five without looking, and then looks, and puts one piece back in her bundle for somebody who isn't there."] };
    }
    case "paycompany": {
      const co = companyAt(realm, site)!;
      pay(COST.company, `${co.name} paid off`);
      co.coin += COST.company;
      co.paidTo = day + 14;
      co.employer ??= `s:${site}`;
      told("stepped-in", co.captain, `You paid ${co.name} to leave ${s.name} alone`, 5);
      like(peopleAt(h).slice(0, 20).map((x) => x.id), { trust: 5, respect: 5 });
      return { ok: true, hours: 1, lines: [`${co.captainName} weighs it in one hand. “A fortnight,” and they do keep their word about that; it's all they have to sell.`] };
    }

    // ---- Faith ----
    case "candle": {
      const saint = devotionPart(realm).saints[String(args.saint)]!;
      once(world, `candle:${saint.id}`);
      const n = pay(COST.candle, `a candle for ${saint.name}`);
      mint(realm, `f:${saint.faith}`, n, `offerings to ${saint.name}`, undefined, day);
      saint.offerings += n;
      saint.pilgrims++;
      return { ok: true, minutes: 10, lines: [`You light it from the one beside it, as everybody does. ${saint.cures > 0 ? `${saint.cures === 1 ? "A crutch hangs there from someone who says" : `${saint.cures} little wax hands and feet hang there from people who say`} it worked.` : "It makes one more."}`] };
    }
    case "heedpreacher":
    case "heckle": {
      const pre = devotionPart(realm).preachers[String(args.who)]!;
      once(world, `preach:${pre.id}`);
      if (op === "heedpreacher") {
        pre.crowd++;
        like([pre.id], { affection: 4, respect: 2 });
        return { ok: true, hours: 1, lines: [`${pre.name} never raises their voice, so that you have to come closer, so that you are standing with the others.`] };
      }
      const r = check(rng, p.attributes.charisma, 12, bonus);
      like([pre.id, ...pre.followers.slice(0, 20)], { affection: -8, trust: -5 });
      told("insulted", pre.id, `You shouted ${pre.name} down in the square of ${s.name}`, 3);
      if (!r.success) return { ok: true, minutes: 15, lines: [`${pre.name} waits for you to finish, and says “I was that angry, once,” and you've made them a present of the whole crowd.`] };
      pre.crowd = Math.floor(pre.crowd / 2);
      pre.followers.splice(0, Math.ceil(pre.followers.length / 5));
      return { ok: true, minutes: 15, lines: ["Somebody laughs at the right moment. It isn't much, but it goes through them like a draught, and the ones at the edges remember they have work to do."] };
    }
    case "ribbon": {
      once(world, `ribbon:${site}`);
      pay(COST.ribbon, "a ribbon");
      const holy = devotionPart(realm).sacred[site]!;
      holy.offerings += 2;
      return { ok: true, minutes: 20, lines: [`There are hundreds at ${holy.name}, most of them gone grey. You find yourself reading the knots.`] };
    }
    case "speakfor": {
      const t = store.people.get(String(args.who))!;
      once(world, `speakfor:${t.id}`);
      const r = check(rng, p.attributes.charisma, 12, bonus);
      like([t.id], { trust: 20, affection: 20, respect: 10 });
      told("stepped-in", t.id, `You spoke up for ${t.name} in the square of ${s.name}`, 5, [t.id]);
      if (!r.success) return { ok: true, minutes: 30, lines: ["Nobody answers. Nobody meets your eye either. A door shuts, and then another."] };
      const pl = devotionPart(realm).places[site];
      if (pl) pl.luck = pl.luck * 0.5;
      for (const x of peopleAt(h).slice(0, 60)) easeGrievances(store, x.id, t.id, 0.5, day);
      delete devotionPart(realm).hunts[site]?.home;
      return { ok: true, minutes: 30, lines: [`You ask them which of them it was that saw anything. Actually saw it. In the evening somebody has scrubbed the mark off ${t.name}'s door; they've done it badly, in the dark.`] };
    }

    // ---- Money, and the poor ----
    case "paydebt": {
      const no_ = Number(args.home);
      const pu = estatesPart(realm).purses[`hh:${site}:${no_}`]!;
      const n = pay(pu.debt, "a neighbour's debt");
      if (pu.lender?.startsWith("temple:")) mint(realm, `s:${site}`, n, "a debt paid", undefined, day);
      pu.debt = Math.max(0, pu.debt - n);
      pu.missed = 0;
      if (pu.debt === 0) delete pu.lender;
      const pl = estatesPart(realm).places[site]!;
      pl.bailiff = pl.bailiff.filter((x) => x !== no_);
      const folk = home(h, no_);
      like(folk.map((x) => x.id), { trust: 25, affection: 25, respect: 12 });
      for (const x of folk) if (config.society.mind) inner(realm, x.id).s = Math.max(0, inner(realm, x.id).s - 0.3);
      told("gift", folk[0]?.id ?? "", `You paid the ${n} copper ${folk[0]?.name ?? "a family"} owed, and sent the bailiffs away`, 6, folk.map((x) => x.id));
      famed(2);
      return { ok: true, minutes: 20, lines: [`The bailiff bites a coin, shrugs, and has the table carried back in. ${folk[0] ? first(folk[0].name) : "Somebody"} stands in the doorway with a pan in each hand. “Why?” It isn't thanks. They really want to know.`] };
    }
    case "alms": {
      once(world, `alms:${site}`);
      pay(COST.alms, "alms");
      const pl = placeLife(realm, site);
      pl.alms += COST.alms;
      const ids = pl.poor.map((x) => x.id);
      like(ids, { affection: 8, trust: 5, respect: 3 });
      told("gift", ids[0] ?? "", `You gave alms on the temple steps of ${s.name}`, 3, ids);
      return { ok: true, minutes: 15, lines: [`You go along the step. ${first(pl.poor[0]!.name)} looks at the coin, then at you, and says your name, which you hadn't told anybody.`] };
    }

    // ---- The land ----
    case "pestwork": {
      once(world, "daywork");
      const pest = placeHu(realm, site).pest!;
      pest.until = Math.max(day + 1, pest.until - 2 * strength);
      like(peopleAt(h).filter((x) => x.job === "farmer").slice(0, 12).map((x) => x.id), { respect: 5, trust: 4, affection: 3 });
      told("stepped-in", "", `You worked beside the farmers of ${s.name} against the ${pest.kind}`, 3);
      return { ok: true, hours: 5, lines: [{ murrain: "You put a rope round the legs and pull with the rest. The smoke is black and greasy, and it goes straight up.", rats: "You learn to listen first and hit second. Forty-one, says the boy who's counting. Forty-two.", blight: "The stalks come apart in your hands and leave them black. You burn them in heaps along the edge.", locusts: "You beat pans, and flap sheets, and shout, and they lift, and settle, and lift." }[pest.kind]] };
    }
    case "nightwatch": {
      once(world, "nightwatch");
      const pl = placeHu(realm, site);
      const r = check(rng, Math.max(p.attributes.agility, p.attributes.endurance), 11);
      fill(p, { rest: -45 }, minute);
      delete pl.door;
      like(peopleAt(h).slice(0, 20).map((x) => x.id), { trust: 5, respect: 6 });
      told("stepped-in", "", `You kept watch through the night at the edge of ${s.name}, and nothing was taken`, 4);
      const until = (30 - world.hour) % 24 || 24;
      return { ok: true, hours: until, lines: [r.success ? "Eyes, a little before dawn, low down and quite still. You put another branch on, and stand up so they can see how tall you are. After a time there are no eyes." : `They come from the side you weren't looking at. You keep them off the pens, but one of them has your arm for a moment (-${hurt(0.15)} HP).`] };
    }
    case "scrub": {
      once(world, "daywork");
      const pl = placeHu(realm, site);
      pl.scrub = Math.max(0, Math.round((pl.scrub - 0.05 * strength) * 100) / 100);
      s.food = s.food + 1;
      like(peopleAt(h).filter((x) => x.job === "farmer").slice(0, 8).map((x) => x.id), { respect: 4, trust: 3 });
      return { ok: true, hours: 8, lines: ["Thorn has a way of taking hold of you while you're busy with some other thorn. By evening there's a strip you can see the old furrows in."] };
    }

    // ---- Building ----
    case "rebuild":
    case "workday": {
      once(world, "daywork");
      let wage = 0;
      let line: string;
      if (op === "rebuild") {
        const pl = placeSc(realm, site);
        pl.rebuild = Math.max(day + 1, pl.rebuild! - strength);
        s.prosperity = Math.min(100, s.prosperity + 0.5);
        line = "You carry, all day, from a heap of what was to a heap of what will be.";
      } else if (args.what === "works") {
        const j = s.works!.job!;
        j.done = Math.min(j.need, j.done + strength);
        wage = transfer(realm, `s:${site}`, "player", 3, "a day's digging", p, day);
        line = "By noon you've stopped thinking. By evening there's a length of it that you made.";
      } else {
        const x = sitesAt(realm, site).find((y) => y.id === args.what)!;
        x.done = Math.min(x.need, x.done + strength);
        if (x.by.kind !== "townsfolk" && x.by.kind !== "family") wage = transfer(realm, x.by.ref, "player", 3, "a day on the building", p, day);
        like(x.crew, { respect: 4, trust: 3, affection: 3 });
        line = `You're given the end of the beam that nobody wants. By evening they've stopped calling you “you there”.`;
        told("stepped-in", x.crew[0] ?? "", `You worked a day on ${siteLabel(x)} at ${s.name}`, 3, x.crew);
        // Supper with the others.
        if (wage === 0) fill(p, { food: 35, water: 30 }, minute);
      }
      return { ok: true, hours: 8, lines: [`${line}${wage > 0 ? ` You're paid ${formatMoney(wage)}.` : ""}`] };
    }

    // ---- The feast ----
    case "feasteat": {
      once(world, "feasteat");
      fill(p, { food: 100, water: 100 }, minute);
      like(seen, { affection: 4, trust: 2 });
      const news = [...realm.news].reverse().find((n) => n.at && n.at !== site && day - n.day < 20);
      return { ok: true, hours: 2, lines: [`They move up for you without stopping what they're saying. ${news ? `“${news.text.replace(/\.$/, "")},” says somebody with their mouth full.` : "Somebody fills your cup, and somebody else empties it."}`] };
    }
    case "feastgame": {
      once(world, "feastgame");
      const f = peekFeasts(realm)!.last.find((x) => x.site === site && x.day === day)!;
      const c = f.champion!;
      const r = check(rng, Math.max(p.attributes.strength, p.attributes.agility), 13);
      like([c.id], r.success ? { respect: 12, affection: -2 } : { affection: 6, respect: 2 });
      told("contest", c.id, r.success ? `You beat ${c.name} at ${c.game} at ${FEAST_NAMES[f.kind]} in ${s.name}` : `${c.name} beat you at ${c.game} at ${FEAST_NAMES[f.kind]} in ${s.name}`, r.success ? 4 : 2, [c.id]);
      if (!r.success) return { ok: true, minutes: 30, lines: [`${first(c.name)} beats you, helps you up, and beats you again when you ask for it.`] };
      famed(2);
      return { ok: true, minutes: 30, lines: [`For a moment there's no sound at all, and then somebody you've never seen is hitting you on the back. ${first(c.name)} looks at you, and grins, slowly. “Midwinter,” they say. “You and me.”`.replace("Midwinter", f.kind === "midwinter" ? "Midsummer" : f.kind === "harvest" ? "Midwinter" : "Harvest Home")] };
    }
    case "feastdance": {
      once(world, "feastdance");
      const young = peopleAt(h).filter((x) => ageOf(x, day) >= 18 && ageOf(x, day) <= 45 && !x.spouse).sort((x, y) => (x.id < y.id ? -1 : 1));
      const who = young[Math.floor(rng() * young.length)];
      if (who) like([who.id], { affection: 8, trust: 3 });
      if (who) told("stepped-in", who.id, `You danced with ${who.name} at ${s.name}`, 2, [who.id]);
      return { ok: true, hours: 1, lines: [who ? `You're handed along the line until you come to ${who.name}, who counts the steps under their breath, for your sake, and then stops counting.` : "You go round until the lanterns do."] };
    }

    // ---- Tribes ----
    case "buywarlord": {
      const ts = peekTribes(realm)!;
      const w = ts.warlord!;
      once(world, "buywarlord");
      const n = pay(COST.tribe * w.tribes.length, `gifts to ${w.name}`);
      const r = check(rng, p.attributes.charisma, 13, bonus);
      if (!r.success) {
        told("stepped-in", w.leader ?? w.band, `You rode to ${w.name} with gifts, and they kept the gifts`, 5);
        return { ok: true, hours: 16, lines: [`${w.name} has the gifts laid out in the grass, looks them over, and has you shown to the edge of the camp (-${hurt(0.2)} HP). They haven't said what they'll do. You think you know.`] };
      }
      w.ended = { day, how: `bought off at ${s.name} by a stranger` };
      ts.past.push(w);
      delete ts.warlord;
      for (const id of w.tribes) {
        const t = ts.list[id];
        if (!t) continue;
        delete t.grudges[site];
        t.hunger = Math.max(0, t.hunger - 0.3);
      }
      like(peopleAt(h).slice(0, 60).map((x) => x.id), { respect: 15, trust: 10, affection: 8 });
      told("stepped-in", w.leader ?? w.band, `You rode out to ${w.name} with ${n} copper in gifts, and the host broke up`, 8);
      realmNews(realm, day, site, "war", `The host of ${w.name}, that was to march on ${s.name}, has broken up: a stranger rode out to them with gifts, and came back.`, 6, [w.name, s.name], { why: "gifts, and somebody who dared to bring them" });
      famed(6);
      return { ok: true, hours: 16, lines: [`They eat with you, which you're told afterwards is the whole of it. ${w.name} asks what ${s.name} is like. You tell them: small. Cold. Stubborn. In the morning the tents to the east are gone, and then the ones to the west.`] };
    }

    // ---- One person ----
    case "condole": {
      once(world, `condole:${person!.id}`);
      const m = mourningOf(realm, person!.id, day)!;
      like([person!.id], { affection: 8, trust: 6 });
      if (config.society.mind) inner(realm, person!.id).s = Math.max(0, inner(realm, person!.id).s - 0.08);
      return { ok: true, minutes: 15, lines: [`${person!.name} says what people say. Then, when you've turned to go, tells you something about ${first(m.for)}, a small thing, ${pickFor(person!.id, ["about a hat", "about how they whistled through their teeth", "about a loaf they burned once", "about a dog they'd had", "about what they said the last time it snowed"])}.`] };
    }
    case "sitwith": {
      once(world, `sit:${person!.id}`);
      const i = inner(realm, person!.id);
      i.s = Math.max(0, Math.round((i.s - 0.15) * 100) / 100);
      like([person!.id], { affection: 8, trust: 9 });
      told("stepped-in", person!.id, `You sat with ${person!.name} when they were at the end of their strength`, 3, [person!.id]);
      return { ok: true, hours: 1, lines: [i.mad ? `${person!.name} talks to somebody just past your shoulder, and then, for a little while, to you.` : `Neither of you says much. ${i.why ? `It's ${i.why}, you gather. ` : ""}When you get up, ${first(person!.name)} breathes out as if they'd been waiting to all day.`] };
    }
    case "easerival":
    case "stokerival": {
      const v = store.records.get<RivalryData>(String(args.rival))!;
      once(world, `rival:${v.id}`);
      const other = store.people.get(v.a === person!.id ? v.b! : v.a!)!;
      if (op === "stokerival") {
        store.records.patch<RivalryData>(v.id, { data: { heat: Math.min(1, Math.round((v.data.heat + 0.2) * 100) / 100), warm: day } });
        like([person!.id], { trust: 8, affection: 8 });
        like([other.id], { trust: -10, affection: -12 });
        told("stepped-in", other.id, `You took ${person!.name}'s side against ${other.name}`, 3, [person!.id]);
        return { ok: true, minutes: 20, lines: [`“That's what I say!” It's plainly what ${first(person!.name)} has been saying, to everyone, for some time. You've given it another year of life.`] };
      }
      const r = check(rng, p.attributes.charisma, 12, bonus);
      if (!r.success) {
        like([person!.id], { affection: -3 });
        return { ok: true, minutes: 30, lines: [`“You don't know ${first(other.name)},” says ${person!.name}, and tells you about ${first(other.name)}. It takes half an hour.`] };
      }
      const left = Math.max(0, Math.round((v.data.heat - 0.35) * 100) / 100);
      store.records.patch<RivalryData>(v.id, { data: { heat: left } });
      if (left <= 0.12) store.records.end(v.id, day, "respect", {});
      easeGrievances(store, person!.id, other.id, 0.6, day);
      easeGrievances(store, other.id, person!.id, 0.4, day);
      told("stepped-in", person!.id, `You talked ${person!.name} round about ${other.name}`, 4, [person!.id, other.id]);
      return { ok: true, minutes: 30, lines: [left <= 0.12 ? `${person!.name} is quiet. “They do good work,” at last, as if it had been pulled out with pliers. You think it'll hold.` : `${person!.name} allows that ${first(other.name)} may not have meant all of it.`] };
    }
    case "backdream": {
      const d = dreamOf(store, person!.id)!;
      once(world, `dream:${person!.id}`);
      const n = pay(COST.dream, `for ${person!.name}'s venture`);
      const pu = purseOfRow(realm, person!);
      if (pu) pu.coin += n;
      const band = d.data.target ? realm.packs[d.data.target] : undefined;
      store.records.patch<DreamData>(d.id, { data: { weeks: d.data.weeks + 2, help: (d.data.help ?? 0) + 4 } });
      like([person!.id], { trust: 14, affection: 12, respect: 6 });
      told("gift", person!.id, `You helped ${person!.name} ${d.data.kind === "found" ? "toward a place of their own" : d.data.target ? `make ready for ${d.data.targetName}` : "make ready"}`, 5, [person!.id]);
      return { ok: true, hours: 2, lines: [d.data.kind === "found" ? `You go through it together: seed, a plough, who'd come. ${first(person!.name)} has been over it a hundred times, but never out loud.` : band ? `You buy what's wanted, and spend an hour showing ${first(person!.name)} how to stand. They're set on ${bandWords(realm, band)}. They may even come back.` : `You buy what's wanted. ${first(person!.name)} packs it, unpacks it, and packs it again.`] };
    }
    case "talkdown": {
      const d = dreamOf(store, person!.id)!;
      once(world, `dream:${person!.id}`);
      const r = check(rng, p.attributes.charisma, 13, bonus);
      if (!r.success) {
        like([person!.id], { affection: -6, trust: -3 });
        return { ok: true, minutes: 30, lines: [`${person!.name} hears you out. “I thought you'd understand,” and that's the end of that.`] };
      }
      store.records.end(d.id, day, "let-go", { outcome: "they were talked out of it" });
      like([person!.id], { affection: -4, respect: 4 });
      told("stepped-in", person!.id, `You talked ${person!.name} out of going ${d.data.kind === "found" ? "off into the wild" : d.data.target ? `after ${d.data.targetName}` : "looking for a name"}`, 4, [person!.id]);
      return { ok: true, minutes: 30, lines: [`It goes out of ${first(person!.name)}'s face while you're talking. You'd thought you would feel better about it.`] };
    }
  }
  return no("That can't be done.");
}
