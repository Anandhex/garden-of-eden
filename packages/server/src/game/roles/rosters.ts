import type { PersonRow } from "../../store/peopleStore.js";
import { beliefOf } from "../faith/model.js";
import type { FactionKind, GuildTrade, Realm, SettlementKind } from "../realm/types.js";

/**
 * Members with real jobs (N73 step 1). A guild or association no longer takes in every townsperson whose trade fits: each hall (its seat
 * and each branch) has a **roster** of roles, so many of each by the size of the place, and a townsperson is sworn only into an open
 * place on it. A member's role is what they do for the guild, and it is what the admin and the player see ("factor of the Golden
 * Scales"), not "townsfolk". The work a guild needs but doesn't swear people for (carrying, hauling, guarding a caravan) is done by
 * hired hands (game/roles/hire.ts); the watch keeps named streets (game/roles/watch.ts).
 *
 * Faiths keep their flock (the user's ruling of 2026-11-24: believers count toward a faith's size); mages' guilds keep their own ranks
 * (N51). Neither has a roster here.
 */
export interface RosterRole {
  id: string;
  /** What they are called: "master merchant", "factor". */
  title: string;
  /** The townsfolk jobs that can hold it. */
  jobs: readonly string[];
  /** How many a hall holds in a village; times the place's scale elsewhere. */
  per: number;
  /** What they do, in words, for the cards. */
  duty: string;
  /**
   * For a trade every town works (customary.ts), the share of the place's people the hall holds at most, when that is more than `per`
   * by the size of the place: a hall takes in the trade's whole town, not a dozen of it (the user's ask of 2026-12-10).
   */
  share?: number;
}

const role = (id: string, title: string, jobs: string[], per: number, duty: string, share?: number): RosterRole => ({ id, title, jobs, per, duty, ...(share ? { share } : {}) });

export const ROSTERS: Partial<Record<GuildTrade, RosterRole[]>> = {
  adventurers: [
    role("adventurer", "adventurer", ["adventurer", "sellsword"], 4, "takes jobs from the guild's board, by grade"),
    role("tracker", "tracker", ["hunter"], 2, "scouts for the guild's parties and takes culls"),
  ],
  merchants: [
    role("master", "master merchant", ["merchant"], 3, "runs a trading house and sends out caravans", 0.06),
    role("factor", "factor", ["stallholder"], 3, "keeps a stall and the guild's prices at the market", 0.08),
    role("host", "host", ["innkeeper"], 1, "keeps an inn to the guild's measures", 0.02),
    role("runner", "runner", ["courier"], 1, "carries the guild's letters and bills", 0.02),
  ],
  smiths: [
    role("master", "master smith", ["smith"], 3, "keeps a forge to the guild's standard", 0.03),
    // Sworn with their master, not by the recruiter (game/roles/apprentices.ts).
    role("apprentice", "apprentice", ["apprentice"], 3, "learns the trade at a master smith's forge", 0.03),
  ],
  thieves: [
    role("cutpurse", "cutpurse", ["beggar"], 3, "works the crowds"),
    role("footpad", "footpad", ["labourer"], 2, "works the dark lanes"),
    role("lookout", "lookout", ["porter"], 2, "watches the watch"),
  ],
  farmers: [role("farmer", "farmer", ["farmer"], 8, "shares seed and grain with the association", 0.8)],
  healers: [
    role("healer", "healer", ["priest"], 2, "tends the sick of the place"),
    role("nurse", "nurse", ["acolyte"], 3, "nurses the sick"),
  ],
  hunters: [
    role("hunter", "hunter", ["hunter"], 4, "hunts the guild's grounds and culls beasts", 0.1),
    role("forager", "forager", ["herbalist", "fisher"], 2, "gathers simples and fish on the guild's grounds", 0.08),
  ],
  crafts: [
    role("master", "master craftsman", ["baker", "weaver", "carpenter", "cobbler", "tailor", "potter"], 4, "keeps a shop to the guild's standard and price", 0.3),
    role("apprentice", "apprentice", ["apprentice"], 2, "learns a craft at a master's bench", 0.08),
  ],
  labourers: [role("hand", "sworn hand", ["labourer", "porter", "washer", "server", "miner"], 6, "takes the fellowship's work and its rates, and its help when hurt", 0.7)],
};

