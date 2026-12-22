import { seasonOf } from "../weather.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import type { Realm } from "../realm/types.js";
import { animalsAt, beastsOf } from "./animals.js";
import { beastName } from "./beasts.js";
import { coldDecade, snowLies, warmDecade } from "./climate.js";
import { grownShare, plantingsAt } from "./orchards.js";
import { peekHusbandry } from "./state.js";
import { crowdsOf } from "./weatherlife.js";

/**
 * Land and animals (N102) as it is seen. Read-only: only peeks at the realm.
 * - A place's `locale.husbandry` (drawn by the client's iso/husbandry.ts): dead cattle and a carcass fire for a murrain, rats at the granary,
 *   a blighted crop's brown (X1); oxen at the plough, horses in a paddock, dogs at their homes' gates, cats on the step (X2); stumps and a
 *   new field at the forest edge, scrub and young trees on abandoned fields, a flood (X3); fallow strips with sheep (X4); snow lying longer
 *   in a cold decade (X6); tracks circling the traps, a bold band's eyes (X7); a busy or abandoned mine head and a boom's tents (X8); wolves
 *   at the edge in the snow (X9); crowds at the tavern in rain, at the river in heat, sledding in snow (X10); gates closing at dusk, empty
 *   roads by night, a lantern hurrying to the inn (X11); young trees growing into an orchard, vines, a hedge, black stumps (X12).
 * - A townsperson's talk lines (npc/depth/facts.ts).
 */
export interface LocaleHusbandry {
  pest?: { kind: string; dead: number; burning: boolean };
  cattle: number;
  oxen: number[];
  horses: number;
  dogs: number[];
  cats: number[];
  stumps?: boolean;
  newFields: number;
  scrub: number;
  flooded?: boolean;
  fallow?: { share: number; strips: number; forced: boolean };
  snow?: boolean;
  climate?: "cold" | "warm";
  wary?: number;
  bold?: boolean;
  mine?: { state: "working" | "failing" | "out"; boom: boolean; badAir: boolean };
  door?: { n: number; kind: string };
  crowds?: { tavern: number; river: number; sled: number };
  night?: { gates: boolean; danger: number };
  plantings: Array<{ kind: "orchard" | "vineyard" | "hedge"; lot: number; grown: number; burned: boolean }>;
}

export function localeHusbandry(realm: Realm | null | undefined, site: string | null | undefined, day: number): LocaleHusbandry | null {
  if (!config.society.husbandry || !realm || !site) return null;
  const st = peekHusbandry(realm);
  if (!st) return null;
  const pl = st.places[site];
  if (!pl) return null;
  const beasts = animalsAt(realm, site);
  const out: LocaleHusbandry = {
    cattle: Math.max(0, Math.min(12, pl.cattle)),
    oxen: beasts.filter((a) => a.kind === "ox").map((a) => a.lot).slice(0, 4),
    horses: Math.min(6, beasts.filter((a) => a.kind === "horse").length),
    dogs: beasts.filter((a) => a.kind === "dog").map((a) => a.lot).slice(0, 8),
    cats: beasts.filter((a) => a.kind === "cat").map((a) => a.lot).slice(0, 8),
    newFields: Math.min(6, pl.cleared),
    scrub: Math.round(Math.min(1, pl.scrub + Math.min(3, pl.regrown) * 0.34) * 100) / 100,
    plantings: [
      ...plantingsAt(realm, site).map((p) => ({ kind: p.kind, lot: p.lot, grown: Math.round(grownShare(p, day) * 100) / 100, burned: false })),
      ...Object.values(st.plantings)
        .filter((p) => p.site === site && p.burned !== undefined && day - p.burned < 120)
        .map((p) => ({ kind: p.kind, lot: p.lot, grown: 1, burned: true })),
    ].slice(0, 8),
  };
  if (pl.pest && pl.pest.until > day) out.pest = { kind: pl.pest.kind, dead: Math.min(8, pl.pest.dead), burning: pl.pest.kind === "murrain" && pl.pest.dead > 0 };
  if (pl.stumps !== undefined && pl.stumps > day) out.stumps = true;
  if (pl.flooded !== undefined && day - pl.flooded < 14) out.flooded = true;
  if (pl.course) out.fallow = { share: pl.course.rest, strips: Math.max(pl.course.plots.length, Math.round(pl.course.rest * 9)), forced: pl.course.forced };
  if (snowLies(realm, day)) out.snow = true;
  if (coldDecade(st.climate.lean)) out.climate = "cold";
  else if (warmDecade(st.climate.lean)) out.climate = "warm";
  if (pl.wary.length > 0) out.wary = Math.min(4, pl.wary.length);
  if (pl.bold.length > 0) out.bold = true;
  if (pl.mine) out.mine = { state: pl.mine, boom: pl.boom !== undefined && pl.boom > day, badAir: pl.badAir !== undefined && day - pl.badAir < 7 };
  if (pl.door && day - pl.door.day < 7) out.door = { n: pl.door.n, kind: pl.door.kind };
  const crowds = crowdsOf(realm, site, day);
  if (crowds) out.crowds = { tavern: crowds.tavern, river: crowds.river, sled: crowds.sled };
  if (pl.gates || pl.danger > 0) out.night = { gates: !!pl.gates, danger: pl.danger };
  return out;
}

