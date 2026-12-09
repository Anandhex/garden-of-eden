import { config } from "../../config.js";
import type { WorldStore } from "../db.js";
import { churchOf, churchPower } from "../faith/power.js";
import { pietyOf } from "../faith/piety.js";
import { figureRegard } from "../office/support.js";
import { unrestOf } from "../unrest/memory.js";
import type { Figure, Kingdom, Realm } from "../realm/types.js";
import { seasonDays } from "../weather.js";
import { peekRuleState, ruleOf } from "./model.js";

/**
 * The pressures on how a kingdom is ruled (N77 step 1, plans/n77-when-the-order-changes.md decision 1), each 0..100, worked out each season
 * per kingdom from what the realm already keeps and cached in `realm.society.pressure`:
 *
 * - **crown:** the crown's *weakness*: the ruler's legitimacy and support, wars lost, war weariness, a thin treasury;
 * - **nobles:** the nobles' *strength*: how many keep the court, how rich they are beside the crown, their regard for the ruler, a charter refused;
 * - **towns:** the towns' *strength*: guilds' coffers and members beside the crown's treasury, the merchants of the kingdom, a charter refused;
 * - **people:** the people's *anger*: the unrest its capital has heard of, the capital's mood, bands sworn, risings of the last year;
 * - **church:** the church's *power* (N76);
 * - **army:** the army's *loyalty* to the crown (high is loyal): its captains' loyalty, less an empty treasury, defeats and weariness.
 *
 * Each carries its parts (words and numbers) for the admin's bars and for the why of any change it brings about. Nothing here changes
 * anything: `rule/order.ts` reads them.
 */
export const PRESSURE_KEYS = ["crown", "nobles", "towns", "people", "church", "army"] as const;
export type PressureKey = (typeof PRESSURE_KEYS)[number];
export type Parts = Array<[string, number]>;

export interface Pressure {
  day: number;
  crown: number;
  nobles: number;
  towns: number;
  people: number;
  church: number;
  army: number;
  parts: Record<PressureKey, Parts>;
}

export const PRESSURE_WORDS: Record<PressureKey, string> = {
  crown: "the crown's weakness",
  nobles: "the nobles' strength",
  towns: "the towns' strength",
  people: "the people's anger",
  church: "the church's power",
  army: "the army's loyalty",
};

const clamp = (n: number, hi = 100): number => Math.max(0, Math.min(hi, Math.round(n)));
const NOBLE = new Set(["noble", "lord"]);
const MERCHANT = new Set(["merchant", "guildmaster"]);

interface Court {
  nobles: Figure[];
  merchants: Figure[];
  captains: Figure[];
}

/** The figures of a kingdom's places that matter to its pressures (one pass over the figures per season). */
function courtsOf(realm: Realm): Map<string, Court> {
  const out = new Map<string, Court>();
  for (const f of Object.values(realm.figures)) {
    if (!f.alive || !f.home) continue;
    const kid = realm.settlements[f.home]?.kingdom;
    if (!kid) continue;
    const c = out.get(kid) ?? out.set(kid, { nobles: [], merchants: [], captains: [] }).get(kid)!;
    if (NOBLE.has(f.role) && f.id !== realm.kingdoms[kid]?.ruler) c.nobles.push(f);
    else if (MERCHANT.has(f.role)) c.merchants.push(f);
    else if (f.role === "captain") c.captains.push(f);
  }
  return out;
}

const part = (parts: Parts, words: string, n: number): number => {
  if (Math.round(n) !== 0) parts.push([words, Math.round(n)]);
  return n;
};

/** Days a refused charter weighs on the nobles and towns. */
export const REFUSAL_DAYS = 2 * config.daysPerYear;

