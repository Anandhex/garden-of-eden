# N95: everything is built by someone (as built)

N91 made a place's defences into works that take hands, coin and time. N95 does the same for everything else that is built, and for
roads and crossings. The code is in `packages/server/src/game/works/`, next to N91's files.

Switches: `PROJECTS=off` (`config.society.projects`) turns off sites, builders, houses, works, charters, castles, votes, forced labour,
beacons and drill. `ROAD_WEAR=off` (`config.society.roadWear`) turns off roads, bridges, inns and tolls.

State: open sites, roads, crossings, beacons and a short realm log are in `realm.society.build`. What a place has built is in
`Settlement.built` (an optional field added to the schema; no save bump). Types are in `works/built.ts`.

The day: `buildDay` (works/build.ts) runs from N91's `worksDay`, after the economy. Each site works on its place's weekday. Each place, on
its weekday, checks its well, houses, own works, charter, council vote, drill and inn. Each road runs on its own weekday. Beacons and fairs
run every day. The cost is about 8 ms a realm day without a store (a local run of 150 days).

## Items

- **B1 Every building is a project** (works/sites.ts, works/builders.ts). The economy's `build()` in realm/economy.ts no longer pays and
  waits a fixed number of days for anything but farms. It calls `beginBuilding`, which opens a site. A site needs 6 + cost/25 man-days
  (at most 2500), so a city's big temple takes years. The builder must have a share of the cost in hand to start. The hands are the
  place's own people by row id (`crowdHands`), hired as N73 hands with no coffer. The builder then pays the week's share of the cost as
  the hands work. Stone or clay comes out of the place's N79 deposits when the site starts (`digForBuilding`), and the cost still uses
  `materialCost`. Work stops while the place is raided or sick (N61). It goes at 0.3 pace in winter and 0.5 at war. A hand can be killed
  in a fall: a casualty order where the people are rows, picked by the place's own day. Dead or departed hands are replaced. A site with
  no coin for two years, or with no hands left, is given up. `s.project` stays as the marker (scaffold marks, admin). Its `done` day is
  pushed on each week and set to tomorrow once the hands finish, so the economy raises the level with its own news.
- **B2 Many builders** (builders.ts `builderFor`, `placeWorks`). A guild builds its hall and the church its temple when their coffers
  allow. A rich resident family builds the inn, smithy or market. The lord builds barracks and walls. A council builds where one sits.
  Otherwise the town builds. The townsfolk club together for wells and fords: the labour is unpaid and only the stone is paid for. The
  builder's name is on the view's site sign and in the news.
