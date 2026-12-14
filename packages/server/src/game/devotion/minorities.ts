import { mint } from "../realm/ledger.js";
import { realmNews } from "../realm/log.js";
import { neighbours } from "../realm/generate.js";
import { policyAt } from "../realm/policy.js";
import { departHouseholds } from "../people/migration.js";
import { addGrievance } from "../chatter/grievance.js";
import type { WeekCtx } from "./ctx.js";
import { ready } from "./ctx.js";
import { count, DEV, devDice, devotionPart, devUnit, note, type Minority } from "./state.js";

/**
 * H10 minorities and tolerance (N99). Where enough of a place's people keep another faith than the place's church (N50), they live in a
 * quarter of their own (their homes, shown in their own dress), with a temple of their own once they are many. How the crown treats them
 * follows its law (N50 `heresy`) and its purse: hunted where heresy is hunted (persecuted), made to pay a weekly tax for leave to worship
 * where the place's own treasury runs low (taxed: their household purses pay into it, minted), otherwise let be. The persecuted flee: a
 * household at a time goes down the road to a neighbour that does not hunt them, with a grudge against the crown's man.
 */
export function minoritiesWeek(c: WeekCtx): void {
  const { realm, store, s, day } = c;
  const d = devotionPart(realm);
  if (!c.faith) {
    delete d.minorities[s.id];
    return;
  }
  // The biggest other faith here.
  const by = new Map<string, number[]>();
  for (const r of c.rows) {
    const f = c.faithOf(r);
    if (!f || f === c.faith || r.home === null || !realm.factions[f]) continue;
    by.set(f, [...(by.get(f) ?? []), r.home]);
  }
  const [faith, homes] = [...by].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1))[0] ?? [null, []];
  if (!faith || homes.length < DEV.quarterAt() || homes.length / Math.max(1, c.rows.length) < DEV.quarterShare()) {
    delete d.minorities[s.id];
    return;
  }
  const treasury = s.treasury;
  const treat: Minority["treat"] = policyAt(realm, s.id, "heresy", day) === "persecute" ? "persecuted" : treasury < 40 && s.kingdom ? "taxed" : "tolerated";
  const was = d.minorities[s.id];
  const m: Minority = (d.minorities[s.id] = { faith, people: homes.length, homes: [...new Set(homes)].sort((a, b) => a - b).slice(0, 10), temple: homes.length >= DEV.templeAt(), treat, fled: was?.faith === faith ? was.fled : 0, taxed: was?.faith === faith ? was.taxed : 0 });
  if (!was || was.faith !== faith) {
    count(realm, "quarters");
    note(realm, day, s.id, `a ${realm.factions[faith]?.name ?? faith} quarter (${m.people})`);
  }
  const theirs = c.rows.filter((r) => c.faithOf(r) === faith && r.home !== null);
  // ---- Taxed: each household pays for leave to worship ----
  if (treat === "taxed") {
    const paid = new Set<string>();
    for (const r of theirs) {
      const p = c.purseOf(r);
      const key = `${r.home}`;
      if (!p || paid.has(key) || p.coin < DEV.tax()) continue;
      paid.add(key);
      p.coin -= DEV.tax();
      m.taxed += mint(realm, `s:${s.id}`, DEV.tax(), `the tax on ${realm.factions[faith]?.name ?? "another faith"} in ${s.name}`, undefined, day);
    }
    if (paid.size) count(realm, "minority-taxed", paid.size);
  }
  // ---- Persecuted: a household flees ----
  if (treat === "persecuted" && devUnit(realm, "minority-flee", s.id, day) < DEV.flee()) {
    const to = neighbours(realm, s.id)
      .filter((n) => !n.fallen && !n.way && n.food > 20 && policyAt(realm, n.id, "heresy", day) !== "persecute")
      .sort((a, b) => (a.id < b.id ? -1 : 1))[0];
    const head = theirs.filter((r) => !r.figure).sort((a, b) => (a.id < b.id ? -1 : 1))[Math.floor(devUnit(realm, "minority-who", s.id, day) * theirs.length)];
    if (to && head && ready(store, realm, to.id, day)) {
      const house = new Set(c.rows.filter((x) => x.home === head.home && !x.figure).map((x) => x.id));
      const gone = departHouseholds({ realm, store }, s, to, house.size, devDice(realm, "minority-flight", head.id, day), day, { only: house, purpose: `fleeing ${s.name}, where their faith is hunted` });
      if (gone > 0) {
        s.population = store.people.livingCount(s.id);
        to.population = store.people.livingCount(to.id);
        m.fled += gone;
        const hunter = c.adults.find((r) => r.job === "priest" && c.faithOf(r) === c.faith) ?? c.adults.find((r) => r.job === "guard");
        if (hunter) addGrievance(store, { who: head.id, against: hunter.id, cause: "persecuted", weight: 0.4, day });
        c.evt("minority-fled", head.id, `fled:${head.id}:${day}`, `${head.name}'s household fled ${s.name} for ${to.name}: their faith is hunted here`, 3);
        if (m.fled === gone || devUnit(realm, "minority-news", s.id, Math.floor(day / 91)) < 0.3) realmNews(realm, day, s.id, "faith", `Families of ${realm.factions[faith]?.name ?? "another faith"} are fleeing ${s.name}, where they are hunted.`, 2, [s.name, to.name], { why: "the crown hunts heresy" });
        count(realm, "minority-fled", gone);
        note(realm, day, s.id, `${head.name}'s household fled to ${to.name}`);
      }
    }
  }
}
