import type { WorldStore } from "../db.js";
import type { GameEvent } from "../events.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { memoryWeightOn, type LifeMemoryRow } from "../../store/memoryBookStore.js";
import { fullTraitsOf, nudgeTraits, type RowTrait } from "./drift.js";
import { addGrievance } from "../chatter/grievance.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Writing the memory book (N80 part 2). Every event the database keeps (`WorldStore.archiveEvent`) is remembered by the people it
 * happened to: the one who did it, the one it was done to, a few who saw it, and, for the things that mark a family (a death, a killing,
 * a wedding, a birth, a kidnapping), their nearest kin. What it does to who they are (part A) is applied once, the first time the memory
 * is made, by the rules in `MARKS` (small; the monthly review does the rest). Only people with a row remember here: the talkers' own
 * list of what passed between them and the player stays theirs (npc/memory.ts).
 */

/** Events below this importance are not worth a memory to those who only saw them. */
export const SAW_MIN = knob("people.saw_min", 3, [0, 12], "Writing the memory book (N80 part 2). Every event the database keeps (`WorldStore.archiveEvent`) is remembered by the people it happened to: the one who did it, the one it was done to, a few who saw it, and, for the things that mark a...", { int: true });
/** The most witnesses who remember an event. */
export const WITNESSES = knob("people.witnesses", 4, [0, 16], "The most witnesses who remember an event.", { int: true });

