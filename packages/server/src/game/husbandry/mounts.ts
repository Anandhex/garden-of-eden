import { config } from "../../config.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { peekEstates } from "../estates/state.js";
import { courtAt } from "../justice/courts.js";
import { peekLearning } from "../learning/state.js";
import type { Realm } from "../realm/types.js";
import { envoysOf } from "../statecraft/envoys.js";
import { feudOf } from "../statecraft/feuds.js";
import { progressAt } from "../statecraft/progress.js";
import { peekStatecraft } from "../statecraft/state.js";
import { peekTrade } from "../trade/model.js";
import { peekBuilt } from "../works/built.js";
import { beastName } from "./beasts.js";
import { huUnit, peekHusbandry } from "./state.js";

/**
 * The beasts that come and go with someone: the horse under a rider or before a cart, a lord's hounds, the wolves of a band at the
 * village's edge. Each is its owner's own: the id is made of the owner's (`horse~<owner>~<which>~<how manieth>`), so the same rider is
 * always on the same horse, with the same name, until it is old and another takes its place. Nothing is stored, and nothing is rolled in
 * the world's own dice.
 */

/** Whoever the store knows by an id: enough to name an owner. */
export type NameOf = (id: string) => { name: string; death?: unknown } | null | undefined;

/** A beast the pointer can pick out: its id, and its hover text. */
export interface Kept {
  id: string;
  tip: string;
}

type Kind = "horse" | "hound" | "wild";
const NAMES: Record<"horse" | "hound", string[]> = {
  horse: ["Bay", "Ash", "Willow", "Thunder", "Blaze", "Star", "Dun", "Meg", "Rowan", "Sorrel", "Hob", "Bramble", "Captain", "Juniper", "Flint", "Merry"],
  hound: ["Ranter", "Belle", "Ringwood", "Music", "Bugler", "Dido", "Trueman", "Fury", "Rover", "Sweetlips", "Jowler", "Echo"],
};
/** The age it is taken into work at, and the years it works before another takes its place. */
const WORKS: Record<"horse" | "hound", [number, number]> = { horse: [3, 13], hound: [1, 9] };

const roll = (...k: Array<string | number>): number => huUnit({ seed: 0 }, "kept", ...k);

/** Which of an owner's beasts it is on a day: how many went before it, and its age. */
function turnOf(kind: "horse" | "hound", owner: string, k: number, day: number): { n: number; years: number } {
  const [from, years] = WORKS[kind];
  const span = years * config.daysPerYear;
  const t = day + Math.floor(roll("age", kind, owner, k) * span);
  return { n: Math.floor(t / span), years: from + Math.floor((t % span) / config.daysPerYear) };
}

/** An owner in words, by the kind of id it is: a person, a figure, a merchants' hall (`f:`), a place (`s:`), a crown (`k:`). */
function ownerName(realm: Realm, owner: string, nameOf?: NameOf): { name: string; person?: string } {
  const who = nameOf?.(owner);
  if (who) return { name: who.death ? `the family of the late ${who.name}` : who.name, ...(who.death ? {} : { person: owner }) };
  const fig = realm.figures[owner];
  if (fig) return { name: fig.name, person: fig.person ?? fig.id };
  const rest = owner.slice(2);
  if (owner.startsWith("f:")) return { name: realm.factions[rest]?.name ?? "a merchants' hall" };
  if (owner.startsWith("s:")) return { name: `the village of ${realm.settlements[rest]?.name ?? rest}` };
  if (owner.startsWith("k:")) return { name: `the crown of ${realm.kingdoms[rest]?.name ?? rest}` };
  return { name: "someone passing through" };
}

/** `n` beasts of an owner's, as they are drawn: `use` says what they are at ("drawing a load of wool"). */
export function keptBy(realm: Realm, kind: "horse" | "hound", owner: string, n: number, day: number, use: string, nameOf?: NameOf, first = 0): Kept[] {
  const name = ownerName(realm, owner, nameOf).name;
  return Array.from({ length: n }, (_, i) => {
    const k = first + i;
    const id = `${kind}~${owner}~${k}~${turnOf(kind, owner, k, day).n}`;
    return { id, tip: `${keptName(kind, id)}, a ${kind}${use ? ` ${use}` : ""}, belongs to ${name}` };
  });
}

/** Its name: an owner's beasts go through the names in turn from one of their own, so no two alike stand together. */
const keptName = (kind: "horse" | "hound", id: string): string => {
  const [, owner = "", k, n] = id.split("~");
  return NAMES[kind][(Math.floor(roll("name", kind, owner) * NAMES[kind].length) + Number(k) + 5 * Number(n)) % NAMES[kind].length]!;
};

