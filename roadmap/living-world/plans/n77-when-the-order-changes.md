[← Plans](README.md) · [Stage 5: N77](../stage-5-power-and-conflict.md#n77-when-the-order-changes) · [Review 2026-12-09](review-2026-12-09-what-feels-unreal.md)

# N77 plan: When the order changes

**In one line:** how a kingdom is ruled can change, for reasons the world can see: a weak king grants a charter to his nobles and guilds, a council widens or narrows who may vote, a won revolution sets up a republic or a church's rule, a captain seizes the throne, an exiled heir comes back with a foreign army, and a council that can't agree in a war hands power to one strong man.

**Asked for by the user (2026-12-09):** "...some kingdoms are democratic and some are monarchy, and things can change."

**Read first:** [plans README](README.md) sections 3, 14, 20, 22, 25, 29; the [review](review-2026-12-09-what-feels-unreal.md). Needs [N75](n75-who-rules-and-how.md) (forms of rule, claims, legitimacy) and [N76](n76-churches-with-power.md) steps 1–3 (piety, church power). Builds on N56–N58 (grievances, bands, risings, a crown's answer: concede, repress, ignore), N57 (the player's factions), N64 (new kingdoms and free cities), N69 (support, challenges), N73 (guild agendas).

## What exists

- A rising (N56) can win against a place's head and break the place away, but **not at a capital** (`unrest/bands.ts`: `s.kind !== "capital"`).
- A pretender's rebels can't take the throne ([review A2](review-2026-12-09-what-feels-unreal.md), fixed in N75 step 0).
- N58's crown answers unrest with laws (concessions, curfews, crackdowns, tax relief), never with a change in who rules.
- Nothing changes a kingdom's form, because there is none yet (N75).

## Decisions

1. **The pressures, measured each season per kingdom** (`game/rule/pressure.ts`, cheap: read from what the realm already keeps):
   - **the crown's weakness:** the ruler's legitimacy and support (N75, N69), a lost war, a famine, debt (treasury under zero for a season);
   - **the nobles' strength:** court nobles' count and wealth against the crown's, their regard for the ruler;
   - **the towns' strength:** guilds' coffers and members (N73) in the kingdom's cities against the crown's treasury, merchants' share of the people;
   - **the people's anger:** grievances against the crown (N56), bands sworn, risings in the last year;
   - **the church's power** (N76);
   - **the army's loyalty:** the marshal's and captains' regard for the ruler, soldiers' unpaid days (N55).
   Each kingdom's pressures are shown on the admin's Realm card as bars with their parts.
2. **Changes, each a story with a cause** (N20's `withCause`; every one is realm news with a why, told everywhere in the kingdom):
   - **Reform (charter):** a crown under strong nobles or towns and with low support grants a **charter**: an elected council that must agree to new taxes, levies and wars (`rule.charter`). A greedy or harsh ruler may refuse instead, which raises the nobles' and towns' grievances (the road to revolt).
   - **Franchise widens or narrows:** in a council kingdom, a concession to anger (N58's `concede`) may widen the franchise one step (nobles → guilds → freeholders → all free); a repression (N58's `repress`) after a rising may narrow it one step. The vote is the council's.
   - **Revolution:** a rising at the capital that wins (N56 bands allowed at capitals, with a higher bar: the sworn and sympathisers must outnumber the capital's guards and garrison) or rebels who win their war set up the form their **creed** names. Rebels' creeds now carry a form: "X for the crown" (a new house, same form), "a free council for Y" (council, `franchise` from who swore: commoners → freeholders, serfs or slaves → all free and the unfree freed), "the faith's rule" (church, where its power is over 50), "the old laws" (back to the form before the last change). The deposed ruler is killed, jailed or flees abroad with a claim.
   - **Coup:** a marshal or captain with the soldiers' loyalty, ambition over 0.7 and a ruler of legitimacy under 30 seizes the throne (a new house, legitimacy 20); in a council, a coup ends the council (a crown or, rarely, a chief's rule in a human kingdom: "the Protector").
   - **Usurpation:** a regent who keeps the throne (N75 decision 3).
   - **Restoration:** a claimant in exile (N75's claims) returns with a foreign crown's army (N78 gives the foreign crown its reason), or is called back when the form that replaced theirs fails (a council's legitimacy under 20 for a year).
   - **Theocracy and its end:** a church of power over 80 in a kingdom of piety over 0.75, with a ruler excommunicated (N76), may take the rule outright; a church's rule in a kingdom whose piety has fallen under 0.45 may be overthrown by a council or a crown.
   - **Collapse to a strong man:** a council at war with its votes split for a season hands power to its speaker or a general "for the war"; whether they give it back after the peace is their loyalty roll.
3. **What a change does** (the same code for every kind): `Kingdom.rule` set with `since` and `why`; a new reign (laws reweighed, N45), the old ruler's house keeps a claim; serfs or slaves freed where the new rule's creed says so (N59's freed); opinions abroad move (N78: crowns dislike a kingdom that overthrew its king, councils like it); a legend (N68) for a revolution or a restoration.
4. **Rates and the N56 lesson.** A change of form is rare: at most one a season in the whole realm, and a kingdom that just changed is immune for two years. The bound `order-changes` keeps it between "something happens in a decade" and "every kingdom churns". Tune the pressures, not caps.
5. **The player's part** (step 4): sign a charter petition, fund or lead a revolution (N57 bands with a form in their creed), vote where the franchise lets them (a council election is a day with a choice), stand for a council seat (N66's own life, N40's office ambition for the player), back a claimant in exile, refuse or join a coup when they hold a post. A player who took a throne by N64 rules in their crown's form (the court panel gains the form and its choices).
6. **Who knows.** A revolution, a coup, a charter and a restoration are news everywhere in the kingdom and abroad within days (N33); the pressures themselves are not news but are what talkers grumble about (§26: a merchant about taxes without a say, a noble about the king's favourites, a soldier about pay).

## Steps

### Step 1: pressures and the admin's bars
- `game/rule/pressure.ts`, the season's measure; Realm card bars. No change yet: watch them on 10 seeds and set the thresholds from what they show.

### Step 2: reforms, franchise and usurpation
- Charters, franchise steps by N58's answers, regents who usurp.
- Done when: in 10 seeds × 20 years at least one charter is granted and one refused, and a franchise moves both ways somewhere.

### Step 3: revolutions, coups and restorations
- Risings allowed at capitals (higher bar), creeds with a form, coups, restorations, theocracy in and out, collapse to a strong man; what a change does.
- Done when: `order-changes` passes on 10 seeds, every change has a why naming its pressures, and the N56 bounds (`revolts-not-constant`, `bands-dissolve`) and N55's (`levies-bounded`) still pass.

### Step 4: the player's part
- Petitions, votes, seats, backing a claimant, coups for a post holder; the player's crown's form.

## Bounds (in `sim:years`)

| Bound | Check |
|---|---|
| `order-changes` | over 10 seeds × 10 years, at least 2 changes of form in all, and no kingdom changes form more than twice a decade |
| `revolutions-bounded` | a revolution at a capital at most once a decade in the realm on average |
| `forms-survive` | at the end of every seed, at least two forms of rule still stand |
| N56 `revolts-not-constant`, `bands-dissolve` | still pass |

## Not in this phase
- Wars fought for a claimant or against a revolution abroad: [N78](n78-ties-between-crowns.md) (this phase gives them their reasons).