/** How a kind of event feels to each side: [doer, done-to, witness]. */
const VALENCE: Record<string, [number, number, number]> = {
  attacked: [0, -1, -1],
  "npc-fight": [0, -1, 0],
  killed: [0, -1, -1],
  death: [0, -1, -1],
  theft: [0, -1, 0],
  "theft-caught": [-1, 0, 0],
  raid: [0, -1, -1],
  insulted: [0, -1, 0],
  affront: [0, -1, 0],
  slight: [0, -1, 0],
  menace: [0, -1, -1],
  threatened: [0, -1, -1],
  kidnapped: [0, -1, -1],
  sentence: [0, -1, 0],
  injury: [-1, -1, 0],
  illness: [-1, -1, 0],
  arson: [0, -1, -1],
  revenge: [0, -1, 0],
  marriage: [1, 1, 0],
  birth: [1, 1, 0],
  courtship: [1, 1, 0],
  gift: [0, 1, 0],
  complimented: [0, 1, 0],
  apology: [0, 1, 0],
  amends: [0, 1, 0],
  freed: [0, 1, 1],
  "raid-repelled": [1, 1, 1],
  // N82–N90
  rivalry: [0, -1, 0],
  "dream-won": [1, -1, 1],
  "dream-failed": [-1, 0, -1],
  "gang-fight": [0, -1, 0],
  wanted: [0, -1, 0],
  feast: [1, 1, 0],
  hardship: [0, -1, -1],
  "relic-found": [1, 0, 1],
  // N94
  "trade-run": [1, 0, 1],
  "caravan-raided": [-1, -1, -1],
  "went-broke": [-1, 0, -1],
  "bread-riot": [0, -1, 0],
  "need-theft": [-1, -1, -1],
  // A whole life (N93)
  funeral: [0, -1, -1],
  stillbirth: [-1, 0, 0],
  fostered: [1, 1, 0],
  orphaned: [0, -1, -1],
  "will-read": [0, 1, -1],
  stepfamily: [0, 0, 0],
  "lasting-wound": [-1, 0, -1],
  byname: [0, 0, 0],
  alms: [1, 1, 0],
  "wedding-feast": [1, 1, 1],
  naming: [1, 1, 0],
  "war-tale": [0, 0, 1],
  "home-for-harvest": [1, 0, 0],
  // Asking for help (N81): the one who answered or turned away is the doer, the asker the one it was done to.
  "plea-answered": [0, 1, 0],
  "plea-refused": [0, -1, 0],
  // Inner life (N98)
  strain: [-1, 0, 0],
  habit: [-1, 0, 0],
  "habit-beaten": [1, 0, 1],
  madness: [-1, 0, -1],
  "mad-act": [0, 0, 0],
  friendship: [1, 1, 0],
  "friendship-broken": [-1, -1, 0],
  "moved-for-reason": [0, 0, 0],
  oath: [0, 0, 0],
  "oath-kept": [1, 1, 1],
  "oath-broken": [-1, -1, -1],
  "faith-changed": [0, 0, 0],
  quarrel: [-1, -1, 0],
  envy: [-1, 0, 0],
  "secret-love": [1, 1, 0],
  elopement: [1, 1, -1],
  disowned: [0, -1, 0],
  // Faith lived (N99)
  venerated: [0, 0, 1],
  canonised: [0, 0, 1],
  miracle: [1, 0, 1],
  "relics-stolen": [0, 0, -1],
  "fake-relics": [0, -1, 0],
  "house-founded": [0, 0, 1],
  "took-vows": [0, 0, 0],
  "house-plundered": [0, -1, -1],
  scapegoat: [0, -1, -1],
  lynching: [0, -1, -1],
  preacher: [0, 0, 1],
  revival: [0, 0, 0],
  "deathbed-gift": [0, 0, 0],
  indulgence: [0, 0, 0],
  "fast-broken": [-1, 0, -1],
  desecration: [0, 0, -1],
  "clergy-rise": [1, 0, 0],
  defrocked: [-1, 0, -1],
  "minority-fled": [-1, 0, -1],
  "knight-order": [0, 0, 1],
  // Crime and justice (N100)
  protection: [0, -1, -1],
  "shop-smashed": [0, -1, -1],
  "went-to-watch": [0, 0, 1],
  "gaol-hunger": [-1, -1, -1],
  "stolen-seen": [0, 0, 0],
  "watch-bought": [0, 0, -1],
  swindle: [0, -1, -1],
  "captive-taken": [0, -1, -1],
  "ransom-paid": [0, 0, 0],
  "captive-rescued": [0, 1, 1],
  "captive-lost": [0, -1, -1],
  pilloried: [0, -1, 0],
  "blood-money": [0, 0, 1],
  informer: [0, 0, 0],
  "informer-unmasked": [0, -1, -1],
  "black-trade": [0, 0, 0],
  strike: [0, 0, 0],
  "guild-fine": [0, -1, -1],
  assize: [0, 0, 0],
  outlawed: [0, -1, -1],
  "outlaw-robbery": [0, -1, -1],
  "outlaw-pardoned": [1, 0, 1],
  "road-patrol": [0, 0, 0],
  // Politics and war (N101)
  "ward-sent": [-1, -1, 0],
  "ward-hostage": [-1, -1, -1],
  "ward-home": [1, 1, 0],
  "court-plot": [0, 0, 0],
  "plot-leaked": [0, -1, -1],
  "courtier-fled": [0, -1, 0],
  "plot-struck": [0, -1, -1],
  "custom-defied": [0, -1, -1],
  "envoy-sent": [0, 0, 0],
  "envoy-received": [0, 1, 1],
  "envoy-insulted": [0, -1, -1],
  "envoy-killed": [0, -1, -1],
  "campaign-speech": [0, 0, 0],
  "vote-bought": [0, 0, 0],
  "lord-feud": [0, -1, -1],
  "barn-burned": [0, -1, -1],
  "feud-settled": [0, 0, 1],
  "royal-progress": [0, 1, 1],
  "petition-heard": [0, 1, 1],
  "edict-cried": [0, 0, 0],
  moot: [0, 0, 1],
  "reeve-chosen": [0, 1, 1],
  "likeness-seen": [0, -1, 0],
  "child-recognised": [1, 1, 1],
  "child-denied": [0, -1, -1],
  "siege-sally": [0, 0, 0],
  "walls-breached": [0, -1, -1],
  "siege-terms": [0, 0, 0],
  "company-hired": [0, 0, 0],
  "company-plunder": [0, -1, -1],
  "fields-burned": [0, -1, -1],
  refugees: [0, -1, -1],
  "knight-errant": [0, 0, 1],
  "prisoners-exchanged": [0, 1, 1],
  "peace-marriage": [1, 1, 1],
  rebuilt: [0, 1, 1],
  scouted: [0, 0, 0],
  "chain-gang": [0, -1, -1],
  murrain: [0, -1, -1],
  "granary-rats": [0, -1, -1],
  "crop-blight": [0, -1, -1],
  "ox-died": [-1, -1, -1],
  "foal-born": [1, 1, 1],
  "horse-sold": [0, 0, 0],
  "horse-stolen": [-1, -1, -1],
  "horse-to-war": [0, -1, 0],
  "forest-cleared": [0, 0, 0],
  flooded: [0, -1, -1],
  "scrub-returned": [0, 0, 0],
  "land-forced": [0, -1, -1],
  "beast-wary": [0, 0, 0],
  "beast-bold": [0, -1, -1],
  "vein-found": [1, 1, 1],
  "bad-air": [-1, -1, -1],
  "wolves-at-door": [0, -1, -1],
  "beast-bite": [-1, -1, -1],
  sledding: [1, 1, 1],
  "tavern-rain": [0, 1, 1],
  "night-scare": [0, -1, -1],
  planted: [1, 1, 1],
  "orchard-bore": [1, 1, 1],
  "orchard-burned": [-1, -1, -1],
  "left-school": [1, 1, 1],
  "book-copied": [1, 1, 1],
  "book-bought": [1, 0, 0],
  "books-burned": [0, -1, -1],
  "new-way": [1, 1, 1],
  "way-taken-up": [1, 0, 0],
  "way-scorned": [0, 0, 0],
  "weapon-invented": [1, 1, 1],
  "weapon-copied": [1, 0, 0],
  "weapon-bought": [1, 1, 0],
  "secret-caught": [-1, -1, -1],
  "secret-stolen": [0, -1, -1],
  "ways-mocked": [0, 0, 0],
  "remembrance": [0, 0, 0],
  "patron-work": [1, 1, 0],
  "healer-sought": [1, 1, 1],
  "quack-harm": [0, -1, -1],
  "craze": [1, 1, 1],
  "tongue-learned": [1, 0, 0],
  "childhood-friends": [1, 1, 1],
  "childhood-enemies": [-1, -1, 0],
  "apprentice-beaten": [-1, -1, -1],
  "journeyman": [1, 0, 0],
  "masterpiece": [1, 1, 1],
  "masterpiece-failed": [-1, -1, 0],
  "letter-written": [0, 0, 0],
  "letter-opened": [0, -1, -1],
  "letter-read-aloud": [1, 1, 1],
  "map-drawn": [1, 0, 0],
  "notice-cried": [0, 0, 0],
  "notice-read": [0, 0, 0],
  "boat-sunk": [-1, -1, -1],
  "boat-robbed": [-1, -1, -1],
  "quarter-turned": [0, 0, 0],
  "eatery-opened": [1, 1, 1],
  "eatery-shut": [-1, 0, 0],
  "fine-opened": [1, 1, 1],
  "fine-shut": [-1, 0, 0],
  "ruin-retaken": [0, 0, 0],
  "stones-carted": [1, 0, 0],
  "ruin-searched": [1, 0, 0],
  "byname-earned": [1, 1, 1],
  "fashion-taken": [1, 0, 0],
  "sumptuary-fined": [-1, -1, 0],
  "neighbours-greeted": [1, 1, 1],
  "neighbours-jeered": [-1, -1, 0],
  "boundary-quarrel": [0, -1, 0],
  "boundary-fight": [-1, -1, -1],
  "town-game": [1, 1, 1],
  "refugees-welcomed": [1, 1, 1],
  "refugees-turned-away": [0, -1, -1],
  "embargo": [0, 0, 0],
  "embargo-smuggled": [1, 0, 0],
  "visit-kin": [1, 1, 1],
  "street-show": [1, 1, 1],
  "street-brawl": [-1, -1, 0],
  "child-lost": [-1, 1, 1],
  "servant-hired": [1, 0, 0],
  "servant-stole": [0, -1, -1],
  "servant-loyal": [1, 1, 1],
  "master-cruel": [-1, -1, -1],
  "childhood-fever": [-1, 0, 0],
  "came-through": [1, 0, 0],
  "lean-diet": [-1, 0, 0],
};

