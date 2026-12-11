[← Plans](README.md)

# N92 as built: Reading the world (admin tools)

**In one line:** the admin page can read the world as a story and as a pulse. It has a daily chronicle, a life on one page, a place's history with charts, a cause tree, stuck alarms, a bounds card, a followed feed, a heat layer and a year in review. The player's Journal gets the same chronicle, followed feed and year review, cut down to what the player knows.

N92 changes no game rule and rolls no dice. Its one daily step (`game/chronicle/day.ts`) runs last in `societyRealmDay`, after the legends. That step counts heartbeats and writes its own records. Everything else is read-only.

## Switches

- `CHRONICLE=off` (`config.society.chronicle`) stops three things: copying the realm's news into kept records, sampling places, and writing year reviews.
- `HEARTBEATS=off` (`config.society.heartbeats`) stops the heartbeat counting and makes `heartbeat()` do nothing.

## Items

| Item | What it does | Where |
|---|---|---|
| A1 Daily chronicle | The realm keeps only 200 pieces of news. Each day the news of the last 30 days is copied into one record per day (`chron:<day>`, kind `chronicle`), and those records are never pruned. The chronicle of a day joins three sources: the kept news, the day's events of importance 6 or more from the event log (at most 40 a day), and news not yet copied. You can filter it by kingdom, place, kind, number of days back and minimum importance. | `game/chronicle/log.ts`; admin `chronicleCard`, route `GET /api/admin/chronicle?kingdom&site&kind&days`; client Chronicle tab (`views/chronicle.ts`) with filter dropdowns |
| A1 in the Journal | The page "The days, as you know them" shows the news and events from `player.known`. Each line is dated by when it happened and where, and says when the player heard it and how sure they are. | `view/known/chronicle.ts` `playerDays` |
| A2 A life on one page | A townsperson's whole life as one timeline: birth and parents, children born, jobs held (`jobs_held`), marriages, moves, wounds and the other events about them, strong memories, and death. Each step links to the people and places in it. A realm figure gets the same from its family, events and news. | `admin/chronicle.ts` `lifeOnOnePage`, `figureLifeOnOnePage`; added to the townsperson, away, dead and figure cards |
| A3 A place's history | Every place is sampled 12 times a year: people, food, prosperity, coin, care and who heads it. The samples go into one record per place per year (`py:<site>:<year>`, kind `place-year`). The place card gains: when and how it was founded, its heads over time, its notable happenings by year (kept news of importance 4 or more at the place, plus notable events), and four charts (people; food and prosperity; coin; care). | `game/chronicle/places.ts`; admin `placeHistory`; `AdminCard.charts` (shared); the client draws the charts as SVG line charts (`card.ts`) |
| A4 Why did this happen? (built) | A cause tree for any event or news. It goes up to 4 links back and 4 forward, with at most 6 branches at each step, using N20's `event_causes` and the news' own `causedBy`. | admin `causeTree`, route `GET /api/admin/causetree?ref`; the client's event detail has a "Why did this happen?" section that loads the tree when opened |
| A5 Stuck alarms | A registry of heartbeats, `registerHeartbeat(def)`. Each heartbeat reads one or more of: event kinds, `realm.stats` counters (a `*` takes every counter with that start), realm news kinds, or direct `heartbeat(realm, key, n)` calls. Once a day the step counts yesterday's beats into a year tally and a 12-day window. The board is red when a heartbeat is quiet longer than its `quietDays` or runs away: more than 2x its high bound at the window's pace, or more than 1.5x its high bound already this year. It is amber when last year was outside the bounds, grey when the system is off or no system feeds it yet, and green otherwise. | `game/chronicle/heartbeat.ts`; admin `alarmsCard` (card ref `alarms`); Alarms tab |
| A8 Follow a person, family or place | One feed, newest first, for the pinned refs (N34/N17 pins). For people it covers them and their nearest family. For a figure it also includes the news naming them. For a place it uses that place's chronicle. It covers the last two years. | admin `followedCard`, route `GET /api/admin/followed?refs`; Followed tab (uses the admin's pins). Journal: "People you follow" (`playerFollowed`), built from `player.follows` |
| A9 Liveness by place | Counts how many different kinds of event and news happened at each place over the last quarter year (at least 7 days), so dead corners stand out. It is cached per realm and day. | admin `heatLayer` → `AdminMapLayer.heat` (shared); the realm map has a "Liveness heat" checkbox that draws discs from blue (quiet) to red (busy) |
| A10 Year in review | On New Year's day, one review per kingdom (`yr:<year>:<kingdom>`, kind `year-review`). It covers: the crown kept or passed; people and places, with the change over the year; births, deaths and weddings (one grouped query by kingdom); who rose and who fell (renown compared with a mark taken at the year's start, plus deaths); and the five biggest happenings. | `game/chronicle/review.ts`; admin `yearsCard` (card ref `years`); Years tab. Journal: "The year past" for the player's kingdom, with the criers' count and the crown, and only the happenings the player heard of |
| A11 Bounds card | Each heartbeat's beats per year for the last 6 years, against its bounds. Bounds are per thousand people for people-scaled beats. Years above or below the bounds are marked. | the second section of the `alarms` card |

A6 (the realm over time slider) and A7 (seeds side by side) are cut. They were optional and were left out for time.

## For other phases (N93 life-course, N94 economy, N95 works)

Call `heartbeat(realm, "prices")` (or any key) where the thing happens. `prices` is already registered as optional: it shows grey until something feeds it. To give a beat bounds, call `registerHeartbeat({ key, label, phase, stats | events | news, perYear: [lo, hi], perPeople?, quietDays, on? })` from your module. An unregistered key still shows on the board, without bounds.

## Cost and determinism

- The daily step makes one grouped query over one day of the event log (`events_when` index), reads the 200 pieces of realm news, and changes a few numbers in `realm.society.heartbeats`. It runs once a day.
- The copy writes one record per day that has news.
- Sampling writes one record per place, 12 times a year. The review step runs once a year.
- The step uses no dice. Its state lives in `realm.society.heartbeats`, `realm.society.chronicle` and records of kinds `chronicle`, `place-year` and `year-review`.
- These records are built from realm news and settlement numbers. N25.9 asserts those are equal for lazy and daily places, so the records should match too.

## Left

- The bounds in the heartbeat registry are first guesses. They are shown on the admin page but are not wired into the failing N22 long-run bounds. Tune them from a `sim:years` run before making any of them fail CI.
- The "prices" heartbeat waits for N94.
- Charts start from the first sample after this ships. Older years have no samples.
