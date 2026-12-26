import { seasonDay, type CrowdDay } from "@garden-of-eden/shared";
import { config } from "../../config.js";
import { LEARN, peekLearning } from "../learning/state.js";
import { pupilsOf } from "../learning/schools.js";
import { WOUND_WORDS, peekLife } from "../lifecourse/state.js";
import { oreCarter } from "../road/ore.js";
import { peekMind } from "../mind/state.js";
import { SICK_KIND, type SickData } from "../pleas/model.js";
import { peekStatecraft } from "../statecraft/state.js";
import { seasonDays, seasonOf, weatherAtSite } from "../weather.js";
import { shortToday } from "../table/larder.js";
import { fineShops } from "../fine/view.js";
import { tablesToday } from "../table/view.js";
import { H, kinHere, say, task, unit, years, type OccCtx } from "./model.js";

/**
 * The ordinary round (N122): farm work by the season, the harvest that takes every hand, washing day, the animals, school, the soup line, the
 * friends an evening is spent with, and those who are held or hurt.
 */
export function daily(c: OccCtx): void {
  c.out.farm = farmWork(c);
  held(c);
  atTheirEvents(c);
  school(c);
  harvest(c);
  hurt(c);
  sick(c);
  helped(c);
  moot(c);
  watchDoubled(c);
  deliveries(c);
  chores(c);
  company(c);
  tables(c);
  const homes = shortToday(c.realm, c.s.id, c.day);
  if (homes) c.out.homes = homes;
}

/** Who can be spared from a household's day to cook and serve. */
const TIED = new Set(["guard", "knight", "priest", "acolyte", "innkeeper", "server", "slave", "child", "beggar"]);

/** The eating places (N127): one of the house cooks in the morning, and two serve at dinner and in the evening. */
function tables(c: OccCtx): void {
  const fine = fineShops(c.realm, c.s.id);
  if (fine.length > 0) c.out.fine = fine.map((x) => x.b);
  const today = tablesToday(c.realm, c.s.id);
  if (!today) return;
  c.out.tables = today;
  for (const t of today.at) {
    const ids = c.rows.filter((r) => r.home === t.b && !TIED.has(r.job) && years(r, c.day) >= 14 && years(r, c.day) < 75).sort((a, b) => a.born_day - b.born_day || (a.id < b.id ? -1 : 1)).slice(0, 2).map((r) => r.id);
    if (ids.length === 0) continue;
    const key = `table:${c.s.id}:${t.b}`;
    task(c, { key: `${key}:cook`, doing: `cooking for ${t.name}`, at: "in", ids: ids.slice(0, 1), from: 9 * H, to: 10 * H, stay: [80, 100], wet: true });
    task(c, { key: `${key}:noon`, doing: `serving at ${t.name}`, at: `b:${t.b}`, hold: "bowl", ids, from: 11.5 * H, to: 11.75 * H, stay: [130, 160], wet: true });
    task(c, { key: `${key}:eve`, doing: `serving at ${t.name}`, at: `b:${t.b}`, hold: "mug", ids, from: 17.75 * H, to: 18.25 * H, stay: [170, 220], wet: true });
  }
}

/** What the land wants doing, week by week through the year. */
export function farmWork(c: Pick<OccCtx, "realm" | "s" | "day">): NonNullable<CrowdDay["farm"]> {
  const season = seasonOf(c.day);
  const part = seasonDay(c.day, config.daysPerYear) / seasonDays();
  const snow = weatherAtSite(c.realm, c.s.id, c.day) === "snow";
  if (season === "spring") return { work: part <= 0.4 ? ["ploughing", "breaking clods", "carting dung to the fields"] : part <= 0.75 ? ["sowing the spring corn", "harrowing the seed in", "scaring the birds off the seed"] : ["weeding the young corn", "mending the hedges", "helping the ewes lamb"] };
  if (season === "summer") return { work: part <= 0.35 ? ["weeding the corn", "shearing the sheep"] : part <= 0.75 ? ["mowing the hay", "turning the hay", "raking and stacking the hay"] : ["reaping the first corn", "hoeing the beans"] };
  if (season === "autumn") return { work: part <= 0.6 ? ["reaping", "binding the sheaves", "carting the sheaves home"] : ["ploughing the stubble", "sowing the winter corn", "gathering in the apples", "digging the roots"] };
  return { work: ["threshing in the barn", "mending tools", "feeding the beasts their hay", "patching harness"], ...(snow || part > 0.3 ? { yard: true } : {}) };
}

