import { config } from "../config.js";
import { beenLine } from "../game/live/attend.js";
import { placeLines } from "../game/chatter/street.js";
import { commonsTalkLines } from "../game/commons/view.js";
import { devotionTalkLines } from "../game/devotion/view.js";
import { unitFor } from "../game/dice.js";
import type { WorldStore } from "../game/db.js";
import { estatesTalkLines } from "../game/estates/view.js";
import { husbandryTalkLines } from "../game/husbandry/view.js";
import { justiceTalkLines } from "../game/justice/view.js";
import { learningTalkLines } from "../game/learning/view.js";
import { armsTalkLines } from "../game/arms/talkers.js";
import { lifeTalkLines } from "../game/lifecourse/view.js";
import { mindTalkLines } from "../game/mind/view.js";
import { ageFrom } from "../game/people/rules.js";
import { parseDeath } from "../game/people/death.js";
import type { Realm } from "../game/realm/types.js";
import { statecraftTalkLines } from "../game/statecraft/view.js";
import { larderTalkLine } from "../game/table/larder.js";
import { homeTip } from "../game/supply/view.js";
import type { PersonRow } from "../store/peopleStore.js";

/**
 * What is going on in a person's own life, for the talk with the player. The systems of N93–N105 each know something true of a
 * townsperson (a debt, an ox that died, a strike, a siege, a friend, a leaking roof), but only the first story written of someone read
 * it. Here all of it is gathered on the day it is asked for and a little of it goes into each turn: what the player's words are about when
 * they are about something, a few things when they ask after someone or the place, and otherwise one, so the talk is not swamped (a small
 * model says less, the more it is told). People of one place are given different things first, so a street doesn't speak with one voice.
 */
export type LifeTopic = "self" | "kin" | "money" | "heart" | "faith" | "law" | "land" | "craft" | "place" | "rule" | "home";

export interface LifeLine {
  topic: LifeTopic;
  text: string;
  /** Theirs alone (their debt, their ox), not the whole place's. */
  own: boolean;
  /** How much it weighs on them: 3 a death or a birth in the house, 2 a debt or a grief, 1 most things, 0 the state of the roof. */
  weight: number;
}

/** What presses hardest, whoever says it. */
const PRESSING = /\b(died|was born|with child|in mourning|not slept|you owe|besieged|hold \w+ \w+, and ask|blamed you|stripped|disowned|in secret|swore an oath)\b/i;
const ROUTINE = /^(Your household has|People call you|We dine|Pottage|You have (a child|\d+ children) at home)/;
const weightOf = (text: string): number => (/\b(died|was born|with child|in mourning|besieged)\b/i.test(text) ? 3 : PRESSING.test(text) ? 2 : ROUTINE.test(text) ? 0 : 1);

const TOPICS: Array<[LifeTopic, RegExp]> = [
  ["kin", /\b(famil\w*|wife|husband|married|child\w*|kids?|sons?|daughters?|bab(y|ies)|mothers?|fathers?|brothers?|sisters?|widow\w*|mourn\w*|grie\w*)\b/i],
  ["money", /\b(money|coins?|debts?|owe|rent|tax\w*|poor|rich|wages?|afford|dowry|price\w*|silver|copper|lend\w*)\b/i],
  ["heart", /\b(sleep|worr\w*|trouble\w*|friends?|love|lover|sad|afraid|fear\w*|drink\w*|dream\w*|enemy|enemies|envy|oath)\b/i],
  ["faith", /\b(god\w*|temple|church|priest\w*|pray\w*|faith|saint\w*|bishop|monk\w*|nuns?|holy|preacher\w*)\b/i],
  ["law", /\b(law\w*|judge|court|gangs?|thie\w*|crime\w*|watch|guards?|outlaws?|bandits?|safe|danger\w*|strike|roads?)\b/i],
  ["land", /\b(harvest|fields?|farm\w*|plough\w*|ox|oxen|cattle|sheep|dogs?|horses?|animals?|crops?|land|woods?|river)\b/i],
  ["craft", /\b(work\w*|craft|trade|guild|appren\w*|school|read\w*|books?|learn\w*|invent\w*|forge\w*|smiths?|weapons?)\b/i],
  ["place", /\b(village|town|city|here|neighbours?|neighbors?|people|folk|food|eat\w*|meal|refugees?|sick\w*)\b/i],
  ["rule", /\b(war|army|soldiers?|siege|king|queen|crown|lords?|lad(y|ies)|council|vote|rebel\w*|knights?|enemy|court)\b/i],
  ["home", /\b(house|home|roof|firewood|fuel|cold|winter|warm|shoes|clothes|lamps?)\b/i],
  ["self", /\b(you|your|yourself|age|old|life|scar|wound\w*|name)\b/i],
];

/** Asking after someone, or what is new: worth a few things at once. */
const OPEN_TALK = /\b(how (are|is|fares?|goes)|how've|how do you|what'?s (new|wrong|the matter|on your mind|happening|going on)|what (is )?(new|wrong|troubles)|any (news|trouble|gossip)|tell me|your (life|day|week|troubles?)|what do you think|been (up to|happening))\b/i;

const DEATH_WORDS: Record<string, string> = { "old-age": "of old age", illness: "of an illness", famine: "of hunger", battle: "in battle", siege: "in the siege", raid: "in a raid", execution: "on the gallows", murder: "by murder", beast: "to a beast", accident: "in an accident", childbirth: "in childbed" };

