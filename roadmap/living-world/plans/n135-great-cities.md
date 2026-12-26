# N135: great cities (2026-12-25)

Anand: cities have more money, "so they would have castle and other big things and there might be fort city with moats", paved roads, magic, a noble district, "cafés jewellery shops and other things and some will be academy towns". The person asked for these to be explored widely and to count in how the world is made, not only in how it looks.

**What was there.** Cities had walls, quarters, a castle or a palace, and more houses. They looked like large villages: earth streets, no towers, and no two cities known for different things.

## What was built

| Part | Where |
|---|---|
| Callings: what a great place is known for, its great buildings, which quarters are paved | `packages/shared/src/town/callings.ts`, `packages/server/src/game/realm/callings.ts` |
| The moat and the great buildings on the map | `packages/server/src/web/sites.ts` |
| Fine shops: opening, trade, shutting, what the player can do there | `packages/server/src/game/fine/` |
| Coffee houses | `packages/server/src/game/table/` (a kind of eating place) |
| Baths, theatre and hospice for the player | `packages/server/src/game/fine/great.ts` |
| Magic light | `packages/server/src/game/magic/light.ts` |
| Towers, bridges, lamps, fountains, shop windows | `packages/shared/src/view/city.ts`, shapes in `propKinds.ts` |

Both views draw the last row from `frame.dressing`, as they do the yards of N133.

## Callings

| Calling | Who gets it | What it changes |
|---|---|---|
| Court | every capital | theatre, exchange, library |
| Fortress | one city, sometimes a town | walls and barracks from the first day; a wet moat, which defends and slows mining; an arsenal |
| Mages | one city | mages' hall and tower; a guild on its first night; magic light |
| Academy | one town | academy, library, college; three times the school room; its young become scholars |
| Trade, port, pilgrims, baths, craft | the other cities and about half the other towns | an exchange, a customs house, a hospice, baths or a glasshouse; more luxuries in the market |

Callings are given when a world is made. A saved world has none, so its maps stay as they were. Fine shops, coffee houses, paving, towers and lamps reach saved worlds too. `CALLINGS=off` and `FINE=off` turn the two parts off.

## Fine shops

A fine shop is a household's own home in the good streets with its trade in the window, so no building is added to a map people live in. There are eight trades: jeweller, bookseller, perfumer, confectioner, glass seller, clockmaker, hatter and enchanter. They open near one another. Each week some well-off households buy, their coin goes to the keeper's purse, and the sale uses up luxuries from the market. With no custom for eight weeks a shop shuts. An enchanter needs a mages' guild. The player can buy, sell gems to a jeweller, and carry a lantern of mage light that burns no oil.

## Magic light

Where a mages' guild works and fire magic is lawful, the street lamps are the mages' and use no oil. If the guild goes or its magic is banned, they are oil lamps again, and go dark when the oil runs out.

## Paved streets

The good quarters and the road up to each gate are paved; the poor quarters and the rest of the suburbs are earth. A drain runs down the middle of stone streets only: on earth it looks like a very narrow paved road.

## From real places

| Here | From |
|---|---|
| Towers along the wall, two at each gate, an inner castle with its own wall and gate | [Carcassonne](https://en.wikipedia.com/wiki/Cit%C3%A9_de_Carcassonne): a double ring, about 52 towers, a castle with its own ditch |
| Main ways paved, poor quarters left as earth | [Paris under Philip Augustus](https://paris10.sitehost.iu.edu/ParisOSS/Day_1_Early_Paris/Medieval/Jones_Paris_Philip_Auguste.html), [medieval Paris](https://en.wikipedia.com/wiki/Medieval_Paris) |
| Fine trades side by side | [Goldsmiths' Row, Cheapside](https://mapoflondon.uvic.ca/old/6.5/GOLD6.htm) |
| Coffee houses for scholars and merchants, one named the Penny University | [Historic UK](https://historic-uk.com/CultureUK/English-Coffeehouses-Penny-Universities), [History](https://www.history.com/articles/coffee-houses-revolutions) |
| Colleges among the town's houses | [Town and gown](https://en.wikipedia.org/wiki/Town_and_gown) |

Street lamps down every good street are ours: real cities had few before the late 1500s.

## Not done

- Riots between town and academy, a second ring of walls, and plays that differ from one another.
- A yard cart can stand in front of a shop window, because yards are laid once and shops open later.
