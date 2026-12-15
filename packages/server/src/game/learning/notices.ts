import { FEAST_NAMES, nextFeast } from "../feasts/day.js";
import { outlawsNear } from "../justice/outlaws.js";
import { peekJustice } from "../justice/state.js";
import { criedAt } from "../statecraft/edicts.js";
import { byIdOrder, type LeCtx } from "./ctx.js";
import { reads } from "./schools.js";
import { count, LEARN, leUnit, type PlaceLearning } from "./state.js";

/**
 * R9 criers and notices (N103). What a lord wants known is cried in the square and nailed to the board by the temple door: the crown's new
 * laws (N101 G14 `criedAt`), the names of the wanted (N100 G8 outlaws with a price on their head), feast days coming (N87), and the
 * biggest news of the place. A notice stays on the board a fortnight. Those who cannot read hear it from those who can (K1): where no one
 * reads, only the crier's word goes round. Shown: a crier with a bell, and the notice board with people gathered round a reader.
 */
export function noticesWeek(c: LeCtx): void {
  const { realm, s, day, pl } = c;
  const keep = LEARN.noticeDays();
  pl.notices = pl.notices.filter((n) => day - n.day < keep);
  const fresh: PlaceLearning["notices"] = [];
  const add = (text: string, kind: PlaceLearning["notices"][number]["kind"]) => {
    if (pl.notices.some((n) => n.text === text) || fresh.some((n) => n.text === text)) return;
    fresh.push({ text, kind, day });
  };
  const law = criedAt(realm, s.id, day);
  if (law) add(`By order of the crown: ${law.words}`, "law");
  const jus = peekJustice(realm);
  for (const o of jus ? outlawsNear(jus, s.id).slice(0, 2) : []) add(`Wanted: ${o.name}, ${o.price} copper for their head`, "wanted");
  const feast = nextFeast(day);
  if (feast && feast.day - day <= 7 && feast.day >= day) add(`${FEAST_NAMES[feast.kind]} is kept ${feast.day - day <= 1 ? "on the morrow" : `in ${feast.day - day} days`}: all are bidden`, "feast");
  for (const n of realm.news.filter((x) => x.at === s.id && x.importance >= 4 && x.day < day && x.day >= day - 7).slice(-1)) add(n.text, "news");
  if (fresh.length === 0) return;
  pl.notices = [...pl.notices, ...fresh].slice(-5);
  pl.cried = day;
  count(realm, "notices", fresh.length);
  const crier = c.adults.filter((r) => r.job === "guard" || r.job === "clerk").sort(byIdOrder)[0] ?? c.adults.slice().sort(byIdOrder)[0];
  // Readers read it out to the rest; where none reads, the crier's word is all they have.
  const readers = c.adults.filter((r) => reads(r));
  pl.heard = readers.length > 0 ? Math.min(c.adults.length, c.adults.length - readers.length) : Math.round(c.adults.length * 0.5);
  if (crier && fresh.some((n) => n.kind !== "law")) c.evt("notice-cried", crier.id, `notice:${s.id}:${day}`, `${crier.name} rang the bell in the square of ${s.name} and cried: ${fresh.filter((n) => n.kind !== "law")[0]!.text}`, 1);
  const reader = readers.sort((a, b) => leUnit(realm, "readout", a.id, day) - leUnit(realm, "readout", b.id, day))[0];
  if (reader && pl.heard > 0) {
    count(realm, "notices-read-out");
    c.evt("notice-read", reader.id, `noticeread:${s.id}:${day}`, `${reader.name} read the new notice on the board aloud to the crowd at ${s.name}`, 1);
  }
}
