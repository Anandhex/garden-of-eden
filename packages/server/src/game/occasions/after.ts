import { armiesAtField } from "../war/march.js";
import { peekDisasters, mineShut } from "../disaster/model.js";
import { bornMinute, deathOn, IN_BED } from "../people/events.js";
import { gatesShut, plagueAt } from "../epidemic/model.js";
import { peekJustice } from "../justice/state.js";
import { peekLife } from "../lifecourse/state.js";
import { FAMINE } from "../realm/economy.js";
import { inPanic } from "../reports/model.js";
import { peekBuild } from "../works/built.js";
import { siteLabel } from "../works/sites.js";
import { crewFrom, H, kinHere, raise, say, shifts, task, unit, years, type OccCtx } from "./model.js";

/**
 * What has happened to people (N122): a death, a fire, a flood, a fall in the mine, a raid, a siege, hunger, a sickness, a birth, a wedding, a
 * kidnapping, a strike, work taken on. Nobody goes on as if it hadn't: those it touches change their day, and their neighbours come.
 */
export function after(c: OccCtx): void {
  hunger(c);
  besieged(c);
  sickness(c);
  disasters(c);
  raided(c);
  deathbeds(c);
  burials(c);
  weddings(c);
  births(c);
  taken(c);
  strike(c);
  hired(c);
}

const first = (name: string): string => name.split(" ")[0]!;
/** The door of the house someone lives in (or lived in). */
const doorOf = (c: OccCtx, id: string): string | null => {
  const h = c.store?.people.get(id)?.home;
  return typeof h === "number" ? `b:${h}` : null;
};
const GRIEF: Record<string, number> = { spouse: 6, child: 5, parent: 8, sibling: 4, friend: 1 };

// ---------- a death ----------

/** Those a place loses in their beds today, while they still live (N123): they lie there until their hour, with their nearest by them, and the house is a house of mourning only after it. */
function deathbeds(c: OccCtx): void {
  if (!c.store) return;
  const mourn = peekLife(c.realm)?.mourn ?? {};
  const here = new Set(c.rows.map((r) => r.id));
  for (const dead of c.store.people.diedAt(c.s.id, c.day).slice(0, 8)) {
    const d = deathOn(c.realm, dead, c.day);
    if (!d || !IN_BED.has(d.cause) || dead.home === null) continue;
    const at = d.minute;
    const key = `deathbed:${dead.id}`;
    task(c, { key, doing: "in bed, dying", at: "in", ids: [dead.id], from: 0, to: 0, stay: [1439, 1439], post: true, wet: true });
    const kin = Object.entries(mourn).filter(([id, m]) => m.forId === dead.id && m.kind !== "friend" && here.has(id)).map(([id]) => id);
    if (kin.length === 0 || at < 6 * H) continue;
    const from = Math.max(6 * H, at - 5 * H);
    task(c, { key: `${key}:by`, doing: `sitting by ${first(dead.name)}'s bed`, at: `b:${dead.home}`, ids: kin, from, to: from + 20, stay: [at - from, at - from], post: true, wet: true });
    if (at < 21 * H) task(c, { key: `${key}:after`, doing: `weeping for ${first(dead.name)}`, at: "in", ids: kin, from: at + 1, to: at + 1, stay: [3 * H, 5 * H], post: true, wet: true });
  }
}