/** What is said of one of these when the player picks it out, or null when the id isn't one of theirs. */
export function keptCard(realm: Realm, id: string, day: number, nameOf?: NameOf): { title: string; body: string; owner?: { id: string; name: string } } | null {
  const [kind, owner, which] = id.split("~") as [Kind, string?, string?];
  const k = Number(which);
  if (!owner || !Number.isInteger(k)) return null;
  if (kind === "wild") {
    const p = realm.packs[owner];
    if (!p) return null;
    const band = beastName(realm, p);
    return { title: `${band[0]!.toUpperCase()}${band.slice(1)}`, body: `A wild ${p.species}, one of ${p.count}. Belongs to no one. Id: ${id}` };
  }
  if (kind !== "horse" && kind !== "hound") return null;
  const by = ownerName(realm, owner, nameOf);
  return { title: keptName(kind, id), body: `A ${kind}, ${turnOf(kind, owner, k, day).years} years old. Belongs to ${by.name}. Id: ${id}`, ...(by.person ? { owner: { id: by.person, name: by.name } } : {}) };
}

/** The beasts that stand about a place with those who brought them, by the scene each is drawn in. */
export interface LocaleMounts {
  /** One a cart on the road to or from here, in the order of `trade.carts` without the wrecks. */
  carts?: Kept[];
  /** Horses at the rail by the road: envoys', a feuding lord's retainers', the ruler's party's. */
  riders?: Kept[];
  letter?: Kept[];
  inn?: Kept[];
  court?: Kept[];
  hunt?: Kept[];
  wolves?: Kept[];
}

const inns = new WeakMap<Realm, Map<string, { day: number; owner: string }>>();
/** Who keeps a place's inn (looked up once a day). */
function innkeeper(realm: Realm, site: string, day: number, store?: Pick<WorldStore, "people">): string {
  const memo = inns.get(realm) ?? inns.set(realm, new Map()).get(realm)!;
  const hit = memo.get(site);
  if (hit?.day === day) return hit.owner;
  const row = (store?.people.loadSite(site, "full") as PersonRow[] | undefined)?.find((r) => r.job === "innkeeper" && r.death === null);
  const known = Object.values(realm.figures).find((f) => f.home === site && f.role === "innkeeper" && f.alive);
  const owner = known?.id ?? row?.id ?? `s:${site}`;
  memo.set(site, { day, owner });
  return owner;
}

export function localeMounts(realm: Realm, site: string, day: number, store?: Pick<WorldStore, "people">): LocaleMounts | null {
  const nameOf: NameOf = (id) => store?.people.get(id);
  const s = realm.settlements[site];
  if (!s) return null;
  const out: LocaleMounts = {};
  const put = (k: keyof LocaleMounts, l: Kept[]) => {
    if (l.length > 0) out[k] = l;
  };
  // The same loads, in the same order, as the carts by the gate (trade/view.ts).
  const ships = (peekTrade(realm)?.ships ?? []).filter((x) => (x.from === site || x.to === site) && (x.status === "road" ? day >= x.depart : x.status === "raided" && x.from === site)).slice(-8);
  put("carts", ships.filter((x) => x.status === "road").slice(0, 3).flatMap((x) => keptBy(realm, "horse", x.merchant ?? x.owner, 1, day, `drawing a load of ${x.good}`, nameOf)));

  const sc = peekStatecraft(realm);
  const riders: Kept[] = envoysOf(realm, site, day).riding.slice(0, 3).flatMap((e) => keptBy(realm, "horse", e.row ?? `k:${e.from}`, 1, day, "ridden by an envoy", nameOf));
  const feud = feudOf(realm, site);
  if (feud) riders.push(...keptBy(realm, "horse", feud.a === site ? feud.lordB : feud.lordA, 3, day, "ridden by a lord's retainer", nameOf));
  const progress = sc ? progressAt(realm, site) : undefined;
  if (progress && !progress.held.includes(site)) riders.push(...keptBy(realm, "horse", progress.ruler, 3, day, "of the ruler's own party", nameOf));
  // Retainers sent in a feud since ended still stand there for the week: theirs who rules here.
  const sent = sc?.places[site];
  if (riders.length === 0 && s.leader && sent?.retainers && day - sent.week < 7) riders.push(...keptBy(realm, "horse", s.leader, 3, day, "ridden by a retainer", nameOf));
  put("riders", riders.slice(0, 4));

  const letter = peekLearning(realm)?.places[site]?.rider;
  if (letter !== undefined && day - letter < 7) put("letter", keptBy(realm, "horse", s.kingdom ? `k:${s.kingdom}` : `s:${site}`, 1, day, "ridden by a letter rider", nameOf));
  if ((peekBuilt(s)?.inn?.busy ?? 0) > 0) put("inn", keptBy(realm, "horse", innkeeper(realm, site, day, store), 4, day, "of the inn's stable", nameOf));
  const court = courtAt(realm, s, day);
  if (court) put("court", keptBy(realm, "horse", court.judge, 2, day, "of the judge's party", nameOf));
  if ((peekEstates(realm)?.places[site]?.hunt ?? 0) > day && s.leader) put("hunt", keptBy(realm, "hound", s.leader, 3, day, "of the lord's hunt", nameOf));
  const door = peekHusbandry(realm)?.places[site]?.door;
  const pack = door?.pack ? realm.packs[door.pack] : undefined;
  if (door && pack && day - door.day < 7) put("wolves", Array.from({ length: Math.min(6, door.n) }, (_, k) => ({ id: `wild~${pack.id}~${k}~0`, tip: `One of ${beastName(realm, pack)}, wild; it belongs to no one` })));
  return Object.keys(out).length > 0 ? out : null;
}
