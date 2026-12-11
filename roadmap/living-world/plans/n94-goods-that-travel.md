# N94 Goods that travel (the living economy)

As built on branch `wave1-n94-economy`. Code in `packages/server/src/game/trade/`, switch `config.society.trade` (env `TRADE=off`),
state in `realm.society.trade` (no save bump), admin on the Society card ("Living economy (N94)") and each place's card.

## The API other systems call (game/trade/model.ts, ship.ts)
- `priceOf(realm, site, good)`, `priceFactorAt(realm, site, good)`: a good's price at a place, and against its base.
- `stockOf`, `addStock`, `takeStock`: a place's market (grain is the place's own stores, `settlement.food`, never kept twice).
- `recordShipment(realm, {kind, good, units, from, to, owner, paid?, merchant?, guards?, hands?}, day)`: a load on the road.
- `wageAt(realm, site)`, `needAt(realm, site)` (0..1 hard times), `payInKind` (seasonal.ts), `tradeLine` (talk.ts).

## Items
- **E1 prices from supply and demand** (goods.ts, market.ts): 16 goods (grain, flour, bread, meat, ale, wool, cloth, timber, stone, iron,
  tools, weapons, salt, herbs, horses, luxuries). Daily, arithmetic only: each place makes goods by land, buildings and size, uses them by
  its people, and a twentieth of the gap to its need is closed by pedlars; the price follows sqrt(need/stock), clamped 0.5..3, moved a third
  of the way a day. `priceFactor` in events-calendar.ts now multiplies by the market factor where the place has a market (the old stores
  factor is used only where it has none); the calendar's war, cold, mood, unrest, sickness and raid factors stay as modifiers. All callers
  (npc/actions.ts, quests.ts, known/day.ts) unchanged.
- **E2 goods that travel** (ship.ts): loads are records moving along the road route (`realm/travel.ts route`, `travelDays`); they arrive
  into the market and are sold out of the buying place's coffers by `transfer`. Famine relief in realm/economy.ts (review gap 2) now goes
  through `sendRelief`: grain is taken from the lord or the best-stocked neighbour, put on the road, and arrives days later; the payer pays
  the giver. Only when nobody near can spare grain does the old "bought in from beyond the realm" path run.
- **E3 merchants who chase the gap** (merchants.ts): weekly per place (liveness weekday), a place with a merchants' hall (PR 51) sends up to
  two of its merchant rows: best good and place within two roads and four days, weighed by carrying cost and danger. The hall's coffer pays
  the selling place; each merchant has a book (trips, profit, robbed), going broke or growing rich (life events).
- **R3 caravans with guards**: guards hired by row id (`crowdHands` + `hire`, paid by the hall in `payHires`), more on a dangerous road.
  Each day on the road a raiding band of the wild (N79) near the route may take the load (fewer with guards); the owner puts a bounty on
  the band (`putUp`), news, a `caravan-raided` life event; the wreck shows on the map for a few days.
- **E4 hoarding and bread riots** (place.ts): bread 1.5x dear or stores under 25 with a granary or merchants' hall: a quarter of bread and
  flour held back. Bread 2x with a hoard: a riot (40% a week, 21 days apart): hoard looted, prosperity -3, `bread-riot` life events, and the
  crown forbids hoarding for a year (new temporary law key `hoarding`, read out by N74's heralds).
- **E9 shops** (place.ts `shopsWeek`): each shop (row with `shop`) keeps a book; custom split by skill among shops of one trade; input and
  output priced by the market. A book under -120 after 8 weeks shuts the shop (career ended, `closed-shop`), boarded up for a season.
  Opening new shops is left to N40's careers (partial).
- **E10 wages**: weekly wage from the place's peak people over its people now; above 3 copper the crown may cap it (law `wage_cap`), and
  labourers hold a grievance against the lord. Walking to better pay is P7's (not built here).
- **E13 seasonal work and E20 pay in kind** (seasonal.ts): three days before summer ends, big farm villages hire hands from the nearest
  town (rows by id, `hire` with no coffer), shown walking on the road; a village pays them in grain carried home after the harvest
  (`payInKind`), a town in coin. Flocks to summer pasture: cut.
- **E17 mills and chains**: grain to flour at the mill (half as much by hand quern without one), flour to bread, wool to cloth, iron to
  tools and blades. A village or bigger with fields and coin builds a water mill or windmill (`sink`); most are the lord's (flour +10%).
- **C1 crime that follows need**: weekly need 0..1 from dear bread, hunger and low pay; at need, a poor row may steal (`need-theft`; an
  honest one is ashamed: memories via the new valence). `needAt` is for crime.ts and others to read.
- **E22 buying ahead of fear**: threat (works/threat.ts), an N84 panic or autumn with low stores: 30% of bread, flour and salt go into
  larders (eaten first), so prices climb early.

## Visible
- `map.locale.trade` (shared view shapes): prices, mill, stalls, carts in/out, boarded fronts, wage, riot/panic/hoard/watch flags.
  Drawn in client `iso/trade.ts`: a windmill or water mill, crates and sacks by the market, carts with guards at the place's edge, a wreck,
  planks across boarded shops. Protocol schema regenerated.
- `RealmView.carts`: loads on the roads on the game's realm map (and the admin map's journeys layer).
- NPC talk: `tradeLineHere` in npc/persona.ts ("bread is very dear...", a riot, a panic, pay, where a good is cheaper).

## Left / risks
- Balance: the relief change means a hungry place waits for a load instead of +8 stores a day while it can pay (one load of
  max(8, 35 - stores) points at a time). Watch N22's food band. Shop closings and riots are new pressure; thresholds are in `PLACE`.
- Determinism: everything is in the realm's day, places on their weekday via `homeRows`; dice from `streamFor(seed, "trade", ...)`.
- Speed: daily per place ~16 goods of arithmetic; weekly row loads only on the place's weekday.
- Guards and hands are not marked away on journeys (the road's own caravan trips are left as they are).
- Merchants do not move house to where trade is good; E3's "settle" is cut.