/** Their family's news this season: a birth, a death, a child on the way, a wedding, small ones at home. */
function kinLines(store: Pick<WorldStore, "people">, row: PersonRow, day: number): string[] {
  const out: string[] = [];
  const { people } = store;
  const lately = (d: number) => day - d >= 0 && day - d <= config.daysPerYear / 2;
  const ago = (d: number) => (day - d <= 1 ? "just now" : day - d < 7 ? `${day - d} days ago` : `${Math.round((day - d) / 7)} week${Math.round((day - d) / 7) === 1 ? "" : "s"} ago`);
  const died = (r: PersonRow | null, who: string) => {
    const d = r ? parseDeath(r.death) : null;
    if (d && lately(d.day)) out.push(`Your ${who} ${r!.name.split(" ")[0]} died ${DEATH_WORDS[d.cause] ?? ""} ${ago(d.day)}.`.replace("  ", " "));
  };
  const kids = people.childrenOf(row.id);
  if (row.expecting) out.push("You are with child.");
  const spouse = row.spouse ? people.get(row.spouse) : null;
  if (spouse?.expecting) out.push(`Your wife ${spouse.name.split(" ")[0]} is with child.`);
  for (const k of kids) {
    const what = k.gender === "female" ? "daughter" : "son";
    if (!k.death && lately(k.born_day)) out.push(`Your ${what} ${k.name.split(" ")[0]} was born ${ago(k.born_day)}.`);
    died(k, what);
  }
  died(row.mother ? people.get(row.mother) : null, "mother");
  died(row.father ? people.get(row.father) : null, "father");
  const small = kids.filter((k) => !k.death && k.home === row.home && ageFrom(k.born_day, day) < 12);
  if (small.length > 0 && out.length === 0) out.push(`You have ${small.length === 1 ? "a child" : `${small.length} children`} at home: ${small.slice(0, 3).map((k) => `${k.name.split(" ")[0]} (${Math.max(0, ageFrom(k.born_day, day))})`).join(", ")}.`);
  return out;
}

/** Everything the world says is true of them and of their place today. */
export function lifeLines(realm: Realm, store: Pick<WorldStore, "people">, row: PersonRow, day: number): LifeLine[] {
  const shared = new Set(placeLines(realm, row.site, day));
  const from = (topic: LifeTopic, texts: string[]): LifeLine[] => texts.map((text) => ({ topic, text, own: !shared.has(text), weight: weightOf(text) }));
  // ("wattle walls, thatch roof: the frame is worn, 2 beams gone; the roof ...": the worst of it is enough.)
  const house = row.home !== null ? homeTip(realm, row.site, row.home)?.split(": ").slice(1).join(": ").split("; ").slice(0, 2).join(", and ") : null;
  const larder = larderTalkLine(realm, row, day);
  return [
    ...kinLines(store, row, day).map((text): LifeLine => ({ topic: "kin", text, own: true, weight: weightOf(text) })),
    ...from("self", lifeTalkLines(realm, row, day)),
    ...from("money", estatesTalkLines(realm, row, day)),
    ...from("heart", mindTalkLines(realm, row, day)),
    ...from("faith", devotionTalkLines(realm, row, day)),
    ...from("law", justiceTalkLines(realm, row, day)),
    ...from("land", husbandryTalkLines(realm, row, day)),
    ...from("craft", learningTalkLines(realm, row, day)),
    ...from("craft", armsTalkLines(realm, row, day)),
    ...from("place", commonsTalkLines(realm, row, day)),
    ...from("rule", statecraftTalkLines(realm, row, day)),
    ...from("home", larder ? [larder] : []),
    ...from("place", beenLine(realm, row.id, day)),
    ...(house ? [{ topic: "home" as const, text: `Your house wants mending: ${house}.`, own: true, weight: 0 }] : []),
  ];
}

/** The few of them that go into this turn of the talk. `busy`: a trade, a lesson or a job is being talked over, so only what was asked about. */
export function pickLife(lines: readonly LifeLine[], playerLine: string, key: (l: LifeLine) => number, busy = false): LifeLine[] {
  if (lines.length === 0) return [];
  // Their own affairs come before the place's (but a siege before their dog), and each person's order is their own.
  const press = (l: LifeLine) => l.weight + (l.own ? 1.5 : 0);
  const order = [...lines].sort((a, b) => press(b) - press(a) || key(a) - key(b));
  const asked = TOPICS.filter(([t, re]) => t !== "self" && re.test(playerLine)).map(([t]) => t);
  const about = order.filter((l) => asked.includes(l.topic));
  if (busy) return about.slice(0, 1);
  if (OPEN_TALK.test(playerLine)) {
    const out = about.slice(0, 2);
    for (const l of order) if (out.length < 3 && !out.some((o) => o === l || o.topic === l.topic)) out.push(l);
    return out;
  }
  if (about.length > 0) return about.slice(0, 3);
  // Small talk: only what they'd come out with.
  return order.filter((l) => l.weight > 0).slice(0, 1);
}

/** The line for the situation block, or null when their life is quiet. */
export function livingLine(realm: Realm | null | undefined, store: Pick<WorldStore, "people">, row: PersonRow | null, day: number, playerLine: string, busy = false): string | null {
  if (!realm || !row) return null;
  // The order holds for a week, so someone doesn't change the subject from one day to the next.
  const week = Math.floor(day / 7);
  const picked = pickLife(lifeLines(realm, store, row, day), playerLine, (l) => unitFor(realm.seed, "life-line", row.id, week, l.text), busy);
  if (picked.length === 0) return null;
  return `True of your life now (say it your own way, if it fits): ${picked.map((l) => l.text).join(" ")}`;
}