/** Kinds that reach the family of those involved, and how heavy for them. */
const FAMILY: Record<string, number> = { death: 7, killed: 8, kidnapped: 7, marriage: 5, birth: 6, sentence: 5, attacked: 4, arson: 5 };

/** What an event does to each side's traits, the first time they remember it: [doer, done-to, kin of the one it was done to]. */
const MARKS: Record<string, [Partial<Record<RowTrait, number>>, Partial<Record<RowTrait, number>>, Partial<Record<RowTrait, number>>]> = {
  attacked: [{ bravery: 0.02, temper: 0.01 }, { bravery: -0.02, temper: 0.02, forgiveness: -0.02 }, { temper: 0.02 }],
  "npc-fight": [{ bravery: 0.02 }, { bravery: -0.01, temper: 0.02 }, {}],
  killed: [{ temper: 0.01 }, {}, { temper: 0.03, forgiveness: -0.04, bravery: 0.01 }],
  theft: [{ honesty: -0.02, greed: 0.01 }, { greed: 0.02, forgiveness: -0.02 }, {}],
  "theft-caught": [{ honesty: 0.01 }, {}, {}],
  insulted: [{}, { temper: 0.01, pride: 0.01 }, {}],
  affront: [{}, { temper: 0.02, pride: 0.01 }, {}],
  kidnapped: [{}, { bravery: -0.03, loyalty: -0.02 }, { temper: 0.03, forgiveness: -0.02 }],
  freed: [{ bravery: 0.02 }, { loyalty: 0.03 }, {}],
  marriage: [{ temper: -0.02, loyalty: 0.01 }, { temper: -0.02, loyalty: 0.01 }, {}],
  birth: [{ ambition: 0.02, greed: 0.01 }, {}, {}],
  sentence: [{}, { honesty: 0.01, loyalty: -0.02 }, { loyalty: -0.02 }],
  arson: [{ honesty: -0.02 }, { greed: 0.01, forgiveness: -0.03, temper: 0.02 }, { forgiveness: -0.01 }],
  apology: [{ pride: -0.01 }, { forgiveness: 0.01 }, {}],
  "raid-repelled": [{ bravery: 0.03 }, {}, {}],
  // N98: who a life of the mind makes them.
  quarrel: [{ temper: 0.01 }, { temper: 0.01, forgiveness: -0.01 }, {}],
  "oath-kept": [{ honesty: 0.02, loyalty: 0.01 }, {}, {}],
  "oath-broken": [{ honesty: -0.02, loyalty: -0.02 }, { forgiveness: -0.02 }, {}],
  "friendship-broken": [{ loyalty: -0.02 }, { forgiveness: -0.03, loyalty: -0.01 }, {}],
  envy: [{ greed: 0.01, ambition: 0.01 }, {}, {}],
  madness: [{ bravery: -0.02 }, {}, {}],
  // N99: what a lived faith makes of them.
  scapegoat: [{ forgiveness: -0.02 }, { bravery: -0.02 }, {}],
  lynching: [{ forgiveness: -0.03, temper: 0.02 }, {}, { forgiveness: -0.01 }],
  defrocked: [{ honesty: -0.01, pride: -0.02 }, {}, {}],
  // N100: what crime and justice make of them.
  "watch-bought": [{ honesty: -0.02, greed: 0.01 }, {}, {}],
  "captive-taken": [{ bravery: -0.02 }, {}, {}],
  "informer-unmasked": [{}, { loyalty: -0.02, forgiveness: -0.02 }, {}],
  outlawed: [{ loyalty: -0.02 }, {}, {}],
  // N101: what politics and war make of them.
  "ward-hostage": [{ bravery: -0.02 }, {}, {}],
  "child-denied": [{ forgiveness: -0.02, loyalty: -0.02 }, {}, {}],
  "barn-burned": [{}, { forgiveness: -0.01 }, {}],
  "chain-gang": [{ loyalty: -0.02 }, {}, {}],
  raid: [{}, { bravery: -0.02, loyalty: -0.01 }, {}],
};
/** A death that wasn't natural marks the family like a killing. */
const VIOLENT_DEATH = /\((?!old-age|illness)[a-z-]+\)|killed|slain|murder|battle|raid|beast|execution/;