function harvest(c: OccCtx): void {
  const season = seasonOf(c.day);
  const part = seasonDay(c.day, config.daysPerYear) / seasonDays();
  if (!c.rows.some((r) => r.job === "farmer")) return;
  const corn = season === "autumn" && part <= 0.6;
  const hay = season === "summer" && part > 0.35 && part <= 0.75;
  if (!corn && !hay) return;
  const doing = corn ? "helping bring the harvest in" : "helping turn the hay";
  const homes = [...new Set(c.rows.filter((r) => r.job === "farmer" && r.home !== null).map((r) => r.home!))];
  // The farmers' own households first, down to the children; then whoever will work for a day's pay.
  task(c, { key: `harvest:${c.day}:own`, doing, at: "fields", hold: "sack", homes, not: ["farmer"], ages: [8, 70], share: corn ? 0.8 : 0.5, from: 7 * H, to: 9 * H, stay: [4 * H, 8 * H] });
  task(c, { key: `harvest:${c.day}:hired`, doing, at: "fields", hold: "sack", jobs: ["labourer", "porter", "washer", "weaver"], share: corn ? 0.35 : 0.15, from: 6.5 * H, to: 8.5 * H, stay: [6 * H, 9 * H] });
  if (corn) say(c, ["If the weather holds a week we'll have it all in.", "Don't say it out loud."]);
}

function chores(c: OccCtx): void {
  // A place washes on one day of the week, when it is dry enough to hang anything out.
  if (c.day % 7 === Math.floor(unit(c, "washing-day") * 7)) task(c, { key: `wash:${c.day}`, doing: "washing the household's linen", at: "square", hold: "basket", from: 7.5 * H, to: 12 * H, stay: [70, 170], one: true, share: 0.8 });
  const beasts = [...new Set(c.rows.filter((r) => (r.job === "farmer" || r.cls === "serf") && r.home !== null).map((r) => r.home!))];
  if (beasts.length > 0) {
    task(c, { key: `beasts:${c.day}:am`, doing: "feeding the hens and the pig", at: "home", hold: "bucket", homes: beasts, one: true, ages: [8, 99], from: 5.75 * H, to: 7 * H, stay: [15, 35], wet: true });
    task(c, { key: `beasts:${c.day}:pm`, doing: "shutting the animals in for the night", at: "home", hold: "bucket", homes: beasts, one: true, ages: [8, 99], from: 18 * H, to: 19.5 * H, stay: [15, 30], wet: true });
  }
  task(c, { key: `chores:${c.day}`, doing: "about the household chores", at: "home", hold: "bucket", ages: [8, 13], share: 0.35, from: 13 * H, to: 16 * H, stay: [30, 90] });
}

/** What a trade is brought, and where it is fetched from. */
const SUPPLIES: Partial<Record<string, readonly [goods: string, from: "gate" | "market"]>> = {
  smith: ["charcoal", "gate"], carpenter: ["timber", "gate"], potter: ["clay", "gate"], baker: ["flour", "market"], innkeeper: ["barrels of ale", "market"], weaver: ["wool", "market"], tailor: ["cloth", "market"], cobbler: ["hides", "market"], merchant: ["bales", "gate"], stallholder: ["crates", "gate"],
};
/** What any house sends for now and then. */
const HOUSEHOLD = ["firewood", "a sack of meal", "a barrel of small beer", "straw for the beds"] as const;
const ROUNDS = 4;
/** Porters whose loads are followed from door to door; in a great city the rest haul as they always have. */
const PORTERS = 40;