/** What a talking person knows of land and animals about them, as plain lines for their talk sheet. */
export function husbandryTalkLines(realm: Realm | null | undefined, row: Pick<PersonRow, "id" | "name" | "site" | "home" | "job"> | null, day: number): string[] {
  if (!config.society.husbandry || !realm || !row) return [];
  const st = peekHusbandry(realm);
  if (!st) return [];
  const pl = st.places[row.site];
  const out: string[] = [];
  if (pl?.pest && pl.pest.until > day) {
    const k = pl.pest.kind;
    out.push(k === "murrain" ? `The murrain's in the cattle. We've lost ${pl.pest.dead} head and burned the carcasses${pl.pest.from ? `; it came from ${realm.settlements[pl.pest.from]?.name ?? "down the road"}` : ""}.` : k === "rats" ? "Rats in the granary. You can hear them at night, eating our winter." : k === "locusts" ? "The locusts came down like a cloud. There's nothing left standing." : "The blight's in the crop. It goes black on the stalk.");
  }
  if (row.home !== null) {
    const mine = beastsOf(realm, `hh:${row.site}:${row.home}`);
    const ox = mine.find((a) => a.kind === "ox");
    const dog = mine.find((a) => a.kind === "dog");
    const horse = mine.find((a) => a.kind === "horse" && a.away === undefined);
    if (ox) out.push(`Our ox ${ox.name} pulls the plough. God keep the beast; we'd be lost otherwise.`);
    if (dog) out.push(`${dog.name} minds the gate. Nobody comes near the house at night without that dog knowing.`);
    if (horse) out.push(`We keep a horse, ${horse.name}. ${horse.sex === "f" ? "She" : "He"}'s worth more than the house.`);
    const lost = Object.values(st.animals).find((a) => a.hh === `hh:${row.site}:${row.home}` && a.kind === "ox" && a.died !== undefined && day - a.died < 120);
    if (lost) out.push(`Our ox ${lost.name} died. I don't know how we'll get the ploughing done.`);
    const stolen = Object.values(st.animals).find((a) => a.hh === `hh:${row.site}:${row.home}` && a.kind === "horse" && a.how === "stolen" && day - (a.died ?? 0) < 120);
    if (stolen) out.push(`Some thief took our horse ${stolen.name} from the stall. I'd know that horse anywhere.`);
  }
  if (pl) {
    if (pl.stumps !== undefined && pl.stumps > day) out.push("We've grubbed out another piece of the wood for a field. The deer don't come so close now.");
    if (pl.regrown > 0 || pl.scrub > 0.3) out.push("The old fields past the brook have gone back to thorn and birch. Nobody's left to plough them.");
    if (pl.flooded !== undefined && day - pl.flooded < 60) out.push("The river never used to come over the low fields, before they cleared the woods above.");
    if (pl.course?.forced) out.push("The lord will have the fallow sown too this year. The land will pay for it, you mark me.");
    else if (pl.course && pl.course.plots.length > 0) out.push("The east field's lying fallow this year, with the sheep on it. It'll come back the better for it.");
    if (pl.poorUntil !== undefined && pl.poorUntil > day) out.push("The land's worn out from being forced. My father says it'll be ten years before it's right.");
    for (const id of pl.wary.slice(0, 1)) {
      const p = realm.packs[id];
      if (p) out.push(`${beastName(realm, p).replace(/^the /, "That ")} knows our snares. Its tracks go right round them.`);
    }
    for (const id of pl.bold.slice(0, 1)) {
      const p = realm.packs[id];
      if (p) out.push(`${beastName(realm, p).replace(/^the /, "The ")} have grown bold. They come closer every time.`);
    }
    if (pl.mine === "out") out.push("The mine's worked out. Half the town's gone looking for work.");
    else if (pl.boom !== undefined && pl.boom > day) out.push("A new vein! Folk are coming from all over; there are tents all round the mine head.");
    else if (pl.mine === "failing") out.push("The ore's running thin. The prospectors are out in the hills looking for more.");
    if (pl.door && day - pl.door.day < 28) out.push(`The wolves came right to the edge of the village in the snow and took ${pl.door.took}.`);
    if (pl.gates) out.push("They shut the gates at dusk. Get inside before dark, if you've any sense.");
    else if (pl.danger >= 0.4) out.push("Don't be on the road after dark. Things come out of the trees.");
    if (pl.weather && pl.weather.rain >= 4) out.push("Rain all week. Everyone's at the tavern; there's nothing else to do.");
    if (pl.weather && pl.weather.snow >= 3 && seasonOf(day) === "winter") out.push("Snow's stopped all the work outside. The children are out on their sleds.");
    if (pl.weather && pl.weather.hot >= 3 && seasonOf(day) === "summer") out.push("Too hot to work. Half the village is down at the river.");
  }
  const lean = st.climate.lean;
  if (coldDecade(lean)) out.push("The winters are harder than when I was young, and the snow lies late into spring.");
  else if (warmDecade(lean)) out.push("Mild years, these. The springs come early.");
  const mineTree = plantingsAt(realm, row.site).find((p) => row.home !== null && p.hh === `hh:${row.site}:${row.home}`);
  if (mineTree) out.push(day >= mineTree.bears ? `Our ${mineTree.kind} bears now. My father planted it.` : `We planted ${mineTree.kind === "vineyard" ? "vines" : mineTree.kind === "hedge" ? "a hedge" : "an orchard"}. It'll be years before it bears; it's for the children.`);
  const burned = Object.values(st.plantings).find((p) => p.site === row.site && p.burned !== undefined && day - p.burned < 365);
  if (burned) out.push(`They burned the ${burned.kind === "vineyard" ? "vines" : "orchard"}. Years of work. You don't get that back.`);
  return out.slice(0, 6);
}