type Store = Pick<WorldStore, "people" | "book" | "social">;

/** How heavy a grudge against whoever killed or hurt their family is. */
export const KIN_GRUDGE = knob("people.kin_grudge", 0.35, [0, 1], "How heavy a grudge against whoever killed or hurt their family is.");

function kinOf(store: Store, r: PersonRow): string[] {
  const out = new Set<string>();
  for (const id of [r.spouse, r.mother, r.father]) if (id) out.add(id);
  for (const c of store.people.childrenOf(r.id)) out.add(c.id);
  out.delete(r.id);
  return [...out].sort();
}

/** Keep one memory; returns true if it is new (so what it does to them is applied once). */
function keep(store: Store, m: LifeMemoryRow): boolean {
  const fresh = !store.book.has(m.id);
  store.book.add(m);
  return fresh;
}

/** Remember an event: those it happened to, those who saw it, and their kin. Safe to call again for the same event (gossip re-archives it). */
export function rememberLifeEvent(store: Store, e: GameEvent): void {
  const ref = `e:${e.id}`;
  const actor = e.actor ? store.people.get(e.actor) : null;
  const target = e.target && e.target !== e.actor ? store.people.get(e.target) : null;
  if (!actor && !target) return;
  const v = VALENCE[e.kind] ?? [0, 0, 0];
  const marks = MARKS[e.kind];
  const imp = Math.max(1, Math.min(10, e.importance));
  const base = { day: e.day, kind: e.kind, ref, text: e.details };
  const alive = (r: PersonRow | null): r is PersonRow => !!r && r.death === null;

  // A death is the dead's last event: it is their family who remember it.
  const dies = e.kind === "death";
  if (alive(actor) && !dies && keep(store, { ...base, id: `${actor.id}|${ref}`, who: actor.id, about: target?.id ?? null, importance: imp, valence: v[0], source: "did" }) && marks) nudgeTraits(store.people, actor.id, marks[0]);
  if (alive(target) && keep(store, { ...base, id: `${target.id}|${ref}`, who: target.id, about: actor?.id ?? null, importance: Math.min(10, imp + 1), valence: v[1], source: "done-to" }) && marks) nudgeTraits(store.people, target.id, marks[1]);

  if (imp >= SAW_MIN()) {
    const involved = new Set([e.actor, e.target]);
    for (const w of (e.witnesses ?? []).filter((x) => !involved.has(x)).slice(0, WITNESSES())) {
      const r = store.people.get(w);
      if (alive(r)) keep(store, { ...base, id: `${r.id}|${ref}`, who: r.id, about: target?.id ?? actor?.id ?? null, importance: imp - 1, valence: v[2], source: "saw" });
    }
  }

  const family = FAMILY[e.kind];
  if (family === undefined) return;
  // Whose family it is: the dead's for a death; the one it was done to for anything else; both for a wedding.
  const subjects = dies ? [actor] : e.kind === "marriage" ? [actor, target] : e.kind === "birth" ? [actor] : [target ?? actor];
  const violent = e.kind === "killed" || (dies && VIOLENT_DEATH.test(e.details));
  for (const s of subjects) {
    if (!s) continue;
    for (const k of kinOf(store, s)) {
      if (k === e.actor || k === e.target) continue;
      const r = store.people.get(k);
      if (!alive(r)) continue;
      const fresh = keep(store, { ...base, id: `${k}|${ref}`, who: k, about: s.id, importance: family + (violent ? 1 : 0), valence: dies || v[1] < 0 ? -1 : v[1], source: "kin" });
      if (!fresh) continue;
      if (violent) {
        nudgeTraits(store.people, k, MARKS.killed![2]);
        // N80 part B: whoever did it to their family is someone they now hold it against (a killer named on a death, the doer otherwise).
        const doer = dies ? e.target : e.actor;
        if (doer && doer !== k && doer !== s.id && store.people.get(doer)) addGrievance(store, { who: k, against: doer, cause: ref, weight: KIN_GRUDGE(), day: e.day });
      }
      else if (marks) nudgeTraits(store.people, k, marks[2]);
    }
  }
}

