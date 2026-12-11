# N97 Land, money and class (as built)

Items: E12 land, rent and eviction; F7 family firms and seats; F3 dowries and bride-prices; P8 rising and falling in class; E5 loans,
interest and debt; E6 merchant houses and crown debt; E14 coin and debasement; G1 taxes that are felt; G2 counting the people; G4 corrupt
officials; E19 burial clubs and guild funds; E21 monopolies by charter; X5 hunting rights and poaching; E23 household budgets.

Switch: `config.society.estates` (`ESTATES=off`). State: `realm.society.estates` (optional, no save bump). Code: `game/estates/`.

## How it runs

- `estates/day.ts` `estatesDay`: called from `society/day.ts` after N93. Each lived place on its own weekday (`liveness/common.ts`
  `dueToday`), read with `homeRows` (worked out to yesterday, so lived and caught-up places agree). Every 28th day the crowns' month.
- `estates/week.ts` `estatesWeek`: one place's week. `estates/realm.ts` `estatesMonth`: the crowns. `estates/state.ts`: state, constants
  (`EST`), dice (`estUnit`, hashed by the thing's id), and the read hooks other systems call. `estates/view.ts`: locale, hover words, talk.
- Money: a household purse is townsfolk coin, outside the realm's coin book (as `law/justice.ts` fines are). Coin from a household to a
  lord, the crown, a guild or a place is `mint`ed into that holder; coin from a holder to townsfolk (guild burials) is `sink`ed. Between
  holders it is `transfer` (crown loans, repayments, tax farms). Rent coin minted is capped per place-week (`EST.rentCap`). Debasement is the
  one planned mint of new coin by a crown.

## Items

- **E23 household budgets.** Every household (`hh:<site>:<home>`) has a purse weighed weekly: income by class and the place's wage (N94
  `wageAt`), less in hard times (`needAt`); food at the grain price (`priceOf`) in the crown's coin (`coinFactor`); rent; the head tax; a
  loan's interest. Big choices read it: a farming household with savings buys an ox (+15% income); a daughter waits for her dowry (F3); a
  serf buys freedom, a merchant a title (P8); land is bought (E12). Shown in the hover text ("household purse 34c, owes 12c") and the
  talk sheet; admin person rows.
- **E12 land, rent and eviction.** Each N26G plot held by a household has an owner: born with it (serf's: the lord's; a free family's:
  its own, the lord's, the temple's or the crown's, by the plot's hash) or changed (`places[site].owners`: sold, seized). Rent in coin in
  towns, a share of the crop in villages; serfs owe days, not coin. Land sold by a lord short of coin to a household with savings; a
  freeholder's strip seized for a debt; a greedy lord fences in a commons plot (the plot's holder and fence change, grievances of the
  cottagers); a tenant far behind in a bad year is evicted (the plot goes back, the family "on the road" for three weeks, news).
  Without kept fields, a farming household is taken to rent one strip. Shown: rent collector at doors, hedges and fences at the edge,
  families with a handcart on the road.
- **G1 taxes that are felt.** The collector and two guards call at every household weekly; a household hides goods by its means and temper
  (greed, bravery), found out a quarter of the time (twice the tax carted off). What is hidden lowers the share of the place's earnings
  that reaches its coffers (`taxTake`, read by `realm/economy.ts`, 0.8..1). A crown short of coin sells a year of taxes to its richest
  merchant (`farmed`): the collector squeezes x1.4 and the farmer keeps the extra. A hard year with many behind or hiding, and a farmer,
  bad silver or want, can set off a tax revolt: grievances of up to six heads against the place's head (N56 takes them up), news, the
  coffers' take at 0.85 for four weeks.
- **E5 loans, interest and debt.** A household short borrows from the richest household with coin (the moneylender), or the temple where
  usury is banned (interest-free). New law `usury` (banned / capped 15% / free 40% a year), by the ruler's piety and greed. Missed weeks:
  bailiffs carry out goods (and the ox) at 4 and every 4 after; eviction at 6 in a bad year; at 10, bondage (`cls` serf) where the new
  law `debt_bondage` allows and the kingdom keeps serfs or slaves, or a gentle family sinks into trade. The moneylender's house has a guard.