/** A kingdom's pressures now, worked out from the realm as it stands (`store`: the places' bands, when there is a people store). */
export function pressuresOf(realm: Realm, k: Kingdom, day: number, store?: WorldStore, court?: Court): Pressure {
  const c = court ?? courtsOf(realm).get(k.id) ?? { nobles: [], merchants: [], captains: [] };
  const rs = peekRuleState(realm);
  const ruler = k.ruler ? realm.figures[k.ruler] : undefined;
  const cap = realm.settlements[k.capital];
  const treasury = cap?.treasury ?? 0;
  const pop = Math.max(1, cap?.population ?? 1);
  const parts = { crown: [], nobles: [], towns: [], people: [], church: [], army: [] } as Record<PressureKey, Parts>;
  const year = config.daysPerYear;
  const refused = rs?.refused?.[k.id];
  const refusal = refused !== undefined && day - refused < REFUSAL_DAYS ? 12 : 0;
  const recent = (ruler?.ventures ?? []).filter((v) => day - v.day <= 2 * year && (v.kind === "war" || v.kind === "conquest" || v.kind === "raid"));
  const lost = recent.filter((v) => !v.won).length;

  // The crown's weakness.
  let crown = 0;
  if (!ruler) crown += part(parts.crown, "no one on the throne", 25);
  else {
    crown += part(parts.crown, `legitimacy ${ruler.legit ?? 50}`, (100 - (ruler.legit ?? 50)) * 0.5);
    crown += part(parts.crown, "their people's scorn", -(ruler.support ?? 0) * 0.75);
  }
  crown += part(parts.crown, "wars lost", Math.min(18, 6 * lost));
  crown += part(parts.crown, "war weariness", k.weariness * 0.15);
  crown += part(parts.crown, treasury <= pop ? "an empty treasury" : treasury < 5 * pop ? "a thin treasury" : "a full treasury", treasury <= pop ? 16 : treasury < 5 * pop ? 8 : 0);

  // The nobles' strength.
  let nobles = 0;
  nobles += part(parts.nobles, `${c.nobles.length} noble${c.nobles.length === 1 ? "" : "s"} at court`, Math.min(8, c.nobles.length) * 4);
  const rich = c.nobles.reduce((a, n) => a + n.wealth, 0);
  nobles += part(parts.nobles, "their wealth beside the crown's", 30 * (rich / (rich + treasury * 0.1 + 1)));
  if (ruler && c.nobles.length > 0) {
    const regard = c.nobles.reduce((a, n) => a + figureRegard(realm, undefined, n, ruler, day), 0) / c.nobles.length;
    nobles += part(parts.nobles, "their regard for the ruler", 20 * (0.5 - regard));
  }
  nobles += part(parts.nobles, "a charter refused them", refusal);

  // The towns' strength.
  const guilds = Object.values(realm.factions).filter((f) => f.kind === "guild" && f.dissolved === undefined && f.seat && realm.settlements[f.seat]?.kingdom === k.id);
  const coffers = guilds.reduce((a, g) => a + g.wealth, 0);
  const members = guilds.reduce((a, g) => a + g.members.length + (g.rows ?? 0), 0);
  let towns = 0;
  towns += part(parts.towns, `${guilds.length} guild${guilds.length === 1 ? "" : "s"}' coffers beside the crown's`, 40 * (coffers / (coffers + treasury * 0.15 + 1)));
  towns += part(parts.towns, `${members} guild members`, Math.min(20, members / 3));
  towns += part(parts.towns, `${c.merchants.length} merchants of note`, Math.min(15, 2 * c.merchants.length));
  towns += part(parts.towns, "a charter refused them", refusal);

  // The people's anger.
  const u = unrestOf(realm, k.id, day);
  let people = 0;
  people += part(parts.people, `unrest the capital has heard of (${u.score.toFixed(1)})`, Math.min(40, u.score * 5));
  const mood = (cap?.mood ?? {}) as Record<string, number>;
  people += part(parts.people, "the capital's anger", Math.min(20, (mood.anger ?? 0) * 0.2));
  const risings = realm.news.filter((n) => n.kind === "revolt" && day - n.day <= year && n.at && realm.settlements[n.at]?.kingdom === k.id).length;
  people += part(parts.people, `${risings} rising${risings === 1 ? "" : "s"} this year`, Math.min(24, 8 * risings));
  // Hard times: war weariness among the people, and places gone poor.
  people += part(parts.people, "war weariness among the people", k.weariness * 0.15);
  const poor = Object.values(realm.settlements).filter((s) => s.kingdom === k.id && !s.abandoned && !s.way && s.prosperity < 32).length;
  people += part(parts.people, `${poor} poor place${poor === 1 ? "" : "s"}`, Math.min(15, 3 * poor));
  if (store) {
    const bands = store.records.open("band", (b) => !!b.site && realm.settlements[b.site]?.kingdom === k.id).length;
    people += part(parts.people, `${bands} band${bands === 1 ? "" : "s"} sworn`, Math.min(16, 4 * bands));
  }

  // The church's power.
  const faith = churchOf(realm, k, day);
  const power = faith ? churchPower(realm, faith, k.id) : 0;
  parts.church.push([faith ? `${realm.factions[faith]?.name ?? "its church"}'s hold on a flock of piety ${pietyOf(realm, k.id).toFixed(2)}` : "no church there", Math.round(power)]);

  // The army's loyalty.
  const loyal = c.captains.length > 0 ? (100 * c.captains.reduce((a, x) => a + x.loyalty, 0)) / c.captains.length : 50;
  let army = part(parts.army, c.captains.length > 0 ? `${c.captains.length} captains' loyalty` : "no captains to ask", loyal);
  army += part(parts.army, "an empty treasury owes the soldiers", treasury <= pop ? -15 : 0);
  army += part(parts.army, "defeats", -Math.min(15, 5 * lost));
  army += part(parts.army, "war weariness", -k.weariness * 0.2);

  return { day, crown: clamp(crown), nobles: clamp(nobles), towns: clamp(towns), people: clamp(people), church: clamp(power), army: clamp(army), parts };
}

