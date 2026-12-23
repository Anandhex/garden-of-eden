# N122: the daily round follows the world (2026-12-23)

Anand asked four things: that nothing happens at an hour you can learn; that people get ready for and gather at a market or a feast; that what they put up is built and taken down by them, as part of their day; and that armies and crowds take time to come together and are seen on the way in bands. Then: find everything that does not reach people's daily routine, and fill it. Thirty gaps were listed and this fills them.

**No hour to learn** (`game/hours.ts`). A thing falls somewhere in the part of the day it belongs to: thefts mostly after dark, weddings and burials by day, births whenever. The games, the tables at the inn, a battle, a scene in the street and people's own choices each have a time of their own, by the place and the day. A service, a court and a market still come round at about the same time, because people agreed on it.

**What the world asks of a day** (`game/occasions/`). `occasionsAt` reads the state of a place and changes nothing. It gives the tasks of the day (`CrowdTask` in the shared `crowd.ts`): who, what, where, from when and for how long. A task takes the place of the work someone would have been at, at their own minute, and they go back to their day after. The more pressing come first.

- `ahead.ts`, what is coming or on: market eve and market day, feasts and festivals (baking, garlands, dances, the lie-in and the sweeping up), fairs, tournaments, games, the judge, the ruler's visit, holy days, a storm, the winter, packing for a journey, soldiers on their way.
- `after.ts`, what has happened: a burial, mourning, a wedding, a birth, a fire, a flood, a mine fall, a raid, a siege, hunger, a sickness, a kidnapping, a strike, building crews.
- `daily.ts`, the ordinary round: farm work by the season, the harvest that takes every hand, washing, animals, school, the soup line, the sick and who nurses them, the moot, the lame and the blind, extra watch, the cells, and evenings with friends.

In a storm a feast is kept at home and at the inn. Guards change shift by the week. Those who can be talked to follow the same tasks (`talkers.ts`), so they too are found baking, at a grave or at the market.

**Things put up and taken down.** Stalls, a feast's poles and tables, a fair's tents, a tournament's lists, a platform, a barricade and wedding tables each have a crew and hours of work. `standing` says how far up it is at a minute, and the 2.5D view draws just that much (`locale.raised`, `iso/raised.ts`): timber lying by, then posts, then the thing. Few hands make it slow, and with nobody there is none.

**Bands on the road** (`war/march.ts`, `road/trips/crowds.ts`). Levies walk to the muster from their own towns. The army leaves in bands, more of them and bigger the bigger it is (a dozen men go as one, a thousand as 25 bands of 40), with every soldier in one: the lead with its officers first and the rest strung out over the morning. Whoever comes too late to the muster hurries after. At the peace they walk home the same way. People from places up to two days off set out for a feast, a fair or a tournament in small bands and go home after. Every party gets going at its own time each morning.

A feast is paid for over the two days before it.

**Left on purpose.** Two calendars have a midsummer, a harvest and a midwinter: the season's festival and the feasts of N87. Both are kept.