function burials(c: OccCtx): void {
  const { store, day, s, realm } = c;
  const mourn = peekLife(realm)?.mourn ?? {};
  const here = new Set(c.rows.map((r) => r.id));
  let n = 0;
  for (const e of [...(store?.eventsAt(s.id, day, ["funeral"]) ?? []), ...(store?.eventsAt(s.id, day - 1, ["funeral"]) ?? [])]) {
    const dead = store!.people.get(e.actor);
    if (!dead) continue;
    const at = Math.max(9, Math.min(16, e.hour)) * H + Math.floor(unit(c, "burial", e.actor) * 50);
    // Nobody is in the ground within hours of dying: the body is washed and watched overnight, and carried out the next day.
    const died = deathOn(realm, dead, e.day);
    if (e.day + (died && died.minute > at - 4 * H ? 1 : 0) !== day || n++ >= 5) continue;
    const kin = Object.entries(mourn).filter(([id, m]) => m.forId === e.actor && here.has(id)).map(([id]) => id);
    const door = doorOf(c, e.actor);
    const key = `burial:${e.actor}`;
    const diggers = crewFrom(c, key, 2);
    task(c, { key: `${key}:dig`, doing: `digging ${dead.name}'s grave`, at: "temple", hold: "pick", ids: diggers, from: at - 190, to: at - 150, stay: [90, 130], post: true });
    if (kin.length > 0) {
      task(c, { key: `${key}:wake`, doing: `sitting with ${first(dead.name)}'s body`, at: door ?? "in", ids: kin, from: 6 * H, to: 8 * H, stay: [Math.max(60, at - 8.5 * H), Math.max(70, at - 8 * H)], post: true, wet: true });
      task(c, { key: `${key}:kin`, doing: `burying ${dead.name}`, at: "temple", ids: kin, from: at - 28, to: at - 28, stay: [90, 110], together: "all", post: true, wet: true });
    }
    // Four carry them to the churchyard from their own door (N123), the first with the bier.
    if (door) {
      const four = crewFrom(c, `${key}:bearers`, 6 + kin.length).filter((id) => !kin.includes(id) && !diggers.includes(id)).slice(0, 4);
      const out = { at: door, from: at - 75, to: at - 75, stay: [44, 44] as [number, number], together: "all" as const, post: true, wet: true };
      const go = { at: "temple", from: at - 30, to: at - 30, stay: [80, 80] as [number, number], together: "all" as const, post: true, wet: true };
      if (four.length > 0) {
        task(c, { ...out, key: `${key}:fetch`, doing: `come to carry ${first(dead.name)}`, ids: four });
        task(c, { ...go, key: `${key}:bear`, doing: `carrying ${first(dead.name)}'s body to the grave`, hold: "bier", ids: four.slice(0, 1) });
        if (four.length > 1) task(c, { ...go, key: `${key}:bear`, doing: `carrying ${first(dead.name)}'s body to the grave`, ids: four.slice(1) });
      }
    }
    // The better known they were, the more come; neighbours always do.
    const known = ["noble", "royal", "gentry", "clergy"].includes(dead.cls) || Math.abs(dead.renown ?? 0) > 20 ? 0.35 : 0.08;
    task(c, { key: `${key}:come`, doing: `at the burying of ${dead.name}`, at: "temple", from: at - 20, to: at + 5, stay: [45, 80], ages: [8, 99], share: known, post: true, not: ["guard", "slave", "innkeeper"] });
    if (door) task(c, { key: `${key}:call`, doing: `calling on ${first(dead.name)}'s family with a dish`, at: door, hold: "bowl", from: at + 100, to: Math.min(19 * H, at + 260), stay: [30, 75], share: 0.06 });
    say(c, [`They bury ${dead.name} today.`, "I'll come. I've my black to find."]);
  }
  // The days after: the nearest keep to the house, and stand at the grave now and then for as long as they mourn.
  for (const r of c.rows) {
    const m = mourn[r.id];
    if (!m || m.until <= day || m.since >= day) continue;
    const gone = day - m.since;
    if (gone <= (GRIEF[m.kind] ?? 2)) task(c, { key: `mourn:${r.id}:${day}`, doing: `keeping to the house, mourning ${m.for}`, at: "in", ids: [r.id], from: 7 * H, to: 9 * H, stay: [gone <= 2 ? 7 * H : 3 * H, gone <= 2 ? 10 * H : 5 * H], post: true, wet: true });
    else if (unit(c, "grave", r.id, day) < 0.16) task(c, { key: `grave:${r.id}:${day}`, doing: `at ${m.for}'s grave`, at: "temple", ids: [r.id], from: 8 * H, to: 17 * H, stay: [20, 60], post: true });
  }
}

// ---------- weddings and births ----------

