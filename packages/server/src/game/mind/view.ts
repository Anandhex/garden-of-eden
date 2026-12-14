import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import { seedFrom } from "../dice.js";
import type { Realm } from "../realm/types.js";
import { friendsOf, MIND, peekMind, strongestHabit } from "./state.js";
import { trueLine } from "../statecraft/bastards.js";

/**
 * Inner life (N98) as it is seen. Read-only: only peeks at the realm.
 * - A person's `look.mind`: their strain (0..1: a slumped walk and a darker face), tags (drunk at night, red_nose, mad, holy_mad, raving,
 *   withdrawn, holy_symbol, lapsed, disowned, oathbreaker) and the friend they walk with; and `look.kin`, the family likeness (M1): hair,
 *   build and nose by the family line, so brothers and their father look alike.
 * - Their hover words and talk-sheet lines (npc/depth/facts.ts): "I've not slept in a week", the miller's new roof, an oath, a friend.
 * - A place's `locale.mind`: circles at the inn, the well, the bench and the corner; this week's quarrel at a fence; shut houses; an oath
 *   sworn in public; the mad and how the place takes them; lovers meeting at night; drunks about after dark.
 */
export interface FolkMind {
  mind: { strain: number; tags: string[]; with?: string };
  kin: { hair: number; build: number; nose: number };
  words: string[];
}

/** Family likeness (M1): hashed from the family name (the father's line) with a touch of the person's own. */
export function likeness(id: string, name: string, trueFather?: string): FolkMind["kin"] {
  // A child of an affair takes after their true father's line (N101 F4), whatever name they bear.
  const fam = (trueFather ?? name).split(" ")[1] ?? id;
  const h = seedFrom(`kin:${fam}`);
  const own = seedFrom(`own:${id}`);
  // One in four takes after the other side (their own hair).
  return { hair: own % 4 === 0 ? own % 8 : h % 8, build: Math.round((((h >>> 3) % 21) / 10 - 1) * 10) / 10, nose: (h >>> 8) % 3 };
}

const night = (hour: number) => hour >= 20 || hour < 4;

export function folkMind(realm: Realm | null | undefined, id: string, name: string, hour: number): FolkMind | null {
  if (!config.society.mind || !realm) return null;
  const m = peekMind(realm);
  const kin = likeness(id, name, trueLine(realm, id));
  const i = m?.people[id];
  const tags: string[] = [];
  const words: string[] = [];
  const strain = i?.s ?? 0;
  if (strain >= MIND.cope) words.push(i?.why ? `worn down by ${i.why}` : "worn down");
  const h = strongestHabit(i);
  if (h?.kind === "drink") {
    if (h.v >= 0.4) tags.push("red_nose");
    if (night(hour) && h.v >= 0.3) {
      tags.push("drunk");
      words.push("staggering home from the inn");
    } else if (h.v >= MIND.strong) words.push("a known drinker");
  }
  if (h?.kind === "dice" && h.v >= 0.4) words.push("never far from the dice");
  if (h?.kind === "herbs" && h.v >= 0.4) words.push("dreamy-eyed from the herbs");
  if (i?.mad) {
    tags.push("mad", i.mad.kind === "holy" ? "holy_mad" : i.mad.kind);
    words.push(i.mad.kind === "holy" ? "holy-mad, seeing visions" : i.mad.kind === "raving" ? "raving" : "withdrawn, speaks to no one");
  }
  if (i?.faith && i.faith.way !== "down") tags.push("holy_symbol");
  if (i?.faith?.way === "down") tags.push("lapsed");
  if ((i?.honour ?? 0) <= -0.3) {
    tags.push("oathbreaker");
    words.push("an oathbreaker, they say");
  }
  if (i?.disowned) words.push("disowned by the family");
  if (i?.envy) words.push(`eyes ${i.envy.ofName}'s ${i.envy.thing}`);
  if (i?.gifts?.length) words.push(`a gift for ${i.gifts.join(" and ")}`);
  const fr = friendsOf(realm, id)[0];
  const friend = fr ? (fr.a === id ? fr.b : fr.a) : undefined;
  if (fr) words.push(`${fr.sworn ? "sworn companion" : "friend"} of ${fr.a === id ? fr.names[1] : fr.names[0]}`);
  return { mind: { strain: Math.round(strain * 100) / 100, tags, ...(friend ? { with: friend } : {}) }, kin, words };
}

