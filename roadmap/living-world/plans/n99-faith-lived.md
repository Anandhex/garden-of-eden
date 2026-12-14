# N99 Faith lived (as built)

Items (from the liveness feature list): H1 saints and relics; H2 monasteries and convents; H3 scapegoats and witch hunts; H4 preachers
and revivals; H6 fear of the afterlife; H7 fasts and the sacred calendar; H8 sacred places in the wild; H9 clergy careers and scandal;
H10 minorities and tolerance; H11 holy orders of knights. (H5 rites of passage was built in N93.)

Switch: `config.society.devotion` (`DEVOTION=off`). State: `realm.society.devotion` (optional, no save bump). Code: `game/devotion/`.
Numbers: every one is a tuning knob `devotion.*` (`DEV` in `devotion/state.ts`, read by calling, N95 step 8).

## How it runs

- `devotion/day.ts` `devotionDay`: called from `society/day.ts` after N98. Each lived place on its own weekday (`dueToday`), read with
  `homeRows` (worked out to yesterday), then `devotionWeek`: afterlife (H6), saints (H1), the holy place (H8), hunts (H3), preachers (H4),
  the religious house (H2), fasts (H7), clergy (H9), minorities (H10), orders (H11). `devotion/ctx.ts` gives each part the place's rows,
  yesterday's `SiteDay`, its faith, the N97 household purses and an event writer. Weekly caps on saints, clergy and preachers.
- Determinism (N25.9): a place's week writes only its own entries (saints at its shrine, its house, hunt, holy place, minority, its
  clergy, the order whose castle it is). A preacher moved to another place on a day waits for that place's next week (`arrived`). The
  dead read are those of the days before today (`diedAt(site, day-7)`, `rec.day < day`). What a place's own day reads (the choice menu's
  `devotionPulls`) is only the person's own faith cell and creed. Destinations of a flight are brought up to yesterday first (`ready`).
- Money: offerings, deathbed gifts, pardons and the price of a post are townsfolk coin minted into the church (N97's rule); a house's
  founding, alms, plunder, tithes stolen and an order's endowment are sunk from the church; the minority tax is minted into the place's
  treasury; an order's seized goods into the capital's. Gifts to an order and its knights' pay move between purses and its own coin.
- Events (`events.ts`): venerated, canonised, miracle, relics-stolen, fake-relics, house-founded, took-vows, house-plundered, scapegoat,
  lynching, preacher, revival, deathbed-gift, indulgence, fast-broken, desecration, clergy-rise, defrocked, minority-fled, knight-order.
  Valences and trait marks in `people/memories.ts`. Heartbeats in `devotion/heartbeats.ts`. News at 1–3 for routine, 4–5 only for a
  canonising, stolen relics, a lynching, a bishop stripped, an order founded or put down.

## Items

- **H1 saints** (`saints.ts`). The devout dead of the week (devotion 0.8+) who were martyrs (killed as a witch or heretic), healers
  (healers, herbalists, priests dying of illness) or holy elders may be venerated; the church canonises them (more readily a martyr). A
  shrine at the temple: a weekly chance of a cure credited (doubled in plague), the saint's day (their death's day of the year) brings the
  devout and pilgrims from neighbours, who leave offerings. A rich shrine's relics may be stolen to a neighbour; pedlars sell fakes (C6).
  Shown: a stone niche by the temple with candles (more for a richer shrine), a gold reliquary or an empty black niche, the saint's-day crowd.
- **H2 houses** (`houses.ts`). A temple place with a rich church founds an abbey or priory (half the cost sunk). It takes in orphans,
  younger children of big families, widows in mourning and the very devout; brews and works land (minted into the church, ale to the N94
  market), copies books, teaches, tends the sick, gives alms in a hunger, is envied when rich in a hungry place and plundered by raiders.
  Shown: a walled house outside the place with a bell tower and its robed (brown or white) in a field.
