# N104 Neighbours, streets and daily life

Items (from the liveness feature list): B4 quarters that change; B8 ruins that come back; B9 a place's character; E15 luxury and fashion;
E20 pay in kind (built in N94, shown here); V1 neighbours with a history; V2 boundary and water quarrels; V3 town against town; V4 refugee
welcome or not; V5 embargoes and trade wars; D4 visits and guests; D6 street life; D7 servants and masters; M3 immunity and endemic
disease; M4 food and diet; A6 the realm over time; A7 seeds side by side. E19 burial funds, E21 charters and E22 buying ahead were built
in N97 and N94 and are not redone.

Switch: `config.society.commons` (`COMMONS=off`). State: `realm.society.commons` (optional part, no save bump). Code: `game/commons/`.
Numbers: every one is a tuning knob `commons.*` (`COM` in `commons/state.ts`), read by calling.

## How it runs

- `commons/day.ts` `commonsDay`, called from `society/day.ts` after N103. Once a week (day % 7 === 0) the realm's part (`realm.ts`): the
  neighbours' standing (V1), ruins (B8), fashions at court and down the roads (E15), embargoes and smugglers (V5), the year's map (A6). It
  reads only the realm and this phase's state from before today. Then each lived place on its own weekday (`dueToday`, rows from
  `homeRows`) runs `commonsWeek`: quarters, character, fashion, pay in kind, the fair, boundaries, games, the gate, the border pile,
  occasions, the streets, servants, immunity, diet. What a place does to a neighbour is written as a nudge on its own entry and folded in
  by the next realm week (N25.9 lazy-vs-daily).
- Hooks into other phases (each a no-op when the switch is off): `people/migration.ts` asks `gateShut` and calls `campAt` /
  `refugeesIn` (V4); `trade/merchants.ts` `bestTrip` asks `embargoOn` (V5); `trade/ship.ts` uses `neighbourPrice` and the standing in
  `sendRelief` (V1); `road/day.ts` runs `occasionTrips` after the kin trips (D4); `epidemic/day.ts` `seedOutbreak` asks `immuneShare`
  (M3); `realm/view.ts` carries the byname to the map (B9).
- Money: silk, wages, thefts and sumptuary fines move purse to purse or into a place's coffers (N97 rules); smuggled goods are paid for
  out of the buying place's coffers (`transfer`); a ruin's last coin is moved, never made. No coin is conjured.
- Events (`events.ts`), valences in `people/memories.ts`, heartbeats in `commons/heartbeats.ts` (one group per item). News 1–3 only.
- N22: nothing kills. Boundary fights, games and brawls bruise; fevers lay children low; immunity only lowers deaths. D7 servants taken on
  sleep at home, so N46 secrets don't grow from them. Rates are weekly on a 48-day year (about 7 weeks a year), so rare by design.

## Items

- **B4 quarters** (`quarters.ts`): streets (N26H districts) turn rich or poor by their households' purses, foreign by their people's
  origin, or a trade street when one craft gathers. Shown: a gilded pennant, a grey lean-to, strange banners, tanners' vats.
- **B8 ruins** (`ruins.ts`): a lost or overrun place is a beasts' den, an outlaws' hold, squatters' or settlers' home or empty;
  neighbours cart its stones and search it. Shown: broken walls with smoke, a banner or tents beyond the town; a cart of stones.
- **B9 character** (`character.ts`): a legend, a shrine, a thieves' guild or a good the market is full of becomes a byname after some
  weeks. Shown: the map label ("Oakmere of the Horses"), a sign in the square, talk.
- **E15 fashion** (`fashion.ts`): the court takes up a colour and cut; it spreads down the roads; the rich buy silk; the commons copy it
  unless a proud ruler's sumptuary law (new law key `sumptuary`, label "Dress") fines them. Shown: figures in the colour and cut.
- **E20 pay in kind** (`inkind.ts`): N94's grain payments shown as a farmer handing over a sack.
- **V1 neighbours** (`neighbours.ts`): each road-joined pair has a standing from ways, crowns, marriages, trade and fights; it shapes
  famine help, prices and the fair. Shown: greeting (green) or jeering (red) at the fair; "those folk over the hill" talk.
- **V2 boundaries** (`boundaries.ts`): villages quarrel over pasture, woods, a stream or the upstream water mill; a lord judges or
  they fight with staves. Shown: boundary stones and two lines with staves.
- **V3 games** (`games.ts`): at Midsummer, football or a tug of war against a neighbour. Shown: a crowd round a ball, or a rope.
- **V4 refugees** (`refugees.ts`): with famine, a raid or sickness next door, a place opens or shuts its gate by stores, fear and
  standing (held a month). Refugees refused go to another open neighbour or camp outside and stay home. Shown: a bar across the gate and
  a camp of tents; refugees with bundles let in.
- **V5 embargoes** (`embargoes.ts`): a crown at war with or hating a neighbour bans (or tolls) one good; merchants won't carry it (a toll
  takes a fifth); it piles at the border places and smugglers run it across. Shown: bales and a ban notice; a smuggler at night.
- **D4 visits** (`visits.ts`): a wedding, a birth or a sickbed this week brings a kin guest from elsewhere on a `kin` journey (so it
  carries news and any sickness like any party). Shown: guests with bundles at a house and a cart.
- **D6 street life** (`streets.ts`): performers from the young poor, hawkers (stallholders), processions at feasts and fasts, a brawl
  outside the tavern, a lost child found by evening. Shown: jugglers with balls, hawkers' trays and cries, a banner, a brawl, a child.
- **D7 servants** (`servants.ts`): rich households take servants from poor families (job, master, wage purse to purse); cruel masters
  are robbed or left; ten years with a kind one makes a servant loyal for life. Shown: servants with buckets at a rich house.
- **M3 immunity** (`immunity.ts`): survivors' share kept per disease, waning; a new outbreak starts with them safe; pox scars counted;
  childhood fevers (more in towns, more on a lean diet). Shown: pockmarked figures; a child abed.
- **M4 diet** (`diet.ts`): fare by class, season, faith (H7 fasts), prices and the coast; a lean share slows work (prosperity).
  Shown: a table outside the tavern with full, meat or empty bowls; talk of what is eaten.
- **A6 the realm over time** (`history.ts`, `admin/overview.ts`, client `admin/views/overview.ts`): the realm map kept yearly (up to
  `commons.history` years); a time slider on the admin realm map replays crowns, places lost, wars and plagues.
- **A7 seeds side by side** (`scripts/sim-years.ts` writes `yearly` per seed; `admin/seeds.ts` reads `saves/balance-report.json`;
  client `admin/views/seeds.ts`, the Seeds tab): small line charts, one line a seed. No sim runs in the server.

## As built

- View: `locale.commons` (`commons/view.ts` `localeCommons`, zod in `shared/src/view/shapes.ts`, schema regenerated), drawn by
  `client/src/adapter/web/iso/commons.ts` in simple shapes (no new sprites). Talk lines: `commonsTalkLines` in `npc/depth/facts.ts`.
- Admin: the Society card's section and a place's rows (`admin/commons.ts`); A6 slider; A7 Seeds tab.
- Tests: `packages/server/tests/n104.test.ts`, one block per item (written, not run here: CI runs them). Typecheck clean.
- Left simple: D6 performers are young poor townsfolk (there is no performer job); V5 smugglers' coin goes to the place's coffers, not a
  smuggler's purse; D4 guests come only for occasions at a place (ordinary kin trips are N26's); M3's town fevers are a count, the
  disease that kills in towns is N61's ague.