// ---- Family memory (N80 part D) ----

/** How many of a parent's memories a child is told: their strongest. */
export const TOLD_TO_CHILD = knob("people.told_to_child", 3, [0, 12], "---- Family memory (N80 part D) ---- How many of a parent's memories a child is told: their strongest.", { int: true });
/** What a told memory weighs against the parent's own. */
export const TOLD_SHARE = knob("people.told_share", 0.6, [0, 1], "What a told memory weighs against the parent's own.");
/** A parent's memory must weigh at least this (after fading) to be worth telling. */
export const TOLD_MIN = knob("people.told_min", 3, [0, 12], "A parent's memory must weigh at least this (after fading) to be worth telling.", { int: true });

/**
 * Memories handed down: when someone dies, their grown children keep the strongest of what they remembered; when a child comes of age,
 * the strongest of each parent's. Each is a "told" memory ("Your father told you: ..."), lighter than the parent's own. What the dead
 * remembered about the child themself is not passed back to them.
 */
export function inheritMemories(store: Pick<WorldStore, "people" | "book">, step: { deaths: Array<{ id: string }>; grownUp: string[] }, day: number): number {
  let passed = 0;
  const tell = (parent: PersonRow, child: PersonRow) => {
    const word = parent.gender === "female" ? "mother" : "father";
    let told = 0;
    for (const m of store.book.strongest(parent.id, day, TOLD_TO_CHILD() + 3, day)) {
      if (told >= TOLD_TO_CHILD()) break;
      // Not what they remembered of the child, not what was told to them in turn, and only what still weighs.
      if (m.about === child.id || m.source === "inherited" || memoryWeightOn(m, day) < TOLD_MIN()) continue;
      const id = `${child.id}|told:${m.ref ?? m.id}`;
      if (store.book.has(id) || store.book.has(`${child.id}|${m.ref}`)) continue;
      store.book.add({ id, who: child.id, day, kind: m.kind, about: m.about, ref: m.ref, text: `your ${word} told you: ${m.text}`, importance: Math.round(m.importance * TOLD_SHARE() * 100) / 100, valence: m.valence, source: "inherited" });
      told++;
      passed++;
    }
  };
  for (const d of step.deaths) {
    const dead = store.people.get(d.id);
    if (!dead) continue;
    for (const c of store.people.childrenOf(d.id)) if (c.death === null && c.job !== "child") tell(dead, c);
  }
  for (const id of step.grownUp) {
    const r = store.people.get(id);
    if (!r) continue;
    for (const p of [r.mother, r.father]) {
      const parent = p ? store.people.get(p) : null;
      if (parent) tell(parent, r);
    }
  }
  return passed;
}

