import type { Realm } from "../realm/types.js";
import { FINE, fineLine, fiUnit, peekFine, type FineKind } from "./state.js";

/** The signs over the fine shops' doors: "The Golden Ring, jeweller". */
export const fineSigns = (realm: Realm | null | undefined, site: string): Map<number, string> => new Map((peekFine(realm, site)?.shops ?? []).map((x) => [x.lot, fineLine(x)]));
/** The fine shops as they are drawn and visited: which home, and what is in its window. */
export const fineShops = (realm: Realm | null | undefined, site: string): Array<{ b: number; name: string; kind: FineKind }> => (peekFine(realm, site)?.shops ?? []).map((x) => ({ b: x.lot, name: x.name, kind: x.kind }));
/** What people here say of them. */
export function fineTalkLine(realm: Realm, site: string): string | null {
  const all = peekFine(realm, site)?.shops ?? [];
  if (all.length === 0 || fiUnit(realm, "talk-of-it", site, realm.day) > 0.3) return null;
  const x = all[Math.floor(fiUnit(realm, "talk", site, realm.day) * all.length)]!;
  return x.took > 0 ? `Have you seen the window at ${x.name}? I couldn't buy the ${FINE[x.kind].wares[0]!} if I saved a year.` : `They say ${x.name} hasn't sold a thing all week.`;
}