/** The porters' rounds (N123): each load taken on at the gate or the market and pushed on a handcart to the door of whoever sent for it, at their workshop, their house or their stall. */
function deliveries(c: OccCtx): void {
  // One of them drives out to the mine at noon and brings the day's ore home (road/commute.ts has them on the road).
  const carter = (c.s.buildings.mine ?? 0) > 0 && !c.out.shut.includes("mine") && c.rows.some((r) => r.job === "miner") ? oreCarter(c.rows, c.day) : undefined;
  if (carter) task(c, { key: `ore:${c.day}`, doing: "fetching the day's ore from the mine", at: "out", ids: [carter.id], from: 12 * H, to: 13 * H, stay: [4 * H, 4 * H] });
  const porters = c.rows.filter((r) => r.job === "porter" && r !== carter && years(r, c.day) >= 14 && years(r, c.day) < 65).sort((a, b) => (a.id < b.id ? -1 : 1)).slice(0, PORTERS);
  if (porters.length === 0) return;
  const doors = new Set<string>();
  const wants = c.rows
    .filter((r) => years(r, c.day) >= 14 && r.job !== "porter")
    .map((r) => ({ r, k: unit(c, "wants", r.id, c.day), trade: SUPPLIES[r.job] }))
    // The trades first; then households, one in ten a day.
    .filter((x) => x.trade || x.k < 0.1)
    .sort((a, b) => Number(!a.trade) - Number(!b.trade) || a.k - b.k || (a.r.id < b.r.id ? -1 : 1))
    .flatMap(({ r, k, trade }) => {
      const door = trade && r.work?.startsWith("front:") ? `b:${r.work.slice(6)}` : trade && r.work === "zone:market" ? "market" : r.home !== null ? `b:${r.home}` : null;
      if (!door || (door !== "market" && doors.has(door))) return [];
      doors.add(door);
      const [goods, from] = trade ?? [HOUSEHOLD[Math.floor(unit(c, "house-wants", r.id, c.day) * HOUSEHOLD.length)]!, "gate" as const];
      // What is wanted at the market comes in by the gate.
      return [{ r, k, door, goods, from: door === "market" ? ("gate" as const) : from }];
    })
    .slice(0, porters.length * ROUNDS);
  wants.forEach(({ r, k, door, goods, from }, i) => {
    const porter = porters[i % porters.length]!;
    const round = Math.floor(i / porters.length);
    const at = Math.round((8 + round * 2.1 + k * 0.5 + unit(c, "round", porter.id, c.day) * 0.4) * H);
    const key = `load:${c.day}:${porter.id}:${round}`;
    task(c, { key, doing: `loading ${goods} for ${r.name}`, at: from, hold: "handcart", ids: [porter.id], from: at, to: at, stay: [32, 38] });
    task(c, { key: `${key}:to`, doing: `bringing ${goods} to ${r.name}`, at: door, hold: "handcart", ids: [porter.id], from: at + 40, to: at + 40, stay: [40, 55] });
  });
}

// ---------- where they are known to be ----------

/** In the cell until their time is served. */
function held(c: OccCtx): void {
  if (!c.store) return;
  const ids = c.store.records.open<{ until: number }>("jail", (j) => j.site === c.s.id && j.data.until > c.day).map((j) => j.a).filter((id): id is string => !!id);
  if (ids.length > 0) task(c, { key: `held:${c.day}`, doing: "held in the gaol", at: "gaol", ids, from: 0, to: 0, stay: [1439, 1439], post: true, wet: true });
}

/** Whoever something happened to today at an hour of its own was there for it: the winner at the games, the gamblers at their table. */
function atTheirEvents(c: OccCtx): void {
  const { store, s, day } = c;
  for (const e of store?.eventsAt(s.id, day, ["contest", "gamble", "cheat-caught", "courtship"]) ?? []) {
    const ids = [e.actor, e.target].filter((id) => id && c.rows.some((r) => r.id === id));
    if (ids.length === 0) continue;
    const inn = e.kind === "gamble" || e.kind === "cheat-caught";
    task(c, { key: `at:${e.id}`, doing: inn ? "at the tables in the inn" : e.kind === "contest" ? "at the games" : "dancing", at: inn ? "inn" : "square", ids, from: Math.max(0, e.hour * H - 20), to: e.hour * H, stay: [70, 140], together: "all", post: true });
  }
}

