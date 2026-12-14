import type { PersonRow } from "../../store/peopleStore.js";
import { parseDeath } from "../people/death.js";
import { beliefOf, peekFaith } from "../faith/model.js";
import { mint } from "../realm/ledger.js";
import { realmNews } from "../realm/log.js";
import { neighbours } from "../realm/generate.js";
import { ageFrom } from "../people/rules.js";
import { speciesOf } from "../../world/species.js";
import type { WeekCtx } from "./ctx.js";
import { firstName } from "./ctx.js";
import { count, DEV, dayOfYear, devotionPart, devUnit, note, saintsWeek, type Saint, type SaintKind } from "./state.js";

/**
 * H1 saints and relics (N99). A holy person who dies well (a martyr killed for the faith, a healer, a devout elder) may be venerated by
 * the folk of their place, and their church may make them a saint (more readily a martyr, and a church whose faith the place keeps). Their
 * bones lie at a shrine in the temple: each week a cure may be credited to them; on their saint's day the devout of the place and its
 * neighbours come, and leave an offering (townsfolk coin minted into the church, N97's rule). A rich shrine's relics may be stolen to a
 * place nearby; a pedlar may sell fakes of them elsewhere (C6). The canonising is news a legend can be made from (N68).
 */
export function saintsWeekStep(c: WeekCtx): void {
  const { realm, store, s, day } = c;
  const d = devotionPart(realm);
  const st = peekFaith(realm);
  // ---- New holy dead: the dead of the past week (before today) ----
  for (const r of store.people.diedAt(s.id, day - 7)) {
    const rec = parseDeath(r.death);
    if (!rec || rec.day >= day || d.saints[r.id]) continue;
    const b = beliefOf(r);
    if (!b || b.devotion < DEV.holy() || !st?.faiths[b.faith]) continue;
    const kind = holyKind(r, rec.cause, rec.note, day);
    if (!kind) continue;
    const chance = kind === "martyr" ? DEV.martyr() : kind === "healer" ? DEV.healer() : DEV.elder();
    if (devUnit(realm, "venerate", r.id) >= chance) continue;
    const fac = realm.factions[b.faith];
    // The church makes them a saint where its faith is the place's (a martyr always may); otherwise the folk keep a local cult.
    const canon = (b.faith === c.faith || kind === "martyr") && devUnit(realm, "canonise", r.id) < (kind === "martyr" ? 0.8 : 0.5);
    const saint: Saint = { id: r.id, name: `${canon ? "Saint" : "Blessed"} ${firstName(r.name)}`, faith: b.faith, kind, shrine: s.id, home: s.id, died: rec.day, cures: 0, pilgrims: 0, offerings: 0, fakes: 0, feast: dayOfYear(rec.day), ...(canon ? { canonised: day } : {}) };
    d.saints[r.id] = saint;
    const why = kind === "martyr" ? "died for the faith" : kind === "healer" ? "healed the sick for nothing" : "lived a holy life to a great age";
    const witnesses = c.adults.filter((x) => c.faithOf(x) === b.faith && c.devotionOf(x) >= 0.6).slice(0, 6).map((x) => x.id);
    c.evt(canon ? "canonised" : "venerated", witnesses[0] ?? r.id, `saint:${r.id}`, `${r.name}, who ${why}, is ${canon ? `made ${saint.name} by ${fac?.name ?? "the church"}` : `venerated in ${s.name} as ${saint.name}`}; their bones lie at a shrine in the temple`, canon ? 5 : 3, { target: r.id, witnesses, why });
    if (canon) realmNews(realm, day, s.id, "faith", `${fac?.name ?? "The church"} makes ${r.name} of ${s.name} a saint: ${saint.name}, who ${why}.`, 5, [s.name, ...(fac ? [fac.name] : [])], { why });
    count(realm, canon ? "canonised" : "venerated");
    note(realm, day, s.id, `${saint.name} ${canon ? "canonised" : "venerated"} (${kind})`);
  }

  // ---- The shrines here: cures, the saint's day, theft ----
  for (const saint of Object.values(d.saints)) {
    if (saint.shrine !== s.id) continue;
    // A cure credited by chance: a sick or hurt devout of the faith.
    if (devUnit(realm, "cure", saint.id, day) < DEV.cure() * (c.sd.plague > 0 ? 2 : 1)) {
      const sick = c.adults.filter((x) => c.faithOf(x) === saint.faith && c.devotionOf(x) >= 0.5);
      const who = sick[Math.floor(devUnit(realm, "cured", saint.id, day) * sick.length)];
      if (who) {
        saint.cures++;
        c.pl.cured = `${firstName(who.name)} by ${saint.name}`;
        c.evt("miracle", who.id, `cure:${saint.id}:${day}`, `${who.name} was cured at the shrine of ${saint.name}, they say`, saint.cures % 5 === 1 ? 2 : 1, { target: saint.id });
        count(realm, "cures");
      }
    }
    // The saint's day: the devout here and from the places a road joins come, and leave an offering.
    if (saintsWeek(saint, day)) {
      const here = c.adults.filter((x) => c.faithOf(x) === saint.faith && c.devotionOf(x) >= 0.55).length;
      const near = neighbours(realm, s.id).filter((n) => !n.fallen).reduce((a, n) => a + Math.round(n.population * 0.03 * (saint.canonised ? 1 : 0.4)), 0);
      const came = Math.round(here * 0.6) + near;
      saint.pilgrims += came;
      c.pl.saintDay = came;
      const coin = Math.round(came * DEV.offering());
      if (coin > 0 && realm.factions[saint.faith]) saint.offerings += mint(realm, `f:${saint.faith}`, coin, `offerings at the shrine of ${saint.name} in ${s.name}`, undefined, day);
      count(realm, "saints-days");
      if (came >= 30 && devUnit(realm, "saint-news", saint.id, day) < 0.3) realmNews(realm, day, s.id, "faith", `${came} pilgrims came to ${s.name} for the day of ${saint.name}.`, 2, [s.name]);
    }
    // A rich shrine's relics stolen to a place nearby (one of the same faith that wants a saint of its own).
    if (saint.offerings >= DEV.richShrine() && !saint.stolen && devUnit(realm, "theft", saint.id, day) < DEV.theft()) {
      const to = neighbours(realm, s.id).filter((n) => !n.fallen && !n.way && (n.buildings.temple ?? 0) > 0).sort((a, b) => (a.id < b.id ? -1 : 1))[0];
      if (to) {
        saint.stolen = { day, from: s.id };
        saint.shrine = to.id;
        c.evt("relics-stolen", c.adults[0]?.id ?? saint.id, `relics:${saint.id}`, `The relics of ${saint.name} were stolen from ${s.name} in the night, and turned up in ${to.name}`, 4, { target: saint.id });
        realmNews(realm, day, s.id, "faith", `The relics of ${saint.name} were stolen from ${s.name}; ${to.name} now keeps them.`, 4, [s.name, to.name], { why: "a rich shrine draws thieves and envy" });
        count(realm, "relics-stolen");
        note(realm, day, s.id, `relics of ${saint.name} stolen to ${to.name}`);
      }
    }
  }

  // ---- Fake relics (C6): a pedlar sells false bones of a saint of the faith to a devout here, and is gone ----
  const known = Object.values(d.saints).filter((x) => x.faith === c.faith && x.shrine !== s.id && x.canonised);
  if (known.length > 0 && devUnit(realm, "fake", s.id, day) < DEV.fake()) {
    const saint = known[Math.floor(devUnit(realm, "fake-which", s.id, day) * known.length)]!;
    const buyer = c.adults.filter((x) => c.devotionOf(x) >= 0.7 && (c.purseOf(x)?.coin ?? 0) >= 10)[0];
    if (buyer) {
      const p = c.purseOf(buyer)!;
      const paid = Math.min(p.coin, 8);
      // Townsfolk coin, outside the books: the pedlar takes it off down the road.
      p.coin -= paid;
      saint.fakes++;
      c.evt("fake-relics", buyer.id, `fake:${s.id}:${day}`, `${buyer.name} paid ${paid} copper to a pedlar for a finger-bone of ${saint.name}; it was a pig's`, 2);
      count(realm, "fake-relics");
    }
  }
}

function holyKind(r: PersonRow, cause: string, words: string | undefined, day: number): SaintKind | null {
  if ((cause === "execution" || cause === "murder") && /heres|faith|witch|sorcer|mob|burn/i.test(words ?? "")) return "martyr";
  if (cause === "execution" || cause === "murder") return null;
  if (r.job === "healer" || r.job === "herbalist" || r.job === "priest" || r.job === "acolyte") return cause === "illness" ? "healer" : "holy";
  if (cause === "old-age" && ageFrom(r.born_day, day) >= speciesOf(r.species).elderAge) return "holy";
  return null;
}