function weddings(c: OccCtx): void {
  const { store, day, s, realm } = c;
  let n = 0;
  for (const e of store?.eventsAt(s.id, day, ["wedding-feast"]) ?? []) {
    const two = [e.actor, e.target].filter((id) => c.rows.some((r) => r.id === id));
    if (two.length < 2 || n++ >= 4) continue;
    const [a, b] = two.map((id) => store!.people.get(id)!.name);
    const door = doorOf(c, two[0]!);
    const key = `wedding:${e.actor}`;
    const kin = [...new Set(two.flatMap((id) => kinHere(c, id).map((r) => r.id)))].filter((id) => !two.includes(id));
    const vows = Math.round(9.5 * H + unit(c, key) * 3.5 * H);
    const feast = vows + 90;
    task(c, { key: `${key}:dress`, doing: "dressing for their wedding", at: "in", ids: two, from: 7 * H, to: 7.5 * H, stay: [60, 100], post: true, wet: true });
    task(c, { key: `${key}:vows`, doing: `being married, ${first(a!)} and ${first(b!)}`, at: "temple", ids: two, from: vows, to: vows, stay: [60, 60], together: "all", post: true, wet: true });
    if (kin.length > 0) {
      task(c, { key: `${key}:cook`, doing: "cooking for the wedding", at: "home", hold: "bowl", ids: kin, from: 6.5 * H, to: 7.5 * H, stay: [70, 120], post: true });
      task(c, { key: `${key}:kin`, doing: `at ${first(a!)} and ${first(b!)}'s wedding`, at: "temple", ids: kin, from: vows - 15, to: vows, stay: [70, 80], post: true, wet: true });
    }
    task(c, { key: `${key}:see`, doing: `at ${first(a!)} and ${first(b!)}'s wedding`, at: "temple", from: vows - 15, to: vows + 10, stay: [45, 65], ages: [6, 99], share: 0.08, post: true, not: ["guard", "slave", "innkeeper"] });
    if (!door) continue;
    const crew = crewFrom(c, key, 3);
    raise(c, { id: key, kind: "trestles", spot: door, crew, up: shifts(realm, key, day, day, 70, [7 * H, Math.max(7 * H + 1, vows - 100)]), down: shifts(realm, `${key}:down`, day + 1, day + 1, 40, [8 * H, 9 * H]) });
    task(c, { key: `${key}:feast`, doing: "at their own wedding feast", at: door, hold: "mug", ids: [...two, ...kin], from: feast, to: feast + 20, stay: [4 * H, 7 * H], post: true });
    task(c, { key: `${key}:guests`, doing: `at the wedding feast of ${first(a!)} and ${first(b!)}`, at: door, hold: "mug", from: feast + 10, to: feast + 180, stay: [80, 260], ages: [6, 99], share: 0.09, post: true, not: ["guard", "slave", "innkeeper"] });
    say(c, [`${first(a!)} and ${first(b!)} are wed today!`, "And there's ale, they say."]);
  }
  // Yesterday's tables come down.
  for (const e of store?.eventsAt(s.id, day - 1, ["wedding-feast"]) ?? []) {
    const door = doorOf(c, e.actor);
    const key = `wedding:${e.actor}`;
    if (door && n++ < 6) raise(c, { id: key, kind: "trestles", spot: door, crew: crewFrom(c, key, 3), up: [{ day: day - 1, from: 8 * H, to: 9 * H }], down: shifts(realm, `${key}:down`, day, day, 40, [8 * H, 9 * H]) });
  }
}

