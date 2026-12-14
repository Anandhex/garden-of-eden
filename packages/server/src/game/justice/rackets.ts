import type { PersonRow } from "../../store/peopleStore.js";
import { addGrievance } from "../chatter/grievance.js";
import { gangsAtPlace } from "../gangs/day.js";
import { guildAt } from "../thieves/guilds.js";
import { tradeOf } from "../trade/model.js";
import { realmNews } from "../realm/log.js";
import type { WeekCtx } from "./ctx.js";
import { bravery, byIdOrder, purseToHolder, purseToPurse } from "./ctx.js";
import { count, JUS, jusDice, note } from "./state.js";

/**
 * C2 protection rackets (N100). A gang of the place (N88) calls on a few shops (E9 keepers, by their lots) at closing time and asks for
 * its coin for "safety": the household's purse pays it to the thieves' guild (N47; townsfolk coin minted into the guild). A keeper who
 * refuses (the brave, or one with nothing to give) has the shop's window smashed, or now and then the shop gutted and boarded up (N94's
 * boarded fronts, without the N62 fire spreading: it is a gutting, not a blaze). A brave one goes to the watch: an extortion case (an
 * assault before the law, N48) against the gang's leader. Shown: thugs at the shops' doors, smashed windows for a few weeks.
 */
export function racketsWeek(c: WeekCtx): void {
  const { realm, store, s, day, pl } = c;
  pl.thugs = [];
  pl.smashed = pl.smashed.filter((x) => x.until > day);
  delete pl.gutted;
  const gang = gangsAtPlace(store, s.id)[0];
  if (!gang) return;
  const rng = jusDice(realm, "racket", s.id, day);
  if (rng() >= JUS.racket()) return;
  const leader = c.byId.get(gang.data.leader);
  if (!leader) return;
  const guild = guildAt(realm, s.id);
  const members = new Set(gang.data.members);
  const shops = c.adults.filter((r) => r.shop !== null && r.shop !== undefined && !members.has(r.id) && r.faction !== guild?.id).sort(byIdOrder);
  if (shops.length === 0) return;
  // Which shops this week: by the dice, a few.
  const picked: PersonRow[] = [];
  const pool = [...shops];
  while (picked.length < JUS.racketShops() && pool.length > 0) picked.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]!);
  const thugs = gang.data.members.filter((m) => c.byId.has(m)).slice(0, 3);
  let paid = 0;
  for (const k of picked) {
    pl.thugs.push(k.shop!);
    const purse = c.purseOf(k);
    const refuses = rng() < bravery(k) * 0.6 || !purse || purse.coin < JUS.pay();
    if (!refuses) {
      // To the guild's coffer, or (a gang with no guild) to its leader's household.
      const got = guild ? purseToHolder(realm, purse, `f:${guild.id}`, JUS.pay(), `protection from ${k.name}'s shop`, day) : purseToPurse(purse, c.purseOf(leader), JUS.pay());
      if (got > 0) {
        paid++;
        c.evt("protection", k.id, `protection:${k.id}:${day}`, `${k.name} paid ${gang.data.name} for the safety of their shop`, 1, { target: leader.id, witnesses: thugs });
        continue;
      }
    }
    // Refused: the window goes in, or the shop is gutted.
    const gut = rng() < JUS.burn();
    if (gut) {
      const st = tradeOf(realm);
      const boards = (st.boarded[s.id] ??= []);
      boards.push({ lot: k.shop!, day, trade: k.job, name: k.name });
      if (boards.length > 6) boards.splice(0, boards.length - 6);
      pl.gutted = k.name;
      count(realm, "shops-gutted");
    }
    pl.smashed.push({ lot: k.shop!, until: day + 21 });
    if (pl.smashed.length > 6) pl.smashed.splice(0, pl.smashed.length - 6);
    c.evt("shop-smashed", leader.id, `smashed:${k.id}:${day}`, `${gang.data.name} ${gut ? "gutted" : "smashed the window of"} ${k.name}'s shop in ${s.name}, who would not pay`, gut ? 4 : 3, { target: k.id, witnesses: thugs, why: "would not pay for protection" });
    addGrievance(store, { who: k.id, against: leader.id, cause: `racket:${day}`, weight: gut ? 0.6 : 0.35, day });
    count(realm, "shops-smashed");
    if (gut) realmNews(realm, day, s.id, "crime", `${gang.data.name} gutted ${k.name}'s shop in ${s.name} for refusing to pay them.`, 3, [s.name, k.name]);
    // A brave keeper goes to the watch.
    if (rng() < JUS.brave() * bravery(k) * 2) {
      const id = `case:extortion:${leader.id}:${day}`;
      if (!store.records.has(id)) {
        store.records.put({ id, kind: "case", site: s.id, a: k.id, b: leader.id, since: day, status: "open", ended: null, data: { crime: "assault", accused: leader.id, accuser: k.id, witnesses: [k.id], text: "extortion" } });
        c.evt("went-to-watch", k.id, `watch:${k.id}:${day}`, `${k.name} went to the watch of ${s.name} about ${gang.data.name}'s racket`, 3, { target: leader.id, why: "the shop was smashed" });
        count(realm, "went-to-watch");
      }
    }
  }
  if (paid > 0) count(realm, "protection", paid);
  note(realm, day, s.id, `${gang.data.name} called on ${picked.length} shops: ${paid} paid`);
}