// ---- For the model ----

/** How many of their own life's memories a talker is told each turn. */
export const PROMPT_MEMORIES = knob("people.prompt_memories", 3, [0, 12], "---- For the model ---- How many of their own life's memories a talker is told each turn.", { int: true });

/** "From your own life you remember: ..." for a talker with a row: their strongest memories now, or null. */
export function lifeMemoryLine(store: Pick<WorldStore, "book">, id: string, day: number): string | null {
  const ms = store.book.strongest(id, day, PROMPT_MEMORIES()).filter((m) => memoryWeightOn(m, day) >= 1);
  if (ms.length === 0) return null;
  const ago = (d: number) => (day - d <= 0 ? "today" : day - d === 1 ? "yesterday" : day - d < 14 ? `${day - d} days ago` : day - d < 60 ? "some weeks ago" : "long ago");
  return `From your own life you remember: ${ms.map((m) => `${ago(m.day)}, ${m.text}.`).join(" ")}`;
}

// ---- Memories in the choice menu (N80 part B) ----

/** Days back a wrong still makes someone one of the day's choosers. */
export const WRONGED_DAYS = knob("people.wronged_days", 30, [0, 120], "---- Memories in the choice menu (N80 part B) ---- Days back a wrong still makes someone one of the day's choosers.", { int: true });
/** What a memory's weight (0..10) adds to hate or warmth toward the person it is about. */
export const MEMORY_HATE = knob("people.memory_hate", 0.08, [0, 1], "What a memory's weight (0..10) adds to hate or warmth toward the person it is about.");
export const MEMORY_WARMTH = knob("people.memory_warmth", 0.05, [0, 1], "MEMORY_WARMTH in game/people/memories.ts");