/** What a talking person knows of their own inner life, as plain lines for their talk sheet. */
export function mindTalkLines(realm: Realm | null | undefined, row: Pick<PersonRow, "id" | "name"> | null, day: number): string[] {
  if (!config.society.mind || !realm || !row) return [];
  const m = peekMind(realm);
  const i = m?.people[row.id];
  if (!m) return [];
  const out: string[] = [];
  if (i && i.s >= MIND.cope) out.push(`You've not slept in a week: ${i.why ?? "everything"} weighs on you${i.cope === "drink" ? ", and the drink is the only thing that helps" : i.cope === "pray" ? ", and you pray every night" : i.cope === "fight" ? ", and you snap at anyone" : i.cope === "work" ? ", so you work till you drop" : i.cope === "run" ? ", and you think of running off" : i.cope === "break" ? ", and some days you cannot get up at all" : ""}.`);
  else if (i && i.s >= 0.4) out.push(`You are worn and short of sleep lately (${i.why ?? "the times"}).`);
  const h = strongestHabit(i);
  if (h) out.push(h.kind === "drink" ? (h.v >= MIND.strong ? "You drink more than you should, and your words slur by evening." : "You've taken to a cup too many at the inn.") : h.kind === "dice" ? "You can't keep away from the dice at the inn, win or lose." : "You chew the dream-herbs to get away from things.");
  if (i?.mad) out.push(i.mad.kind === "holy" ? "The gods speak to you since the shock, and you must tell people what they say." : i.mad.kind === "raving" ? "Your thoughts race and will not keep still; people back away from you." : "Since the shock you would rather speak to no one.");
  if (i?.envy) out.push(`You can't help thinking of ${i.envy.ofName}'s ${i.envy.thing}, and how little you have.`);
  for (const f of friendsOf(realm, row.id)) out.push(`${f.a === row.id ? f.names[1] : f.names[0]} is your ${f.sworn ? "sworn companion, closer than kin" : "good friend"}${f.lent ? ", and coin has passed between you when it was needed" : ""}.`);
  for (const o of Object.values(m.oaths)) if (o.who === row.id) out.push(o.kind === "revenge" ? `You swore an oath to have revenge on ${o.to}.` : o.kind === "marry" ? `You have promised to marry ${o.to}, whatever the families say.` : "You vowed at the shrine to give up your habit.");
  if (i?.honour !== undefined) out.push(i.honour <= -0.3 ? "Folk call you oathbreaker behind your back." : i.honour >= 0.3 ? "You are known as one who keeps their word." : "");
  if (i?.faith && day - i.faith.day < 120) out.push(i.faith.way === "down" ? `You lost your faith: ${i.faith.why}.` : i.faith.way === "converted" ? `You ${i.faith.why}.` : `Your faith has grown: ${i.faith.why}.`);
  if (i?.disowned) out.push("Your family disowned you for whom you love.");
  if (i?.gifts?.length) out.push(`You have a gift for ${i.gifts.join(" and ")}, as runs in your family.`);
  for (const l of Object.values(m.lovers)) if (l.a === row.id || l.b === row.id) out.push(`You meet ${l.a === row.id ? l.names[1] : l.names[0]} in secret at night: your families forbid it (${l.why}).`);
  return out.filter(Boolean);
}

/** The place's inner life for the iso view. */
export interface LocaleMind {
  circles: Array<{ kind: string; faces: number; names: string[] }>;
  quarrel?: { homes: number[]; what: string };
  shut: number[];
  oath?: string;
  mad: number;
  madSeen?: string;
  trysts: number;
  drunks: number;
}

const memo = new Map<string, LocaleMind>();
export function localeMind(realm: Realm | null | undefined, site: string | null | undefined, day: number, nameOf?: (id: string) => string | undefined): LocaleMind | null {
  if (!config.society.mind || !realm || !site) return null;
  const m = peekMind(realm);
  const pl = m?.places[site];
  if (!m || !pl) return null;
  const key = `${realm.seed}:${site}:${day}:${pl.week}:${Object.keys(m.lovers).length}`;
  const hit = memo.get(key);
  if (hit) return hit;
  if (memo.size > 64) memo.clear();
  const out = build(m, pl, site, day, nameOf);
  memo.set(key, out);
  return out;
}

function build(m: NonNullable<ReturnType<typeof peekMind>>, pl: NonNullable<ReturnType<typeof peekMind>>["places"][string], site: string, day: number, nameOf?: (id: string) => string | undefined): LocaleMind {
  const mine = (id: string) => id.startsWith(`t_${site}_`);
  let mad = 0;
  let drunks = 0;
  for (const [id, i] of Object.entries(m.people)) {
    if (!mine(id)) continue;
    if (i.mad && i.mad.kind !== "withdrawn") mad++;
    if ((i.habits?.drink ?? 0) >= 0.3) drunks++;
  }
  const trysts = Object.values(m.lovers).filter((l) => mine(l.a) || mine(l.b)).length;
  return {
    circles: pl.circles.map((c) => ({ kind: c.kind, faces: c.ids.length, names: c.ids.map((id) => nameOf?.(id)?.split(" ")[0] ?? "").filter(Boolean) })),
    ...(pl.quarrel && day - pl.quarrel.day <= 7 ? { quarrel: { homes: [...pl.quarrel.homes], what: pl.quarrel.what } } : {}),
    shut: pl.shut.filter((x) => x.until > day).map((x) => x.home),
    ...(pl.oath && day - pl.oath.day <= 7 ? { oath: pl.oath.at } : {}),
    mad: Math.min(4, mad),
    ...(pl.madSeen ? { madSeen: pl.madSeen } : {}),
    trysts: Math.min(3, trysts),
    drunks: Math.min(6, drunks),
  };
}