/**
 * The trades every town works, whose bodies are kept by custom (customary.ts: one for each trade in a kingdom, a hall wherever the trade
 * is worked) and swear the trade's whole town in time (office/recruit.ts). Adventurers, thieves, healers and mages are not among them:
 * their halls are founded for a need, and hold a hall's worth.
 */
export const CUSTOM_TRADES: ReadonlySet<GuildTrade> = new Set<GuildTrade>(["merchants", "crafts", "smiths", "labourers", "hunters", "farmers"]);

/** How many of each role a hall holds, by the size of the place it stands in. */
export const HALL_SCALE: Record<SettlementKind, number> = { hamlet: 0.5, village: 1, town: 2, city: 3, capital: 4 };

/** Does this kind of faction keep a roster (guilds and associations of a trade with one)? */
export const hasRoster = (fac: { kind: FactionKind; trade?: GuildTrade | undefined }): boolean => (fac.kind === "guild" || fac.kind === "association") && !!ROSTERS[fac.trade ?? "merchants"]?.length;

/** The roles of a faction's roster (empty for one without). */
export const rosterOf = (fac: { kind: FactionKind; trade?: GuildTrade | undefined }): RosterRole[] => (hasRoster(fac) ? ROSTERS[fac.trade ?? "merchants"]! : []);

/** The role a townsperson's job fits in a faction's roster, or undefined. */
export const roleFor = (fac: { kind: FactionKind; trade?: GuildTrade | undefined }, job: string): RosterRole | undefined => rosterOf(fac).find((r) => r.jobs.includes(job));

/** How many of a role a hall in this place holds. */
export function hallCap(realm: Realm, site: string, r: RosterRole, people?: number): number {
  const s = realm.settlements[site];
  const kind = s?.kind ?? "village";
  // `people`: the place's living rows as its own day has them. A place worked out later (lazy) reads its own rows, never the realm's count,
  // which may have moved on since (N25.9: level of detail never changes outcomes).
  return Math.max(1, Math.ceil(r.per * HALL_SCALE[kind]), r.share ? Math.ceil(r.share * (people ?? s?.population ?? 0)) : 0);
}

/** Townsfolk of a place sworn to a faction in a role: the rows, by role id. */
export function holdersAt(fac: { id: string; kind: FactionKind; trade?: GuildTrade | undefined }, rows: readonly PersonRow[]): Map<string, PersonRow[]> {
  const out = new Map<string, PersonRow[]>();
  for (const r of rows) {
    if (r.faction !== fac.id || r.death !== null) continue;
    const role = roleFor(fac, r.job);
    if (!role) continue;
    const list = out.get(role.id);
    if (list) list.push(r);
    else out.set(role.id, [r]);
  }
  return out;
}

/** Is there an opening for this townsperson in the faction's hall here? */
export function opening(realm: Realm, fac: { id: string; kind: FactionKind; trade?: GuildTrade | undefined }, site: string, job: string, rows: readonly PersonRow[]): boolean {
  if (!hasRoster(fac)) return true;
  const role = roleFor(fac, job);
  if (!role) return false;
  return (holdersAt(fac, rows).get(role.id)?.length ?? 0) < hallCap(realm, site, role, rows.filter((r) => r.death === null).length);
}

/** What a clergy row's job is called in its church's service. */
export const CLERGY_TITLES: Record<string, string> = { priest: "priest of the temple", acolyte: "acolyte", monk: "brother" };

/** A townsperson member's role in words: "factor of the Golden Scales". */
export function roleWords(realm: Realm, r: Pick<PersonRow, "faction" | "job"> & Partial<Pick<PersonRow, "cls" | "faith">>): string | null {
  // Clergy are the roles of their faith (N74): the priest of its temple, its acolytes, its monks.
  if (r.cls === "clergy" && r.faith) {
    const faith = beliefOf({ faith: r.faith })?.faith;
    const church = faith ? realm.factions[faith] : undefined;
    if (church && church.dissolved === undefined && (church.kind === "order" || church.kind === "cult")) return `${CLERGY_TITLES[r.job] ?? r.job} of ${church.name}`;
  }
  const fac = r.faction ? realm.factions[r.faction] : undefined;
  if (!fac) return null;
  const role = roleFor(fac, r.job);
  return role ? `${role.title} of ${fac.name}` : null;
}
