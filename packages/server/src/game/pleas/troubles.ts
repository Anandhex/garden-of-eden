import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { streamFor, unitFor } from "../dice.js";
import type { ItemTier } from "../items.js";
import { temperOf } from "../chatter/person.js";
import type { SiteDay } from "../people/conditions.js";
import { recordLifeEvent } from "../people/events.js";
import { killPerson } from "../people/index.js";
import { tally } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { ageOn } from "../realm/who.js";
import { perDay } from "../weather.js";
import { doorWords, isOpenPlea, PLEA_KIND, pleaId, PLEAS, SICK_KIND, type Door, type Plea, type PleaData, type SickData, type Trouble } from "./model.js";

/**
 * A place's own day of troubles (N81): who falls seriously ill and how it turns, whose fields the beasts keep at, and who goes to ask for
 * help today, and of whom. Only rows and records of the place, and its conditions for the day, are read: a place worked out later does the
 * same. The answers come in the realm's next morning (pleas/answer.ts).
 */

type Store = WorldStore;

const faithOf = (r: PersonRow): { faith: string; devotion: number } | null => {
  if (!r.faith) return null;
  try {
    return JSON.parse(r.faith) as { faith: string; devotion: number };
  } catch {
    return null;
  }
};

/** The trades whose halls answer a trouble. */
const TRADES_FOR: Record<Trouble, readonly string[]> = { beasts: ["hunters", "farmers"], sick: ["healers"], raided: [], lair: [], dungeon: [] };

/**
 * The doors this person may knock on for this trouble, nearest first: a hall of a trade that answers it here (their own body first), their
 * priest (if they keep their faith), the head of the place, and over the head's head.
 */
export function doorsFor(trouble: Trouble, r: PersonRow, today: Pick<SiteDay, "factions"> | undefined): Door[] {
  const out: Door[] = [];
  const halls = Object.values(today?.factions ?? {}).filter((f) => (f.kind === "guild" || f.kind === "association") && f.trade && TRADES_FOR[trouble].includes(f.trade));
  if (halls.length > 0) out.push("guild");
  const f = faithOf(r);
  if (trouble === "sick" && f && f.faith !== "old" && f.devotion >= 0.3) out.push("faith");
  out.push("head", "liege");
  return out;
}

/** Open a plea (or leave one already open alone). A plea about the same thing ended a while ago may open again. */
export function openPlea(store: Pick<Store, "records">, o: { trouble: Trouble; about: string; asker: PersonRow | { id: string; name: string }; site: string; day: number; words: string; tier: ItemTier; status?: "open" | "asked"; door?: Door; level?: number }): Plea | null {
  const id = pleaId(o.trouble, o.about, o.asker.id);
  const had = store.records.get<PleaData>(id);
  if (had && (isOpenPlea(had) || (had.ended ?? 0) > o.day - PLEAS.lapseDays)) return null;
  const p: Plea = {
    id,
    kind: PLEA_KIND,
    site: o.site,
    a: o.asker.id,
    b: null,
    since: o.day,
    status: o.status ?? "open",
    ended: null,
    data: { trouble: o.trouble, about: o.about, words: o.words, tier: o.tier, askerName: o.asker.name, tried: o.door ? [o.door] : [], level: o.level ?? 0, chain: [], ...(o.door ? { door: o.door, asked: o.day } : {}) },
  };
  store.records.put(p);
  return p;
}

/** End a plea: helped, over by itself, or lapsed. */
export function endPlea(store: Pick<Store, "records">, p: Plea, day: number, status: "done" | "over" | "lapsed", why: string): void {
  store.records.put<PleaData>({ ...p, status, ended: day, data: { ...p.data, end: why } });
}

/** Serious illnesses: new ones fall, due ones turn (tended, most live; untended, a grave one may kill). */
function sickDay(realm: Realm, store: Store, site: string, day: number, rows: readonly PersonRow[]): void {
  for (const s of store.records.openAt<SickData>(SICK_KIND, site)) {
    if (s.data.until > day) continue;
    const r = s.a ? store.people.get(s.a) : undefined;
    const dies = !!r && r.death === null && s.data.grave && unitFor(realm.seed, "sick-turns", s.id) < (s.data.tended !== undefined ? PLEAS.tendedDeath : PLEAS.graveDeath);
    if (dies) {
      killPerson(realm, store, r!.id, { cause: "illness", day, note: s.data.tended !== undefined ? "a fever, though they were tended" : "a fever nobody came to tend" });
      tally(realm, s.data.tended !== undefined ? "sick_died_tended" : "sick_died_untended");
    } else tally(realm, s.data.tended !== undefined ? "sick_recovered_tended" : "sick_recovered");
    store.records.end(s.id, day, dies ? "died" : "recovered");
  }
  // Townsfolk only: a figure's or a talker's life is not ended here.
  const living = rows.filter((r) => r.death === null && !r.away && !r.captive && !r.figure && !r.persona);
  const rng = streamFor(realm.seed, "falls-sick", site, day);
  const want = living.length * perDay(PLEAS.sickYearly);
  const n = Math.floor(want) + (rng() < want - Math.floor(want) ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const r = living[Math.floor(rng() * living.length)]!;
    if (store.records.has(`sick:${r.id}:${day}`) || store.records.openAt<SickData>(SICK_KIND, site, (x) => x.a === r.id).length > 0) continue;
    const age = ageOn(r, day);
    const grave = age < 6 || age >= 60 || rng() < 0.15;
    const until = day + PLEAS.sickDays[0] + Math.floor(rng() * (PLEAS.sickDays[1] - PLEAS.sickDays[0] + 1));
    store.records.put<SickData>({ id: `sick:${r.id}:${day}`, kind: SICK_KIND, site, a: r.id, b: null, since: day, status: "open", ended: null, data: { grave, until, name: r.name } });
    tally(realm, "sick_fell");
  }
}