function school(c: OccCtx): void {
  const le = peekLearning(c.realm)?.places[c.s.id];
  // No school on a holy day, at harvest, or in a storm.
  if (!le?.school || (seasonOf(c.day) === "autumn" && seasonDay(c.day, config.daysPerYear) / seasonDays() <= 0.6)) return;
  const kids = c.rows.filter((r) => years(r, c.day) >= LEARN.schoolAge() && years(r, c.day) < LEARN.schoolEnd());
  const ids = pupilsOf(c.realm, kids, le.school.pupils).map((r) => r.id);
  if (ids.length > 0) task(c, { key: `school:${c.day}`, doing: "at school", at: "stage:school", hold: "book", ids, from: 8 * H, to: 8.5 * H, stay: [3 * H, 3.5 * H], post: true });
}

/** A lasting wound: no heavy work, and a rest in the day. */
function hurt(c: OccCtx): void {
  const wounds = peekLife(c.realm)?.wounds ?? {};
  const heavy = new Set(["labourer", "porter", "miner", "farmer", "smith", "carpenter", "guard"]);
  for (const r of c.rows) {
    const w = wounds[r.id]?.find((x) => x !== "scar");
    if (!w) continue;
    if (w === "blind") task(c, { key: `hurt:${r.id}:${c.day}`, doing: "sitting at the door, being blind", at: "home", ids: [r.id], from: 8 * H, to: 10 * H, stay: [6 * H, 9 * H], post: true });
    else if (heavy.has(r.job)) task(c, { key: `hurt:${r.id}:${c.day}`, doing: `resting; ${WOUND_WORDS[w]} makes a long day hard`, at: "home", ids: [r.id], from: 12.5 * H, to: 14 * H, stay: [80, 180], post: true });
  }
}

/** The seriously ill keep their beds, one of the house sits up with them, and those who can walk wait at the healer's door. */
function sick(c: OccCtx): void {
  const ill = c.store?.records.listAt<SickData>(SICK_KIND, c.s.id, (r) => r.ended === null) ?? [];
  if (ill.length === 0) return;
  for (const x of ill.slice(0, 20)) {
    const r = c.rows.find((p) => p.id === x.a);
    if (!r) continue;
    task(c, { key: `${x.id}:bed:${c.day}`, doing: "ill in bed", at: "in", ids: [r.id], from: 5.5 * H, to: 6 * H, stay: [16 * H, 17 * H], post: true, wet: true });
    const kin = kinHere(c, r.id).filter((p) => p.home === r.home && years(p, c.day) >= 14);
    const nurse = kin[Math.floor(unit(c, "nurse", x.id, c.day) * kin.length)];
    if (nurse) task(c, { key: `${x.id}:nurse:${c.day}`, doing: `nursing ${r.name.split(" ")[0]}`, at: "in", ids: [nurse.id], from: 7 * H, to: 10 * H, stay: x.data.grave ? [6 * H, 9 * H] : [2 * H, 4 * H], post: true, wet: true });
  }
  const healer = c.rows.find((r) => r.id === peekLearning(c.realm)?.places[c.s.id]?.healer?.id);
  if (!healer || healer.home === null) return;
  task(c, { key: `healer:${c.day}`, doing: "seeing to the sick", at: `b:${healer.home}`, hold: "bottle", ids: [healer.id], from: 7.5 * H, to: 9 * H, stay: [3 * H, 5 * H], post: true, wet: true });
  task(c, { key: `healer:${c.day}:queue`, doing: "waiting for the healer", at: `b:${healer.home}`, from: 8 * H, to: 11.5 * H, stay: [30, 100], ages: [5, 99], share: Math.min(0.03, (ill.length + 2) / Math.max(1, c.rows.length)), wet: true });
}

