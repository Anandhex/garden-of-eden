import { holderToPurse } from "../justice/ctx.js";
import { realmNews } from "../realm/log.js";
import type { Figure, Realm } from "../realm/types.js";
import { bodiesOf, mayStand, sitting, type Body } from "../rule/council.js";
import { byIdOrder, type ScCtx } from "./ctx.js";
import { colourOf, count, note, peekStatecraft, SC, scUnit, statecraftPart, type Campaign } from "./state.js";

const PROMISES = ["lower the tolls", "mend the walls", "no new levy", "bread for the poor in a lean year", "a fair price for grain", "a new well in the square", "to keep out of the war"];

/** The candidates for a body's coming vote: those who may stand, at its seat, the best known first (at most three). */
function candidatesFor(realm: Realm, b: Body): Figure[] {
  const franchise = b.h.franchise ?? "guilds";
  return Object.values(realm.figures)
    .filter((f) => f.home === b.site && mayStand(f, franchise))
    .sort((a, x) => x.renown + x.ambition * 20 - (a.renown + a.ambition * 20) || (a.id < x.id ? -1 : 1))
    .slice(0, 3);
}

/**
 * G11 elections and campaigns (N101). Where a council is elected (N75: a council kingdom, a charter crown's council, a free city), its
 * candidates campaign in the weeks before the vote at its seat: a speech in the square with a promise (which people remember), households
 * taking a candidate's colours, and a greedy candidate buying votes (coin from their own purse to a household: sunk out of the books, into
 * the purse). Each speech adds a little to the candidate's name, which the vote (rule/council.ts) weighs. After the vote the winner's
 * promise is remembered. Shown: speeches in the square, and supporters wearing colours.
 */
export function electionsWeek(c: ScCtx): void {
  const { realm, s, day } = c;
  const st = statecraftPart(realm);
  for (const b of bodiesOf(realm).filter((x) => x.site === s.id)) {
    const due = b.h.nextVote;
    const cur = st.campaigns[b.ref];
    // The vote has been held: who won, and their promise remembered.
    if (cur && !cur.winner && (due === undefined || due > cur.due) && day > cur.due) {
      const seated = new Set(sitting(realm, b.h).map((f) => f.id));
      const won = cur.candidates.filter((x) => seated.has(x.id) || b.h.speaker === x.id).sort((a, x) => (b.h.speaker === a.id ? -1 : b.h.speaker === x.id ? 1 : x.backers - a.backers))[0];
      cur.winner = won?.id ?? "";
      if (won) {
        cur.remembered = { who: won.id, promise: won.promise, day };
        note(realm, day, s.id, `${won.name} won a seat, having promised ${won.promise}`);
      }
      continue;
    }
    if (due === undefined || due - day > SC.campaignDays() || due < day) continue;
    let camp: Campaign | undefined = cur && cur.due === due ? cur : undefined;
    if (!camp) {
      const cands = candidatesFor(realm, b);
      if (cands.length < 2) continue;
      camp = { key: b.ref, k: b.kingdom?.id ?? "", site: s.id, due, candidates: cands.map((f) => ({ id: f.id, name: f.name, colour: colourOf(realm, f.name), promise: PROMISES[Math.floor(scUnit(realm, "promise", f.id, due) * PROMISES.length)]!, backers: 0, bought: 0 })) };
      st.campaigns[b.ref] = camp;
      realmNews(realm, day, s.id, "politics", `The campaign for ${b.name}'s council has begun: ${camp.candidates.map((x) => x.name).join(", ")} stand.`, 2, camp.candidates.map((x) => x.name));
      count(realm, "campaigns");
    }
    // This week's speech: the candidates take turns in the square.
    const turn = camp.candidates[Math.floor(day / 7) % camp.candidates.length]!;
    const f = realm.figures[turn.id];
    if (!f?.alive) continue;
    f.renown = Math.min(100, f.renown + 1);
    // Households take colours: each grown head of a household leans to a candidate (the speaker of the week a little more).
    const heads = new Map<number, (typeof c.adults)[number]>();
    for (const r of [...c.adults].sort(byIdOrder)) if (r.home !== null && !heads.has(r.home)) heads.set(r.home, r);
    const colours: Array<{ lot: number; colour: number }> = [];
    for (const [lot, r] of heads) {
      const u = scUnit(realm, "colours", r.id, due);
      if (u > 0.5) continue;
      const pick = camp.candidates[Math.floor((u / 0.5) * camp.candidates.length)] ?? turn;
      colours.push({ lot, colour: pick.colour });
      pick.backers++;
    }
    c.pl.colours = colours.slice(0, 12);
    let bought = 0;
    if (f.greed >= 0.6) {
      for (const r of [...heads.values()].filter((r) => scUnit(realm, "buy", r.id, f.id, day) < 0.15).slice(0, 4)) {
        const n = holderToPurse(realm, `p:${f.id}`, c.purseOf(r), SC.buyVote(), `${f.name} buying votes`, day);
        if (n <= 0) break;
        bought++;
        turn.backers++;
        c.evt("vote-bought", r.id, `bought:${r.id}:${due}`, `${f.name}'s man pressed ${n} copper on ${r.name} for their vote`, 1, { why: "the campaign" });
      }
      turn.bought += bought;
    }
    c.pl.speech = { who: f.id, name: f.name, colour: turn.colour, crowd: Math.min(12, 3 + colours.length), promise: turn.promise };
    c.evt("campaign-speech", f.person ?? f.id, `speech:${f.id}:${day}`, `${f.name} spoke in the square of ${s.name} for a seat on the council, promising ${turn.promise}`, 2, { why: "the coming vote" });
    count(realm, "speeches");
    if (bought) count(realm, "votes-bought", bought);
  }
}

/** The campaign at a place, for the view and the talk. */
export const campaignAt = (realm: Realm, site: string): Campaign | undefined => Object.values(peekStatecraft(realm)?.campaigns ?? {}).find((x) => x.site === site && !x.winner);