/**
 * How a person's memories make them feel toward the people they are about, for the choice menu: hate from what those people did to them
 * or their kin (bad memories they suffered), warmth from the good. Each is the sum of the memories' weights now, scaled, at most 1.
 */
export function memoryFeelings(store: Pick<WorldStore, "book">, who: string, day: number): Map<string, { hate: number; warmth: number }> {
  const out = new Map<string, { hate: number; warmth: number }>();
  for (const m of store.book.of(who)) {
    if (!m.about || m.about === who || m.day >= day) continue;
    const w = memoryWeightOn(m, day);
    if (w < 1) continue;
    const f = out.get(m.about) ?? { hate: 0, warmth: 0 };
    if (m.valence < 0 && (m.source === "done-to" || m.source === "kin" || m.source === "inherited")) f.hate = Math.min(1, f.hate + w * MEMORY_HATE());
    else if (m.valence > 0) f.warmth = Math.min(1, f.warmth + w * MEMORY_WARMTH());
    out.set(m.about, f);
  }
  return out;
}

/** A memory heavy enough to be a turn in a life: a spouse or child lost, a home burned, being carried off. */
export const SHOCK_MEMORY = knob("people.shock_memory", 7, [0, 28], "A memory heavy enough to be a turn in a life: a spouse or child lost, a home burned, being carried off.", { int: true });


// ---- The monthly review of a life (N80 part 3) ----

/** Days between a person's monthly looks back over their memory book (spread by a seeded offset); a shock brings one forward, to the next night. */
export const MONTH_DAYS = 30;
/** Memories kept as they are after a monthly review; the rest older than a month are folded into the month's chapter. */
export const KEEP_LOOSE = knob("people.keep_loose", 16, [0, 64], "Memories kept as they are after a monthly review; the rest older than a month are folded into the month's chapter.", { int: true });

export const monthDue = (id: string, day: number, offsetOf: (id: string) => number): boolean => (day + offsetOf(id)) % MONTH_DAYS === 0;

export interface MonthReview {
  moved: Partial<Record<RowTrait, number>>;
  folded: number;
}