/** Who asks for help for the sick: a child's mother or father, a spouse, else the sick themself. */
function askerForSick(store: Store, r: PersonRow, day: number): PersonRow | null {
  const here = (id: string | null) => {
    const x = id ? store.people.get(id) : undefined;
    return x && x.death === null && x.site === r.site && !x.away && !x.captive ? x : null;
  };
  if (ageOn(r, day) < 16) return here(r.mother) ?? here(r.father);
  return here(r.spouse) ?? (r.death === null ? r : null);
}

/** Troubles of the sick: one plea for each serious illness, by the one who would go for help. */
function sickTroubles(store: Store, site: string, day: number): void {
  for (const s of store.records.openAt<SickData>(SICK_KIND, site)) {
    if (s.data.tended !== undefined) continue;
    const r = s.a ? store.people.get(s.a) : undefined;
    if (!r || r.death !== null) continue;
    const asker = askerForSick(store, r, day);
    if (!asker) continue;
    const who = asker.id === r.id ? r.name : r.mother === asker.id || r.father === asker.id ? `${asker.name}'s child ${r.name}` : `${asker.name}'s ${r.gender === "female" ? "wife" : "husband"} ${r.name}`;
    openPlea(store, { trouble: "sick", about: s.id, asker, site, day, words: s.data.grave ? `${who} lies gravely ill` : `${who} is down with a fever`, tier: s.data.grave ? "E" : "F" });
  }
}

/** Troubles of the fields: a household whose plots the boar or the deer keep at, lately, asks someone to deal with it. */
function fieldTroubles(store: Store, site: string, day: number, rows: readonly PersonRow[]): void {
  const recent = store.farm.eventsOf(site).filter((e) => e.day > day - PLEAS.beastDays && e.day <= day && (e.kind === "root" || e.kind === "graze" || e.kind === "trample"));
  if (recent.length === 0) return;
  const plots = store.farm.plotsOf(site);
  const hits = new Map<string, Map<string, number>>();
  for (const e of recent) {
    const holder = plots.get(e.plot)?.holder;
    if (!holder?.startsWith("hh:")) continue;
    const by = e.by === "deer" ? "deer" : e.by.startsWith("pack:") ? e.by.slice(5) : (store.beasts.get(e.by)?.pack ?? null);
    if (!by) continue;
    const m = hits.get(holder) ?? new Map<string, number>();
    m.set(by, (m.get(by) ?? 0) + 1);
    hits.set(holder, m);
  }
  const byHome = new Map<string, PersonRow[]>();
  for (const r of rows) if (r.home !== null && r.death === null) byHome.set(`hh:${site}:${r.home}`, [...(byHome.get(`hh:${site}:${r.home}`) ?? []), r]);
  for (const [holder, m] of [...hits].sort(([a], [b]) => a.localeCompare(b))) {
    const [by, n] = [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]!;
    if (n < PLEAS.beastHits) continue;
    const head = (byHome.get(holder) ?? []).filter((r) => r.job === "farmer" && !r.away && !r.captive && ageOn(r, day) >= 16).sort((a, b) => a.born_day - b.born_day || (a.id < b.id ? -1 : 1))[0];
    if (!head) continue;
    const deer = by === "deer";
    openPlea(store, { trouble: "beasts", about: by, asker: head, site, day, words: deer ? `deer keep grazing ${head.name}'s crops` : `a boar keeps rooting ${head.name}'s fields`, tier: deer ? "G" : "F" });
  }
}

/** Those with a trouble who go to ask today, and whom: the nearest door they haven't tried that fits. */
function asksToday(realm: Realm, store: Store, site: string, day: number, today: SiteDay | undefined): void {
  for (const p of store.records.listAt<PleaData>(PLEA_KIND, site, (x) => x.status === "open" || (x.status === "refused" && (x.data.next ?? 0) <= day))) {
    const r = p.a ? store.people.get(p.a) : undefined;
    if (!r || r.death !== null || r.site !== site) {
      endPlea(store, p, day, "over", r && r.death === null ? "they moved away" : "they died before it was seen to");
      continue;
    }
    if (r.away || r.captive) continue;
    const t = temperOf(r);
    const grave = p.data.trouble === "sick" && p.data.tier !== "F";
    if (unitFor(realm.seed, "asks", p.id, day) >= PLEAS.askChance + 0.4 * (1 - t.pride) + (grave ? 0.3 : 0) - 0.2) continue;
    const door = doorsFor(p.data.trouble, r, today).find((d) => !p.data.tried.includes(d));
    if (!door) {
      endPlea(store, p, day, "lapsed", "nobody left to ask");
      tally(realm, "pleas_lapsed");
      continue;
    }
    const level = door === "liege" ? 1 : 0;
    store.records.put<PleaData>({ ...p, status: "asked", data: { ...p.data, door, level, tried: [...p.data.tried, door], asked: day } });
    recordLifeEvent(realm, store, { kind: "plea", actor: r.id, site, day, key: `${p.id}:${door}`, details: `${r.name} went to ${doorWords(door, level)} for help: ${p.data.words}`, importance: 3 });
    tally(realm, `pleas_asked_${door}`);
  }
}

/** A place's day of troubles (office/day.ts, after the trades' day). */
export function troublesDay(realm: Realm, store: Store, site: string, day: number, rows: readonly PersonRow[]): void {
  sickDay(realm, store, site, day, rows);
  sickTroubles(store, site, day);
  fieldTroubles(store, site, day, rows);
  asksToday(realm, store, site, day, store.people.siteDay<SiteDay>(site, day) ?? undefined);
}
