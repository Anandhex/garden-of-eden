[← Plans](README.md) · [Living world](../README.md#realism-review-2026-12-09-crowns-churches-and-change)

# Review, 2026-12-09: what keeps the world from feeling real

**Asked for by the user (2026-12-09):** "review the code and plans properly and come up with things that are blocking the world from having a real world experience, or blocks which make it unrealistic: some religions/churches have more influence on the rules and kingdom, some kingdoms who don't follow religion have less influence, some kingdoms are democratic and some are monarchy, and things can change."

**How it was checked:** a read of the code behind crowns, laws and faith (`realm/politics.ts`, `realm/policy.ts`, `realm/diplomacy.ts`, `realm/factions.ts`, `office/support.ts`, `faith/model.ts`, `faith/day.ts`, `faith/life.ts`, `kingdoms/`, `unrest/bands.ts`, `peoples/generate.ts`, `ambition/seats.ts`), the plans (N13, N45, N48, N50, N56–N59, N64, N69, N74, the 2026-10-23 realism gaps and the 2026-11-16 audit), and a realm-only run of 5 seeds (seed 1 for 10 years, seeds 2–5 for 20) (`realmDay` with no people store, on main at 150ad87) that counted reigns, captured capitals, pretenders, law changes and church rebukes.

**What it found, in one paragraph:** every kingdom in the realm is the same kind of state. Each is a monarchy whose throne goes to "the most standing person living in the capital" (+30 for the old ruler's child), each has exactly one church of its own, every kingdom's people are equally devout, and a church pushes on the laws with the same fixed weight whether its kingdom is a holy land or barely believes. Nothing about how a kingdom is ruled can change: not by reform, not by revolution, not by a coup. On top of that, the run turned up three bugs that make crowns behave in ways no player would believe.

## A. Bugs found in the run (fix first; they break the fiction today)

| # | What happens | Seen | Where |
|---|---|---|---|
| A1 | **A kingdom's capital breaks free while its king still sits in it.** A crown splits (`split` makes the breakaway a `rebels` faction seated at the rebel's *home*), the rebel lives in *another* kingdom's capital, so the rebels' war is declared by *that* kingdom; when the rebels win, `endWar` makes their seat a free city. The capital's kingdom is then `null`, its head is still the old king, and the kingdom goes to war with its own seat every few weeks ("Seldwyn wants Kingswick back") for the rest of the run. | seeds 3 and 4 of 5 (elves from day 757; Seldwyn from day 831, five wars on its own capital) | `realm/factions.ts split`, `realm/diplomacy.ts declareWars` and `endWar` |
| A2 | **A pretender who wins never takes the throne.** A rival "for the crown" (`successionDay`, `challenge` at a capital) founds rebels; if they win, the capital secedes (A1's path) instead of the pretender being crowned. The crown can be lost but never taken. | code; every "for the crown" faction in the run was crushed or seceded | `realm/diplomacy.ts endWar`, `office/support.ts challenge` |
| A3 | **Other peoples' kingdoms lose their ruler for good when the first one dies.** Their capitals are made as `kind: "town"`, and `install` only sets `kingdom.ruler` for `kind === "capital"`, so the orc, dwarf and elf kingdoms have `ruler: null` from then on: no new reign, no law weighed by a ruler, no support, no blessing, no pretenders. | seed 4: the orcs ruler-less from the first succession, head of their hold set | `peoples/generate.ts` (capital kind), `realm/politics.ts install` |
| A4 | **A church rebukes its king every season, forever, and nothing comes of it.** `faithLawsSeason` takes support but the ruler never reweighs the law (tenet pressure is only read when something else calls `decidePolicy`), so the same rebuke repeats. | seed 3: 160 rebukes in 20 years | `faith/life.ts faithLawsSeason` |
| A5 | **Tithes are minted, not given.** The devout's tithe is new coin (`mint` to the faith's coffer), not moved from anyone (§24). | code | `faith/life.ts` holy day |
| A6 | **Cults are kept up by quota.** `ensureFaiths` refounds a cult whenever fewer than two live, at the same seeded town: one town had 13 cults founded and dissolved in 20 years. | seed 4: 13 dead cults at Oakmere | `faith/model.ts ensureFaiths` |
| A7 | Names stack on splits: "the Reformed Reformed New Adventurers' Guild of Kingswick". | seed 4 | `realm/names.ts` / `foundFaction` |

## B. What blocks a real world, ranked by impact

### 1. Every kingdom is ruled the same way, and that can never change (highest impact)
- **One form only.** There is no notion of a government: every kingdom is a monarchy; a free city (`freeSince`) is just a place with no liege. Councils exist only as N40 ambition seats that the head appoints (`ambition/seats.ts`, `rule: "appointed"`) and that decide nothing.
- **The throne is a hamlet headship.** `successionDay` picks the capital's next ruler exactly as it picks a hamlet's elder: the best-standing resident, +30 for a child of the last. The kingdom's own inheritance law (`policy.inheritance`: eldest, eldest son, split, chosen) is used for estates and shops (`kin/estate.ts`) but **not for the crown**. No regent for a child heir (children are simply skipped), no house or dynasty, no claim that outlives a lost throne, no election.
- **No legitimacy.** A usurper, a conqueror's appointee and a long-reigning heir are equally the ruler; nothing makes one harder to unseat. `support` (N69) is the only measure, and at a capital its only outlet is rebels that can't win (A2).
- **Reigns barely turn over and laws barely move.** Across the 5 seeds the 15 human kingdoms changed ruler 3 times in all, and each realm's six kingdoms together changed 11–15 laws in the whole run (`stats.policyChanges`). A new reign reweighs each law with 30% chance; nothing else asks a ruler to.
- Plans: **[N75](n75-who-rules-and-how.md)** (forms of rule, succession by law, legitimacy) and **[N77](n77-when-the-order-changes.md)** (reforms, revolutions, coups, restorations).

### 2. Faith weighs the same everywhere (high impact)
- **Everyone is equally devout.** A person's starting devotion is `0.25 + 0.6 × dice` in every kingdom (`faith/day.ts`), so no kingdom is a holy land and none is worldly.
- **A ruler's piety is a coin toss.** `rulerLean.pious` is a seeded roll; realm figures have no faith or devotion at all, so a king raised from a devout townsperson is no more pious than an atheist.
- **The church's pull is a constant.** `TENET_LAWS` adds +0.25–0.3 to its value whatever the church's size, wealth or the kingdom's devotion; the seer's omen pressure (whose comment says "by how pious the ruler is") is not scaled by piety either. A rebuke costs a fixed −2 support a law (A4).
- **One church per kingdom, always.** `ensureFaiths` founds an `order` at every capital; a kingdom born in play (N64) founds a new church rather than keeping its old one's. There are no faiths shared across crowns, so there is no church that can stand above kings, no holy war between faiths, no kingdom with no state faith (`state_faith` has no values to choose between), no theocracy, no crown that seizes church lands.
- Plan: **[N76](n76-churches-with-power.md)** (piety by kingdom, church power, the ruler's own faith, secular kingdoms, shared churches, crowning and excommunication, schism).

### 3. Kingdoms have no reasons to love or hate each other but raids (medium)
- `opinion` moves only with raids, wars, treaties and N46 plots, and drifts back to 0 (`diplomacy.ts`). Shared or rival faith, a royal marriage, a claim on a throne, a common people or culture, a border town: none of them weigh. War needs `opinion ≤ −50`; there is no war of succession, holy war or war for a claim.
- Treaties are non-aggression, defence, trade, tribute, service and the revolt pact: no marriage alliance, no vassal crown, no league of free cities.
- Plan: **[N78](n78-ties-between-crowns.md)**.

### 4. Older realism gaps still open (medium; not planned here)
From the [2026-10-23 review](../README.md#realism-gaps-review-2026-10-23), checked again in the code:
- **Gap 2, goods don't flow:** a hungry place "buys grain from its neighbours" by sinking coin and gaining food +8 that nobody loses (`realm/economy.ts`); prices still come from the calendar (`priceFactor`), not from supply. N74's alms are the one exception that moves food. Worth its own phase after N78 ("goods that travel").
- **Gap 4, modern child deaths:** infant deaths 3.5% a year and children's 0.6% (`people/rates.ts`).
- **Gap 6, war and fields:** partly built (`realm/harvest.ts` takes hands for the levy; armies slow in winter); no campaigning season that sends levies home for the harvest.

## C. What is already good and should be built on
- One law mechanism (`POLICY_KEYS`, `decidePolicy`, `PRESSURES`, news with a why) that every new pressure can plug into.
- Faith already does work: tenets in N38 choices, omens read by seers, holy days, tithes, alms, missions, bless and denounce (N50, N74).
- N56–N58 give grievances, bands, risings and a crown's answer; N64 makes new kingdoms with their own laws; N69 gives support, renown and challenges. The new phases are mostly *wiring these together at the level of the crown*, not new machinery.

## D. Proposed order (waiting for the user's go-ahead)
1. **N75 step 0: the bugs A1–A7** (one small PR, tests for each).
2. **N75 steps 1–3:** forms of rule, succession by law with regents, legitimacy.
3. **N76 steps 1–3:** piety by kingdom, church power that scales its pull, the ruler's own faith, the rebuke loop closed.
4. **N77 steps 1–3:** reforms, revolutions and coups that change the form of rule.
5. **N76 steps 4–5:** shared churches above crowns, crowning, excommunication, schism.
6. **N78:** ties between crowns (faith, marriages, claims), wars with reasons.

Each step runs the nightly bounds before it merges (long runs on the user's computer), and keeps the N56 lesson: more pressure must not mean every kingdom in revolt.
