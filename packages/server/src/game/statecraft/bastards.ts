import { addGrievance } from "../chatter/grievance.js";
import { raiseAt } from "../realm/crowd.js";
import { realmNews } from "../realm/log.js";
import { addClaim } from "../rule/model.js";
import type { SecretData } from "../secrets/model.js";
import { seedFrom } from "../dice.js";
import { ageOf } from "../liveness/common.js";
import { holderToPurse, purseToPurse } from "../justice/ctx.js";
import type { Realm } from "../realm/types.js";
import { byIdOrder, highBorn, type ScCtx } from "./ctx.js";
import { count, note, peekStatecraft, SC, scUnit, statecraftPart } from "./state.js";

/** The hair a family line gives (N98 M1's likeness, by the surname): the true father's, for a child of an affair. */
export const lineHair = (fatherName: string): number => seedFrom(`kin:${fatherName.split(" ")[1] ?? fatherName}`) % 8;

/**
 * F4 children of affairs and their claims (N101). N45's affairs (kin/affairs.ts) leave children whose true father is not the man who
 * raises them (`claimed_father`, and an N46 `bastard` secret). Such a child takes after their true father's line (N98's likeness reads it
 * from here), and once grown the likeness may give the secret away: a scandal. A high-born father then owns the child or denies them. Owned:
 * a ruler's child has a claim on the throne (N75), a lord's gets a share from the father's coin, a gentleman's from his household; denied,
 * the child bears the father a grudge for life. Shown: the shared look (hair), and the scandal in the news.
 */
export function bastardsWeek(c: ScCtx): void {
  const { realm, s, day, store } = c;
  const st = statecraftPart(realm);
  for (const r of c.rows.filter((x) => x.claimed_father && x.father).sort(byIdOrder)) {
    const father = store.people.get(r.father!);
    if (!father) continue;
    st.lines[r.id] = father.name;
    if (ageOf(r, day) < 12) continue;
    const secret = store.records.get<SecretData>(`sec:bastard:${r.id}`);
    if (!secret || secret.data.exposed || secret.ended !== null) continue;
    if (scUnit(realm, "likeness", r.id, day) >= SC.likeness()) continue;
    // The likeness gives it away.
    store.records.patch<SecretData>(secret.id, { status: "exposed", ended: day, data: { exposed: { day, event: `likeness:${r.id}`, by: "likeness" } } });
    const hair = lineHair(father.name);
    c.pl.likeness = { child: r.name, father: father.name, hair };
    c.evt("likeness-seen", r.id, `likeness:${r.id}`, `Everyone can see it now: ${r.name} has ${father.name}'s face and hair, not ${store.people.get(r.claimed_father!)?.name ?? "their father"}'s`, 4, { target: father.id });
    const fig = father.figure ? realm.figures[father.figure] : undefined;
    const high = highBorn(father) || !!fig;
    realmNews(realm, day, s.id, "scandal", `Tongues wag in ${s.name}: ${r.name} is ${father.name}'s child, by the look of them.`, high ? 3 : 2, [r.name, father.name], { people: [r.id, father.id] });
    count(realm, "likenesses");
    note(realm, day, s.id, `${r.name} known for ${father.name}'s child`);
    if (!high || father.death !== null) continue;
    const owns = scUnit(realm, "own", r.id, father.id) < SC.recognise();
    if (!owns) {
      addGrievance(store, { who: r.id, against: father.id, cause: `denied:${r.id}`, weight: 0.7, day });
      c.evt("child-denied", father.id, `denied:${r.id}`, `${father.name} swore ${r.name} was none of theirs`, 3, { target: r.id });
      count(realm, "children-denied");
      continue;
    }
    c.pl.likeness.owned = true;
    const k = c.k;
    let what = "owned them before the place";
    if (fig && k && k.ruler === fig.id) {
      const child = raiseAt(realm, s.id, r.id, day, `owned by ${fig.name} as their child`);
      if (child) {
        child.parents = [...new Set([...(child.parents ?? []), fig.id])];
        addClaim(realm, child, k, 20, day, `a child of ${fig.name}, owned`);
        what = `owned them, and they have a claim on the throne of ${k.name}`;
      }
    } else if (fig) {
      const n = holderToPurse(realm, `p:${fig.id}`, c.purseOf(r), 20, `${fig.name}'s share for an owned child`, day);
      if (n > 0) what = `owned them, and settled ${n} copper on them`;
    } else if (father.site === s.id) {
      const n = purseToPurse(c.purseOf(father), c.purseOf(r), 10);
      if (n > 0) what = `owned them, and gave them ${n} copper of the household's`;
    }
    c.evt("child-recognised", father.id, `owned:${r.id}`, `${father.name} ${what}`, 4, { target: r.id });
    count(realm, "children-owned");
  }
}

/** The true father's name for a child of an affair (N98's likeness reads it), once the place has looked. */
export const trueLine = (realm: Realm | null | undefined, id: string): string | undefined => (realm ? peekStatecraft(realm)?.lines?.[id] : undefined);
