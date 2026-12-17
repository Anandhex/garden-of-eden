import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import { cultureById } from "../culture/model.js";
import type { Realm } from "../realm/types.js";
import { lettersOf } from "../people/traits.js";
import { dressOf, FOLK } from "./customs.js";
import { historiesAt } from "./books.js";
import { blackDay, blackName } from "./luck.js";
import { peekLearning } from "./state.js";
import { unheardOf } from "./world.js";
import { WAYS, WAY_KINDS } from "./ways.js";

/**
 * Knowledge and the wider world (N103) as it is seen. Read-only: only peeks at the realm.
 * - A place's `locale.learning` (drawn by the client's iso/learning.ts): the schoolroom with children at benches and a reader reading a
 *   notice aloud (K1); the library's chained books and copyists at desks (K2); the new plough in a field, the new loom in a shop (K3); a
 *   locked workshop and an apprentice slipping out at night (K4); the place's dress colour (K5); candles at the memorial stone (K6); a
 *   patron's statue, painted wall or a bard (K7); a healer's sign, a queue and herb beds (K8); the craze played at the fair (K9); folk who
 *   will not set out on the black day (K10); an interpreter beside a foreign trader (K11); children playing, carrying water and minding
 *   geese (F8); apprentices at the bench and a masterpiece shown (E8); boats on the water, at the quay and the ferry (R5); a rider and a
 *   letter read aloud (R6); the mapmaker's stall (R8); the crier with a bell and the notice board (R9).
 * - A townsperson's talk lines (npc/depth/facts.ts).
 */
export interface LocaleLearning {
  school?: { kind: "church" | "guild" | "house"; pupils: number };
  readers: number;
  reading?: boolean;
  library?: { books: number; copyists: number; burned: boolean };
  ways: string[];
  newWay?: { way: string; scorned: boolean };
  locked?: boolean;
  slipped?: { caught: boolean };
  dress?: string;
  drift: number;
  remembering?: boolean;
  works: Array<{ kind: "statue" | "wall" | "song" | "book"; byName: string }>;
  healer?: { method: "herbs" | "prayer" | "surgery" | "quackery"; skill: number; queue: number };
  craze?: { name: string; kind: string };
  black?: { stayed: number };
  interpreter?: { n: number; lacking: boolean };
  kids?: { play: number; water: number; geese: number; school: number; apprenticed: number };
  bench: number;
  masterpiece?: { passed: boolean };
  boats?: { fishing: number; trade: number; ferry: boolean; quay: boolean; sunk: boolean; laid?: number; idle?: number };
  rider?: boolean;
  readAloud?: boolean;
  mapmaker?: { places: number };
  notices: number;
  crier?: boolean;
}

export function localeLearning(realm: Realm | null | undefined, site: string | null | undefined, day: number): LocaleLearning | null {
  if (!config.society.learning || !realm || !site) return null;
  const pl = peekLearning(realm)?.places[site];
  if (!pl) return null;
  const out: LocaleLearning = {
    readers: pl.readers,
    ways: WAY_KINDS.filter((w) => pl.ways[w]),
    drift: pl.drift,
    works: pl.works.slice(-4).map((w) => ({ kind: w.kind, byName: w.byName })),
    bench: Math.min(6, pl.bench),
    notices: Math.min(5, pl.notices.length),
  };
  if (pl.school) out.school = { kind: pl.school.kind, pupils: Math.min(16, pl.school.pupils) };
  if (pl.notices.length > 0 && pl.readers > 0) out.reading = true;
  if (pl.books > 0 || pl.copyists > 0) out.library = { books: Math.min(40, pl.books), copyists: pl.copyists, burned: pl.burned !== undefined && day - pl.burned < 28 };
  if (pl.newWay && day - pl.newWay.day < 48) out.newWay = { way: pl.newWay.way, scorned: !!pl.newWay.scorned };
  if (WAY_KINDS.some((w) => pl.ways[w]?.secret)) out.locked = true;
  if (pl.slipped && day - pl.slipped.day < 14) out.slipped = { caught: pl.slipped.caught };
  const dress = dressOf(realm, site);
  if (dress) out.dress = dress.colour;
  if (pl.remembering && day - pl.remembering.day < 7) out.remembering = true;
  if (pl.healer) out.healer = { method: pl.healer.method, skill: pl.healer.skill, queue: pl.queue };
  if (pl.craze) out.craze = { name: pl.craze.name, kind: pl.craze.kind };
  if (blackDay(realm, site, day)) out.black = { stayed: pl.black === day ? pl.stayed : 0 };
  if (pl.interpreters > 0 || pl.foreign) out.interpreter = { n: Math.min(4, pl.interpreters), lacking: !!pl.foreign };
  if (pl.kids) out.kids = { ...pl.kids };
  if (pl.masterpiece && day - pl.masterpiece.day < 28) out.masterpiece = { passed: pl.masterpiece.passed };
  if (pl.boats) out.boats = { ...pl.boats, sunk: pl.sunk !== undefined && day - pl.sunk < 14 };
  if (pl.rider !== undefined && day - pl.rider < 7) out.rider = true;
  if (pl.readAloud !== undefined && day - pl.readAloud < 7) out.readAloud = true;
  if (pl.mapmaker) out.mapmaker = { places: pl.mapmaker.places };
  if (pl.cried !== undefined && day - pl.cried < 7) out.crier = true;
  return out;
}