- **H3 scapegoats** (`hunts.ts`). A running bad luck from hunger, plague, a poor harvest, drought, raids, beasts, fear and a desecrated
  holy place; high luck and fear bring a hunt on a hedge witch, herbalist, believer of another faith or outsider: a trial (N48 case),
  a flight, a lynching (rare) or nothing. Shown: a mob with torches for the week, a red cross daubed on the door for eight weeks.
- **H4 preachers** (`preachers.ts`). In hard times (N94 need, hunger, plague, bad luck) a devout layman preaches, wins followers (whose
  devotion rises) and wanders. At 30 followers or 30 weeks: a rising (N56 band), a heresy case, a new house of brethren, or it fades.
  Shown: a preacher on a cart in the square with a crowd that grows.
- **H6 afterlife** (`afterlife.ts`, `pulls.ts`). The devout dying of age or illness have a priest at the bed and leave a share of the
  household purse to the church (more in a strict faith; a big gift becomes a house's land). Strict faiths' devout with a grievance
  against them confess; a church of prosperity or order, or a rich one, sells pardons, and too many are resented (N76 scandal). The
  choice menu: the devout of a strict faith steal, strike, blackmail and burn less. Shown: black-robed priests at the doors of the dying,
  a line at the temple.
- **H7 fasts** (`afterlife.ts` `fastsWeek`, `state.ts` `fastOn`). The last three weeks of winter (and for ascetic or pure faiths the
  first of autumn): meat and ale go back to the market, salt (for fish) is taken; a drinker or greedy soul of little faith is caught
  eating meat, with a grievance from a devout neighbour. Shown: fish stalls busy, the butcher's board shut, the fast-breaker pointed at.
- **H8 sacred places** (`sacred.ts`). One per place: N51's ley stones near it, else by the seed a spring or an old grove. Offerings
  weekly; the church blesses (a saint's well) or bans it; zealots desecrate a banned one: dread for 12 weeks (feeds H3). Shown: the ring
  of stones (toppled), the grove hung with ribbons (felled), the spring with offerings (filled in), a notice where banned.
- **H9 clergy** (`clergy.ts`). Priests rise to canon (towns) and bishop (cities) by piety, family and coin (simony: the price minted to
  the church); a vice from the start (a lover, a hand in the tithes) is found out by chance: stripped of the robes (job: labourer),
  scandal for the church. Shown: the bishop's palace with a gold roof, a priest in a white shift in the square with his robe on the ground.
- **H10 minorities** (`minorities.ts`). The biggest other faith in a place, when enough, has a quarter (and a temple when many); the
  crown persecutes (heresy hunted), taxes (a poor treasury) or tolerates; the persecuted flee a household at a time to a tolerant
  neighbour. Shown: robed figures in their own dress at their doors, a domed temple.
- **H11 orders of knights** (`orders.ts`). A rich church founds an order at its holy seat: devout fighting men by id (`handsFrom`) take
  its vows and become knights; it recruits, takes gifts, pays its knights, escorts pilgrims in saints' weeks, rides against raiders;
  grown rich it is feared and may be put down by the crown (goods seized). Shown: mounted knights in the order's colours with a banner
  on the road out (at its castle, a tower).

Admin: `admin/devotion.ts`, a section on the Society card and a place's rows. Talk lines: `devotion/view.ts` `devotionTalkLines` (a
monk's vows, a canon or bishop, a knight's order, a preacher and their followers, the saint here, a hunt). View: `locale.devotion`
(`view/locale.ts`, `shared/src/view/shapes.ts`), drawn by `client/src/adapter/web/iso/devotion.ts`.

## As built

- All ten items run in the place's week as above. Tests: `tests/n99.test.ts` (one per item, the switch and the event kinds); written but
  not run in the build session (CI runs them).
- Left for later: the robed, knights and minority dress are drawn as extra figures in the locale, not as tags on the townsfolk's own
  bodies; no Journal entries; the bells at the hours are a tower, not a sound; forbidden books (K2) are only a count.