- **F3 dowries and bride-prices.** By culture template (imperial, river, coastal: dowry; steppe, highland, forest: bride-price). A new wife
  (seen once) is paid for from her parents' purse to her husband's (or the other way), with a procession event; what cannot be paid is
  owed, settled when there is coin, and a year unpaid makes a grievance and a "dowry-unpaid" feud event. A daughter of age in a household
  short of her dowry courts on about half the days (`dowryAllows`, read in `people/step.ts`).
- **P8 rising and falling.** Serfs buy freedom from the lord with coin; a merchant with 600 copper buys land and a minor title (gentry);
  a debtor goes into bondage; ruined gentry sink into trade. Kept in `ranks`; clothes follow `cls` in the view already; talk says it.
  Knighting, freeing by ambition and land by ambition stay with N40.
- **F7 family firms and seats.** A family (surname) that holds a shop, two or more plots, or a manor (gentry or above) is a firm: head,
  generations (a child taking over adds one), fortune and peak. Signs over shop doors for firms of a year or two generations. Admin's
  "Family firms and seats" section is the family page.
- **E6 merchant houses and crown debt.** A crown at war with little coin borrows from its richest merchant figure (owes 120%), repays when
  rich, and in want may default: the house falls (news, renown), and refuses it credit for two years (`denied`). A counting house is drawn
  in a city with a house or a crown in debt.
- **E14 coin and debasement.** A broke crown at war or in debt debases (purity -0.1, down to 0.6; new coin minted to the crown); household
  food costs rise by 1/purity; talk of "the king's bad silver"; a rich crown recoins.
- **G2 counting the people.** Every three years (or so) a crown counts hearths: the clerks' figure is short by 3..25%, more where its
  officers skim (N69 offices). A clerk with a ledger is drawn for two weeks.
- **G4 corrupt officials.** Skimming, audits and dismissal are N69's (`office/treasury.ts`). Added: a townsperson officer who has taken
  more than 20 copper wears a fine coat (`look.life` tag `fine_coat`, drawn on the figure, and in the hover text); an audit's scandal is
  cried in the square (a crier on a box) for a week; census undercounts follow skimming.
- **E19 burial clubs and guild funds.** A guild buries a member who died in the week from its coffer (up to 12c sunk), a funeral in the
  guild's colours is drawn; a fund (a tenth of the coffer) may be made off with: scandal news and the crier.
- **E21 monopolies by charter.** A greedy ruler grants salt, iron or ale to the richest merchant for three years: households pay a copper a
  week more, minted to the holder (capped), talk says it is hated, royal arms over the market in towns.
- **X5 hunting rights and poaching.** New law `forest_law` (common / royal). Where the woods are the lords' (royal law, or a lord's place
  in forest or hills), hungry or indebted poor households set snares; the gamekeeper catches some (a fine to the place; the stocks under
  harsh punishments). Snares in the woods and the lord's hunting party are drawn.

## Visible

`locale.estates` (shared `LocaleSchema`), drawn by `client/.../iso/estates.ts`: rent collector, tax collector and guards (red where
farmed), bailiffs with a chest, evicted families with a handcart, enclosure hedge and fence, the lender's guard, counting-house scales,
census clerk, snares and hunting party, family signs, guild funeral, crier, royal arms, men with staves. Person: hover words via
`host.purseOf`, `fine_coat` tag, talk lines (`npc/depth/facts.ts`). Admin: Society card sections, person and place rows.

## Heartbeats (N92)

`estates` (every count), `estates-debts`, `estates-land`, `estates-dowries`, `estates-class` (optional), `estates-taxes`.

## Left, cut or partial

- E6: "a banker can deny a crown its next war" is kept as `denied` but war declaration does not read it yet.
- G2: levies (N55) do not read the census yet.
- E5: flight from debt (P7) is not built; ruin is bondage, eviction or a fall in rank.
- E14: N94 prices are not changed by the coin; only households' felt food cost is.
- E23: schooling and moving are not read from the purse yet (oxen, dowries, freedom, titles and land are).
- X5: poachers are fined, never hanged (no new deaths from this phase).
- E19: parish funds (non-guild) are not built.
- Balance risk: rent and charter coin minted into lords and holders (capped per place-week); evictions one a week per place, three at most
  on the road; tax revolts at most yearly per place, not in the first year.
