import type { PersonRow } from "../../store/peopleStore.js";
import { killPerson } from "../people/index.js";
import { realmNews } from "../realm/log.js";
import { isBand } from "../wild/bands.js";
import type { Captivity } from "../realm/fall.js";
import type { WeekCtx } from "./ctx.js";
import { byIdOrder, kinRows } from "./ctx.js";
import { count, JUS, jusDice, justicePart, note } from "./state.js";

/**
 * C7 kidnap and ransom (N100; finishes N79's "captives" leftover). A band of the wild (N79 bands: bandits, orcs, raiders) that raided a
 * place this past week may carry off one of its people: the row is held (`captive`, as N26I's gang captives, kept where it was taken, so
 * it is no longer at work or at home) and a ransom note comes to the family, priced by their standing. Each week after: the kin pay from
 * the household's purse if they can (the coin goes to the band's hoard, out of the books with the townsfolk's coin); if not, the place's
 * guards and hunters ride out to rescue them (a chance by how many there are); after some weeks unpaid and unrescued, the captive is
 * lost: never seen again (`missing`, not a death the bounds count as a killing). Shown: the ransom note at the family's door, and the
 * captives roped at the band's camp in the woods.
 */
export function kidnapWeek(c: WeekCtx): void {
  takeOne(c);
  captivesOf(c);
}

function takeOne(c: WeekCtx): void {
  const { realm, store, s, day } = c;
  const band = Object.values(realm.packs)
    .filter((p) => isBand(p) && p.foe === s.id && p.lastAttack !== undefined && p.lastAttack < day && p.lastAttack >= day - 7 && p.count >= 2)
    .sort((a, b) => (a.id < b.id ? -1 : 1))[0];
  if (!band) return;
  const rng = jusDice(realm, "kidnap", s.id, day);
  if (rng() >= JUS.take()) return;
  const pool = c.adults.filter((r) => !r.figure && r.job !== "guard" && r.cls !== "royal").sort(byIdOrder);
  if (pool.length === 0) return;
  const r = pool[Math.floor(rng() * pool.length)]!;
  const bandName = band.alpha && realm.figures[band.alpha]?.alive ? `${realm.figures[band.alpha]!.name}'s band` : `the ${band.kind ?? band.species} band`;
  const rank = r.cls === "noble" ? 4 : r.cls === "merchant" || r.cls === "gentry" ? 2 : 1;
  const asked = JUS.ransom() * rank;
  const cap: Captivity = { by: band.id, since: day, worth: rank, use: "ransom", home: s.id, ransom: { asked, sent: 0 } };
  store.people.update(r.id, { captive: JSON.stringify(cap) });
  justicePart(realm).captives[r.id] = { id: r.id, name: r.name, home: s.id, ...(r.home !== null ? { homeNo: r.home } : {}), band: band.id, bandName, since: day, asked };
  c.evt("captive-taken", r.id, `captive:${r.id}:${day}`, `${r.name} was carried off from ${s.name} by ${bandName}, and a note came asking ${asked} copper`, 5, { why: "taken in the raid" });
  realmNews(realm, day, s.id, "crime", `${bandName} carried off ${r.name} of ${s.name} and ask ${asked} copper for them.`, 3, [s.name, r.name], { people: [r.id] });
  count(realm, "captives-taken");
  note(realm, day, s.id, `${r.name} taken by ${bandName}, ${asked} asked`);
}

function captivesOf(c: WeekCtx): void {
  const { realm, store, s, day } = c;
  const st = justicePart(realm);
  const guards = c.adults.filter((r) => r.job === "guard" || r.job === "hunter").length;
  for (const k of Object.values(st.captives).sort(byIdOrder)) {
    if (k.fate || k.home !== s.id || k.since >= day) continue;
    const row = store.people.get(k.id);
    if (!row || row.death !== null || !row.captive) {
      k.fate = "escaped";
      k.ended = day;
      continue;
    }
    const rng = jusDice(realm, "captive", k.id, day);
    const kin = kinRows(store, row).filter((x) => x.site === s.id && !x.captive);
    // The family pays: the household with the most coin.
    const payer = kin.map((x) => ({ x, p: c.purseOf(x) })).filter((y) => (y.p?.coin ?? 0) >= k.asked).sort((a, b) => b.p!.coin - a.p!.coin || byIdOrder(a.x, b.x))[0];
    if (payer) {
      payer.p!.coin -= k.asked;
      free(c, row, k, "ransomed");
      c.evt("ransom-paid", payer.x.id, `ransom:${k.id}`, `${payer.x.name} paid ${k.asked} copper to ${k.bandName} for ${row.name}`, 4, { target: row.id });
      count(realm, "ransoms-paid");
      continue;
    }
    // A rescue party of the place's guards and hunters.
    if (guards > 0 && rng() < JUS.rescue() * Math.min(2, 0.5 + guards / 8)) {
      free(c, row, k, "rescued");
      const lead = c.adults.filter((r) => r.job === "guard" || r.job === "hunter").sort(byIdOrder)[0];
      c.evt("captive-rescued", lead?.id ?? row.id, `rescue:${k.id}`, `${lead ? `${lead.name} and the men of ${s.name}` : `The men of ${s.name}`} brought ${row.name} back from ${k.bandName}`, 4, { target: row.id });
      realmNews(realm, day, s.id, "crime", `The men of ${s.name} rode out and freed ${row.name} from ${k.bandName}.`, 3, [s.name, row.name], { people: [row.id] });
      count(realm, "captives-rescued");
      continue;
    }
    if (day - k.since >= JUS.lostAfter() * 7) {
      k.fate = "lost";
      k.ended = day;
      killPerson(realm, store, row.id, { cause: "missing", day, note: `carried off by ${k.bandName} and never seen again` });
      c.evt("captive-lost", row.id, `lost:${k.id}`, `${row.name}, carried off by ${k.bandName}, was never seen again`, 4, {});
      count(realm, "captives-lost");
    }
  }
}

export function free(c: Pick<WeekCtx, "store" | "day">, row: PersonRow, k: { fate?: string; ended?: number }, how: "ransomed" | "rescued"): void {
  c.store.people.update(row.id, { captive: null });
  k.fate = how;
  k.ended = c.day;
}

/** The captives of a place now (the view's ransom notes; the band's camp). */
export const captivesFrom = (st: { captives: Record<string, { home: string; fate?: string }> }, site: string): number => Object.values(st.captives).filter((x) => !x.fate && x.home === site).length;