function births(c: OccCtx): void {
  const { store, day, s, realm } = c;
  let n = 0;
  for (let d = 0; d <= 3; d++) for (const e of store?.eventsAt(s.id, day - d, ["birth"]) ?? []) {
    // The child is one of the two on it.
    const child = [e.actor, e.target].map((id) => store!.people.get(id)).find((r) => r && years(r, day) < 1 && r.death === null);
    if (!child || n++ >= 6) continue;
    const parents = [child.mother, child.father].filter((id): id is string => !!id);
    // Until its hour there is no child yet (N123): a labour, and a father told to wait outside.
    const hour = d === 0 ? bornMinute(realm, child.id, day) : 0;
    if (hour > 6 * H) {
      const from = Math.max(5 * H, hour - 6 * H);
      if (child.mother) task(c, { key: `labour:${child.id}`, doing: "in labour", at: "in", ids: [child.mother], from: Math.min(from, 6 * H), to: Math.min(from, 6 * H), stay: [hour - Math.min(from, 6 * H), hour - Math.min(from, 6 * H)], post: true, wet: true });
      if (child.father) task(c, { key: `labour:${child.id}:wait`, doing: "walking up and down outside, waiting on the birth", at: "home", ids: [child.father], from, to: from, stay: [hour - from, hour - from], post: true, wet: true });
      if (hour < 21 * H) task(c, { key: `born:${child.id}:${day}`, doing: `at home with little ${first(child.name)}`, at: "in", ids: parents, from: hour + 1, to: hour + 1, stay: [3 * H, 8 * H], post: true, wet: true });
      continue;
    }
    task(c, { key: `born:${child.id}:${day}`, doing: `at home with little ${first(child.name)}`, at: "in", ids: parents, from: 7 * H, to: 9 * H, stay: d < 2 ? [7 * H, 9 * H] : [3 * H, 5 * H], post: true, wet: true });
    const door = doorOf(c, child.id);
    if (d > 0 && door) task(c, { key: `see:${child.id}:${day}`, doing: `calling to see little ${first(child.name)}`, at: door, hold: "basket", from: 10 * H, to: 17 * H, stay: [25, 70], share: 0.03 });
  }
  for (const r of c.rows) {
    if (!r.expecting) continue;
    const due = (JSON.parse(r.expecting) as { due?: number }).due;
    if (due !== undefined && due - day <= 2) task(c, { key: `near:${r.id}:${day}`, doing: "resting, her time being near", at: "in", ids: [r.id], from: 8 * H, to: 9 * H, stay: [7 * H, 9 * H], post: true, wet: true });
  }
}

// ---------- fire, flood, the mine, a raid ----------

function disasters(c: OccCtx): void {
  const { realm, s, day } = c;
  for (const x of peekDisasters(realm)?.list ?? []) {
    if (x.site !== s.id) continue;
    const gone = day - x.day;
    const key = `${x.id}:${day}`;
    if (x.kind === "fire" && (x.burned?.length ?? 0) > 0 && gone >= 0 && gone <= 6 && x.ended !== undefined) {
      const lots = x.burned!.slice(0, 6);
      if (gone <= 1) task(c, { key: `${key}:own`, doing: "picking through what is left of their home", at: "home", homes: lots, from: 7 * H, to: 9 * H, stay: [3 * H, 7 * H], ages: [8, 99], post: true, wet: true });
      lots.forEach((b, k) => {
        const crew = crewFrom(c, `${x.id}:${b}`, 3);
        task(c, { key: `${key}:clear${k}`, doing: gone <= 3 ? "clearing burned timber" : "raising a new roof after the fire", at: `b:${b}`, hold: gone <= 3 ? "sack" : "plank", ids: crew, from: 7.5 * H, to: 9.5 * H, stay: [5 * H, 8 * H], post: true });
      });
      if (gone <= 2) {
        task(c, { key: `${key}:help`, doing: "helping those who were burned out", at: `b:${lots[0]!}`, hold: "basket", from: 8 * H, to: 16 * H, stay: [50, 150], share: 0.14 });
        say(c, [x.arson ? "They say it was set." : "One spark. That's all it takes.", "I've sent them blankets."]);
      }
    } else if (x.kind === "flood") {
      if (x.ended === undefined || x.ended > day) {
        task(c, { key: `${key}:bank`, doing: "carrying earth and sacks to the water", at: "gate", hold: "sack", from: 6.5 * H, to: 12 * H, stay: [2 * H, 5 * H], ages: [14, 60], share: 0.35, wet: true });
        task(c, { key: `${key}:lift`, doing: "carrying their things up out of the wet", at: "home", hold: "chest", from: 7 * H, to: 15 * H, stay: [50, 140], one: true, share: 0.6, wet: true });
        say(c, ["Is it still rising?", "It was at my step this morning."]);
      } else if (day - x.ended <= 4) task(c, { key: `${key}:mud`, doing: "shovelling the mud out of the house", at: "home", hold: "pick", from: 7.5 * H, to: 13 * H, stay: [80, 240], one: true, share: 0.6 });
    } else if (x.kind === "collapse" && x.ended === undefined) {
      const kin = [...new Set((x.trapped ?? []).filter((id) => !(x.rescued ?? []).includes(id)).flatMap((id) => kinHere(c, id).map((r) => r.id)))].slice(0, 40);
      const diggers = crewFrom(c, key, 2);
    task(c, { key: `${key}:dig`, doing: "digging for the trapped miners", at: "work", hold: "pick", jobs: ["miner", "labourer"], from: 5 * H, to: 7 * H, stay: [9 * H, 13 * H], wet: true });
      if (kin.length > 0) task(c, { key: `${key}:wait`, doing: "waiting for word from the mine", at: "gate", ids: kin, from: 6 * H, to: 8 * H, stay: [6 * H, 11 * H], post: true, wet: true });
      say(c, ["Any word from the mine?", "They heard knocking. That's all."]);
    }
  }
  if (mineShut(realm, s.id, day) && !(peekDisasters(realm)?.list ?? []).some((x) => x.site === s.id && x.kind === "collapse" && x.ended === undefined)) c.out.shut.push("mine");
}

