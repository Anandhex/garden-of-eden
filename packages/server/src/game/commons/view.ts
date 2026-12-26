import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import type { Realm } from "../realm/types.js";
import { GOOD_DEFS, type Good } from "../trade/goods.js";
import { bynameOf } from "./character.js";
import { CRIES } from "./streets.js";
import { OVER_THE_HILL } from "./neighbours.js";
import { ruinNear } from "./ruins.js";
import { tableTalkLine } from "../table/view.js";
import { fineTalkLine } from "../fine/view.js";
import { wornBy } from "./fashion.js";
import { RICH } from "./ctx.js";
import { coUnit, peekCommons, standingOf, type QuarterKind, type Quarrel, type RuinState } from "./state.js";

/** How long a happening stays on the view after the week it happened (days). */
const FRESH = 14;

/**
 * Neighbours, streets and daily life (N104) as it is seen. Read-only: only peeks at the realm.
 * - A place's `locale.commons` (drawn by the client's iso/commons.ts): streets turned rich (bright fronts) or poor (grey), a foreign
 *   quarter (strange banners), a trade street (tanners' vats by the river) (B4); the ruin along the road with squatters' smoke, a beast
 *   banner or settlers' tents, and a cart of old stones (B8); the place's sign of what it is known for (B9); the fashion's colour on the
 *   rich and later the commons (E15); a farmer handing over a sack of grain (E20); friendly or bitter neighbours at the fair (V1); boundary
 *   stones and staves at the stream (V2); a crowd chasing a ball, or two lines on a rope (V3); the gate open or shut, a refugee camp of
 *   tents outside (V4); bales piling at the border and the ban notice (V5); guests arriving with bundles (D4); jugglers, hawkers, a
 *   procession, a brawl outside the tavern, a crying child (D6); servants fetching water at a rich house (D7); pockmarked survivors and a
 *   child abed with fever (M3); what is on the tables of the homes and the tavern (M4).
 * - A townsperson's talk lines (npc/depth/facts.ts).
 */
export interface LocaleCommons {
  quarters: Array<{ district: string; kind: QuarterKind; homes: number[]; trade?: string }>;
  ruin?: { name: string; state: RuinState; stones: number; banner?: string };
  carted?: boolean;
  known?: { by: string; kind: string };
  fashion?: { colour: string; cut: string; commons: boolean };
  inKind?: boolean;
  neighbour?: { name: string; standing: number };
  fair?: { friendly: boolean };
  quarrel?: { over: Quarrel; how: "judged" | "fought"; hurt: number };
  game?: { kind: "football" | "tug"; won: boolean };
  gate: { open: boolean; why: string };
  camp?: number;
  took?: number;
  pile?: { good: string; units: number; by: string };
  smuggled?: boolean;
  guests: number;
  street?: { performers: number; hawkers: number; procession: boolean; cry?: string };
  brawl?: boolean;
  lost?: boolean;
  servants: number;
  cruel: number;
  stole?: boolean;
  scarred: number;
  fevers: number;
  diet?: { poor: string; rich: string; tavern: string; lean: number; fast: boolean };
}

