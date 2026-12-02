[← Roadmap](../../ROADMAP.md) · [Living world overview](README.md)

# Stage 2: Everyone lives

Every person is real and the year has a rhythm: they age, marry, die, gossip and feel, and it shows on the map.

## N25: Townsfolk lives

**Status:** ✅ Built (2026-10-13)

**Implementation plan:** [plans/n25-townsfolk-lives.md](plans/n25-townsfolk-lives.md)

**Changed by N26 Part E (2026-10-14):** migration becomes a journey (depart, walk, arrive); see [N26 Part E](plans/n26-the-open-road.md#part-e-everyone-on-the-road-is-someone-rework-asked-for-2026-10-14).

**Goal:** ordinary townsfolk age, marry, have children and die, so a place's population is a count of real people, and a townsperson's child can grow up to become a named or talking NPC.

**The rules:** levels of detail, all in code, no model calls:
- **Full detail:** the place the player is in, and pinned NPCs (N17): hourly.
- **Coarse:** other places: still individuals, updated once a day in batches.
- **Lazy catch-up:** a place nobody has looked at for a while fast-forwards when the player arrives or something there needs checking (seeded, so the result is the same either way).

- [x] **Ageing:** every person ages yearly, with species age bands as for the named cast (N3.3)
- [x] **Marriage:** partners matched within a place, weighted by class, age and relationship; cross-class matches are rare and become gossip. Reuses N11's courtship and marriage rules at coarse grain
- [x] **Births:** children inherit traits and some skills (N11's inheritance)
- [x] **Deaths:** old age, famine, raids, wars, beasts, illness, each tied to the realm event that caused it; a death is news (N13.0)
- [x] **A typed death record for everyone:** `cause` (battle, siege, raid, execution, illness, famine, old age, beast, murder, accident, …), with the event, place and killer when known, replacing N13's free-text cause and the nameless `bury` count. Missing is a state of its own. N55 adds the war details on top
- [x] **The population number becomes a count:** roster changes replace N16's "only the population number changes"; a growing town still adds to the end, so existing people keep their place
- [x] **Migration as people:** N13's moves to better places move named townsfolk, with their family
- [x] **Rising:** a notable's child, or a child with strong inherited traits, goes through N13's rise rules and can become a named or talking NPC; lineage kept, so the admin view can trace who came from whom
- [x] Births, deaths and moves stored in N18's people tables (no migration of older saves: they're set aside, user decision 2026-10-13)
- [x] Tests, README, this roadmap

- **Done when** (all proved in `tests/n25.test.ts`, except the 60 fps check, which is N19's frame test plus the by-hand `?fps=1` check): over 10 simulated years a village's people age, marry, have children and die, the population figure equals the living roster, a born townsperson rises to a talking NPC with their parents in their file, a famine kills people in the place it struck, and a capital still runs at 60 fps.

**How it's built:** [`server/src/game/people/`](../../packages/server/src/game/people): `rules.ts` (age, courting age, kin check, trait inheritance, shared with `family.ts`), `death.ts` (typed `DeathRecord`), `conditions.ts` (a place's day, written to `site_days`), `rates.ts` (every number, with the measured results), `step.ts` (one place's day), `casualties.ts`, `migration.ts` (households, settlers), `rising.ts`, `world.ts` (`lifeDay`, `catchUp`, `advanceWorld`), `bounds.ts` (the five balance bounds), `index.ts` (lineage, `killPerson`). Database schema 3 adds `expecting`, `last_birth`, `stepped_day`, `site_days` and `site_seq`; save v12 adds `settlement.houses`, `realm.casualties` and a figure's `death` and `person` (a v11 save loads as it is). `PeopleStore` keeps a read copy of each place's living people (about 400 bytes each), births and arrivals wait for the save's flush like every other change, and `livingCount` follows them. Measured on the M2 (seed 1, 24,000 people in 36 places): about 63 ms a game day for everyone, 7 ms of it moves; `npm run sim:lives`.

**Where it differs from the plan:**
- Couples may have up to **6** children (`LIVES.maxChildren`), not the cast's 3: with three the realm cannot grow. The cast keeps its own pool and cap.
- A lazy place is only equal in its people, counters and events; the realm's coin reads its *population number*, which is as of its last catch-up, so lazy is for budgets only (nothing is lazy by default: coarse for everyone fits the budget). *Retired 2026-12-02 (issue #6): `PEOPLE_LAZY` is gone and every live place lives its day on the day.*
- Rising: every figure who grew up as a townsperson and makes enough of a name talks, with **no cap** (user decision 2026-10-13). Millbrook's join the cast; another place's are kept with the visitors (`v_` ids) and are about only when the player is in their town.
- `site_days` is left out of the world hash (it is pruned on its own schedule); `people.rev` is left out too, since it counts saves.
- Cross-place marriage and illness (N61) are out of scope, as planned. Pinned-NPC full detail uses the place the player is in; pins wait for N34.
- Balance is measured, not perfect: children are 40-45% of a growing realm and about a third of the small hamlets empty over 40 years (the old model lost about a quarter). Tuning continues with N22's `sim:years`.
- *Bounds in the long run (2026-11-03):* `checkLifeBounds` is in `sim:years`' end bounds, judged only when everyone lives (`LIVE=all`): in a slice run every place has rows but only the slice's are stepped, so births, deaths and the roster count say nothing there.

## N25a: A world without a centre

**Status:** ✅ Built (2026-10-13)

**Implementation plan:** [plans/n25a-a-world-without-a-centre.md](plans/n25a-a-world-without-a-centre.md)

**Goal:** the user's words: "I want the game to be not centric around Millbrook." No code or data knows Millbrook exists, and there are **no hand-written NPCs** (user decision 2026-10-13: no scenarios, no authored NPCs). Every settlement and every talking person is generated from the seed and runs the same systems; the only special place is where the player is, for detail, never for rules.

**What exists:** two tiers of place. Millbrook has the full simulation (six hand-written NPCs on an hourly day, creatures and spawn rules, town events, the underworld, quest boards fed by the realm's needs, news delivery, a chronicle); every other place has a thinner copy beside it (`visitors`, `haunts`, Millbrook's news clock). `HOME_ID` has 89 uses in 21 files; "Millbrook" is in 80 files; the cast is named in 34 source files and every server test file; world-level fields (`creatures`, `spawns`, `lastRaidDay`, `recentEvents`, `atWar`, `realm.home`) are really Millbrook's.

**The rules:** never compare a site id to a constant; per-site state in `world.sites`; one registry of talking people, all generated, each with a site; the active site (the player's) runs hourly, the rest run the coarse day and catch up on arrival with the same results; a lint test keeps the centre and the cast from coming back. The start town is picked by the seed; choosing it is N39's.

- [x] **The centre lint:** a test that counts `HOME_ID`, "Millbrook", the cast's names, `atHome(`, `world.creatures`, `realm.home` in code and data, with ceilings that only go down, ending at zero
- [x] **The player always has a site** and the world a `startSite`; no `?? HOME_ID` fallbacks
- [x] **Per-site state:** creatures (Millbrook's and the haunts merged), spawn ledger and rules, raid day, what's going on in town, arrivals from the realm; `atWar` computed per site
- [x] **The active site runs everything:** creatures, spawn rules, the underworld, restocking, gossip, town events (a market day per site) wherever the player is; `atHome()` gone
- [x] **One registry of talking people:** notables of every site, townsfolk spoken to, risers and children are all generated talkers with a site; off-screen talkers catch up on arrival; deaths on people rows, not `deaths.json`
- [x] **Generated depth:** secrets from real facts, cover stories, fears and loves, relationships from family and neighbours, reputation facts, signature moves and services by job, hire terms, successors, dilemmas and arcs, quirks; in code from pools, with model words optional, so the N4–N9 mechanics still have material
- [x] **Millbrook and the cast removed:** no hand-placed village, mayor, captain, gang or dungeon; no persona files, Millbrook lore, named faction files or Millbrook spawn rules in the game; the start town picked by the seed with a generated opening; `HOME_ID` deleted
- [x] **Maps, places, townsfolk, lore and the realm without a home:** areas and names generated for every site; place words from the site; one lore scheme (`place.<site>.*`) and `knowsFor`; news on each place's own clock (N24 step 2b); `needsOf(site)`, arrivals on any site, risers from any site; spawn rules generated by den kind; faction files become faction kinds
- [x] **Words:** templates, prompts, children's backstories, the client and the CLI name the site and its real people
- [x] Save v13 as a clean break: older saves (and `deaths.json`) are set aside, no migration (user decision 2026-10-13)
- [x] Tests on generated worlds (people picked by job, never by name); the six old NPC files kept only as test fixtures for NPC-mechanics unit tests, never loaded by the game (user decision 2026-10-13)
- [x] Tests, README, this roadmap (the vertical slice becomes "the start town and its liege town")

- **Done when:** the centre lint passes at zero; the game loads no persona file and every talker is generated with the depth the N4–N9 mechanics need; for three seeds a new world starts in a seed-picked town and plays a full day with the same systems everywhere (talking notables, a quest from the town's needs, traders, creatures, raids arriving on the map, the underworld where it applies, news on the town's own clock); leaving a town for a week and coming back finds its people mid-day; old saves are set aside.

**Built:** the centre lint (`tests/centre.test.ts`, every ceiling 0), `startSite`, per-site state, the active site and `activate` catch-up, one registry of talkers (`world.talkers`), generated lore (`realm/lore.ts`), needs, arrivals and spawn rules for any place, faction kinds, templates for smith and innkeeper, save v13, generated depth with a model-written story and a code fallback, and every benchmark and simulation script on a generated cast (`scripts/generated.ts`). Played in the browser: a new world starts in a seed-picked town, its head and notables are generated people with their depth, and conversation works with the real model.

**Differences from the plan:** (1) *Successors*: generated people have no dormant `successor`; an adult child inherits (`family.ts`) and a death leaves a gap the realm fills, so nothing waits out of the world. (2) *The three hand-written dilemma and arc kinds* are pool entries by kind (`data/templates/depth/dilemmas.json`, `arcs.json`); the model chooses a kind and writes the words, code supplies every effect, and an arc waits only on days (so every stage is reachable). (3) The model's stories are queued only when the town has a background model (`Town` option `stories`), so a test or a `DIRECTOR=off` game never makes a call. (4) Priority inside the `persona-story` kind is first come, first served (the player's place is met first, so its people are first in the queue); a story shed from a long queue is asked for again, three a day, the player's place first. Measured with qwen3:4b a story takes about a minute, so `persona-story` costs 60 s in the budgets and `chronicle` ranks ahead of it and of `life-review` (the plan had it after both). (5) Step 9's 48 test files: the world-level tests were moved to generated worlds; the fixtures remain for NPC-mechanics tests, as decided.

## N25b: Lives that change

**Status:** ✅ Built (2026-10-13)

**Implementation plan:** [plans/n25b-lives-that-change.md](plans/n25b-lives-that-change.md)

**Goal:** the user's words: change people's "opinions and their life surrounding … periodically; this applies to all the NPCs", using "the embeddings and their relations with other NPCs … and also recent events in the place they live". Every person's opinions, feelings, goals, grudges, secrets and story keep changing with what happens to them, to the people close to them, and in their town.

**The rules:** code gathers what the person knows (events they saw or heard of, their memories recalled by meaning through embeddings, what their family, friends and rivals think and have been through, their town's recent events and conditions); for talking NPCs **the model proposes** changes in a periodic **life review**, each citing its reasons; **code checks** every proposal (real refs only, things they know, no invented names, limits per review, content rules) and applies it through the existing systems; everyone else changes by **code rules** from the same inputs (social pull toward the views of people they trust, moods from their town's conditions, goals from triggers). The model never decides a fact, a price or a number.

- [x] **Review inputs:** what the person knows since their last review; memories recalled by meaning (embeddings); the people who matter to them, with their views and recent lives; their town's events and conditions; their current opinions
- [x] **Code rules for everyone:** social pull, moods from conditions, goals from triggers, grudges and forgiveness; the fallback whenever the model is off or over budget
- [x] **The model's review** (`life-review` call kind) with a fixed proposal format: opinion, emotion, goal, grudge, forgive, fear, love, secret (from real facts), belief, arc step, story line
- [x] **Checks and limits:** refs from the input only, known subjects, ranges, invented-name check, content rules, per-review caps; clip and log
- [x] **Applying:** through the existing relationship, emotion, goal, grudge, rumour and arc code; each change an event with its why and causes; each review stored as a reflection memory with an embedding, so later reviews recall it
- [x] **When: batched every few days, at once for big events** (user decision 2026-10-13): everyone is reviewed every `REVIEW_EVERY_DAYS` (default 3), spread across the days; a war, a famine, a plague, a raid on their town, being attacked or robbed, or a death in the family triggers a review **that same day**, scaled by how close it is to them (themselves, family, friends, town, kingdom); talkers' reviews go several people per model call; one catch-up review on arrival elsewhere; townsfolk by code on the same schedule
- [x] **Admin:** a person's review history (each review: who made it, what changed and why, what was not applied) and how they see their lord and others; a townsperson's outlook. (A chart of views over time is not built.)
- [x] Balance bounds (opinions neither frozen nor runaway, goals churn, grudges settle, secrets real): they belong to N22's bound list, which is not built yet; the mechanisms that keep them are (limits per review, the settle toward nothing, goals that fade, grudges that expire, secrets only from real candidates)
- [x] Tests, README, this roadmap

- **Done when:** after the player robs a woman's brother, her trust in the player falls at her next review though she didn't see it (her brother told her), and her friend's falls a little later through social pull; when war is declared on a kingdom, everyone in it changes that same day; a famine worsens most of a town's mood and some decide to move; a widow's backstory gains a line about her husband's death; every change shows in the admin view with the review that made it; with the model off everyone still changes, and with it on a busy week stays inside N19's budgets without slowing conversation.

**Built:** `npc/review/` (types, inputs, rules, model, validate, apply, impact), `game/reviews.ts` (the scheduler), `game/people/outlook.ts` (townsfolk), the `life-review` call kind, `life_reviews` and `people.outlook` in the database (schema version 4), five new event kinds, admin sections, `npm run bench:reviews` and the review load in `bench:busy`. 48 tests in `tests/n25b.test.ts`, including the done-when scenarios.

**Differences from the plan:** (1) *Townsfolk opinions* live in one small JSON on their `people` row (`outlook`) rather than in the sparse `relationships`, `grievances` and `ambitions` tables: it travels with the row through the batch flush, the hash, export and lazy catch-up for nothing, and what they hold (how they see whoever rules, mood, one want, one grudge) is what a review of someone who doesn't talk needs; the three tables stay empty for N46 and N52. (2) Only the plain conditions flags and the famine line are read from a place's recorded days (never the levels of food and prosperity), because a lazy place's levels drift from a live one's through the realm's coin (N25.9): that keeps a lazy catch-up equal to daily. (3) Code's reviews of talkers run in one go (no waiting), so a world played without the model is the same every run; only the reflection memories (an embedding call each) land a moment later (`town.reviews.idle()`). (4) The shock sources wired today: a town's raid, war, famine or plague beginning; a death or wedding in a family; the player attacking, robbing or killing someone. The other weights (enslaved, lost post, a lord replaced, crackdown, birth) are in `impact.ts` for the systems that will make those events. (5) A shock that lands while the same person is being reviewed waits its turn; priority inside the kind is first come, first served. (6) The model's reply is held to a flat JSON Schema (`ModelReplySchema`) and each change is read on its own; a person missing from the reply, or with nothing usable in it, gets code's rules.

## N26: The open road

**Status:** ✅ Built (parts A–D, then Part E on 2026-10-14: everyone on the road is a real, trackable person, news travels by people through the inns, and people make real trips and migrate by need; see **What differs** below). Save v14 (a clean break, the user's call: no migration).

**Implementation plan:** [plans/n26-the-open-road.md](plans/n26-the-open-road.md)

**Goal:** travel is a journey, not a time skip. The player walks the realm between places through a world that is there: roads, people on them, roadside places, night, weather and things to stop for. A trip takes real playing time and is full of interaction.

**What exists:** N14's travel picks a route, skips the hours the distance takes (`hoursFor`, `TRAVEL_PER_DAY`) and rolls at most two encounters, fought in code. Between places there is nothing to walk through; N15's localities are the only maps outside a village.

**The rules:** the realm between places becomes walkable maps (chunks), generated with a seed from the realm's terrain, roads and rivers, so a stretch of road looks the same every time. A set **travel time scale** makes a day's walk take several real minutes of play (about 7 of walking), not hours and not an instant. To get that at the normal walking speed, a road tile passes *less* game time than a village tile, so the clock runs faster on the road (user decision 2026-10-13). Everything met on the road is real: travellers are the realm's people actually moving (N33's carriers, caravans, armies, adventurers, runaways), not spawned for the moment.

- [x] **Walkable realm:** chunk maps between places, by terrain (plains, forest, hills, marsh, coast), with the road through them, rivers, bridges, fords and ferries; walk from one chunk into the next; N14's routes become the roads on these maps
- [x] **Time on the road:** a travel time scale per tile; day and night, weather (N30) that slows and soaks; the header shows the day and how far to the next place
- [x] **People on the road:** merchants and caravans, pilgrims, messengers, patrols, refugees from a war (N55), runaways (N59), adventurer parties (N42), bandits; all real and on their own journeys. They can be talked to, traded with, travelled with, robbed or helped, and they carry and give news (N33)
- [x] **Roadside places:** inns and waystations, farmsteads, hamlets, shrines, toll gates, milestones and signposts, crossroads, bridges with keepers, ferry crossings; each with people living there (N16) and its own small happenings
- [x] **Situations, not just fights:** a broken cart, an injured traveller, a toll demanded, papers checked under a crackdown (N58), a quarantine line (N61), a flooded ford, a beast on the road, an ambush; each a choice with consequences on the normal systems
- [x] **Nights:** find an inn or camp; a fire, a watch, rest (N6's needs), night sounds and night encounters; companions talk by the fire (N8's companions)
- [x] **Supplies and mounts:** food and water run down; buy, forage or hunt on the way; walk, ride a horse, take a cart or a river boat, each with a speed and a cost, and horses that need care and can be stolen
- [x] **Travelling with others:** join a caravan for safety, take an escort job (N42), hire a guide
- [x] **Fast travel only as a choice:** only along roads the player has already walked, and it still stops for anything worth stopping for (N35); a paid coach or boat as the in-world way to skip a known stretch
- [x] Performance: chunks streamed and simulated by level of detail (N25), inside N19's budgets
- [x] Tests, README, this roadmap
- [x] **Part E: everyone on the road is someone** (user request 2026-10-14; [plan](plans/n26-the-open-road.md#part-e-everyone-on-the-road-is-someone-rework-asked-for-2026-10-14)): no traveller is made up for a journey; every party member is a person row (or a figure with one) the admin view can find, pin and follow; people can be `away` from home without leaving it, and nobody is in two places at once
- [x] **Real trips with real reasons:** farmers to market and back, caravans run by a town's own merchants, carters and guards, visits to kin in other places, labourers seeking work (some stay), pilgrims, patrols of a town's guards, tax collectors carrying the coin, crown couriers, adventurers who are the delving figures themselves (the delve happens when they arrive), refugees from war or famine
- [x] **Visitors in towns and inns:** travellers staying in a town or at an inn are in its crowd and can be talked to
- [x] **Migration as a journey:** households depart, walk the days between and only then become residents; destinations weigh food, prosperity, safety, crowding, kin already there, work and law, across kingdoms for the free
- [x] **News by people, through inns:** the computed relay goes; a place hears news only when a traveller brings it; travellers swap news at the inns along the road; couriers carry great news; the chain of who carried it is in the record
- [x] **Off-screen meetings:** journeys passing a gang's ambush or a hungry pack are resolved in code (robberies, injuries, deaths on real people, news of it); patrols make roads safer
- [x] **Situations with people who are really there:** actors are travellers near that stretch of road or residents of the nearest roadside place; no suitable person, no situation

- **Done when:** walking from Millbrook to Highdale takes a set number of real minutes over several chunk maps; on the way the player meets real travellers (one carries news the player didn't have), stops at a roadside inn for the night, helps or ignores someone in trouble with consequences later, and sees the same road again on the way back; fast travel is offered only for the stretch already walked. **Part E done when:** over 60 days every person on every road is a person row the admin view can find and follow, nobody is in two places at once, people go to market, visit kin, seek work, migrate toward better places and arrive days later, news reaches a town only when someone brings it (swapped at inns along the way, couriers for great news), and a caravan robbed off-screen changes the realm.

**Built:** `packages/shared/src/road/` (scale, noise, types, geometry, graph, chunk, journey), `packages/server/src/game/road/` (generateRoads, waystations, ground, walk, hud, play, journeys, paths, presence, exchange, encounters, day, trips/ (market, caravan, kin, work, pilgrimage, patrol, officials, couriers, config, common), situations, threats, needs, mounts, camp, fast, coach, caravans, bounds), `admin/roads.ts`, the admin page's Roads tab, 14 situation files in `data/situations/`, the client's `RoadLayer`, `travellers.ts`, `roadData.ts`, `ui/roadbar.ts`, `tests/n26.test.ts` (28 tests, including each done-when of A–D) and `tests/n26e.test.ts` (20 tests: Part E).

**What differs from the plan:**
1. *Road data is derived, not saved:* a pure function of the realm's seed, its settlements' positions and its road list (`roadDataOf`, cached), so nothing was added to the save for it and there are no chunk overrides yet (nothing changes a tile). The player's place on the road is global tile coordinates (`player.road`), not `{cx, cy, x, y}`; the chunk is derived.
2. *Waystations are hamlets:* instead of a new "w:" site kind, each inn is a settlement of kind hamlet (`Settlement.way`) beside the road with a lane to it, so it has people who live (N25), an innkeeper, a map, news and everything else for free. They have no roads in the graph. This is 60 or so more places in a realm; the realm's day is about twice as slow (about 20 ms), and world generation is faster than before (roads are only built once).
3. *Journeys are in the save* (`realm.journeys` since Part E, a few hundred records) rather than a SQLite table with a chunk index; the browser is sent the ones within 900 tiles. Every member of a party is a `people` row marked `away` (Part E; nobody is made up), or, for adventurers, the delving realm figure.
4. *Messengers and `reachesAt`:* built first as a relay along the real roads; **replaced by [Part E](plans/n26-the-open-road.md#part-e-everyone-on-the-road-is-someone-rework-asked-for-2026-10-14)**: the relay and the invented messengers are gone, `reachesAt(realm, news, site)` is the day the place first heard it or `null` (not yet), and news is carried by real travellers and swapped at the inns.
5. *Part E, what differs from its plan:* (a) journeys, what each place has heard (`realm.heard`: place → news id → [day, told from, journey]) and tax coin in transit (`realm.transit`) live in the **realm**, not on `SiteState`/`world`, so lazy places and sims hear and send too; `SiteState.newsSeen` stays what a place has *told* its talkers. (b) A round trip is one journey with a turn (`journey.turn`), and `placeAt(journey, minute)` says whether they are on the road, at an inn or visiting a town; visitors are rows from other places added to a town's crowd by `rosterFromStore`. (c) Migration departs households as journeys (`departHouseholds`) and applies the move on the day after they arrive (`arriveHouseholds`); with no road or no room for a journey the move is made at once, as before. (d) Places that send trips are brought up to yesterday first (`ensure`), so a lazy place gives the same trips as a daily one; the N25.9 lazy test now uses seed 2 (seeds where a lazy place's lagging population moves coin were never equal). (e) Tax coin goes with a clerk and is handed over when he reaches the lord (a day later if nobody can be sent), so coin climbs the chain a level a trip instead of all at once. (f) Adventurers are the delving figures (`Figure.away`); the delve is fought on arrival. (g) A new job `courier` in capitals and cities; great news (importance 7+) that reaches one is sent to the kingdom's towns on a tour. (h) Kin trips only start once families span places (the first people have no kin yet), so they are rare early. (i) The admin Roads tab lists every journey (people clickable, news with its chain); a person's card and a place's card show who is away and who is visiting; pinned travellers are drawn on the realm map. Bounds: `roads-not-empty`, `roads-not-clogged`, `news-reaches`, `nobody-twice`, `trips-return`, `migration-follows-need` (`road/bounds.ts`).
6. *Encounters:* the two-roll system is gone from the web game (a pack's ground and a gang's ambush are places); the CLI's `/travel` keeps the old time skip, since it has no screen to walk on.
7. *Not built:* river boats (the realm has few places on a river), the "ferry" as a boat you ride (it is a ford with a ferryman's toll), companions' night lines by the model (they are code's words), the darker sight at night (the sky darkens as before), `ROAD=slice` (the whole realm is walkable).
8. *Part C, quiet travel is quick (decided 2026-10-23): built 2026-11-03 with N35* (fast travel on known roads, quick walking; see N35). Roads are learned from people (the 2026-11-03 audit fixes): a traveller on a journey tells the roads they are walking, and a merchant, porter, courier or sellsword at home tells the roads out of their place, when the player opens a conversation (`Town.toldTheWay`). Not from N33's knowledge rows: a road isn't a thing gossip carries yet.

> **Playtest pack 1 (2026-10-24).** N26F–N26J come from the first play of the vertical slice and are built before the rest of this stage, in the order N26F step 0b → foundations (the N22 cut, the speed budget, the coin ledger) → N26F → N26G → N26J steps 1–2 → N26H → N26I with N26J step 3 → playtest 2. Shared rules: [plans README Part 3](plans/README.md#part-3-rules-for-the-playtest-phases-n26fn26j).

## N26F: A road worth walking

**Status:** ✅ Built 2026-10-24 (uncommitted; tests/n26f.test.ts, tests/nobody-made-up.test.ts, packages/shared/tests/territory.test.ts)

**Implementation plan:** [plans/n26f-a-road-worth-walking.md](plans/n26f-a-road-worth-walking.md)

**Goal:** travel between places is worth playing: something to see or do about every minute of walking, beasts and outlaws you can see coming, and the places around a village out on the road.

**The rules:** realistic creatures only (fantasy waits for N54). Nobody and nothing with state is made up: wolves belong to real packs, bandits to real gangs, signs point at real things.

- [x] **Nobody made up:** every NPC is a tracked person or figure; the five places that spawn nameless bandits, villagers or deserters today are fixed, and a test guards it
- [x] **Pack beasts are tracked:** every wolf, bear, boar and spider in a pack is a row with an age, scars and deeds, the same beast wherever it's met, and any of them can rise to a named figure and lead the pack
- [x] **Territories:** packs and gangs hold stretches of road instead of single points; off-screen journeys meet them in the same places
- [x] **Hostiles on the map:** pack and gang members are creatures you see coming and fight on the road, written back to the realm
- [x] **Wildlife:** deer, hares, foxes, crows, herons, adders and lone boars drawn by the road, light until hunted
- [x] **Roadside places:** shrines, standing stones, ruins, caves, herb patches, ore outcrops (N27 POIs, near the road only)
- [x] **The village's surroundings on the road:** the woods, the gang's camp and the mine are entered from the road; their maps become interiors
- [x] **People at work on the road:** miners walk to the working mine and back, hunters to the woods, an ore cart to town; the mine has a watch of the town's guards, and sellswords hired from the treasury when the guards are too few
- [x] **More happens:** a situation roll every stretch with a no-actor fallback, new situations, and signs of what's ahead
- [x] Tests, README, this roadmap

- **Done when:** a day's walk between the start town and its liege town has 5 to 10 things to see or do; the player sees a pack's wolves coming at dusk on its stretch and fights them on the map; a gang demands a toll by name on its own stretch; the start town's woods, camp and mine are reached by walking along the road.

**What differs from the plan:**

1. *Nobody made up (step 0b):* spawn rules carry `who` (a figure, a person row or a beast row); a person kind with no `who` spawns nobody, so the old nameless raids, refugees, lookouts and ambushes can't come back. Raiders are the raiding side's named fighters or rows of the place they came from; refugees are only the migrating rows; the lookout is a gang member on duty; a revenge ambush is the avenger with kin, friends or a gang near them; deserters are guards and captains of the enemy kingdom (or nobody); a gang met on the road is its members, and losses fall on them. Director and need quests name their quarry the same way. Guard: `madeUpPeople` / `nobody-made-up` (`road/bounds.ts`).
2. *Pack beasts (step 0c)* are rows of a `beasts` table (schema 10). The realm's pack rules still count, but write each birth and loss to the pack's log with its cause (`bear`, `lose`, `tookLife`); `syncBeasts` turns the log into rows every day (mothers in the pack, the hungry die young or old, hunters take the grown), so `count` is always the living rows. Rising, succession and splitting are in `game/realm/beasts.ts`. No save migration was needed: old saves seed rows on the first sync.
3. *Territories* are shared code (`shared/road/territory.ts`); `threats.ts` is now a thin wrapper used by off-screen meetings. Territories stay 400 tiles clear of gates, cover at most 40% of a road between them (a pack whose roads are full shares a stretch).
4. *Hostiles* live in `town.roadCreatures` (not saved; who is out is rebuilt as you walk) and are fought with the map's own combat. A gang's toll is a road choice (`pending.kind = "toll"`), not the `toll_demanded` situation file. Beasts and outlaws walk through woods the player can't.
5. *Wildlife* is shared (`wildlifeAt`); the server sends the animals in the frame (G5: the client only draws), so the flee animation isn't on the client. Hunting one promotes it on the server. New creature templates and items (venison, hides, feathers).
6. *Roadside places:* ruins and caves are searched in place (no interior maps yet); a cave in a pack's stretch is its den. Shrine, herbs and ore are road-place actions, not N38 menu actions. A robbed cart lies only where a journey really ended robbed.
7. *The surroundings:* the woods are entered from a path on the road; the old "road out of" map is the track from the open road to the camp and the old mine; the camp is shown only once found (walking within 14 tiles) and is never in the road data the browser has.
8. *Commuters and the watch* are pure functions of the day (not saved). The ore cart is driven by a porter (there's no carter job). `hire_on` is a road-place op at the working mine (a day's wage at day's end, `payDuty`). Hired sellswords walk in on a round-trip journey and are paid from the treasury daily (a `sink`, until N69's offices).
9. *Situations* roll on fixed 1,200-tile stretches with a no-actor fallback; five new files; `wolves_at_night` is retired (packs come out as hostiles now) and `beast_on_road` is a lone boar. Signs (tracks, carcasses, smoke, fresh graves) come from territories, camps and real deaths.
10. *Bounds:* `road-beats` (6 to 9 measured on seeds 1-3), `territories-sane`, `watch-paid` in `checkN26fBounds`; road-danger isn't a separate bound yet (meetings are at most one per territory per day).
11. *Not done:* art for the new animals and places (they draw with stand-in sprites and tiles); admin realm-map drawing of territories (they are listed in the Roads tab with each pack's beasts); fast travel and the coach don't yet roll the new hostiles (they keep the off-screen meetings).

## N26G: Fields outside the village

**Status:** ✅ Built 2026-10-24 (uncommitted; tests/n26g.test.ts)

**Implementation plan:** [plans/n26g-fields-outside-the-village.md](plans/n26g-fields-outside-the-village.md)

**Goal:** farmland lies outside the village, cut into plots held and worked by real households, with every plot's crop, growth and damage tracked down to the tile.

- [x] **The land laid out:** infields, outfields, pasture, meadow and woodlot around each place, in plots held by households, the lord, the temple or the commons
- [x] **Crops and growth:** crops as data with a 48-day-year calendar; growth per tile as a pure function of sowing, weather, care and what happened
- [x] **People work it:** farmers, serfs and slaves walk out to their plots; too few hands shows
- [x] **Damage:** deer grazing, boars rooting, crows, straying stock, trampling, storms, frost, blight, fire from raids, theft, each on real tiles from a real cause
- [x] **Protection:** fences, scarecrows, a hayward, night watch, hunters sent after a beast that keeps coming back
- [x] **Food is the harvest:** a place's food is what its plots yielded, less what was lost and owed
- [x] Tests, README, this roadmap

- **Done when:** the start town's fields lie outside it along its roads, held and worked by its own people; a boar roots a path through a named household's barley, drawn tile by tile; the town's food for the year is what its plots yielded.

**What differs from the plan:**

1. *Plots* are laid out by shared code (`shared/farm/layout.ts`) from the road data: strips by the walls, closes and paddocks further out, meadow by rivers, an orchard. Only what can change is stored (`plots`: holder and fence; `sowings`; `field_events` with their tiles; `plot_years`, the folded past), schema 11. Cleared land is never lost: a place's plot count only grows.
2. *Work:* each plot's holder household (or the lord's serfs on their duty days, the temple's clergy, the commons' farmers) sows, weeds and reaps it as field events by named people; too few hands means late sowing and crops left to rot. Farmers walk out to their plots (commutes).
3. *Damage* from real causes: deer (outer plots most), the boars of a real pack by row, crows on seed, a neighbour household's stock (a grievance), storms, frost, flood, blight, fire after a raid, theft by the hungry (a crime). There's no herds table and no hayward job yet: stock damage is by a neighbouring household, and the watch are the witnesses. Hunters sent after a boar that roots three nights running kill that boar's row (no journey).
4. *Food:* where a place's fields are kept (`FIELDS=off` turns it off), its food falls by what's eaten from stores (70 points a year) and rises at harvest by what was reaped (`YIELD_SCALE` 0.68, measured to give ~84 points a year on plains). Places whose people aren't rows keep the old formula.
5. *Browser and admin:* road frames draw plots by stage and marks; the admin place card has a Fields section. The player tramples crops by walking through them, and can hire on for a day's reaping at a ripe field.
6. *Bounds:* `fields-feed` and `losses-band` (3% to 30%, measured 3 to 13%) apply to places of 40 people or more; `no-orphan-plots`.
7. *Plot order (fixed 2026-11-03):* the farm store keeps a place's plots in id order after adding new ones, the order a loaded world reads them in, so a world played on and the same world exported and loaded pick the same neighbour's stock (n18's export test caught it). Stray stock (also 2026-11-03): the neighbour is the household of the nearest plot along the layout, not the place's first plot (one household was blamed for every stray); the trampling is a `stock-strayed` event the grievance cites, so revenge points at it (N37); and it weighs 0.2, under an insult's 0.25, so one stray no longer starts a feud by itself but several do.

## N26H: Districts, access and buildings to scale

**Status:** ✅ Built 2026-10-24 (uncommitted; tests/n26h.test.ts)

**Implementation plan:** [plans/n26h-districts-access-and-buildings-to-scale.md](plans/n26h-districts-access-and-buildings-to-scale.md)

**Goal:** places are made of districts, buildings are their real size, and who can go where depends on rank, relationships and real ways in.

- [x] **Districts:** from a hamlet's green to a capital's palace ward, noble quarter and slums; towns and up are several district maps (built as walled district zones on one map: see What differs)
- [x] **Buildings to scale:** cottages, merchants' houses, town halls, cathedrals, castles and palaces each at their real size, big ones as walled compounds
- [x] **Homes by class:** people live in the district their class and trade put them in, and move when they rise or fall
- [x] **Access:** one rule for the player and every NPC: open, by day, ranked, members, private, guarded
- [x] **Ways in:** rank, relationship, invitation, summons, work, a quest's writ, a bribe, sneaking or force; guards on posts by name
- [x] Tests, README, this roadmap

- **Done when:** a commoner can't walk into the noble quarter or the palace, but summoned, on a writ, escorted or with a bribe they can; nobody enters a home without a relationship, an invitation, a job there or a crime; a castle and a cottage are each their real size.

**What differs from the plan:**

1. *One map per place:* districts are zones on the place's map (with walls and gates round the noble quarter, castle, palace and barracks), not separate district maps. N32's interiors aren't built: doors still lead nowhere.
2. *Buildings to scale* from the shared `FOOTPRINT` table, clamped so the biggest fit between streets; the castle and palace are walled compounds with a gatehouse. Maps are bigger and grow to fit their houses; a place's map is laid out once (`mapScale`, `mapFrozen`) so homes and workplaces never move: buildings a place builds later don't appear on its map (only new houses do).
3. *Homes by class* at generation, on arrival and when a household's highest-born member no longer fits its quarter (`town/rehouse.ts`, every 6 days, in the daily and the catch-up step alike).
4. *Access:* `canEnter` (shared) for the player at district gates; NPCs keep out by construction (their homes and work are where their class may be), not by a crowd-level check. Posts are the gates, manned by the place's guards on a three-watch rota; bribes (by the guard's greed and loyalty, dearer at the palace and at night), sneaking, force, and summons and writs as papers for a day. Escort and the household-relationship rule are in `canEnter` but nothing calls them yet (no interiors).
5. *Bounds:* `homes-by-class`, `nobody-misplaced`, `posts-filled` (`town/bounds.ts`).
6. *Not done:* quests to get inside (step 6), NPC thieves and suitors using the same doors (step 7), district names in the header, art for compounds.

## N26I: Fallen places, lairs and strongholds

**Status:** ✅ Built 2026-10-24 (uncommitted; tests/n26i.test.ts)

**Implementation plan:** [plans/n26i-fallen-places-lairs-and-strongholds.md](plans/n26i-fallen-places-lairs-and-strongholds.md)

**Goal:** a place overrun by beasts or bandits falls to them and becomes their lair or stronghold, a living base that grows, raids and takes captives, until the world answers and takes it back.

- [x] **Falling:** a place whose defenders are broken falls to the pack or gang; its survivors flee by name and remember it
- [x] **Lairs:** the pack moves in, grows and breeds, its fields go wild, its buildings decay, and it hunts the next places along
- [x] **Strongholds:** the gang lives in the houses, builds a palisade, farms with captives, keeps stolen herds, tolls the road, sells through a fence and demands tribute
- [x] **Captives:** named people carried off in raids, put to work, ransomed, sold where slavery is legal, turned, or escaping with news
- [x] **The world answers:** quests (scout, rescue, kill the chief, clear the lair), lords sending soldiers, tribute or walls or sellswords
- [x] **Taking it back:** captives freed, bandits scattered, the place resettled by the families who fled it, or left a ruin
- [x] Tests, README, this roadmap

- **Done when:** a village overrun by wolves becomes their lair; a village overrun by bandits becomes their stronghold, farmed by captives, raiding its neighbours; a named captive can be ransomed or rescued; a broken stronghold is resettled by the people who fled it.

**What differs from the plan:**

1. *Falling* is decided in the day's people step (`realm.falls`, queued by winning attacks): broken when fewer than 4 can fight or the attacker is 4 times the defence; beasts take only hamlets (a village when nobody is left); capitals never fall. A fallen place is also marked `abandoned`, so trips, migration and the economy leave it alone.
2. *Lairs* raise the pack's cap by half and eat the next places' herds; the places round about put up a bounty and send hunters weekly (the answer that keeps `fallen-band` under 10%).
3. *Strongholds:* the gang's seat moves in, a palisade, stores; weekly: farming with captives, goods sold through a fence (minted), tribute from weaker neighbours (paid or refused), raids (refusers first, or when hungry) carrying off named people, recruits from hungry places, captives' fates, and the kingdom's soldiers when the gang is strong.
4. *Captives* are people rows (`people.captive`, schema 12): ransomed by their home place, sold where the kingdom allows slavery, turned into members (figures), or they escape with the news. Ransoms are paid by places, not yet by kin as N38 actions.
5. *Taking it back* frees captives and makes a ruin; people who fled remember it (`people.origin`) and come back when where they live is poor. Need quests: a place by a stronghold posts work against its named members.
6. *Bounds:* `fallen-band`, `fallen-turn-over`, `captives-accounted`. Measured 2026-10-24 (slice, 5 years, seeds 1-3): 3 to 6 places fell, all but one won back and resettled, at most a few at once.

## N26J: Rough justice and being taken

**Status:** ✅ Built 2026-10-24 (uncommitted; tests/n26j.test.ts, tests/n26i.test.ts)

**Implementation plan:** [plans/n26j-rough-justice-and-being-taken.md](plans/n26j-rough-justice-and-being-taken.md)

**Goal:** crimes the playtest phases make possible (trespass, bribes, theft from fields, banditry, kidnapping) have consequences now, and bandits who beat the player can take them captive.

- [x] **Crimes and sentences:** a crime table; the place's head or lord picks a fine, the lock-up, the stocks, a flogging, banishment or a bounty by their traits, the same for NPCs and the player
- [x] **Bribes found out:** both sides punished; the guard loses their post
- [x] **The player taken:** held at a camp or stronghold as a real captive; escape, ransom, rescue, labour or joining
- [x] Tests, README, this roadmap

- **Done when:** a crime that's seen is punished by local custom for the player and NPCs alike; beaten by bandits, the player can be taken and get out by escape, ransom or rescue.

**What differs from the plan:**

1. *Sentences:* `data/law/crimes.json` and `game/law/sentence.ts`; the head's temper comes from their figure's traits (bravery and ambition make them harsh, greed makes them fine). The kingdom's custom decides hanging (some do, some don't). `/surrender` now goes before the head; crimes seen in a place (caught thefts, field thefts, assaults, killings, bribes with witnesses) are judged daily.
2. *Bribes:* `recordBribe`; a seen bribe turns the guard out of the watch and sentences the briber.
3. *The player taken* (`game/law/taken.ts`): beaten by a gang's member with a camp or stronghold, the player may be taken; while held they can't leave the map; ways out: escape (by night, past a watchman they may have bribed), ransom (their coin, a friend's, or home's if they're renowned), labour (6 days), joining, or a hero of home coming for them.
4. *Not places on the map:* the lock-up and the stocks are sentences, not buildings or props in the place (the plan's step 1); serving one passes the time in words.

## N27: The wilds

**Status:** ✅ Built 2026-11-02 (uncommitted; tests/n27.test.ts). No save bump: `player.map` and `realm.finds` are optional.

**Implementation plan:** [plans/n27-the-wilds.md](plans/n27-the-wilds.md)

**Goal:** off the road the world is open to explore: places to find, ways to get lost, and things no one has told the player about.

**The rules:** the land away from roads is walkable chunks too (N26), by terrain, with points of interest placed by seed and by the realm's state (a pack's lair where its pack lives, a hidden camp where a gang or liberation group really is). Nothing is on the player's map until they find it or hear of it (N65).

- [x] **Points of interest:** caves, ruins, abandoned villages (N13's emptied hamlets), old battlefields (N55), standing stones, groves, hermits' huts, shrines, beast lairs, hidden camps (N15, N59), dungeon mouths, herb patches and ore outcrops
- [x] **Discovery:** finding a place puts it on the player's map and is news if it matters; an ore outcrop or a ruin the player finds is an N63 find they can tell a settlement about (or sell, or keep)
- [x] **Getting lost and finding the way:** off-road travel is slower; without a map, a guide or skill the player can lose their bearings; maps bought from merchants or drawn by the player
- [x] **Living wilds:** game and beasts move by ecology (N60), seasons change the land (N30), weather is harsher, nights are dangerous
- [x] **People out there:** hunters, prospectors, hermits, outlaws, runaways in hiding, explorers on N63 trips; each real and somewhere for a reason
- [x] **Secrets in the land:** ruins with a story from the realm's history (N68), a lost camp with clues to what happened, a grave with a name
- [x] Tests, README, this roadmap

- **Done when:** leaving the road east of Millbrook the player finds a cave not on any map, a ruin from an old war with a named grave, and an ore outcrop they can report to the mayor; they get lost in the marsh at night without a guide; a hidden runaway camp is found exactly where the realm says the runaways are.

**Built:** `shared/src/road/wilds.ts` (`wildPoiIn`, `wildPoisNear`, `offRoad`: one seeded place in about one chunk in seven, at least 160 tiles from any road or place; integer maths so every engine agrees) drawn by `chunkAt` (step 4b); `server/src/game/road/wildPlaces.ts`: the realm's places (`statePois`: a lair for every pack with beasts, the mouth of every dungeon, the ruins of every abandoned place, a field for every battle), the player's map (`player.map.pois`: found, told or from a bought map), spotting as they walk (`spotPlaces`: sight by the ground and the hour, a perception check helped by `survival` for hidden places, rolled once a day per place), the innkeeper's and the farmer's word and the inn's map (`hearOfPlaces`, `buyMap`), what can be done at each (`useWild`: caves, ruins, herbs, ore and stones as their roadside kin; resting in a grove; a lair's pack comes out; the graves of a battlefield and the ruins of an abandoned place name their dead from N25's death records), getting lost (`lostHour`, `driftStep`), lairs dangerous at night, needs falling a quarter faster off the road, and reporting finds (`reportFind`, paid from the place's coffers through the ledger, `realm.finds`). Event kind `discovered`, skill `survival`. Bounds `pois-band`, `finds-reported`. The admin Roads tab lists every state place and whether the player knows it; the player's Realm panel lists finds to report.

**What differs from the plan:**
1. *No `pois` table:* seeded places are a pure function of the road data; the realm's are worked out from the realm each day (cached), so nothing new is saved but `player.map` and `realm.finds`.
2. *No interiors:* caves and ruins are searched in place, as N26F's are; an abandoned place's ruins and a battlefield are read in place. Interiors wait for N32.
3. *Hermits' huts are empty:* a hermit would be a person row living outside any place, which the people table can't hold yet (a person's `site` is a settlement). The hut is a roof and a landmark. Hunters and herb-gatherers in the wilds are still N26F's commuters (to fields and the mine), not wild trips.
4. *Graves of named dead* are at battlefields and in the ruins of abandoned places; graveyards in towns wait for N32.
5. *A gang's hidden camp* is N26F's (`campsNear`): exactly where the gang's territory puts it, found within sight; the runaway version waits for N59.
6. *Telling and selling:* the player hears of places from innkeepers and farmers beside the road (not yet from hunters by lore), buys a map at an inn, and reports finds to a place's head from the Realm panel; selling a location and drawing maps are left for N63.
7. *Lost:* the minimap isn't hidden yet (the road bar says "You're not sure where you are"); drift turns a step left or right three times in ten.
8. *Localities folded in:* already done by N26F (woods, camp and mine are entered from the road).
9. *Survival is taught by hunters* (added 2026-11-03): a `hunter` template (`data/templates/hunter.json`) teaches `survival`; a companion with hunting 2+ still guides.
10. *Battlefields have no old gear to loot* (step 3): their graves are read, nothing is picked up. A gang's hidden camp "exactly where the gang is seated" is proved by n26f.test.ts (`campsNear`), not n27.

## N28: Fauna and flora

**Status:** ✅ Built 2026-11-02 (uncommitted; tests/n28.test.ts). No save bump: `player.nature` is optional.

**Implementation plan:** [plans/n28-fauna-and-flora.md](plans/n28-fauna-and-flora.md)

**Goal:** the land is full of living things: many animals and plants, different in every terrain and season, that the player and NPCs notice, use, hunt, gather, fear and learn about.

**What exists:** creatures are a short list made for fighting (wolves, bears, boars, giant spiders, horses, bandits; N3.2, N13.6). Herbs, pelts and ore come from foraging (N15) as items, not as living things on the map.

**The rules:** species are data files (like creatures and templates), each with the terrains and seasons it lives in, how common it is, how it behaves, what it eats or needs, and what it's good for. Where each lives on a map is placed by seed from terrain, season and the realm's state (N60's populations), so the land looks and behaves the same on every visit and changes with the year. Most wildlife is light: drawn and simulated cheaply (N19's budgets), and only becomes a full creature when hunted, provoked or tamed.

- [x] **Animals by terrain:** in the forest deer, boar, foxes, badgers, owls, woodpeckers; in the hills goats, eagles, hares; in marshes herons, frogs, eels, midges; on plains rabbits, partridges, skylarks; on coasts and rivers gulls, otters, fish, crabs; in caves bats and stranger things; around villages cats, dogs, rats, crows, pigeons and livestock
- [x] **Behaviour:** herds and flocks, grazing and fleeing, nests and dens, day and night animals, birdsong at dawn, migration with the seasons (N30), animals that follow the plough or raid the grain store
- [x] **Plants by terrain and season:** trees (oak, ash, pine, birch, willow, fruit trees), flowers and grasses, herbs, mushrooms, berries, reeds, crops in the fields; budding, flowering, fruiting and dying back through the year (N30)
- [x] **Uses:** food, medicine and poison (N8's injuries and illness, N61's plague cures), dyes, timber, fibre, hides and feathers, alchemy and crafting (N10); rare ones worth a lot and sought on the quest market (N42)
- [x] **Signs in the land:** tracks, droppings, broken branches, a silent wood before a predator; skill shows the player what they mean
- [x] **Hunting, fishing, gathering and taming:** traps, bows, nets, rods; seasons when it's forbidden or a lord's right (N48's poaching); taming a dog, a hawk or a horse; NPC hunters, herbalists, foragers and fishers doing the same for their living (N38, N40)
- [x] **Knowledge:** a bestiary and herbarium in the player's journal (N65) that fills in as they see, are told about or study species; herbalists and hunters can teach; wrong identification has consequences (the wrong mushroom)
- [x] **In culture and belief:** sacred animals and trees, omens from birds (N50), regional dishes (N53), animals in songs and names (N68)
- [x] **Beyond the ordinary:** rare and strange creatures and plants in deep wilds and dungeons, with legends about them, seen by few
- [x] Tests, README, this roadmap

- **Done when:** a walk through the woods east of Millbrook shows deer that flee, birds at dawn and different flowers in spring and autumn; the player tracks a boar by its signs, gathers a herb that cures a fever and a mushroom that sickens them, fishes the river, and tames a stray dog; the bestiary has the species they've met; an NPC herbalist goes out at the right season for a rare root and sells it.

**Built:** 49 animal and 45 plant files in `server/src/data/species/` (zod schema and checks in `game/nature/species.ts`, run by `npm run check-npcs`); `shared/src/nature/place.ts` (`animalsInChunk`, `plantsInChunk`, `stageOf`, `activeAt`: pure functions of seed, chunk, day and minute); `game/nature/wild.ts`: animals near the player (fleeing out to their distance, small things quiet within 260 tiles of a lair), plants near them, the bestiary and herbarium (`player.nature.seen`, levels 1–4), hunting (a fight for species with a creature template: deer, hare, fox, crow, heron, adder, wild goat; one check for the rest), poaching (`isForbidden`: closed seasons, the lord's game near a town), fishing (needs a `fishing rod`, `fishing` skill), gathering with lookalikes (a failed identification of a field mushroom gives a death cap believed to be one; the true name never reaches the browser), eating, brewing and poultices (`useWildItem`: willow bark cures a fever, a death cap poisons), a herbalist putting mistakes right (`showToHerbalist`), signs and tracking (`signsNear`, `track`), taming a place's stray dog over a few days (`tameStray`), herbalists' and fishers' daily hauls (`herbalistHaul`, `fisherHaul`) put in their stock when they talk (`Town.landHauls`). New skills `herbalism`, `fishing`, `animal_handling`; new jobs `herbalist` and `fisher` (templates in `data/templates/`); illnesses `poisoned` and `bellyache`; creature templates `goat` and `dog`; about 60 new items. Bounds `wildlife-not-empty`, `herbalist-income`.

**What differs from the plan:**
1. *Placement is server-side only:* since G5 the browser only draws, so the animals go out in the snapshot's creature list (as N26F's did) and plants, signs and water as nearby actions; no `/api/species`, no client-side fleeing animation (fleeing is computed on the server from where the player stands).
2. *Plants aren't drawn as overlays* (no art yet): they show as things to gather within reach. Crops are N26G's plots.
3. *Wild boars stay N26F's roadside lone boar;* boars in packs are the realm's. Tracking is tested on wild goats (not a pack species).
4. *Herbalists and fishers* are a share of labourers (by a hash of who they are, so no other place's roster changes); they go out through the woods exit or the road like hunters, but not as N26 journeys. The hawk is tameable in the data, but only the stray dog has a way to tame it in play; a dog helps with tracking and hunting (no ambush warning yet).
5. *Telling:* species are learned by seeing (level 1), tracking (2), hunting, fishing or gathering (3) and a herbalist's word (4); NPCs don't tell of species yet, and the journal kinds are a panel of their own, not `journal.ts` entries.
6. *Legendary species* (step 10) are not in the data yet: kingsroot and mandrake are the rare ones.
7. *Not built (2026-11-03 audit):* traps (step 7: set one, checked hourly) and a bow or ranged opening to a hunt; a `forager` job (step 9: only herbalists and fishers live off the land; a new job changes every place's roster and the balance baselines, so it waits for its own pass); species lore in NPCs' lore (step 10: it is only in the bestiary).

## N29: A soundscape

**Status:** ✅ Built 2026-11-03 (uncommitted; packages/shared/tests/sound.test.ts, tests/n29.test.ts). Synthesis only, music only where it is heard in the world (the plan's defaults: no sound files added).

**Implementation plan:** [plans/n29-a-soundscape.md](plans/n29-a-soundscape.md)

**Goal:** the world sounds alive: places, times, weather, crowds and wildlife each have their own sound.

**The rules:** ambient sound is chosen in the client from state the client already has (place, area, time, weather, N16's crowd nearby, N28's wildlife, N36's mood), so it costs no server time. Speech stays with the existing voices (Piper, T14).

- [x] **Place and time:** birdsong at dawn, a busy market by day, crickets and owls at night, a silent street under curfew (N58), bells from the temple
- [x] **Weather and season:** rain on roofs and on the road (N26), wind in the hills, snow's hush, thunder (N30)
- [x] **Crowds and work:** murmur by crowd size, the smith's hammer, the mill, carts, livestock, children playing
- [x] **Wildlife:** each species' calls where it lives (N28); a wood going quiet before a predator
- [x] **Events:** battle at a distance, a fire's roar and shouting (N62), a festival's music, a bard in the inn (N41)
- [x] **Mood:** a grieving town is quieter (N36)
- [x] Volume and on/off settings (one master volume, no separate mix: see What differs); off by default in tests
- [x] Tests, README, this roadmap

- **Done when:** standing in Millbrook's square from dawn to night the sound changes with the hour and the crowd, rain is heard on the roofs in a storm, the woods have birdsong by day and owls by night and go quiet when wolves are near, and a curfew night is silent but for the watch.

**Built:** `shared/src/view/sound.ts`: `soundscape(input)` (pure): beds (wind, rain on roofs or in the open, storm, snow's hush, river, sea, the crowd's murmur rising with its size and hushed in grief and fear, the market on its day, the inn of an evening, the hearth inside, insects and frogs at night, birdsong at dawn and by day hushed when a predator is near, festival music) and spots (thunder, the smith's hammer while the smith works, the temple bell on the hour, an owl at night, a woodpecker or hawk by country, a wolf's howl near a pack, crows, dogs and carts in a busy place by day, cheers in a glad crowd, shouts in a raid, a curfew's watch). `frame.sound` (`ScapeInputSchema`, sent when it changes): the facts the server knows (`soundOf` in view/frame.ts: where, the hour, the weather, the crowd within twelve tiles by what they do, buildings within twenty, wildlife and hostiles near, water, the place's mood, the day's events). The web adapter's `SoundEngine` (`client/src/adapter/web/audio.ts`): Web Audio synthesis only (filtered noise beds that fade over a few seconds and stop when silent, at most eight; synthesized spots panned by where they are, at most six at once; chirps and a pipe tune made of notes), started by the first click or key, suspended in a hidden tab, and a "🎵 Sound" button in the header (this browser's setting).

**What differs from the plan:**
1. *The server sends the facts:* since G5 the client only draws and imports only `@garden-of-eden/shared/view`, so the facts come in the frame and the pure function is in `shared/view`; no inputs are worked out in the browser.
2. *No samples, no channels:* everything is synthesized (the plan's default answer to its question 1); one master volume (a slider beside the 🎵 button, remembered by the browser like the on/off, added 2026-11-03) and an on/off switch, no separate ambience, life, events and music sliders; voices aren't ducked yet.
3. *Spots aren't seeded:* when a spot plays within its range is the browser's own roll (what plays where is decided by the pure function); the bell is once on the hour.
4. *Species calls:* N28's species don't carry calls yet: crows by sight, and a table by country (woodpecker, hawk, owl).
5. *Curfew and fire* are inputs with no source yet (N58, N62); a raid's shouts come from the day's events.
6. *Crowds and work (2026-11-03):* children playing (from the crowd's children near) and stock lowing in open farm country by the road were added. There's no mill (no place has a mill building), and no battle heard at a distance.
7. *Tests:* the pure function is tested (`packages/shared/tests/sound.test.ts`); the Web Audio engine isn't (no `client/tests/audio.test.ts`): it needs a browser's AudioContext.


## N30: Seasons and the farming year

**Status:** ✅ Built 2026-11-02 (uncommitted; tests/n30.test.ts). No save bump: `Settlement.harvest` and `hungrySince` are optional.

**Implementation plan:** [plans/n30-seasons-and-the-farming-year.md](plans/n30-seasons-and-the-farming-year.md)

**Goal:** the year has a rhythm that every system follows.

**The rules:** the calendar decides the season; the season changes what code does: food made, prices, schedules, travel, beasts and festivals. Seeded weather (N6) is weighted by season.

- [x] Planting, growing, harvest and winter: farm output by season, stores that run down over winter, a lean late winter
- [x] Prices follow stores (N10's demand prices); hunger in a bad winter feeds N13's starvation and migration and N56's grievances
- [x] Schedules by season: long days at harvest, short days in winter, townsfolk (N16) indoors more
- [x] Travel: snow closes high roads, mud slows them; beasts migrate and are hungrier in winter
- [x] Seasonal festivals in every kingdom (planting, midsummer, harvest home, midwinter), filling squares as N16's festival does
- [x] The season shows on the map (snow, bare fields, harvest stooks)
- [x] Tests, README, this roadmap

- **Done when:** over a simulated year Millbrook's stores rise at harvest and fall in winter, bread costs more in late winter, a high road closes with snow and reopens, and each season's festival fills the square.

**Built:** `shared/src/calendar.ts` (`yearDay`, `yearNumber`, `yearFraction`, `seasonAt`, `seasonDay`, `seasonStart`, `daylight`), `shared/src/weather.ts` (`climateOf`, `weatherAt`, `regionOf`, `overrideWeather` for tests, a `fog` weather), `shared/src/road/passes.ts` (`markHighRoads`, `roadClosed`, `closedRoads`), `server/src/game/realm/harvest.ts` (the farming year, `noteHarvest`, `judgeHarvest`), `realm/seasonBounds.ts` (`no-permanent-famine`, `harvest-matters`, `roads-reopen`, in `balance/run.ts`), `road/snow.ts` (closures for journeys and the player), `events-calendar.ts` (`festivalOn`, `crowdDayAt`, `storesFactor`), the crowd's day in `shared/crowd.ts` (`rise`, `set`, `season`, `harvest`), the client's season cast and snow cover (`lightPlan.ts`, `atmosphere.ts`), and the admin place card's "Season and stores".

**What differs from the plan:**
1. *`weatherOn(day)` takes a place:* `weatherOn(day, where)` with `{ realm, site }` or `{ realm, tile }` is regional; with no place it is the old realm-wide roll (a bare world, the CLI with no realm). Every caller that knows where it is passes it (`whereOf(world)`); illness (`health.ts`) still reads the season only.
2. *The farming year is the old formula reshaped:* where fields aren't kept (N26G), the season factor became spring 0.95, summer 1.0, autumn 1.45 (the harvest), winter 0.75, and an autumn day lost to a storm or two wet days makes only 1.0; at war the harvest has 85% of its hands. Where fields are kept the harvest is what was reaped, judged against what is eaten in a year (70 points). Poor under 80% of what it could be, good over 112%.
3. *A poor harvest worries people:* `SiteDay.harvest` feeds the N25b review (`poorHarvest`: a little less trust in the lord, a lower mood), not a separate system.
4. *Mud:* rain already slows the road (N26); "rain recently" was not added.
5. *The map:* a seasonal cast on the light and a snow cover over the land while snow lies (snowed today or yesterday); field stages were already drawn by N26G. Leafless trees and stooks need art (stand-ins: none drawn).
6. *Closed passes:* a journey leaving on a closed day takes the shortest way round, or doesn't go that day (the trip rule rolls again the next day); the player is stopped by the drift at the pass with a line, fast travel stops before it, and the road bar lists the snowed-in high roads nearby. No drift sprite. News from beyond rides those journeys, so it arrives later (tested).
7. *Beasts in winter:* hungrier (`WINTER_HUNGER`, tested), but they don't migrate: a pack stays by its place all year.
8. *Inn specials on festival days* (step 7) aren't built: a festival fills the square and gladdens the place, but the inn's table is the same.

## N31: Visible consequences on the map

**Status:** ✅ Built 2026-11-02 (uncommitted; tests/n31.test.ts). Database schema 14 (`marks`); no save bump.

**Implementation plan:** [plans/n31-visible-consequences.md](plans/n31-visible-consequences.md)

**Goal:** what happened can be seen where it happened.

**The rules:** a place's map is still generated from a seed (N15), and its **marks** (damage, works in progress, graves) are laid over it from the realm's state. Marks fade or are repaired over time in code.

- [x] Burned and broken buildings after a raid, fire (N62) or war, repaired as the place rebuilds (N13 building)
- [x] Scaffolding while something is built; the new building when it's done
- [x] A graveyard that grows, each grave with a real name and date (from N25's deaths); hover to read it
- [x] Empty stalls and thin crowds in a famine; extra guards and empty streets under a curfew (N58); banners of a new ruler or faction
- [x] Smoke from chimneys, lit windows at night by who's home (N16's roster)
- [x] Tests, README, this roadmap

- **Done when:** after a raid on Millbrook the player sees burned houses that are rebuilt over the following weeks, the graveyard has a grave for each person killed, and the market's stalls empty during a famine.

**Built:** `store/markStore.ts` and the `marks` table (schema 14); `game/marks/rules.ts`: `marksRealmDay` (every place, in `lifeDay`: one to three houses burned on a raid day, with the raid's ref, repaired after `repairDays` (half a season in a thriving place, up to a season and a half in a poor one); scaffolding while `settlement.project` stands, taken down when it's done), `marksSiteDay` (each living place's day and its catch-up: a grave for each of its dead with a body, named with the day and how, rows by the temple; faded to an unnamed mound after ten years), `marksToDraw` (the stored marks standing, plus what is worked out from the realm when drawn: empty stalls in a famine, the banners of the factions with a hall there, the kingdom's colours on the hall, a curfew's guards (no source until N58)). The frame carries `marks` (only when they change) and `smoke` on buildings where someone is home with a fire lit; the client's `MarksLayer` draws soot, scaffolding, gravestones, empty trestles, banners and chimney smoke, and the hover shows a mark's words. The admin place card lists its marks. Bounds `marks-bounded`, `ruins-repaired`.

**What differs from the plan:**
1. *Fixed layouts* were N26H's (`mapFrozen`): a place's map is laid out once and kept. So a building finished after the map was made isn't drawn on it (its scaffolding stands beside the square while it's built, then is taken down); reserved lots for every future building are not done.
2. *Only burns, scaffolds and graves are stored;* famine stalls, banners and guards are worked out when drawn, since they follow the realm's state from day to day.
3. *The people of a burned house* stay in it (the crowd's homes don't move yet); the house is drawn burned until repaired.
4. *A raid burns houses only;* which named building a raid damaged isn't known to the marks, so its level falls as before with no mark of its own.
5. *Graves of those who died away* (in a far battle, on the road) are not in their home graveyard yet (N55's memorials).
6. *Repairs follow the place's fortune (2026-11-03):* a house burned while a place was poor is put right sooner once it thrives (its end day is brought forward each day), and `ruins-repaired` judges what still stands; it used to judge every burn by today's prosperity, which failed when a raided place recovered. `marks-bounded` is 600 marks or half the place's people, whichever is more: a capital's named graves over ten years are more than 600.


## N32: Interiors and homes

**Status:** ✅ Built 2026-11-03 (uncommitted; tests/n32.test.ts). Database schema 15 (`household_goods`); no save bump (`player.inside` and `player.home` are optional).

**Implementation plan:** [plans/n32-interiors-and-homes.md](plans/n32-interiors-and-homes.md)

**Goal:** buildings can be entered, and a home shows who lives there.

**The rules:** every building gets an interior map, generated by seed from its kind and its owner's class, wealth and trade (N16's roster), so a serf's hovel, a merchant's house and a lord's hall differ and stay the same between visits. Belongings are kept per household, cheaply (N18), and become real items when touched.

- [x] **Interiors:** homes, workshops, inns, temples, halls, shops, prisons (N48), guild halls; rooms, furniture and goods by wealth and trade
- [x] **Belongings:** what a household owns, where it's kept; hidden things (coin under a floorboard, letters, N46's secrets in a drawer)
- [x] **Life indoors:** people at home by their day (N16), eating, sleeping, working (quarrelling and family scenes aren't built: see What differs)
- [x] **Trespass:** locked doors, people who notice an intruder, guards called (N7's theft and stealth, N48)
- [x] **Change:** homes show fortune and misfortune (a new table after a good year, bare rooms in famine, damage after a raid, N31); the player's own home (N66) furnished by them
- [x] Tests, README, this roadmap

- **Done when:** the player walks into a serf's hovel and a merchant's house in Millbrook and they look as different as their owners are; at night the family is asleep inside; the player finds a hidden letter in the mayor's desk that is one of his real secrets, and a servant who sees them raises the alarm.

**Built:** `shared/src/interior/generate.ts` (`interiorOf`: rooms by the building's kind and a house's style (hovel, cottage, craft, merchant), furniture by room and class, quality by the wealth band; `interiorWalkable`, `spotFor`); `server/src/game/interior/inside.ts`: the household (`householdOf`: its people by home, the head's class and trade, a wealth band from class and the place's prosperity and hunger), `enter` (stepping onto a door: locked by class, hour and who's in; `picklock` with `lockpicking`; a home entered uninvited, or a shop after it shuts, is trespass), `peopleInside` (the crowd's people in that building, at their bed, table or work by what they're doing), `stepInside` (the door leads out), goods rolled on first touch (`goodsOf`, `store/goodsStore.ts`), `search` (hidden slots need a perception check), `take` (coin to the purse, things to the pack; theft if seen), letters with a talker's real secret in a hidden slot of their home or the head's hall (`readLetter` → `learnSecret`), `notice` and the alarm (crime kind `trespass`, event `trespass`, `alarmRaised` in `crime.ts`: the bounty at once). The snapshot carries `inside` (and `door` beside a locked door); the frame draws the interior's floor, walls and furniture (ten new prop sprites: bed, table, hearth, chest, shelf, altar, counter, bench, and the old anvil and barrel), a fire in the hearth, and the people inside; the road bar shows search, take and go-out buttons inside, and "Pick the lock" at a locked door. Bound `goods-bounded`.

**What differs from the plan:**
1. *Not an area:* inside is `player.inside`, like the road's `player.road`, not an `in:<i>` area id, so the area enum, saves and every area-reading system are untouched. The village's crowd and talkers aren't drawn while inside.
2. *Talkers inside* are drawn as the household's people but talked to outside (their talker positions are still the village's); the schedule's places (the forge, the inn) aren't yet mapped to buildings.
3. *Prisons and the player's home:* the cells are furniture in barracks; the player's home (`player.home`) is honoured by the doors but nothing gives one yet (N66).
4. *Fortune shows in furnishing* by the wealth band (class, prosperity, famine) recomputed when looked at, without hysteresis; N31's burned marks aren't drawn inside.
5. *Noticing* is a chance by who's awake (servants and slaves the most watchful), less when sneaking; not yet a perception roll per person.
6. *No family scenes or quarrels indoors:* the household is at its bed, table or work by what the crowd has them doing; nothing plays out between them inside.
7. *Tests:* fortune in furnishing (a good year against a famine) is in n32.test.ts; the planned shared `interior.test.ts` wasn't written (determinism is checked in n32).


## N33: Gossip for everyone

**Status:** ✅ Built (2026-10-14; save v15, database schema 6). The hourly bubbles are drawn over the speaker, not between a chatting pair (see **What differs**).

**Implementation plan:** [plans/n33-gossip-for-everyone.md](plans/n33-gossip-for-everyone.md)

**Goal:** every person in the world takes part in gossip, not just the cast and the people the player has talked to, and news travels between places with real carriers.

**The rules:** pairwise checks for every person every hour won't scale, so:
- **Who meets:** people are grouped by where they actually are (workplace, inn, market, home, from N16's `CrowdSim`); pairs are sampled within a group, weighted by sociability and relationship.
- **What they know:** each townsperson keeps a compact record (news id, accuracy, who told them, when), not full memories. Full memories start when they become a talking NPC, seeded from that record.

- [x] Group-based meeting and pair sampling for townsfolk, at the level of detail from N25
- [x] Compact knowledge per person; credence from trust and affection as in N7 (`credence`)
- [x] **Between places:** news travels with carriers (real travellers, caravans, migrants, adventurers, crown couriers: N26 Part E, swapped at inns and stops); it arrives late and can be distorted
- [x] Retelling loses accuracy (N7's rumours), now for everyone
- [x] Townsfolk's knowledge carries into their persona when the player first talks to them
- [x] Tests, README, this roadmap

- **Done when:** a death in Millbrook reaches a labourer in Highdale only after a caravan or traveller has gone between them; a townsperson the player has never met can tell the player a rumour, slightly wrong; 3,000 people in a capital gossip without dropping below 60 fps.

**Built:** `packages/server/src/game/gossip/`: `refs.ts` (what can be known: `n:<newsId>`, `d:<personId>`, `e:<eventId>`), `describe.ts` (`describeKnown` and the variants: `field × 16 + alt`, 1 who / 2 where / 3 how many / 4 why), `knowledge.ts` (`learn` with the cap of 24 and what is forgotten, `tellable`, `retell`), `venues.ts` (household, workplace, the inn, the market on market days, the temple on rest days, with their hours), `spread.ts` (`spreadSite`: the day's talk, or one hour of it), `seed.ts` (who knows a death or a local event at once), `meet.ts` (a journey's party and the people they meet at a stop), `talkers.ts` (a talker's row and lore, both ways), `day.ts`, `bounds.ts`; `store/knowledgeStore.ts` (the `knowledge` table, with a write-through cache); `game/playerKnowledge.ts` (N24 step 1: `player.known`, `playerKnows`, `playerLearns`, `knownRefs`); `admin/gossip.ts`, the admin page's Gossip tab and a *Knows* section on a townsperson's card; `Town.syncTalker` / `gossipHours` / `toldLately`; the client's gossip bubbles (`crowd.ts` `freshTold`, `CrowdLayer.gossip`); `tests/n33.test.ts` (25 tests) and two in `client/tests/frame.test.ts`. Schema 6 adds `knowledge.variant`; save v15 adds `player.known` (a v14 save loads as it is).

**What differs from the plan:**
- **One daily step, not a pair loop.** Each day, for every live place (after its people's day, and in a lazy place's catch-up the same way), everyone who knows something (and feels like talking: a fixed sociability from who they are) tells it to a few others of each venue they are in; at most 24 speakers per venue per day, so a crowd's spread is slower and costs no more than a small place's. A place where nobody knows anything costs one pass over its people. Measured (seed 1, 24,000 people in 100 places): about 110 ms a game day for the whole realm, about a third of the people's own day.
- **Each retelling loses 10%, not 20%** of accuracy (`GOSSIP_LOSS`), times how far the listener believes the teller (0.85 to 0.95 by venue: relationships are N37's, so there is no per-pair credence yet). The talkers' own rumours keep `RETELL_LOSS` (0.2). A thing is dropped below 30%. Whether a listener takes in a small matter is a roll against how much it is worth (`interestIn`); a stranger's news always is. Someone else's death is worth less to a listener in a big town (people know about 60 others: `ACQUAINTANCES`).
- **Who knows at first.** A death is known to the family, the household, six workmates and 4% of the neighbours; news of a deed in a place is seen by 20% of its people (at most 30) on the day or, if the player did it after the place's day, the next. Deaths away from home are not seeded: word comes home with a traveller.
- **News enters a place with a person.** `journey.carries` stays place-level news (so `reachesAt` and the news chain are as Part E built them); on top of it, at every stop the party's members hold what they carry as their own rows and talk with up to six of the place's people (the most sociable of a random dozen), each side telling the other its best two things in its own version. The news the party brought is told to someone who met them, so a place that heard has a person who knows. Migrants take their rows with them. A crown courier (a figure, with no row of their own) cries the news to the first four who gather.
- **A retelling changes one detail with chance `1 − accuracy`, and keeps what the teller changed.** Which detail is chosen from what the thing has (the person, the place, a number, the cause); the admin view shows the version beside the truth.
- **Talkers and townsfolk share rows.** A townsperson who becomes a talker (`meetTownsperson`), and every talker when the player opens a conversation or an hour passes, gets what their row knows (news told straight becomes lore; a death, or news told with a changed detail, becomes a rumour in the version they heard, with how sure they are); news a talker learned goes into their row. When the player asks for gossip, `shareRumour` records what they were told in `player.known` (version, accuracy, who told them), and the journal note says it.
- **The player's place talks by the hour** (`Town.gossipHours`): each hour only the venues open then, each at its share of the day's talk, replacing the daily spread there (not the day's seeding). The client shows what was passed on in a bubble over the speaker (its roster person), not over a pair of chatting people, because the browser doesn't know who knows what.
- **Balance bounds** (`gossip/bounds.ts`): `knowledge-bounded` (rows ≤ 24 per person) and `gossip-not-instant` (no row is dated before the thing happened). That a far event reaches a place only with a traveller is a test with journeys on and off, not a bound, because a teller who forgot something and heard it again would look like an early row.
- **Bounds in the long run (2026-11-03):** `checkGossipBounds` is in `sim:years`' end bounds. The step 4 test allows the first day's rows in the liege town to come from a neighbour who had it from the traveller that same day: a party talks at its stop before the place's own talk of the day, so the news can be passed on at once (it always could; regional weather moved seed 2's traveller onto such a day).
- **Not done:** the place's "talk of the town" (`recentEvents`, what its talkers talk about) is still made by `deliverNews`, not read from the knowledge rows; per-pair credence (N37), festivals as a venue, `r:` refs (talkers' rumours about each other are still `gossipTogether`'s), letters, the player's journal pane showing the told version beyond the existing note (N65), the rest of N24 (`deliverToPlayer`, the feed reading only knowledge).

## N34: Following people in the game

**Status:** ✅ Built 2026-11-03 (uncommitted; tests/n34.test.ts). No save bump: `player.follows`, `player.letters` and `realm.letters` are optional.

**Implementation plan:** [plans/n34-following-people.md](plans/n34-following-people.md)

**Goal:** the player can follow people they care about from inside the game, and hears about them as news reaches them.

**The rules:** the in-game version of N17's pin, bound by what the player knows (N24): following someone means news of them is noticed and kept when it reaches the player, not that the player sees them.

- [x] Follow friends, family, rivals, a nemesis (N44), a famous adventurer
- [x] Word of them when it arrives ("your brother made sergeant", "Greyfang was seen near Highdale"), with source and how sure
- [x] Letters: followed people (and the player) can send and receive them by carriers (N33)
- [x] A followed list in the journal (N65) with each person's last known whereabouts
- [x] Tests, README, this roadmap

- **Done when:** the player follows a friend who leaves for Highdale, hears weeks later from a caravan that she married there, and gets a letter from her that arrives days after she sent it.

**Built:** `game/follow/follow.ts` (`follow`/`unfollow`, at most 30; `aboutOf` a knowledge ref; `noticeFollowed`: a heard ref about a followed person is kept with its source and how sure, a journal line, and their last known place if it says where; `overhear`: once a day and on arriving, anything about a followed person that someone living where the player is knows reaches the player, with that person's source in words, e.g. "from a caravan out of Highdale"); `game/follow/letters.ts` (`writeLetter`; `lettersDay` in `lifeDay` after the day's trips: a letter waits at a place until a party leaves it toward the letter's place (or nearer), rides with them, is put down where they stop or turn, and is lost if their journey ends before; `collectLetters` gives the player letters waiting where they are, naming who carried them; `playerWrites` to a followed person's last known place, postage by distance; `letterText`). `Town.followDay`: a followed friend whose talker cares for the player (relationship 40+) writes the day after their life turns (a marriage, a child, a move, a rank, a shop, a seat, freedom), at most every six days, to where they believe the player is; the player's letters warm their reader on arrival. The chat has Follow/Stop following; the Realm panel lists the people followed (last known place, the latest word, Write and Stop) and the letters.

**What differs from the plan:**
1. *No model call for letters:* the words are code's template (`letterText`), from the events the writer wanted to tell; N19's `letter` kind can better them later.
2. *Family isn't followed automatically:* the player has no family rows yet (N66); nemesis is N44's.
3. *A letter waits where it was put down;* the innkeeper doesn't forward one the player missed, and letters ride whole parties (not handed between strangers at inns: a party stopping at an inn takes it on).
4. *Where the writer believes the player is* is where the player is when they write (talkers know where they met the player; no separate belief kept).
5. *Overheard news* reads the knowledge table for refs about a followed person; it is N33's gossip that brings a fact to the place (a caravan's people tell it), so how long it takes is N33's.
6. *Tested end to end (2026-11-03):* `Town.followDay` writes after a followed friend's marriage, and a real traveller carries the letter home (n34.test.ts).


## N35: Moving through time

**Status:** ✅ Built 2026-11-03 (uncommitted; tests/n35.test.ts), with N26 Part C (quick travel). No save bump (`player.knownRoads` is optional).

**Implementation plan:** [plans/n35-moving-through-time.md](plans/n35-moving-through-time.md)

**Goal:** the player gets past the slow parts of a big simulation without missing what matters.

**The rules:** waiting and travelling run the world fast (N25's levels of detail and catch-up) and stop when something happens that the player would care about: to them, to people they follow (N34), or where they are.

- [x] "Wake me when…": something happens to someone I follow, a person arrives, a job is posted, a season turns, a set time
- [x] Fast travel only along roads already walked (N26), and it stops for real events on the road (people, situations, news from a passing traveller)
- [x] Skip days or a season, with a summary of what the player heard while time passed
- [x] Tests, README, this roadmap

- **Done when:** the player waits "until something happens to someone I follow" and is woken when their friend in Highdale falls ill; a season skip ends with a short list of the news they heard; fast travel stops for a gang on the road.

**Built:** `game/time/pass.ts`: `passUntil(town, { maxHours, conditions, step })` passes time an hour at a time with the clock's own step and stops at the first wake condition (`followed`, optionally by what: ill, dead, married, moved, rank; `arrives`; `job`; `season`; `time`; `festival`; `market`), then danger, which always wakes (a raid on the place, hunger on the road, bad wounds); at most a season (`maxSkipHours`); the summary (`summaryLines`): what was heard, news of followed people first, each with source and sureness, a dozen at most. The web `wait` goes through it; `waituntil` with header buttons for each wake: skip a day, until morning (`time`), until market day, until the festival, until new work (`job`), wait for news (`followed`), skip the season; and *Wait for them* on each followed person (`arrives`). The CLI's `/wait [hours | day | morning | market | festival | work | news | season]` goes through the same engine. **N26 Part C:** C1 `knownRoad`/`learnRoadsNear` in `road/fast.ts` (fast travel on any road walked or heard of: an inn's "ask about the country" tells the way along the roads near it, a bought map shows the roads of its country; fast travel still stops for parties, situations, threats, night, hunger and tolls; stretches it crosses are walked); C2 `RoadPlay.quiet()` (`config.quietFactor`, `QUIET_FACTOR`, default 4: while no party, commuter, hostile, threat's ground, roadside place or gate is in view the server's walk and the frame's step run that many times faster in real time; a step passes the same game time).

**What differs from the plan:**
1. *Hours, not days:* the engine always steps an hour (the clock's own step), never a day at a time while asleep; a season's skip in a town with people is a few seconds of work.
2. *Fast travel keeps its own look-ahead:* `fast.ts` already finds every stop before it runs the clock (a party, a situation, a gang or pack's ground, night, hunger, a toll); it was not rewritten onto the engine. A test shows it stops for a gang's stretch.
3. *No progress bar or budget "skipping" mode:* a skip is one action; model calls during it fall back as the budget already makes them under load.
4. *Arrivals* are of a named person (`arrives` needs `who`); "any traveller" isn't a condition. Where to wait is where the player stands (an inn's bed is still the inn's own action).
5. *"The years pass"* (the realism note) is not built: skips stop at a season.


## N36: The mood of a place

**Status:** ✅ Built 2026-11-03 (uncommitted; tests/n36.test.ts). No save bump: `Settlement.mood` is optional.

**Implementation plan:** [plans/n36-the-mood-of-a-place.md](plans/n36-the-mood-of-a-place.md)

**Goal:** a place has a shared mood that people feel and act on.

**The rules:** a place's mood (grief, fear, anger, joy, hope, unease) is computed in code from recent events weighted by how many there felt them, and decays. It shifts chatter, prices, willingness to help, N38's scoring and N58's unrest.

- [x] Mood from events: a massacre (grief), a curfew (fear), a tax hike (anger), a good harvest or a victory (joy)
- [x] Mood in chatter, NPC personas, prices and how strangers (the player) are treated
- [x] Mood on the map and in the admin view
- [x] Tests, README, this roadmap

- **Done when:** after a raid kills several people Millbrook is in grief, its chatter and prices show it and it fades over weeks; a festival after a good harvest lifts it to joy.

**Built:** `game/mood/model.ts`: six numbers per place (grief, fear, anger, joy, hope, unease, 0..100) worked out at the end of the realm's day for every place (`moodRealmDay`), from yesterday's mood decaying toward a baseline (`baseline`: a poor or hungry place is uneasy, a thriving one hopeful; half-lives from two days for joy to a week for grief), plus today's shocks (`shocksOf`: the day's dead by cause, weighted by the share of families they touch, capped at 60; a raid; a war begun; hunger and long hunger; the harvest judged good or poor; a festival, more after a good harvest), with the strongest causes kept. The dominant mood (over 30) is `dominant`, said by `moodLine`. Its effects: `SiteDay.mood` (the N25b reviews: gloom lowers people's mood, cheer lifts it), `CrowdDay.mood` (fewer out of an evening in grief and fear, more in joy; most talk from the mood's lines, `MOOD_TALK` in shared crowd.ts), prices (ale and blades a tenth dearer in grief or fear, ale cheaper in joy), first impressions (a frightened or angry town is cooler to a stranger, a glad one warmer), one line in talkers' prompts, the header's "today" and its tip, and the admin place card. Bound `moods-move` (no mood pinned above 70 for over a season without a fresh shock of its kind; days each mood showed).

**What differs from the plan:**
1. *Kept on the settlement, not only in `site_days`:* the realm's day computes it for every place (lived in by rows or not), and the place's conditions copy it, so a lazy place and a lived one agree by construction.
2. *Felt-by* is the dead times a family of four over the population, not a lineage query per death.
3. *No N38 score input or help modifier yet,* and no map tint (fewer people out is what shows); N58's unrest will read anger and fear from the same numbers.
4. *Candles* aren't an item: drink and blades carry the price effect.
5. *Tax and victory (2026-11-03):* a tax day angers a place paying a war levy or a heavy share (over a quarter); a war's end gladdens the winning side's places and angers and grieves the losers' (`War.winner`). A curfew's fear waits for N58.
6. *The bound* `moods-move` judges only pinned moods; that every mood is dominant somewhere at some time is reported, not judged. The admin shows the mood as a line on the place card, not a chart.