function raided(c: OccCtx): void {
  const { store, s, day } = c;
  for (let d = 1; d <= 3; d++) {
    if ((store?.eventsAt(s.id, day - d, ["raid"]) ?? []).length === 0 && (s.works?.raids ?? []).every((x) => x !== day - d)) continue;
    task(c, { key: `raid:${day}:mend`, doing: "mending what the raiders broke", at: "home", hold: "hammer", from: 8 * H, to: 14 * H, stay: [60, 200], one: true, share: 0.35 });
    task(c, { key: `raid:${day}:watch`, doing: "standing watch with the guards", at: "gate", hold: "spear", from: 17 * H, to: 20 * H, stay: [2 * H, 4 * H], gender: "male", ages: [16, 50], share: 0.1 });
    task(c, { key: `raid:${day}:guard`, doing: "on a double watch after the raid", at: "gate", hold: "spear", jobs: ["guard"], from: 15 * H, to: 18 * H, stay: [4 * H, 6 * H], share: 0.6, post: true, wet: true });
    say(c, ["They got the lock off in one blow.", "I sleep with an axe now."]);
    return;
  }
  if (inPanic(c.realm, s.id, day)) task(c, { key: `panic:${day}`, doing: "barring the shutters before dark", at: "home", hold: "plank", from: 16 * H, to: 18.5 * H, stay: [15, 40], one: true, share: 0.7, wet: true });
}

// ---------- a siege, hunger, a sickness ----------

function besieged(c: OccCtx): void {
  const foes = armiesAtField(c.realm, c.s.id).filter((a) => a.side === "attackers");
  if (foes.length === 0) return;
  // Nobody goes out to the fields with an army camped on them.
  c.out.shut.push("gate");
  const crew = crewFrom(c, `siege:${foes[0]!.id}`, Math.max(4, Math.round(c.rows.length / 15)));
  if (crew.length > 0) task(c, { key: `siege:${c.day}:wall`, doing: "carrying stones to the defenders", at: "gate", hold: "sack", ids: crew, from: 7 * H, to: 9 * H, stay: [4 * H, 8 * H], post: true, wet: true });
  task(c, { key: `siege:${c.day}:bandage`, doing: "tearing linen for bandages", at: "temple", hold: "basket", from: 9 * H, to: 14 * H, stay: [60, 180], share: 0.1 });
  task(c, { key: `siege:${c.day}:pray`, doing: "praying for the siege to lift", at: "temple", from: 9 * H, to: 18 * H, stay: [20, 60], share: 0.12, post: true, not: ["guard", "slave"], wet: true });
  say(c, ["Their fires go all round the hill.", "Don't look at them."], ["How long will the grain last?", "Longer than they will. I hope."]);
}

