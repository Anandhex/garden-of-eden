import type { WorldStore } from "../db.js";
import type { Realm } from "../realm/types.js";

/**
 * N43's balance bounds: notable items stay few for the people there are (most items are plain stacks), and named ones are rarer still.
 */
export function checkItemBounds(realm: Realm, store: Pick<WorldStore, "notables" | "people">): Array<{ name: string; ok: boolean; detail: string }> {
  const all = store.notables.list();
  const people = Math.max(1, store.people.count());
  // A legend's relic (N89) is named by its legend, not by deeds, and is kept few by the legends themselves: the rule is about the rest.
  const deeds = all.filter((r) => r.named_by !== "legend");
  const named = deeds.filter((r) => r.name).length;
  const perK = (all.length * 1000) / people;
  return [
    { name: "notables-bounded", ok: perK <= 20, detail: `${all.length} notable items for ${people} people (${perK.toFixed(1)} per thousand)` },
    { name: "named-rare", ok: deeds.length < 10 || named <= deeds.length * 0.3, detail: `${named} of ${deeds.length} have names (and ${all.length - deeds.length} legends' relics)` },
  ];
}
