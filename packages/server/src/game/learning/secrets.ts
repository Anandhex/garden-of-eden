import { realmNews } from "../realm/log.js";
import { addGrievance } from "../chatter/grievance.js";
import { byIdOrder, neighbours, type LeCtx } from "./ctx.js";
import { guildsAt } from "./schools.js";
import { WAYS, WAY_KINDS } from "./ways.js";
import { clamp, count, LEARN, leUnit, note, placeLe } from "./state.js";

/**
 * K4 guild secrets (N103). A way hit on where a guild has its hall is kept as the guild's secret (K3: it does not go by the road). Now and
 * then an apprentice (or a spy for another town) tries to slip off with it by night: caught, they answer to their master (a grievance);
 * away, they carry it to a neighbouring town, which takes it up on its own week, and the trade moves with it (the place loses a little of
 * its living, the secret is out). Shown: a locked workshop with a bar across its door, and an apprentice caught slipping out at night.
 */
export function secretsWeek(c: LeCtx): void {
  const { realm, s, day, pl } = c;
  const secrets = WAY_KINDS.filter((w) => pl.ways[w]?.secret);
  if (secrets.length === 0) return;
  if (guildsAt(realm, s.id).length === 0) {
    // The guild is gone: its secrets are only ways now.
    for (const w of secrets) delete pl.ways[w]!.secret;
    return;
  }
  if (leUnit(realm, "slip", s.id, day) >= LEARN.slip()) return;
  const way = secrets[Math.floor(leUnit(realm, "slip-way", s.id, day) * secrets.length)]!;
  const who = c.adults.concat(c.children).filter((r) => r.job === "apprentice").sort((a, b) => leUnit(realm, "slipper", a.id, day) - leUnit(realm, "slipper", b.id, day))[0];
  const to = neighbours(realm, s).filter((n) => !placeLe(realm, n.id).ways[way]).sort((a, b) => leUnit(realm, "slip-to", a.id, day) - leUnit(realm, "slip-to", b.id, day))[0];
  if (!to) return;
  const name = who?.name ?? "a stranger";
  const caught = leUnit(realm, "slip-caught", s.id, day) < LEARN.caught();
  pl.slipped = { day, caught, way, who: name };
  if (caught) {
    count(realm, "secrets-kept");
    const master = who?.master_id ? c.byId.get(who.master_id) : c.adults.filter((r) => WAYS[way].jobs.includes(r.job)).sort(byIdOrder)[0];
    if (who) c.evt("secret-caught", who.id, `slip:${s.id}:${day}`, `${who.name} was caught slipping out of ${s.name} by night with the guild's secret of ${WAYS[way].name}`, 3, { ...(master ? { target: master.id } : {}), why: `to sell it in ${to.name}` });
    if (who && master) addGrievance(c.store, { who: master.id, against: who.id, cause: `secret:${s.id}:${day}`, weight: 0.2, day });
    note(realm, day, s.id, `${name} caught with the secret of ${WAYS[way].name}`);
    return;
  }
  // Away with it: the neighbour takes it up next week; the secret is out here.
  const np = placeLe(realm, to.id);
  if (!np.caught) np.caught = { way, from: s.id, day };
  delete pl.ways[way]!.secret;
  s.prosperity = clamp(s.prosperity - 1, 0, 100);
  count(realm, "secrets-stolen");
  if (who) c.evt("secret-stolen", who.id, `stole:${s.id}:${way}`, `${who.name} ran off from ${s.name} to ${to.name} with the guild's secret of ${WAYS[way].name}`, 3, { why: "a better price for it" });
  realmNews(realm, day, s.id, "life", `The secret of ${WAYS[way].name} has gone from ${s.name} to ${to.name}, carried off by ${name}.`, 2, [s.name, to.name]);
  note(realm, day, s.id, `the secret of ${WAYS[way].name} was carried to ${to.name}`);
}
