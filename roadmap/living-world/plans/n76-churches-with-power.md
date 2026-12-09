[← Plans](README.md) · [Stage 5: N76](../stage-5-power-and-conflict.md#n76-churches-with-power-and-kingdoms-without) · [Review 2026-12-09](review-2026-12-09-what-feels-unreal.md)

# N76 plan: Churches with power, and kingdoms without

**In one line:** kingdoms differ in how devout they are, a church's hold over a crown grows and shrinks with its flock, clergy, coffer and the ruler's own faith, a worldly kingdom may keep no state faith at all, great churches stand above several crowns and can crown, refuse and cast out kings, and crowns push back by taxing, seizing or changing their church.

**Asked for by the user (2026-12-09):** "some religions/churches have more influence on the rules and kingdom; some kingdoms who don't follow religion have less influence."

**Read first:** [plans README](README.md) sections 3, 14, 22, 24, 25, 26; the [review](review-2026-12-09-what-feels-unreal.md). Builds on N50 (belief, omens, tenets), N74 (holy days, tithes, alms, bless and denounce, `TENET_LAWS`), [N75](n75-who-rules-and-how.md) (forms of rule, legitimacy), N56–N58 (grievances, a crown's answer), N64 (new kingdoms).

## What exists

- Each person's devotion starts at `0.25 + 0.6 × dice`, the same in every kingdom (`faith/day.ts`).
- `ensureFaiths` founds one `order` at every capital (a kingdom born in play founds its own) and keeps two cults alive by quota.
- `state_faith` is a law with no values to choose between; every kingdom's is its own church.
- `rulerLean.pious` is a seeded roll; figures have no faith.
- `TENET_LAWS` pushes a law +0.25–0.3 whatever the church; the seer's omen pressure is unscaled; `faithLawsSeason` rebukes (−2 support a law) and nothing follows ([review A4](review-2026-12-09-what-feels-unreal.md)).
- N74's `bless` (+4 support in war) and `denounce` (a cult) are the church's only acts toward the crown.

## Decisions

1. **Piety by kingdom.** Each kingdom has a born **piety**, 0..1 (`Kingdom.piety`, from the seed and its culture's lean in `data/cultures`: some cultures devout, some worldly; peoples by their own data), spread so a realm of three or more human kingdoms has one devout (≥ 0.65) and one worldly (≤ 0.35). A new person's devotion is drawn around their kingdom's piety (`piety ± 0.25`), not uniform. Piety moves slowly with the flock (the season's mean devotion of the kingdom's rows) so it can drift: plague, famine, war and a church's alms raise it; long peace and prosperity, and a church caught in scandal (a priest's crime, N48; a coffer far richer than its parishes), lower it. That is how a kingdom secularises or has a revival.
2. **A church's power**, 0..100 per church per kingdom it is in (`churchPower`, recomputed each season, in `game/faith/power.ts`):
   - the share of the kingdom's people in its flock × their mean devotion (the biggest part),
   - its clergy and temples there (N73 roles, `temple` buildings),
   - its coffer against the crown's treasury,
   - whether it is the state faith, and whether it crowned the ruler (below),
   - less for scandal and lost causes (an excommunication that failed, step 4).
   The admin's Faiths section shows it, by kingdom, with its parts.
3. **Power scales the church's pull on the crown.** Every faith pressure is multiplied by `power / 50` (0 to 2×) and by the ruler's own piety:
   - `TENET_LAWS` (N74) pushes `rule.push × power/50 × (0.5 + ruler piety)`;
   - the seer's omen reading pushes by the ruler's piety (the comment in `faith/day.ts` already says it should);
   - a rebuke costs support `power / 25` a law (0–4) and makes the ruler reweigh the law at once (N75 step 0's A4 fix);
   - in a **church** form of rule (N75) the faith's tenets are the ruler's lean, at full weight.
   So the same church is a voice the king can ignore in a worldly kingdom, and the power behind the throne in a devout one.
4. **The ruler has a faith.** Figures get `faith` and `devotion` (from their row when they rose from one, else their place's faith at their kingdom's piety). `rulerLean.pious` is their devotion; a council's piety is its seats' mean. A ruler of another faith than the state's, or of none, is a weak point the church can press on (legitimacy −10 in a kingdom of piety over 0.6).
5. **A kingdom may keep no state faith.** `state_faith` takes the values `"none"` or a faith id. A worldly kingdom (piety under 0.35) with a ruler of low devotion may be born with none, or drop it later (N77's reform); with none, no tenet pressure, no rebukes, no tithes go to a crown church (the faiths still keep their own tithes), and heresy defaults to tolerated. The admin and the player's kingdom page say so ("Marlmere keeps no state faith").
6. **Great churches above crowns.** At the realm's making, human kingdoms whose cultures share a family share one church: a **great church** seated at a holy city in one of them, with a branch (a bishop) at each other kingdom's capital. Kingdoms of a different family, and each people, keep their own. A kingdom born in play (N64) keeps its old kingdom's faith (it doesn't found a new one). So a great church's head is often not the king's subject, which is what makes the acts below matter.
7. **What a church can do to a crown** (heavy pushes behind N72's caps, by `churchPower`, in `game/faith/crown.ts`):
   - **crown** a new ruler (power ≥ 30): legitimacy +15 (N75), the church's power +5 for the reign; **refuse** to crown one of another faith, a usurper or one who broke the church's tenets: legitimacy −15;
   - **rebuke** (exists), now with the scaled cost and the reweigh;
   - **excommunicate** (power ≥ 60, a ruler rebuked three times or who seized church goods): the devout's regard for the ruler falls (support −power/10), nobles of devotion over 0.6 may refuse service (N58), grievances against the ruler (N56), and a neighbour of the same church gets a reason for war (N78). Lifted when the ruler gives in (reweighs or returns what was seized) or falls;
   - **call a holy war** (a great church, power ≥ 70 in at least two kingdoms): against a kingdom whose state faith is its rival, or one that persecutes its flock; crowns of the faith who join gain legitimacy, those who refuse lose some;
   - **mediate a peace** between two crowns of its faith (a peace with no winner, opinion +10 both ways);
   - **bless** (exists, scaled by power).
8. **What a crown can do to a church** (the ruler's choices, by their greed, piety and the church's power against the crown's strength):
   - **tax the clergy** (a law, `clergy_tax`: none / tithe share / heavy): coin from the faith's coffer to the crown's by `transfer`;
   - **seize church goods** (a greedy ruler, a church under 40 power, a crown in debt or war): the coffer and temples' worth to the treasury, the church's power −20, the devout aggrieved, excommunication likely;
   - **name the bishops** (a law, `investiture`: church / crown): who picks the priest of the capital and each city, and so the church's voice at court;
   - **change the state faith** to a rising faith or a reform (step 5), or to none (decision 5): devout grievances, the old church's denunciation;
   - **persecute** (exists, heresy law) a faith that is not the crown's.
9. **Who knows.** A crowning, a refusal, an excommunication and a seizure are realm news told in every place of the kingdom (§25); talkers of the faith know their church's quarrel with the crown (§26) and the devout bring it up. The player's kingdom page shows the state faith (or none), its church's power in words ("the church's word is law here", "the church is heard", "the church is tolerated"), and the last quarrel.

## Steps

### Step 1: piety by kingdom and the ruler's faith
- `Kingdom.piety` (born and drifting), devotion drawn around it, culture leans in data; figures' faith and devotion; `rulerLean.pious` from it; the admin's Faiths and Realm sections show piety.
- Done when: over 10 seeds every realm has a devout and a worldly kingdom; piety drifts up after a plague season and down over a long peace in a test.

### Step 2: church power that scales its pull
- `churchPower`, the scaled tenet and omen pressures, the scaled rebuke with the reweigh (with N75 step 0's A4 fix), `state_faith: "none"`.
- Done when: the same tenet moves a devout kingdom's law in a season and a worldly one's rarely (counted over 10 seeds); no church rebukes one law more than twice a year.

### Step 3: crowning and refusal
- A new ruler (N75) is crowned or refused by the state church; legitimacy follows.
- Done when: every succession in a kingdom with a state church is followed by a crowning or a refusal in the news, with its why.

### Step 4: the quarrel between church and crown
- Excommunication, seizure, clergy tax and investiture laws, the church's mediation; grievances and nobles' service read them.
- Done when: over 10 seeds × 10 years at least one excommunication and one seizure happen, most quarrels end (lifted or the ruler falls) within two years, and the N56 bounds (`revolts-not-constant`) hold.

### Step 5: great churches, holy wars and schism
- Shared churches at the making; N64 kingdoms keep their faith; holy wars; **schism**: when a great church's power is high but its scandal is too (a rich coffer, priests' crimes), a reformer (a devout, ambitious priest) splits it (`split`, the "reformed" faith with one tenet changed), and a crown may take the reform as its state faith (N77).
- Done when: at least one holy war and one schism in 10 seeds × 20 years, never more than one holy war at a time, `faiths-persist` and `faith-wars-rare` pass.

## Bounds (in `sim:years`)

| Bound | Check |
|---|---|
| `piety-varies` | each realm's kingdoms span at least 0.3 in piety at the start and at the end |
| `church-power-varies` | church power differs by at least 30 between some two kingdoms of each realm |
| `rebukes-answered` | no church rebukes the same law more than twice a year |
| `quarrels-end` | most excommunications are lifted or end with the ruler's fall within two years |
| `faith-wars-rare` | at most one holy war at a time, at most two a decade |
| `faiths-persist` (N50) and `tithes-band` (N74) | still pass |

## Not in this phase
- A crown changing its whole form to a church's rule, or out of one: [N77](n77-when-the-order-changes.md).
- Kingdoms' opinions of each other from shared or rival faith: [N78](n78-ties-between-crowns.md).