/** What a talking person knows of learning and the world about them, as plain lines for their talk sheet. */
export function learningTalkLines(realm: Realm | null | undefined, row: Pick<PersonRow, "id" | "name" | "site" | "home" | "job" | "cls" | "traits"> | null, day: number): string[] {
  if (!config.society.learning || !realm || !row) return [];
  const pl = peekLearning(realm)?.places[row.site];
  if (!pl) return [];
  const out: string[] = [];
  const reads = lettersOf(row);
  if (pl.notices.length > 0) {
    const n = pl.notices.at(-1)!;
    out.push(reads >= 1 ? `There's a new notice on the board: "${n.text}"` : `They've nailed something up on the board. Somebody read it out: ${n.text.toLowerCase()}. I can't read it myself.`);
  }
  if (pl.newWay && day - pl.newWay.day < 96) {
    const w = WAYS[pl.newWay.way];
    out.push(pl.newWay.scorned ? `They're using ${w.name} over the hill. Newfangled rubbish; my grandfather's way was good enough.` : `We've ${w.name} now. It ${w.does}. You won't see better anywhere.`);
  }
  if (pl.slipped && day - pl.slipped.day < 60) out.push(pl.slipped.caught ? `They caught ${pl.slipped.who} slipping out at night with the guild's secret. There'll be trouble.` : `${pl.slipped.who} ran off with the guild's secret. The masters are furious.`);
  if (pl.mocks) {
    const n = realm.settlements[pl.mocks];
    if (n) out.push(`Those ${FOLK[n.terrain] ?? "folk"} of ${n.name}! You can't understand a word they say, and the way they dress...`);
  }
  if (pl.remembering && day - pl.remembering.day < 7) out.push(`We keep the day of ${pl.remembering.title}. There'll be candles at the stone tonight, and old ${row.job === "elder" ? "me" : "Grandmother"} telling it again.`);
  const work = pl.works.at(-1);
  if (work) out.push(work.kind === "statue" ? `${work.byName} paid for that statue in the square. Of themselves, mind.` : work.kind === "song" ? `The bards sing of ${work.byName} now. Paid for every verse.` : work.kind === "wall" ? `${work.byName} had the church wall painted. You can see their face among the saints.` : `${work.byName} had a book written of their deeds. Not that many here can read it.`);
  if (pl.healer) {
    const h = pl.healer;
    out.push(h.method === "quackery" ? `Don't go to ${h.name}. Took my coin and left me worse.` : pl.queue >= 3 ? `They come from all round to ${h.name}. There's a queue at the door every morning.` : `${h.name} sees to the sick here, with ${h.method === "herbs" ? "herbs" : h.method === "prayer" ? "prayer" : "the knife"}.`);
  }
  if (pl.craze) out.push(`Everyone's mad for ${pl.craze.name} this year${pl.craze.from ? `; it came from ${realm.settlements[pl.craze.from]?.name ?? "down the road"}` : ""}.`);
  if (blackDay(realm, row.site, day)) out.push(`I'm not setting foot on the road today. It's ${blackName(realm, row.site)}.`);
  if (pl.foreign) out.push(`Nobody here speaks the tongue of ${realm.settlements[pl.foreign]?.name ?? "the neighbours"}. The traders just shout and point.`);
  else if (pl.tongues.length > 0) out.push(`There are some here who speak the tongue of the ${cultureById(realm, pl.tongues[0]!)?.name ?? "neighbours"}; they're hired when the foreign merchants come.`);
  if (pl.masterpiece && day - pl.masterpiece.day < 60) out.push(pl.masterpiece.passed ? `${pl.masterpiece.name}'s masterpiece is in the hall. A master now, at last.` : `They turned down ${pl.masterpiece.name}'s masterpiece. Another year on the road for them.`);
  if (pl.sunk !== undefined && day - pl.sunk < 60) out.push("We lost a boat in the storm. The crew swam for it; the boat's at the bottom.");
  if (pl.robbed !== undefined && day - pl.robbed < 60) out.push("River pirates took a boat below the town. Nobody's safe on the water.");
  if (pl.readAloud !== undefined && day - pl.readAloud < 14 && reads === 0) out.push("A letter came for my neighbour. The clerk read it out to her on the step.");
  const far = unheardOf(realm, row.site);
  if (far && (reads === 0 || row.cls === "commoner")) out.push(`${realm.settlements[far]!.name}? Never heard of it. Is it past the hills?`);
  const hist = historiesAt(realm, row.site)[0];
  if (hist && pl.books >= 6 && reads >= 1) out.push(`The brothers have a book of ${hist} in their library, chained to the desk.`);
  if (reads >= 2 && row.cls !== "noble") out.push("I learned my letters at the school. It's served me well with the accounts.");
  return out.slice(0, 6);
}