const cache = (realm: Realm): Record<string, Pressure> => {
  const soc = (realm.society ??= {}) as { pressure?: Record<string, Pressure> };
  return (soc.pressure ??= {});
};

/** Each season: every standing kingdom's pressures worked out and kept. */
export function pressureSeason(realm: Realm, day: number, store?: WorldStore): void {
  if (day % seasonDays() !== 0) return;
  const courts = courtsOf(realm);
  const keep = cache(realm);
  for (const k of Object.values(realm.kingdoms).sort((a, b) => a.id.localeCompare(b.id))) {
    if (k.fallen) delete keep[k.id];
    else keep[k.id] = pressuresOf(realm, k, day, store, courts.get(k.id));
  }
}

/** A kingdom's pressures as this season left them (worked out now if there are none yet). */
export function pressureOf(realm: Realm, k: Kingdom, day = realm.day, store?: WorldStore): Pressure {
  const have = cache(realm)[k.id];
  if (have && day - have.day <= seasonDays()) return have;
  return (cache(realm)[k.id] = pressuresOf(realm, k, day, store));
}
export const peekPressure = (realm: Realm, kingdomId: string): Pressure | undefined => (realm.society?.pressure as Record<string, Pressure> | undefined)?.[kingdomId];

/** A bar of ten cells for a pressure, for the admin. */
export const bar = (n: number): string => `${"█".repeat(Math.round(n / 10))}${"░".repeat(10 - Math.round(n / 10))} ${n}`;

/** The pressures named for a why: the biggest `n` of them with their parts, as `[words, size]` pairs. */
export function topParts(p: Pressure, keys: PressureKey[], n = 4): Parts {
  const out: Parts = [];
  for (const key of keys) {
    out.push([PRESSURE_WORDS[key], key === "army" ? 100 - p[key] : p[key]]);
    for (const [w, v] of p.parts[key].slice(0, 2)) out.push([`${w}`, v]);
  }
  return out.slice(0, n * 3);
}

/** A ruler's rule form in words for the pressure rows: kept here so the admin needs one import. */
export const formNow = (realm: Realm, k: Kingdom): string => ruleOf(realm, k).form;