function hunger(c: OccCtx): void {
  if (c.s.food >= FAMINE() + 8) return;
  const bad = c.s.food < FAMINE();
  task(c, { key: `hunger:${c.day}:queue`, doing: "queuing for bread", at: "market", hold: "basket", from: 5.5 * H, to: 9 * H, stay: [60, bad ? 220 : 130], one: true, share: bad ? 0.9 : 0.5, wet: true });
  task(c, { key: `hunger:${c.day}:forage`, doing: "searching the fields for anything to eat", at: "fields", hold: "basket", from: 9 * H, to: 15 * H, stay: [90, 240], ages: [8, 70], share: bad ? 0.35 : 0.12 });
  say(c, ["There was no bread by the time I got there.", "There's never any bread."]);
}

function sickness(c: OccCtx): void {
  const share = plagueAt(c.realm, c.s.id);
  if (gatesShut(c.realm, c.s.id, c.day)) {
    c.out.shut.push("gate");
    task(c, { key: `shut:${c.day}`, doing: "staying indoors, for fear of the sickness", at: "in", from: 8 * H, to: 13 * H, stay: [3 * H, 6 * H], share: 0.6, ages: [6, 99], not: ["guard", "priest", "acolyte", "herbalist"], wet: true });
    say(c, ["Don't come any closer.", "I wasn't going to."]);
  }
  if (share > 0.04) task(c, { key: `sick:${c.day}:nurse`, doing: "going round the sick with broth", at: "square", hold: "bowl", from: 8 * H, to: 15 * H, stay: [70, 200], share: 0.05, jobs: ["priest", "acolyte", "herbalist", "washer", "servant"], ages: [16, 99] });
}

// ---------- the taken, the striking, the hired ----------

function taken(c: OccCtx): void {
  if (!c.store) return;
  let n = 0;
  for (const r of c.store.people.loadSite(c.s.id, "full") as import("../../store/peopleStore.js").PersonRow[]) {
    if (!r.captive || r.death !== null || n >= 4) continue;
    const kin = kinHere(c, r.id).map((k) => k.id);
    if (kin.length === 0) continue;
    n++;
    task(c, { key: `taken:${r.id}:${c.day}`, doing: `asking after ${r.name}, who was taken`, at: unit(c, "ask", r.id, c.day) < 0.5 ? "hall" : "gate", ids: kin, from: 8.5 * H, to: 15 * H, stay: [40, 130], post: true });
    say(c, [`Still no word of ${first(r.name)}?`, "None. They want silver."]);
  }
}

function strike(c: OccCtx): void {
  const x = peekJustice(c.realm)?.places[c.s.id]?.strike;
  if (!x || x.until <= c.day) return;
  task(c, { key: `strike:${c.day}`, doing: `standing out with ${x.name}`, at: "stage:strike", hold: "staff", faction: x.guild, from: 8 * H, to: 10.5 * H, stay: [3 * H, 6.5 * H], post: true });
  task(c, { key: `strike:${c.day}:idle`, doing: "at the inn, not working", at: "inn", faction: x.guild, from: 14 * H, to: 16 * H, stay: [90, 200], post: true, wet: true });
}

/** The hands at a building site are the ones who took the work on, not whoever is passing. */
function hired(c: OccCtx): void {
  (peekBuild(c.realm)?.sites ?? [])
    .filter((x) => x.site === c.s.id)
    .slice(0, 6)
    .forEach((x, k) => {
      if (x.stopped || x.crew.length === 0) return;
      task(c, { key: `site:${x.id}:${c.day}`, doing: `building ${siteLabel(x)}`, at: `stage:site${k}`, hold: k % 2 ? "plank" : "hammer", ids: [...x.crew], from: 6.5 * H, to: 8 * H, stay: [7.5 * H, 9.5 * H], post: true });
    });
}