export function localeCommons(realm: Realm | null | undefined, site: string | null | undefined, day: number): LocaleCommons | null {
  if (!config.society.commons || !realm || !site) return null;
  const st = peekCommons(realm);
  const pl = st?.places[site];
  if (!st || !pl) return null;
  const s = realm.settlements[site];
  const fresh = (d: number | undefined) => d !== undefined && day - d <= FRESH;
  const ruin = ruinNear(realm, site);
  const ns = (s?.roads ?? []).map((id) => realm.settlements[id]).filter((n) => !!n && !n.abandoned && !n.fallen && !n.way);
  const most = ns.sort((a, b) => Math.abs(standingOf(realm, site, b!.id)) - Math.abs(standingOf(realm, site, a!.id)) || (a!.id < b!.id ? -1 : 1))[0];
  return {
    quarters: pl.quarters.map((q) => ({ district: q.district, kind: q.kind, homes: q.homes.slice(0, 12), ...(q.trade ? { trade: q.trade } : {}) })),
    ...(ruin ? { ruin: { name: ruin.name, state: ruin.state, stones: ruin.stones, ...(ruin.banner ? { banner: ruin.banner } : {}) } } : {}),
    ...(pl.carted && fresh(pl.carted.day) ? { carted: true } : {}),
    ...(pl.known ? { known: { by: pl.known.by, kind: pl.known.kind } } : {}),
    ...(pl.fashion ? { fashion: { colour: pl.fashion.colour, cut: pl.fashion.cut, commons: pl.fashion.commons } } : {}),
    ...(fresh(pl.inKind) ? { inKind: true } : {}),
    ...(most ? { neighbour: { name: most.name, standing: standingOf(realm, site, most.id) } } : {}),
    ...(pl.fair && fresh(pl.fair.day) ? { fair: { friendly: pl.fair.friendly } } : {}),
    ...(pl.quarrel && fresh(pl.quarrel.day) ? { quarrel: { over: pl.quarrel.over, how: pl.quarrel.how, hurt: pl.quarrel.hurt } } : {}),
    ...(pl.game && fresh(pl.game.day) ? { game: { kind: pl.game.kind, won: pl.game.won } } : {}),
    gate: { open: pl.gate.open, why: pl.gate.why },
    ...(pl.camp && fresh(pl.camp.day) ? { camp: pl.camp.n } : {}),
    ...(pl.took && fresh(pl.took.day) ? { took: pl.took.n } : {}),
    ...(pl.pile ? { pile: { good: GOOD_DEFS[pl.pile.good as Good]?.word ?? pl.pile.good, units: pl.pile.units, by: realm.kingdoms[pl.pile.by]?.name ?? "the crown over the border" } } : {}),
    ...(fresh(pl.smuggled) ? { smuggled: true } : {}),
    guests: pl.visits.filter((v) => day - v.day <= 7).length,
    ...(pl.street ? { street: { ...pl.street, ...(pl.street.hawkers > 0 ? { cry: CRIES[Math.floor(coUnit(realm, "cry", site, day) * CRIES.length)]! } : {}) } } : {}),
    ...(pl.brawl && fresh(pl.brawl.day) ? { brawl: true } : {}),
    ...(pl.lost && fresh(pl.lost.day) ? { lost: true } : {}),
    servants: pl.servants,
    cruel: pl.cruel,
    ...(fresh(pl.stole) ? { stole: true } : {}),
    scarred: pl.scarred,
    fevers: pl.fevers,
    ...(pl.diet ? { diet: { poor: pl.diet.poor, rich: pl.diet.rich, tavern: pl.diet.tavern, lean: pl.diet.lean, fast: pl.diet.fast } } : {}),
  };
}