- **B3 Houses** (works/houses.ts). A fire's burned homes become ruins until the families rebuild them. Where the place is crowded, a
  family builds its own house, which adds to `s.houses` (the count only grows, so nobody's home moves). When a place is packed, poor
  newcomers put up shacks, up to a quarter of the house count, and there is news when they form a ring outside the gate. Where a place
  has emptied, houses fall in.
- **B5 Works that do something** (builders.ts, built.ts):
  - A well cuts water and rat disease in `contactFactor` (N61), and drains and a bath cut it a little more.
  - A well can be fouled, which spreads disease until the townsfolk clean it out.
  - A cistern (and a well) cut fire chance in `fireChance` (N62).
  - A mill adds food through `landFood`.
  - A bath and drains add a little care (N71) each week.
  - Granaries are still the economy's building, now built as a site.
- **B6 Market charters** (works/civic.ts). A village with a market or good trade asks its liege each year. A free place charters
  itself. The fee is moved to the liege. With a charter, the place's weekday is market day, with stalls in the view and a little
  prosperity. A big chartered town can win a yearly fair on a fixed day.
- **B7 Castles and manors** (builders.ts). A lord builds a manor at a village or bigger place, and a keep in a town that is afraid or at
  war. They are paid from the lord's purse, or from the town's under the lord's name (so forced labour can be called). In
  `settlementSide` a manor adds +0.1 to defence and a keep +0.3. Sieges do not target castles yet.
- **B10 Civic works by vote** (civic.ts `councilWeek`). Where a council sits (`bodiesOf`), the seated members vote on a town hall and
  then a bell tower. A neighbour's bell makes a yes more likely. A finished hall or bell adds to the town's pride, and the bell rings in
  the view on market days.
- **G9 Forced labour** (sites.ts `corvee`). When a lord's or town's site has no coin for wages but can pay for the stone, the week is
  worked unpaid. The place loses a point of prosperity. Each hand gets a small grievance against the head, and the first hand gets a life
  event. There is news the first time.
- **W7 Watchtowers and beacons** (builders.ts, civic.ts `beaconsDay`). Border places, and places that are afraid, build a tower. When a
  place with a tower is raided, the beacons light along the roads through other towers, up to four hops. Each place reached is warned
  (+0.1 defence for three days). The view shows the fire on lit towers.
- **W9 Militia practice** (civic.ts `drillWeek`). Places build archery butts. Drill rises 0.05 a week up to 1 and fades without butts.
  The militia's numbers in `settlementSide` get up to 20% more. The view shows archers on the place's weekday.
- **R1 Roads** (works/roads.ts):
  - Each road has a quality (overgrown, track, road, paved), a condition and its traffic. Traffic is last week's journeys over the road
    plus trade between its ends.
  - Traffic and winter wear a road down. An unused road grows over and drops in quality.
  - The bigger end mends a busy worn road, and improves one that is busy for its quality. These are lord sites, so forced labour can
    apply.
  - Route hours in `realm/travel.ts` follow quality, through `routePace` (unchanged where nothing is known). Cart loads do not.
- **R2 Bridges, fords and ferries** (roads.ts). A flood (N62) can wash away a bridge on its place's roads, likelier on a worn road. The
  road is then cut in `closedOn` (road/snow.ts) until a bridge site rebuilds it. A busy ford gets a bridge, and `floodRoadsOf` stops
  closing it. Ferries stay as N26 drew them.
- **R4 Inns** (roads.ts `innWeek`). How busy an inn is follows its roads' traffic, and for a waystation its own road. An inn quiet for
  a year closes, with a crooked sign in the view, and reopens when traffic comes back. A busy innkeeper passes on the newest news a
  neighbour has heard (`hear`).
- **E18 Tolls** (roads.ts `tolls`). On roads with a bridge, ferry or toll gate, the bigger end raises the toll when its coffers are low
  and lowers it when trade falls. A heavy toll cuts traffic. Tolls are moved from the other end's treasury to the lord's. Under a heavy
  toll some goods are smuggled (news). It does not feed N47's records.

## Visible

- `map.locale.built` (shared `LocaleSchema`, server `view/locale.ts` through `works/view.ts`) carries:
  - sites with kind, label, builder, share, scaffold stage 0 to 3, hands, and why stopped;
  - works that stand and a fouled well;
  - houses: ruins, shacks and fallen;
  - market and fair today;
  - the bell ringing, a beacon lit, drill and practice;
  - the inn's trade;
  - roads with quality, traffic, toll and crossing state.
- The client's `iso/works.ts` (`IsoWorks`, wired in IsoWorld) draws these in simple geometry:
  - scaffolding rising by stage, with a builder's sign and hands;
  - a well with a queue, a mill with its wheel, a tower with its beacon fire, butts and archers;
  - a keep or manor up on the side of the place, a hall and bell tower;
  - charred ruins, a ring of shacks, stalls on market day;
  - an inn yard with horses;
  - coloured road stubs with a toll bar, a bridge, a broken span, a ford or a ferry.
- Protocol schema regenerated.
- Admin: a "Building (N95)" section on the Society card (admin/build.ts), and rows on a place's card.
- Heartbeats (N92): "sites" (sites_done) and "roads".
- Events: new kinds `built`, `corvee`, `charter` and `beacon`. `beacon` is not written yet. Beacon news goes out as realm news of kind
  `war`.

## Left / partial

- Sieges do not aim at castles (W1). Beacons do not feed N84 reports. Cart loads do not follow road quality.
- The N41 fair system is separate: B6 fairs are only news and prosperity.
- Material costs still use `materialCost`/`digForBuilding`; N94's trade stocks are not used yet.
- Balance risk:
  - Economy buildings are slower: a town's level-2 building takes about 20 days instead of 10.
  - They are now paid by many builders and started with less coin in hand.
  - Forced labour costs prosperity.
  - N22 bounds were not run locally.

Tests: `packages/server/tests/n95-works.test.ts`, not run locally under the project rule. Main's `n95.test.ts` belongs to the other "N95",
the catalog in the database (#77). Its number clashes with this phase, so the orchestrator may want to renumber one of them. Mills: when
N94's market has a mill at a place (`trade.mills`), N95 does not build a second one there.
