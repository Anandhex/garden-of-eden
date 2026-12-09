[← Plans](README.md) · [Stage 5: N75](../stage-5-power-and-conflict.md#n75-who-rules-and-how) · [Review 2026-12-09](review-2026-12-09-what-feels-unreal.md)

# N75 plan: Who rules, and how

**In one line:** kingdoms are ruled in different ways (a hereditary crown, an elected crown, a council of a free city or a merchant republic, a church's rule, a chief who holds by strength), the throne passes by the kingdom's own law with regents for child heirs and houses that remember their claims, and every ruler carries a **legitimacy** that decides how hard they are to unseat. Step 0 fixes the crown bugs the 2026-12-09 review found.

**Asked for by the user (2026-12-09):** "some kingdoms are democratic and some are monarchy, and things can change." (The change itself is [N77](n77-when-the-order-changes.md).)

**Read first:** [plans README](README.md) sections 3, 14, 21, 22, 24, 26; the [review](review-2026-12-09-what-feels-unreal.md). Builds on N13 (heads, liege chain, `successionDay`), N40 (council seats), N45 (inheritance law, houses), N56–N58 (grievances, bands, a crown's answer), N64 (new kingdoms, free cities), N69 (support, renown, challenges), N74 (laws listed and proclaimed). Feeds [N76](n76-churches-with-power.md), [N77](n77-when-the-order-changes.md), [N78](n78-ties-between-crowns.md).

## What exists

- `Kingdom` has `ruler`, `crown` (a faction), `policy` (laws), `laws` (slavery, serfdom). No field says how it is ruled.
- `successionDay` (`realm/politics.ts`) fills every empty headship, the capital included, with the best-standing resident (+30 for a child of the last head), else someone raised from the crowd; a close, ambitious rival founds rebels ("X for the crown").
- `install` sets `kingdom.ruler` only when the place is `kind === "capital"`.
- The kingdom's inheritance law (`policyOf(…, "inheritance")`) runs estates and shops (`kin/estate.ts`), not the throne.
- `rulerLean` (`realm/policy.ts`) reads one figure's traits; with no ruler it reads the seed.
- Council seats (`ambition/seats.ts`): 2–5 a place by size, `rule: "appointed"` by the head, no powers.
- Free cities: a place with `freeSince` and no kingdom, its head a "lord".

## Decisions

1. **A kingdom has a form of rule**, `Kingdom.rule` (optional; absent reads as the kingdom's born form from the seed, like `bornWith` for laws):
   ```ts
   rule: {
     form: "crown" | "elective" | "council" | "church" | "chief";
     since: number; why: string;
     /** council: who may vote and sit (N77 widens or narrows it). */
     franchise?: "nobles" | "guilds" | "freeholders" | "all_free";
     /** council and elective: the seats, by figure or row id; the speaker (council) is the head of state. */
     seats?: string[]; speaker?: string; term?: number; nextVote?: number;
     /** a crown bound by a charter (N77's reform): the council must agree to new taxes, levies and wars. */
     charter?: boolean;
   }
   ```
   - **crown** (hereditary monarchy): the throne passes by the kingdom's inheritance law.
   - **elective** (an elected crown): on a death the electors (the court's nobles and the heads of its cities, and in a devout kingdom the church's head, N76) choose among the candidates.
   - **council** (a republic: the "democratic" form of the time): a council of seats elected each term by those the franchise lets vote; it chooses a speaker (doge, first burgher) who is head of state; laws pass by its vote. With `franchise: "all_free"` it is as democratic as the world gets.
   - **church** (a theocracy): the state faith's head rules; the clergy choose the next. Only where N76's church power is high.
   - **chief** (a chiefdom, most peoples' kingdoms): the strongest takes it; a challenger may fight for it.
   - Free cities (N64) are councils of one place, `franchise: "guilds"` by default.
2. **Forms at the start, by seed, culture and people,** so a realm always has variety: humans' kingdoms mostly crowns, with at least one elective or council among them when there are three or more; a council only where the capital is rich in trade (market, guild hall); a church only where the kingdom's piety (N76) is high; orcs, goblins, ogres, gnolls and giants chiefs; dwarves elective (the clan heads choose); elves crowns or councils. The weights live in data (`data/rule/forms.json`) so they can be tuned without code.
3. **Succession by the law** (`game/rule/succession.ts`, called from `successionDay` for capitals only; other places keep today's rule).
   - **crown:** the heir by the kingdom's `inheritance` law over the dead ruler's kin (`parents` links, then siblings, then cousins through a shared parent): `eldest`, `eldest_son`, `chosen` (the ruler's named heir, picked by standing among kin when they named none), and `split`: the kingdom is divided between the two eldest adult children when it has at least eight places (the younger's half becomes a new kingdom by N64's founding, inside `config.maxKingdoms`; else the elder takes all and the younger has a claim). With no kin, the best-standing noble of the court becomes the first of a new house, with low legitimacy.
   - **A child heir gets a regent:** the heir's surviving parent, else the best-standing noble, rules in their name until the heir comes of age (`species.adultAge`). A regent with ambition over 0.7 and loyalty under 0.35 may keep the throne (a usurpation, N77) or the heir may die suspiciously (a secret, N46).
   - **elective:** each elector votes for a candidate by their regard for them (`figureRegard`, N69), their faction's agenda (N73) and coin offered (bribes go through `transfer` and can be found out, N46/N48). Most votes wins; a tie goes to the most standing. The loser keeps a claim.
   - **council:** each term (default 2 game years), seats are re-voted: candidates are the place's rows and figures whose N40 `office` ambition is live and whose class the franchise admits; voters are a sample of the franchise's rows per place (as `support.ts` samples `SAMPLE` townsfolk), each voting by outlook and relationship. The council then elects a speaker. No per-person loop over 20,000 rows.
   - **church:** the clergy (N73 roles, the faith's officers) choose the most devout and standing of them.
   - **chief:** the strongest (tier, then bravery) of the capital's grown fighters; a rival within one tier may challenge to a duel (one fight, the loser dead or exiled).
4. **Houses and claims.** A ruling family is a **house** (`Figure.house`, its name from the founder's family name or seat). Whoever is passed over by law, outvoted, or deposed keeps a **claim** on that throne (`realm.society.rule.claims`: who, which kingdom, how strong, since when). Claims pass to their heirs, fade over two generations, and are what N77's restorations and N78's wars of succession are made of.
5. **Legitimacy**, 0..100 per ruler (`Figure.legit`, recomputed each season like `support`), from: how they came to rule (heir by law 70, elected 70, appointed by the council 60, regent 40, usurper or conqueror 20, the first of a new house 35), years on the throne (+2 a year to 20), a church's crowning or refusal (N76: ±15), victories and defeats (N69 ventures), and broken law (a tax the charter didn't allow, −10). It changes:
   - **pretenders:** a claimant or rival founds rebels only when the ruler's legitimacy is under 50, more likely the lower it is (today it's a fixed 50% roll);
   - **nobles' loyalty:** a court noble's regard for a ruler under 30 legitimacy drops, and under 20 they may hire guards and sit out a war (N58's private guards);
   - **support:** a challenge (N69) at a capital needs support ≤ −10 **and** legitimacy under 40.
6. **Laws by the form.** `decidePolicy` reads `ruleLean` instead of `rulerLean`: for a crown, elective or church it is the ruler's lean (the church's form adds N76's tenet pressure at double weight); for a council it is the **median** of the seats' leans and a change needs a majority, reported in the news ("the council of Marlmere voted 4 to 1 that…"); for a chief, the chief's lean with `harsh` and `bold` raised. A council or a charter crown also weighs new taxes, levies and wars by vote (`declareWars` asks it).
7. **The council seats get teeth.** In a council kingdom the N40 council seats of the capital are its council (elected, not appointed); in a crown they are the king's advisers (appointed, as now) whose leans add a quarter weight to the ruler's. A charter crown's capital council is elected.
8. **Who sees it.** Admin: the Realm card's "Laws of …" section opens with the form of rule, the head of state, the house, legitimacy, the council's seats and next vote, claims on the throne. The player's kingdom page (N65) shows the form, the ruler or council and the next election as heard (§25: an election's result is news; a claim is knowledge, told by those who know). Talkers know who rules them and how (§26): a voter knows the next vote, a noble the claims.
9. **Saves:** every new field is optional and reads its born value when absent; no save bump.

## Steps

### Step 0: the crown bugs (do first, one PR)
From the [review](review-2026-12-09-what-feels-unreal.md#a-bugs-found-in-the-run-fix-first-they-break-the-fiction-today):
- **A1:** a crown's split is seated in its own kingdom (the rebel's home if it is in the crown's kingdom, else the crown's nearest town to it), and rebels are fought by the crown they split from (`f.parent`'s kingdom), not by whoever holds their seat. A capital never becomes a free city while its own kingdom stands: a won rising there is A2.
- **A2:** rebels "for the crown" who win take the throne: their leader is installed at the capital (`install`), the old ruler is killed, exiled (keeps a claim) or flees abroad; laws are reweighed as a new reign. Rebels for a place (not the crown) still break that place away.
- **A3:** `install` sets `kingdom.ruler` when the place is its kingdom's `capital` (by id), not by `kind`; peoples' kingdoms then have rulers after the first death.
- **A4:** a rebuked ruler reweighs the rebuked law at once (`decidePolicy` with the tenet pressure); a second rebuke for the same law within a year costs double; the church stops rebuking a law the ruler kept twice (it gives up, and denounces instead, N74).
- **A5:** tithes move from the place's coffer to the faith's (`transfer` from `s:<site>`: rows have no purse of their own yet, gap 2), not minted; a place too poor to give gives less.
- **A6:** cults are founded for causes (a revelation after a disaster or plague, a heretic preacher's following, a schism: N76 step 5), not to keep two alive; `ensureFaiths` founds them only on the realm's first day.
- **A7:** a split's name drops an earlier "Reformed"/"New" before adding its own.
- Tests in `tests/n75.test.ts`: each of A1–A7 reproduced on a small realm and fixed; the bounds `capital-held` (no standing kingdom's capital outside it for more than a season) and `crown-not-headless` (no standing kingdom without a ruler or council for more than a season) in `sim:years`.

### Step 1: forms of rule and succession by law
- `Kingdom.rule`, its born form, `data/rule/forms.json`; `game/rule/` (model, succession, words); crown, elective, chief and church successions; regents; houses and claims; the admin and player pages.
- Done when: every realm of 10 seeds has at least two forms; a crown's heir follows its `inheritance` law in a test for each value; a child heir gets a regent who hands over at age.

### Step 2: councils and votes
- Council kingdoms and free cities: elected seats by franchise (sampled voters), a speaker, terms, laws by majority with the vote in the news; a charter crown's council voting taxes, levies and wars.
- Done when: a council kingdom over 10 years holds every election on time, its laws change by votes recorded in the news, and the run's speed stays inside N19's budget (a vote is a sample, not a census).

### Step 3: legitimacy
- `Figure.legit`, its parts and season update; pretenders, nobles and challenges read it; crowning and refusal hooks for N76.
- Done when: over 10 seeds × 10 years, usurpers face more pretenders than heirs (counted), no kingdom has more than one successful pretender a decade on average, and the N56 bounds (`revolts-not-constant`, `bands-dissolve`) still pass.

## Bounds (in `sim:years`)

| Bound | Check |
|---|---|
| `capital-held` | no standing kingdom's capital is outside it for more than a season |
| `crown-not-headless` | no standing kingdom is without a ruler, regent or council for more than a season |
| `rule-varies` | each realm starts with at least two forms of rule |
| `reigns-turn-over` | the median reign across 10 seeds is between 3 and 40 game years (running reigns count to today, so the median sits low) |
| `elections-held` | every council's votes come on time (± a week) |
| `pretenders-bounded` | successful pretenders at most one per kingdom per decade on average |

## Not in this phase
- How one form becomes another (reform, revolution, coup, restoration): [N77](n77-when-the-order-changes.md).
- How much a church weighs, crowning and excommunication: [N76](n76-churches-with-power.md).
- Marriages between houses and wars of succession abroad: [N78](n78-ties-between-crowns.md).
- The player standing for a council seat or the throne: N77 step 4.
