# N100 Crime and justice (as built)

Items (from the liveness feature list): C2 protection rackets; C3 gaols and escapes; C4 stolen goods that travel; C5 a watch that can be
bought; C6 swindlers on the road; C7 kidnap and ransom (finishes N79's captives leftover); C8 punishment in public; C9 blood money; C10
informers; C11 wartime black markets; E11 strikes and guild fights; G3 travelling courts; G8 outlaws in the woods; R7 road safety that
moves. (C1 crime from need was built in N94 as need-theft; N99 H1 has the fake relic sellers, so C6 adds the other swindlers.)

Switch: `config.society.justice` (`JUSTICE=off`). State: `realm.society.justice` (optional, no save bump). Code: `game/justice/`.
Numbers: every one is a tuning knob `justice.*` (`JUS` in `justice/state.ts`, read by calling).

## How it runs

- `justice/day.ts` `crimeJusticeDay`: called from `society/day.ts` after N99. Once a week (day % 7 === 0) the judges ride their circuits
  (`courts.ts` `circuitsDay`, reading only places and figures). Then each lived place on its own weekday (`dueToday`), read with
  `homeRows` (worked out to yesterday), runs `crimeJusticeWeek`: courts (G3), gaol (C3), watch (C5), informers (C10), racket (C2), stolen
  goods (C4), swindlers (C6), captives (C7), punishment (C8), blood money (C9), black market (C11), guilds (E11), outlaws (G8), roads (R7).
  `justice/ctx.ts` gives each part the place's rows, yesterday's `SiteDay`, the N97 household purses and an event writer. Weekly caps.
- Determinism (N25.9): a place's week writes its own entries (its sights, captives taken from it, stalls and swindlers and outlaw camps
  whose `at`/`near` is it, the roads whose first end it is). A swindler or a camp moved on by one place's week waits for the next place's
  week (`arrived`); a stall is read where it lies only from the day after it was put there. Reads of the dead and of sentences are of the
  days before today.
