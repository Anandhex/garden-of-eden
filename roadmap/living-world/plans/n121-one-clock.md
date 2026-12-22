# N121: one clock for the whole world (2026-12-22)

N108 and N119 lived the places round the player by the clock and settled every other at midnight. Anand asked why: with more than one player there is no "far away", and everything should happen at the same time for everyone.

**Every living place is held** (`holdDay`). A choice, a theft, a fire or a battle takes effect at its own hour wherever it is. Who decides at which hour comes from the seed, the person and the day, never from who is watching.

**In the order of the day** (`elsewhere` in `live/tick.ts`). What nobody is watching is taken one thing after another by the clock, across all places. So a world walked through minute by minute and one slept through come out the same, to the last row (`n121-one-clock.test.ts`).

**Watching only adds the picture.** Where a player can see a place, people walk to each other, stand in front of a crowd and can be stopped, and it has happened when they are done. Elsewhere it happens at the minute they make up their mind. Callers look for the player only where they are.

**What it costs.** About 900 people make up their minds in a day. That is a little over a second of work for a whole day, in slices of a few thousandths of a second (33 at worst), and midnight is about as much lighter. A scene nobody saw is dropped when it is over, so the save grows by about 80 KB in the morning and nothing by evening.

Still worked out at the start of the day, for every place alike: births, deaths, wages, harvests, weather and the kingdoms' affairs.

Days already gone by (a long journey, a catch-up) are still settled at once: nobody lived them by the hour.

For more than one player there is more to do than the clock: `world.player` is one person, and the places watched are those of one pair of eyes.