/** What a talking person knows of their neighbours, streets and daily life, as plain lines for their talk sheet. */
export function commonsTalkLines(realm: Realm | null | undefined, row: Pick<PersonRow, "id" | "name" | "site" | "home" | "job" | "cls" | "master"> | null, day: number): string[] {
  if (!config.society.commons || !realm || !row) return [];
  const st = peekCommons(realm);
  const pl = st?.places[row.site];
  if (!st || !pl) return [];
  const out: string[] = [];
  const s = realm.settlements[row.site];
  const fresh = (d: number | undefined) => d !== undefined && day - d <= 28;
  // V1: those folk over the hill.
  const ns = (s?.roads ?? []).map((id) => realm.settlements[id]).filter((n) => !!n && !n.abandoned && !n.fallen && !n.way);
  const bitter = ns.find((n) => standingOf(realm, row.site, n!.id) <= -0.3);
  const friend = ns.find((n) => standingOf(realm, row.site, n!.id) >= 0.3);
  if (bitter) out.push(`Don't talk to me about ${OVER_THE_HILL[bitter.terrain] ?? "those folk"} of ${bitter.name}. Never trust one of them.`);
  else if (friend) out.push(`The folk of ${friend.name} are good people. Half of us have kin there.`);
  const by = bynameOf(realm, row.site);
  if (by) out.push(`You'll know this place as ${by}. Everyone does.`);
  const table = tableTalkLine(realm, row.site);
  if (table) out.push(table);
  const fine = fineTalkLine(realm, row.site);
  if (fine) out.push(fine);
  if (pl.quarrel && fresh(pl.quarrel.day)) out.push(pl.quarrel.how === "judged" ? `The lord found ${pl.quarrel.won ? "for us" : "against us"} over the boundary. ${pl.quarrel.won ? "As he should." : "Bought, I'd say."}` : `Our lads went out with staves over the boundary${pl.quarrel.hurt > 0 ? `; ${pl.quarrel.hurt} came back with broken heads` : ""}.`);
  if (pl.game && fresh(pl.game.day)) out.push(pl.game.won ? `We beat ${realm.settlements[pl.game.with]?.name ?? "them"} at the ${pl.game.kind === "football" ? "football" : "rope"}! They'll not hear the end of it.` : `We lost the ${pl.game.kind === "football" ? "football" : "tug of war"} to ${realm.settlements[pl.game.with]?.name ?? "them"}. Next year.`);
  if (pl.camp && fresh(pl.camp.day)) out.push(`There are folk from ${realm.settlements[pl.camp.from]?.name ?? "away"} camped outside the gate. The council won't let them in: ${pl.gate.why}.`);
  else if (pl.took && fresh(pl.took.day)) out.push(`We took in folk fleeing ${realm.settlements[pl.took.from]?.name ?? "trouble"}. It's only right.`);
  if (pl.pile) out.push(`The ${GOOD_DEFS[pl.pile.good as Good]?.word ?? "goods"} are piling up by the border. ${realm.kingdoms[pl.pile.by]?.name ?? "They"} won't take any of it now.${pl.smuggled !== undefined ? " Not by day, anyway." : ""}`);
  const ruin = ruinNear(realm, row.site);
  if (ruin) out.push(ruin.state === "beasts" ? `Something's made a den in the ruins of ${ruin.name}. Keep your sheep close.` : ruin.state === "bandits" ? `Outlaws hold what's left of ${ruin.name}. Stay off that road.` : ruin.state === "squatters" ? `There's still smoke from a chimney in ${ruin.name}. Some old folk wouldn't leave.` : ruin.state === "settlers" ? `They say settlers are going back into ${ruin.name}.` : `${ruin.name} is all nettles and fallen walls now.${ruin.stones > 0 ? " Good stone in it, though." : ""}`);
  const f = wornBy(realm, row.site, row.cls);
  if (pl.fashion) out.push(f ? `Everyone who's anyone wears the ${pl.fashion.cut} now.` : `The quality are all in the ${pl.fashion.cut}. Not for the likes of us${pl.fined !== undefined ? ": they fined a man for it" : ""}.`);
  if (pl.brawl && fresh(pl.brawl.day)) out.push(`${pl.brawl.a} and ${pl.brawl.b} were at it again outside the tavern. Drink and tempers.`);
  if (pl.lost && fresh(pl.lost.day)) out.push(`Little ${pl.lost.name} was lost in the crowds. The watch found them by dusk, thank God.`);
  if (row.job === "servant" && row.master) out.push(st.servants[row.id]?.cruel ? `${row.master} beats us for nothing. I'd leave if I could.` : `I serve in ${row.master}'s house. It's a good place.`);
  if (pl.scarred > 0 && (pl.immune.pox ?? 0) > 0.1) out.push("Plenty here carry the pox marks. At least it won't take us twice.");
  if (pl.diet) out.push(RICH.has(row.cls) ? `We dine on ${pl.diet.rich} this week.` : pl.diet.lean >= 0.3 ? `It's ${pl.diet.poor} again. The children are thin.` : `${pl.diet.poor.charAt(0).toUpperCase()}${pl.diet.poor.slice(1)}, same as ever.`);
  const v = pl.visits.at(-1);
  if (v && day - v.day <= 14) out.push(`${v.name} came all the way from ${v.from} ${v.why === "wedding" ? "for the wedding" : v.why === "birth" ? "to see the baby" : "to sit by the sickbed"}.`);
  return out.slice(0, 6);
}