- Money (N97's rule): household purses are townsfolk coin outside the books. Protection, a guild's fine, the gaoler's food money and black
  market sales to a gang are purse → holder (minted into the guild or the treasury); bribes to the watch are the guild → a guard's
  household (sunk); a patrol is the treasury's wages (sunk). Ransoms, blood money, swindles and outlaws' robbery move only purses.
- Events (`events.ts`): protection, shop-smashed, went-to-watch, gaol-hunger, stolen-seen, watch-bought, swindle, captive-taken,
  ransom-paid, captive-rescued, captive-lost, pilloried, blood-money, informer, informer-unmasked, black-trade, strike, guild-fine, assize,
  outlawed, outlaw-robbery, outlaw-pardoned, road-patrol (and the existing theft, bribe, jailbreak). Valences and trait marks in
  `people/memories.ts`. Heartbeats in `justice/heartbeats.ts`. News at 2–3; no 4+ news is new here.
- Hooks into other systems: `law/trial.ts` skips a case whose `assize` day has not come (G3); `road/trips/market.ts` and
  `caravan.ts` route round deadly roads (`shunnedRoads`, R7); `road/bounds.ts` counts an outlaw's `away` (purpose `outlaw`) as not a
  journey (G8).

## Items

- **C2 rackets** (`rackets.ts`). A place's N88 gang, most weeks, calls on a few E9 shops at closing time: the household pays the thieves'
  guild (or the leader's household); one who refuses has the window smashed, now and then the shop gutted (boarded, N94); a brave keeper
  goes to the watch (an extortion case). Shown: thugs at the shops' doors, smashed windows for three weeks.
- **C3 gaols** (`gaol.ts`). The N48 `jail` records at a place: kin bring food to the grate (paying the gaoler); one with nobody goes
  hungry; a break-out (more with a thin watch or a gang outside) ends the record and the prisoner runs to the woods (G8). Shown: the
  gaol with barred windows, a light per prisoner, families with baskets at the grate.
- **C4 stolen goods** (`stolen.ts`). Where a den works, a member lifts a named N43 item from a townsperson; it is fenced to a market town
  two roads off and laid on a stall. There someone who knows it (N43 `recognise`) or a trader from home knows it again: back to the owner,
  the fence before the law; unseen after six weeks it is sold. Shown: the heirloom on a stall far from home.
- **C5 the watch** (`watch.ts`). The place keeps a captain (the longest-serving guard). A greedy guard of little honesty takes the guild's
  coin (one a week, N26J `bribe`, unseen) and the gang cools; a crooked captain cools it more, until found out (more in a crackdown): a
  bribery case and an honest captain. Shown: a watchman with coin in hand, a thug beside him.
- **C6 swindlers** (`swindlers.ts`). A sly soul takes to the road as a quack, cardsharp or false heir; where they are, a few are gulled
  (purse to purse), then on to the next place; caught: a fraud case. Home after half a year. Shown: a painted cart and its crowd.
- **C7 kidnap** (`kidnap.ts`). A wild band (N79) that raided the place this week may carry one off (the row `captive`, as N26I's), with a
  ransom priced by class. The kin pay; else the guards and hunters ride out; else after eight weeks they are lost (`missing`). Shown: the
  ransom note at the family's door, captives roped at the band's camp outside the place.
- **C8 punishment** (`punish.ts`). The past week's stocks, floggings (a repeat thief branded) and hangings in the square: the crowd jeers
  (anger) or pities (grief; a hanging adds fear), pushing the place's N36 mood. Shown: the stocks with someone pelted, the whipping post,
  the gallows on the hill for a season.
- **C9 blood money** (`blood.ts`). In hill, steppe and forest cultures (N53), a killing of the past week is settled by a payment from the
  killer's household to the kin: their grievances settled, the open case closed. Shown: the purse handed over before the elders.
- **C10 informers** (`informers.ts`). The watch turns a gang hand; the gang buys a guard. Each week the gang's heat rises or falls by
  them. Unmasked: the watch's man beaten (rarely killed), the gang's man turned out and before the law. Shown: a figure whispering to a
  watchman (or a thug) in an alley.
- **C11 black markets** (`black.ts`). Bread, salt or iron at 1.6× their base (N94), or iron in war: the gang (or a merchant) sells at the
  back doors at a mark-up; now and then a smuggling case. Shown: a lantern, sacks and figures at back doors (lit at night).
- **E11 strikes** (`strikes.ts`). A craft guild (N73) with a hall here fines (or beats) a keeper of its trade outside it; with a
  grievance (a heavy tax, a rival hall, members losing money, an angry place) it strikes for two weeks: shops' books lose, a tax strike may
  win the place a lower tax. Shown: shutters up on the workshops, guildsmen with banners at the hall.
- **G3 travelling courts** (`courts.ts`). Each kingdom's judge (its capital's head, else its ruler) rides a round of its towns, a week at
  each. In a town on the round, a case of weight 4+ is held (`assize`) and the accused jailed; when the judge sits, the held cases go
  before the court that day (N48's trials) and the place gathers. Half a year without a judge: the place's head tries it. Shown: the
  judge's procession arriving, then the bench in the square and the crowd.
- **G8 outlaws** (`outlaws.ts`). One put a price on, banished and still here, or broken out of the cell takes to the woods (`away`, purpose
  outlaw) by the busiest road: robs a traveller most weeks, gives to the poor from the rich (five times: a folk hero, renown and a song in
  the news), drifts to the busiest road; taken on a patrolled road (banditry; a hanging puts a gibbet up), or pardoned (a hero sooner).
  Shown: the camp among trees outside the place, a wanted notice by the market.
- **R7 roads** (`roads.ts`). A road's danger from bands near either end, outlaw camps, a raid of late and a gang leader who ran, less a
  patrol; rising fast, falling slowly. High: the place pays a week's patrol. Deadly: market and caravan trips go round it. Shown: a patrol
  riding the road out, a gibbet, and an empty road with a red warning board.

## Shown

- `locale.justice` (`justice/view.ts`, `shared/view/shapes.ts`; schema regenerated), drawn by `client/.../iso/justice.ts` in simple shapes.
- Talk lines (`justiceTalkLines` in `npc/depth/facts.ts`): the watch's captain, a swindler's road, a kin held for ransom, the guild's
  strike, the judge in town, the outlaw hero, the deadly road, a smashed window.
- Admin: `admin/justice.ts` (Society card section and place rows).

## As built

All fourteen items are built as above, with tests in `tests/n100.test.ts` (one or more per item, driven directly with forced knobs; not run
here, CI runs them). Left for later: the N42 board does not post a rescue job for a captive (the place's own guards and hunters ride out
instead); a gutted shop is boarded up rather than set alight with N62's spreading fire (to keep deaths and arson within N22's bounds); the
N88 wanted record is not made for outlaws (their notice is drawn from justice's own state).