/**
 * A person looks back over their month (code's rules; talkers are reviewed by the model, which sees the same book). What weighed on them
 * moves who they are: many wrongs suffered make them harder (quicker temper, slower to forgive, warier), a month of kindness softer, losses
 * in the family graver and braver or more afraid by their nerve, thefts tighter with coin. On a shock night the same look is taken at once,
 * at double weight. Then the loose memories older than a month, past the strongest KEEP_LOOSE, are folded into one chapter line.
 */
export function monthlyReview(store: Pick<WorldStore, "people" | "book">, who: string, day: number, shock = false): MonthReview {
  const out: MonthReview = { moved: {}, folded: 0 };
  const row = store.people.get(who);
  if (!row || row.death !== null) return out;
  const all = store.book.of(who);
  // Only what happened before today: today's memories of someone whose kin live elsewhere are written whenever that place's day runs,
  // before or after this one (a place worked out later must come to the same). A shock is yesterday's, looked back on tonight.
  const since = day - (shock ? 1 : MONTH_DAYS);
  const recent = all.filter((m) => m.day >= since && m.day < day && m.kind !== "chapter");
  const wrongs = recent.filter((m) => m.valence < 0 && (m.source === "done-to" || m.source === "kin"));
  const kind = recent.filter((m) => m.valence > 0 && m.source === "done-to");
  const losses = recent.filter((m) => m.source === "kin" && (m.kind === "death" || m.kind === "killed"));
  const thefts = wrongs.filter((m) => m.kind === "theft" || m.kind === "arson" || m.kind === "raid");
  const k = shock ? 2 : 1;
  const moves: Partial<Record<RowTrait, number>> = {};
  const add = (t: RowTrait, d: number) => (moves[t] = (moves[t] ?? 0) + d * k);
  if (wrongs.length >= 2) {
    add("temper", 0.01 * Math.min(3, wrongs.length - 1));
    add("forgiveness", -0.01 * Math.min(3, wrongs.length - 1));
  }
  if (kind.length >= 2 && wrongs.length === 0) {
    add("temper", -0.01);
    add("forgiveness", 0.01);
    add("loyalty", 0.01);
  }
  if (losses.length > 0) {
    // Grief hardens the bold and cows the timid.
    const t = traitsOfRowSafe(row);
    add("bravery", t.bravery >= 0.5 ? 0.01 : -0.01);
    add("ambition", -0.01);
  }
  if (thefts.length > 0) add("greed", 0.01);
  out.moved = Object.keys(moves).length > 0 ? nudgeTraits(store.people, who, moves) : {};

  if (!shock) {
    // Fold what is older than a month and not among the strongest into the month's chapter.
    const strong = new Set(store.book.strongest(who, day, KEEP_LOOSE(), day).map((m) => m.id));
    const old = all.filter((m) => m.kind !== "chapter" && m.day < day - MONTH_DAYS && !strong.has(m.id));
    if (old.length >= 3) {
      const top = [...old].sort((a, b) => b.importance - a.importance || (a.id < b.id ? -1 : 1));
      const bad = old.filter((m) => m.valence < 0).length;
      const good = old.filter((m) => m.valence > 0).length;
      const tone = bad > good * 2 ? "a hard stretch" : good > bad * 2 ? "a good stretch" : "an ordinary stretch";
      const from = Math.min(...old.map((m) => m.day));
      const to = Math.max(...old.map((m) => m.day));
      store.book.add({
        id: `${who}|chapter:${day}`,
        who,
        day: to,
        kind: "chapter",
        about: null,
        ref: null,
        text: `days ${from} to ${to} were ${tone}: ${top.slice(0, 2).map((m) => m.text).join("; ")}`,
        importance: Math.min(10, Math.round(top[0]!.importance * 0.8 * 100) / 100),
        valence: bad > good ? -1 : good > bad ? 1 : 0,
        source: "chapter",
      });
      store.book.forget(old.map((m) => m.id), who);
      out.folded = old.length;
    }
  }
  return out;
}

function traitsOfRowSafe(row: PersonRow): { bravery: number } {
  return { bravery: fullTraitsOf(row).bravery };
}