/** The poor of the place go for the almshouse's soup, and someone ladles it. */
function helped(c: OccCtx): void {
  const pl = peekLife(c.realm)?.places[c.s.id];
  if (!pl?.almshouse || pl.poor.length === 0) return;
  const at = Math.round((10.5 + unit(c, "soup", c.day) * 2) * H);
  task(c, { key: `soup:${c.day}`, doing: "in the line for soup", at: "temple", hold: "bowl", ids: pl.poor.map((p) => p.id), from: at - 30, to: at + 30, stay: [40, 90], post: true, wet: true });
  task(c, { key: `soup:${c.day}:cook`, doing: "ladling out the soup", at: "temple", hold: "bucket", jobs: ["priest", "acolyte"], share: 0.5, from: at - 40, to: at - 20, stay: [100, 130], post: true, wet: true });
}

/** The day the village holds its moot, half the grown folk leave their work for it. */
function moot(c: OccCtx): void {
  const pl = peekStatecraft(c.realm)?.places[c.s.id];
  if (!pl?.moot || pl.week !== c.day) return;
  const at = Math.round((9 + unit(c, "moot", c.day) * 6) * H);
  task(c, { key: `moot:${c.day}`, doing: "at the moot under the old tree", at: "stage:moot", from: at - 20, to: at + 15, stay: [80, 150], ages: [16, 99], share: 0.55, post: true, not: ["guard", "slave", "innkeeper"] });
  say(c, ["Coming to the moot?", "Someone has to speak up about that ditch."]);
}

/** After a theft, and on a day of crowds, more of the watch is out. */
function watchDoubled(c: OccCtx): void {
  const stolen = (c.store?.eventsAt(c.s.id, c.day - 1, ["theft", "theft-caught"]) ?? []).length > 0;
  const crowds = c.out.structures.some((t) => t.up.at(-1)!.day <= c.day && t.down[0] && t.down[0].day >= c.day);
  if (!stolen && !crowds) return;
  task(c, { key: `watch:${c.day}`, doing: crowds ? "keeping an eye on the crowd" : "on an extra round, after the thieving", at: crowds ? "square" : "market", hold: "spear", jobs: ["guard"], share: 0.5, from: 15 * H, to: 18.5 * H, stay: [2 * H, 4 * H] });
}

// ---------- company ----------

/** An evening is spent with people they know: friends, the regulars at the inn, the young ones at their corner. */
function company(c: OccCtx): void {
  const m = peekMind(c.realm);
  if (!m) return;
  const here = new Map(c.rows.map((r) => [r.id, r]));
  let n = 0;
  for (const f of Object.values(m.friends)) {
    const [a, b] = [here.get(f.a), here.get(f.b)];
    if (!a || !b || n >= 24 || unit(c, "friends", f.a, f.b, c.day) >= 0.3) continue;
    n++;
    const where = unit(c, "where", f.a, f.b, c.day);
    const at = where < 0.45 ? "inn" : where < 0.7 ? "square" : a.home !== null ? `b:${a.home}` : "square";
    const from = Math.round((17.5 + unit(c, "hour", f.a, f.b, c.day) * 2) * H);
    task(c, { key: `friends:${f.a}:${f.b}:${c.day}`, doing: `spending the evening together, ${a.name.split(" ")[0]} and ${b.name.split(" ")[0]}`, at, ids: [f.a, f.b], from, to: from, stay: [60, 150], together: "all" });
  }
  for (const [k, x] of (m.places[c.s.id]?.circles ?? []).entries()) {
    const ids = x.ids.filter((id) => here.has(id));
    if (ids.length < 2) continue;
    if (x.kind === "regulars") task(c, { key: `circle:${k}:${c.day}`, doing: "with the usual company at the inn", at: "inn", hold: "mug", ids, from: 17 * H, to: 19 * H, stay: [90, 210], wet: true });
    else if (x.kind === "youths") task(c, { key: `circle:${k}:${c.day}`, doing: "at the youths' corner", at: "square", ids, from: 17.5 * H, to: 19.5 * H, stay: [60, 150] });
  }
}
