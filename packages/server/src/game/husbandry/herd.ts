import { config } from "../../config.js";
import type { Realm } from "../realm/types.js";
import { FARMING, type HuCtx } from "./ctx.js";
import { huUnit, husbandryPart, peekHusbandry, type Animal, type HerdBeast, type PlaceHusbandry } from "./state.js";

/**
 * The village herd as tracked beasts: every cow and sheep has an id, a name, an age and a household it belongs to. `pl.cattle` stays the
 * count the rest of the world reckons with; the herd is kept in step with it (`syncHerd`, on the place's week), and whatever takes cattle
 * between times goes through `loseCattle`, so the one that died is known. Ids are the place's own (`cow-<place>-<n>`), so a lived and a
 * caught-up place name the same beasts.
 */

const NAMES: Record<HerdBeast["kind"], string[]> = {
  cow: ["Bess", "Daisy", "Clover", "Buttercup", "Primrose", "Brindle", "Cherry", "Marigold", "Nutmeg", "Dapple", "Hazel", "Rosie", "Snowdrop", "Blackberry", "Honey", "Damson"],
  sheep: ["Woolly", "Burdock", "Thistle", "Bramble", "Cotton", "Pippin", "Tansy", "Curly", "Moss", "Teasel", "Bilberry", "Fern", "Sorrel", "Nettle", "Barley", "Dumpling"],
};
/** Sheep kept in the books for one place at most (what its fallow can show). */
const MAX_SHEEP = 12;
/** Days a dead beast stays in the books. */
const KEEP_DEAD = 14;
/** Days a carcass lies before it is burned or buried: the day it died and the next. */
export const LIES = 2;

export const herdName = (b: Pick<HerdBeast, "id" | "kind">): string => NAMES[b.kind][Math.floor(huUnit({ seed: 0 }, "herd-name", b.id) * NAMES[b.kind].length)]!;
/** Which of the coats it has (0..3). */
export const herdCoat = (b: Pick<HerdBeast, "id">): number => Math.floor(huUnit({ seed: 0 }, "herd-coat", b.id) * 4);

export const livingHerd = (pl: PlaceHusbandry | undefined, kind: HerdBeast["kind"]): HerdBeast[] => (pl?.herd ?? []).filter((b) => b.kind === kind && b.died === undefined);

function fell(realm: Realm, site: string, pl: PlaceHusbandry, kind: HerdBeast["kind"], n: number, day: number, how: string, lot?: number): HerdBeast[] {
  const order = (b: HerdBeast) => huUnit(realm, "herd-dies", b.id, site, day);
  const gone = livingHerd(pl, kind)
    .filter((b) => lot === undefined || b.lot === lot)
    .sort((a, b) => order(a) - order(b) || (a.id < b.id ? -1 : 1))
    .slice(0, n);
  for (const b of gone) {
    b.died = day;
    b.how = how;
  }
  return gone;
}

/** Take `n` head of a place's cattle: off the count, and out of the herd by name. */
export function loseCattle(realm: Realm, site: string, n: number, day: number, how: string): HerdBeast[] {
  const pl = peekHusbandry(realm)?.places[site];
  if (!pl || pl.cattle <= 0) return [];
  const k = Math.min(n, pl.cattle);
  pl.cattle -= k;
  return fell(realm, site, pl, "cow", k, day, how);
}

/** One sheep of a household's, if it has one. */
export const loseSheep = (realm: Realm, site: string, lot: number, day: number, how: string): HerdBeast | undefined => {
  const pl = peekHusbandry(realm)?.places[site];
  return pl ? fell(realm, site, pl, "sheep", 1, day, how, lot)[0] : undefined;
};

/**
 * Bring the herd in step with the count, and the owners with the households at home. A beast whose family is gone passes to another; new
 * heads are calves and lambs (the first of a place are of all ages). A place with nobody in a home keeps its herd in common (lot -1).
 */
export function syncHerd(c: HuCtx): void {
  const { realm, s, day, pl } = c;
  const first = pl.herd === undefined;
  const herd = (pl.herd = (pl.herd ?? []).filter((b) => b.died === undefined || day - b.died < KEEP_DEAD));
  const farms = c.households.filter((h) => h.rows.some((r) => FARMING.has(r.job)));
  const keepers = (farms.length > 0 ? farms : c.households).map((h) => h.lot);
  const at = new Set(c.households.map((h) => h.lot));
  const fewest = (kind: HerdBeast["kind"]): number => {
    if (keepers.length === 0) return -1;
    const has = new Map<number, number>();
    for (const b of livingHerd(pl, kind)) has.set(b.lot, (has.get(b.lot) ?? 0) + 1);
    return keepers.reduce((best, lot) => ((has.get(lot) ?? 0) < (has.get(best) ?? 0) ? lot : best), keepers[0]!);
  };
  for (const b of herd) if (b.died === undefined && !at.has(b.lot)) b.lot = fewest(b.kind);
  const want = { cow: Math.max(0, pl.cattle), sheep: Math.min(MAX_SHEEP, Math.max(3, keepers.length * 2)) };
  for (const kind of ["cow", "sheep"] as const) {
    const have = livingHerd(pl, kind).length;
    if (have > want[kind]) fell(realm, s.id, pl, kind, have - want[kind], day, "sold away");
    // A flock that lost some comes back by a lamb a week; the cattle's own count says how many calves there are.
    const more = kind === "sheep" && !first ? Math.min(1, want[kind] - have) : want[kind] - have;
    for (let k = 0; k < more; k++) {
      const id = `${kind}-${s.id}-${(pl.herdNext = (pl.herdNext ?? 0) + 1)}`;
      const age = first ? Math.floor((0.5 + huUnit(realm, "herd-age", id) * (kind === "cow" ? 9 : 5)) * config.daysPerYear) : 0;
      herd.push({ id, kind, lot: fewest(kind), born: day - age });
    }
  }
}

/** Who heads each household that keeps beasts here (herd or X2's), so the owner can be named: the lot, and the person's id. */
export function syncOwners(c: HuCtx): void {
  const lots = new Set([...(c.pl.herd ?? []).map((b) => b.lot), ...Object.values(husbandryPart(c.realm).animals).filter((a) => a.site === c.s.id && a.died === undefined).map((a) => a.lot)]);
  c.pl.owners = Object.fromEntries(c.households.filter((h) => lots.has(h.lot)).map((h) => [h.lot, h.head.id]));
}

/** One beast of a place as anyone may ask after it: the herd's and the households' (X2) alike. */
export interface KnownBeast {
  id: string;
  kind: "cow" | "sheep" | Animal["kind"];
  name: string;
  site: string;
  lot: number;
  born: number;
  sex?: "f" | "m";
  owner?: string;
  died?: number;
  how?: string;
}

export function beastById(realm: Realm | null | undefined, id: string): KnownBeast | null {
  const st = peekHusbandry(realm);
  const site = st?.animals[id]?.site ?? /^(?:cow|sheep)-(.+)-\d+$/.exec(id)?.[1];
  const pl = site === undefined ? undefined : st?.places[site];
  if (!st || !pl) return null;
  const h = pl.herd?.find((b) => b.id === id);
  const a = h ? undefined : st.animals[id];
  const b = h ? { ...h, name: herdName(h), ...(h.kind === "cow" ? { sex: "f" as const } : {}) } : a ? { id: a.id, kind: a.kind, name: a.name, lot: a.lot, born: a.born, sex: a.sex, ...(a.died !== undefined ? { died: a.died } : {}), ...(a.how ? { how: a.how } : {}) } : null;
  if (!b) return null;
  const owner = pl.owners?.[b.lot];
  return { ...b, site: site!, ...(owner ? { owner } : {}) };
}
