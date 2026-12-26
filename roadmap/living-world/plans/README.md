[← Living world overview](../README.md) · [Stage 1](../stage-1-foundations.md) · [Stage 2](../stage-2-everyone-lives.md) · [Stage 3](../stage-3-npcs-choose.md) · [Stage 4](../stage-4-society.md) · [Stage 5](../stage-5-power-and-conflict.md) · [Stage 6](../stage-6-a-changing-world.md) · [Stage 7](../stage-7-the-player-in-the-world.md)

# Implementation plans, N17–N74

Written 2026-10-13 (N17–N28) and 2026-10-14 (N29–N68). These are build guides for every phase of the living world track, for a coding agent (Sonnet, Opus) or a person picking up a phase cold. The stage files say **what** each phase is and when it's done. These plans say **how**: what exists now, which files to touch, the data shapes, the order of steps, the traps, and the tests that prove it.

Read this page first. It holds the rules every phase shares; the phase plans assume them and don't repeat them. Sections 1–10 are for every phase; sections 11–20 were added with the N29–N68 plans and hold the building blocks those phases share (read them before any phase from N29 on).

**Migration for built code:** [one 48-day year, an ageless player, quick travel](migration-2026-10-23-one-year-ageless-player.md) (decided 2026-10-23) says what the switch changes in code already built (N6, N11, N25, N25b, N26, N37, N38), in what order, what to retune and which tests break. Do its part A before or with N30 step 1.

**Before N40 (decided 2026-10-23), in this order:** the game track's [G5, a switchable client](../../game/plans/g5-a-switchable-client.md), then [G6, the look](../../game/plans/g6-the-look.md), then the migration's part A (the 48-day clock), alone. Then N40. After G5, a phase that shows something new in the game adds it to the server's frame or UI model (`server/src/view/`), never to client code: the client only draws.

| Phase | Plan | Builds on | Vertical slice? |
|---|---|---|---|
| N17 | [The admin world view](n17-admin-world-view.md) | (nothing new) | ✅ cut down |
| N18 | [Scale and storage](n18-scale-and-storage.md) | N17's hash check | ✅ cut down |
| N19 | [Performance and model-call budgets](n19-performance-and-budgets.md) | N17, N18 | ✅ built, all steps |
| N20 | [Stories, drama and liveness metrics](n20-stories-drama-liveness.md) | N18's event table | |
| N21 | [Callbacks to the player's choices](n21-callbacks.md) | N20, N24 | |
| N22 | [Long-run balance tests](n22-long-run-balance.md) | N18, N20, N25 | |
| N23 | [Sharing worlds](n23-sharing-worlds.md) | N18, N20 | |
| N24 | [Global reporting](n24-global-reporting.md) | N17, N18 | |
| N25 | [Townsfolk lives](n25-townsfolk-lives.md) | N18 | ✅ built (steps 1-10; see the stage file for what differs) |
| N25a | [A world without a centre](n25a-a-world-without-a-centre.md) | N18, N25 (N24 step 2b, or absorbs it) | ✅ before N26 (built) |
| N25b | [Lives that change](n25b-lives-that-change.md) | N18, N19, N25, N25a | ✅ the two towns (built) |
| N26 | [The open road](n26-the-open-road.md) | N18, N19, N25, N25a | ✅ built (all four parts; the whole realm walkable, see the stage file for what differs) · Part E (real travellers, news by people) ✅ built 2026-10-14 |
| N26F | [A road worth walking](n26f-a-road-worth-walking.md) | N26 (Part E) | planned 2026-10-24 (asked after playing: the road felt dead); brings forward parts of N27 and N28 |
| N26G | [Fields outside the village](n26g-fields-outside-the-village.md) | N26, N26F | planned 2026-10-24; makes N30's food curve come from real plots |
| N26H | [Districts, access and buildings to scale](n26h-districts-access-and-buildings-to-scale.md) | N16, N25, N37, N38 (N32 steps 1–2 as step 0) | planned 2026-10-24 |
| N26I | [Fallen places, lairs and strongholds](n26i-fallen-places-lairs-and-strongholds.md) | N25, N26 (Part E), N26F, N26G, N26H | planned 2026-10-24 |
| N26J | [Rough justice and being taken](n26j-rough-justice-and-being-taken.md) | N38 (steps 1–2), N26I (step 3); a stand-in for parts of N48 and N49 | planned 2026-10-24 |
| N27 | [The wilds](n27-the-wilds.md) | N26 | |
| N28 | [Fauna and flora](n28-fauna-and-flora.md) | N26, N27 | |
| N29 | [A soundscape](n29-a-soundscape.md) | N16, N26 (N28, N36 when built) | |
| N30 | [Seasons and the farming year](n30-seasons-and-the-farming-year.md) | N25, N26 | |
| N31 | [Visible consequences on the map](n31-visible-consequences.md) | N25, N30 | |
| N32 | [Interiors and homes](n32-interiors-and-homes.md) | N16, N18, N31 | |
| N33 | [Gossip for everyone](n33-gossip-for-everyone.md) | N18, N24 (stub), N25, N26 | ✅ built 2026-10-14 (all steps; N24 steps 1 only as its step 0) |
| N34 | [Following people in the game](n34-following-people.md) | N24, N33 | |
| N35 | [Moving through time](n35-moving-through-time.md) | N26, N34 | |
| N36 | [The mood of a place](n36-the-mood-of-a-place.md) | N20 (causes), N25b | |
| N37 | [Chatter with consequences](n37-chatter-with-consequences.md) | N25b, N33 | ✅ built 2026-10-14 (all steps; schema 7, save still v15) |
| N38 | [NPCs as living players](n38-npcs-as-living-players.md) | N18, N19, N37 | ✅ built 2026-10-22 (all steps; no save or schema bump) |
| N39 | [The first hour](n39-the-first-hour.md) | N33, N37, N38 | ✅ built 2026-11-03 (save v16) |
| N40 | [Ambitions and careers](n40-ambitions-and-careers.md) | N38 | ✅ slice |
| N69 | [Offices, treasuries and renown](n69-offices-treasuries-and-renown.md) | N37, N38 (with N40) | ✅ built 2026-11-02 (after playtest pack 1) |
| N41 | [Leisure and contests](n41-leisure-and-contests.md) | N37, N38, N40 | ✅ built 2026-11-03 (save v16) |
| N42 | [A shared quest market and adventurer grades](n42-shared-quest-market.md) | N38, N40 | ✅ built 2026-11-03 (schema 16) |
| N43 | [Items with a history](n43-items-with-a-history.md) | N20, N33 | ✅ built 2026-11-03 (schema 17) |
| N44 | [A nemesis](n44-a-nemesis.md) | N37, N38, N40, N42 | ✅ built 2026-11-03 (save v16) |
| N45 | [Family feuds and inheritance](n45-family-feuds-and-inheritance.md) | N25, N37, N40 | |
| N46 | [Secrets, spies and blackmail](n46-secrets-spies-and-blackmail.md) | N33, N38, N45 | |
| N47 | [The underworld](n47-the-underworld.md) | N38, N46 | |
| N48 | [Law and trials](n48-law-and-trials.md) | N45 (law book), N46, N47 | |
| N49 | [Setbacks instead of game over](n49-setbacks-instead-of-game-over.md) | N48 | |
| N50 | [Belief](n50-belief.md) | N33, N38, N48 | |
| N51 | [Magic](n51-magic.md) | N48, N50 | |
| N52 | [Shaping what people believe](n52-shaping-what-people-believe.md) | N33, N46, N48, N50 | |
| N53 | [Cultures and languages](n53-cultures-and-languages.md) | N30, N33 | |
| N54 | [Peoples and monsters](n54-peoples-and-monsters.md) | N13, N27, N53 | |
| N55 | [Armies, soldiers and the war dead](n55-armies-soldiers-and-the-war-dead.md) | N25, N26, N40 | |
| N56 | [Grievances and uprisings](n56-grievances-and-uprisings.md) | N37, N38, N55 | 🟨 first cut 2026-11-30 |
| N57 | [Player-led factions](n57-player-led-factions.md) | N38, N56 | 🟨 first cut 2026-11-30 |
| N58 | [Kingdoms react to unrest](n58-kingdoms-react-to-unrest.md) | N33, N48, N56 | 🟨 first cut 2026-11-30 |
| N59 | [Runaways and liberation](n59-runaways-and-liberation.md) | N26, N27, N56, N58 | 🟨 first cut 2026-11-30 |
| N60 | [Ecology](n60-ecology.md) | N28 | |
| N61 | [Epidemics](n61-epidemics.md) | N25, N33 | |
| N62 | [Disasters](n62-disasters.md) | N30, N31 | |
| N63 | [Exploration, roads and new settlements](n63-exploration-roads-and-new-settlements.md) | N26, N27, N60 | |
| N64 | [New kingdoms](n64-new-kingdoms.md) | N56, N59, N63 | |
| N65 | [The player's view](n65-the-players-view.md) | N24, N34 | |
| N66 | [The player's own life](n66-the-players-own-life.md) | N32, N40, N45 | |
| N67 | [NPCs come to you, and reputation by place](n67-npcs-come-to-you.md) | N33, N38 | |
| N68 | [Legends, songs and the realm's history](n68-legends-songs-and-history.md) | N20, N33 | |
| N72 | [A director for twenty thousand](n72-a-director-for-twenty-thousand.md) | N12, N13.8, N19, N20, N42 | built 2026-12-08 |
| N73 | [Members with real jobs](n73-members-with-real-jobs.md) | N26H, N42, N69, N72 | built 2026-12-08 |
| N74 | [Faith and laws that matter, and that you can see](n74-faith-and-laws-that-matter.md) | N50, §14, N65, N72, N73 | built 2026-12-08 |
| N75 | [Who rules, and how](n75-who-rules-and-how.md) (with step 0: the crown bugs of the [2026-12-09 review](review-2026-12-09-what-feels-unreal.md)) | N13, N40, N45, N56, N64, N69, N74 | planned 2026-12-09 |
| N76 | [Churches with power, and kingdoms without](n76-churches-with-power.md) | N50, N74, N75 | planned 2026-12-09 |
| N77 | [When the order changes](n77-when-the-order-changes.md) | N56–N58, N64, N75, N76 | planned 2026-12-09 |
| N78 | [Ties between crowns](n78-ties-between-crowns.md) | N13, N45, N75–N77 | planned 2026-12-09 |
| N79 | [A full and tracked wild](n79-a-full-and-tracked-wild.md) | N13.6, N28, N54, N55, N60, N61, N63 | planned 2026-12-10, waiting for go-ahead |
| N82–N90 | [A world that runs itself](n82-n90-a-world-that-runs-itself.md): dreams, founding parties, reports, tribes and warlords, weather years, feasts and pilgrimages, gangs, legends that move people, rivalries | N47, N48, N63, N79, N80, N81 | built 2026-12-11 (PRs 68, 70, 73, 78; view in the 2.5D three.js view) |
| N91 | [Places that build their defences and grow](n91-places-that-build-and-grow.md) | N13.2, N71, N73, N79 | built 2026-12-10 |
| N95 | [A living catalog in the database](n95-a-living-catalog.md) | N18, N23, N12, N28 | approved 2026-12-11; built (steps 1–8) |
| N92 | [Reading the world](n92-reading-the-world.md): chronicle, alarms, heartbeats | N25, N68 | built 2026-12-11 (PR 76) |
| N93 | [A whole life](n93-a-whole-life.md) | N80, N55 | built 2026-12-11 (PR 82) |
| N94 | [Goods that travel](n94-goods-that-travel.md) | N13, N26 | built 2026-12-11 (PR 79) |
| N96 | [Everything is built by someone](n96-everything-is-built-by-someone.md) | N71, N91 | built 2026-12-11 (PR 81) |
| N97 | [Land, money and class](n97-land-money-and-class.md) | N94 | built 2026-12-12 (PR 86) |
| N98 | [Inner life](n98-inner-life.md) | N80 | built 2026-12-12 (PR 88) |
| N99 | [Faith lived](n99-faith-lived.md) | N50, N74, N76 | built 2026-12-14 (PR 95) |
| N100 | [Crime and justice](n100-crime-and-justice.md) | N47, N48, N88 | built 2026-12-14 (PR 96) |
| N101 | [Politics and war](n101-politics-and-war.md) | N55, N75, N78 | built 2026-12-15 (PR 98) |
| N102 | [Land and animals](n102-land-and-animals.md) | N60, N79 | built 2026-12-15 (PR 99) |
| N103 | [Knowledge and the wider world](n103-knowledge.md) | N53, N73 | built 2026-12-15 (PR 100) |
| N104 | [Neighbours, streets and daily life](n104-neighbours-and-daily-life.md) | N62, N94, N97 | built 2026-12-16 (PR 103) |
| N105 | [Everything needs something](n105-everything-needs-something.md) | N71, N94, N96, N97, N102 | first cut 2026-12-16 (PR 114): homes, fuel, light, fodder; second cut 2026-12-17: market goods, piers/boats/carts, kit, spoilage; third cut: arms, books, muck, salvage, the player's house, board jobs |
| N106 | [One open world](n106-one-open-world.md) | N26, N26H, G5 | built 2026-12-22: villages and roads on one map, loaded in a square round the player |
| N107 | [Lives that show](n107-lives-that-show.md) | N16, N80, N93-N105 | built 2026-12-22: whole names of their own, small children, the family in the day, talk that knows people's lives |
| N108 | [A day lived by the clock](n108-live-days.md) | N38, N62, N16 | built 2026-12-22: choices and fires held to their hour where the player is, stepping in, fires drawn burning |
| N109 | [What neighbours do for one another](n109-neighbours-and-money.md) | N38, N97, N108 | built 2026-12-22: purses in choices, loans, gifts, peace made, more people choosing |
| N110 | [War on the ground](n110-war-on-the-ground.md) | N55, N101, N108 | built 2026-12-22: armies on the roads, camps, battles fought live where the player is |
| N111 | [One walking pace](n111-one-walking-pace.md) | N26, N106 | built 2026-12-22: the player walks the roads at everyone's pace, a stride a minute |
| N112 | [A hand in things](n112-a-hand-in-things.md) | N70, N82-N102 | built 2026-12-22: 35 things a player can do in the townsfolk's own systems |
| N113 | [A body and a purse](n113-a-body-and-a-purse.md) | N26, N94, N105 | built 2026-12-22: meals, a bed, warmth, a lantern, and a market the player's trade moves |
| N114 | [Seasons on the land](n114-seasons-on-the-land.md) | N30, G7 | built 2026-12-22: grass and broadleaf trees go round the year in the 2.5D view |
| N115 | [People who come up to you](n115-people-who-come-up-to-you.md) | N108 | built 2026-12-22: townsfolk speak first, and the crowd at a scene was really there |
| N116 | [The wild past the last house](n116-the-wild-past-the-last-house.md) | N26F, N28, N106 | built 2026-12-22: animals seen from inside a village, each kind drawn as itself and in its number |
| N117 | [Woods, camps and mines on the land](n117-woods-camps-and-mines-on-the-land.md) | N106 | built 2026-12-22: no separate maps outdoors; walked into over any edge |
| N118 | [Indoors, in place](n118-indoors-in-place.md) | N32, N106 | built 2026-12-22: the roof comes off, the room lies on its own plot, the street goes on |
| N119 | [The neighbours' hours](n119-the-neighbours-hours.md) | N108, N115 | built 2026-12-22: the eight nearest places live by the clock; people speak indoors and on the road |
| N120 | [Steady work, and cold roads](n120-steady-work-and-cold-roads.md) | N112, N113 | built 2026-12-22: a job with a real master; cold on fast travel and coaches |
| N121 | [One clock for the whole world](n121-one-clock.md) | N108, N119 | built 2026-12-22: every place lives by the hour, in the order of the day, whoever is watching |
| N122 | [The daily round follows the world](n122-the-daily-round.md) | N20, N87, N94, N96, N107, N110, N121 | built 2026-12-23: no fixed hours, preparing, gathering and clearing up in people's own days, things put up and taken down, bands on the road |
| N123 | [Life in the street](n123-life-in-the-street.md) | N16, N93, N113, N115, N122 | built 2026-12-23: walking pace, tools, lanterns, cloaks, handcarts, births and deaths at their hour, the bier, people noticing blood and blades, stock on show, moving animals, doors, mud and wind |
| N124 | [At their work](n124-at-their-work.md) | N26F, N26G, N106, N122, N123 | built 2026-12-23: workers out on the land follow their town's day, are named for the work they do, and visibly do it; a mine to work at |
| N125 | [The wild worth walking](n125-the-wild-worth-walking.md) | N26F, N28, N79, N106 | built 2026-12-23: click or F to hunt, herbs drawn and picked, the tracked bands of the wild round the player, monsters with pictures of their own |
| N126 | [A map that fills in](n126-the-players-map.md) | N26, N27, N65, N106 | built 2026-12-23: the player's own map, blank until walked, visited told from merely known, and a map drawn by a friend |
| N127 | [A place at the table](n127-a-place-at-the-table.md) | N41, N104, N113, N122 | built 2026-12-23: inns with signs, alehouses, cookshops, taverns and eating houses, more where a place loves its food; hunger, thirst, warmth and sleep in towns |
| N128 | [What people want](n128-what-people-want.md) | N97, N105, N122, N127 | built 2026-12-23: townsfolk hungry, thirsty, tired and cold like the player; larders at home, and going out when they are bare |
| N129 | [What grows where](n129-what-grows-where.md) | N79, N106, N114 | built 2026-12-24: 213 kinds of plant by land, warmth, people and season, in the web view and the 3D one |
| N130 | [Weapons of their own](n130-weapons-of-their-own.md) | N9, N43, N95 | built 2026-12-25: smiths and the player invent weapon types from a base type, a material and a name; the game works out the strength; designs spread and are sold |
| N131 | [Every kind of country](n131-every-kind-of-country.md) | N27, N30, N79, N129 | built 2026-12-25: desert, snow, high mountains and six more lands in new worlds, each with its own weather, ground, farming, trade, beasts and herbs |
| N132 | [A fuller land](n132-a-fuller-land.md) | N129, N125 | built 2026-12-25: a second plant on a tile, each land its own look, far grass, more animals about |
| N133 | [Places with lives in them](n133-places-with-lives-in-them.md) | N71, G10, N129 | built 2026-12-25: yards, lanes, markets and dirt by people, land, wealth and upkeep; houses by people and land in both views; references with sources |
| N134 | [The later lands in full leaf](n134-later-lands-in-leaf.md) | N131, N132 | built 2026-12-25: 81 more kinds, a second layer for the nine later lands |
| N135 | [Great cities](n135-great-cities.md) | N133, N26H, N127, N51 | built 2026-12-25: callings, moats, castles, great buildings, paved streets, lamps and magic light, fine shops and coffee houses |

The vertical slice (see the [overview](../README.md#milestone-the-vertical-slice)) builds N17 → N18 → N25 → N25a → N25b → N26 → N33 → N37 → N38 → N40 first, for the start town, its liege town and the road between. Each plan has a **Slice cut** section that says what that phase needs for the slice and what waits.

---

## 1. Old saves are thrown away (user decision, 2026-10-13)

The user said older saves don't matter. So:

- **N18 starts save version 11 as a clean break.** `loadWorld` sees `version < 11` and does **not** migrate: it renames the file to `world.v<old>.bak.json` (rename, don't delete, so nothing is lost by accident), resets `world.db` (`WorldStore.reset()`), and starts a new world. The player sees one line: "Your old save is from an older version; a new world has begun (the old file is kept as …)."
- **Delete the upgrade chain** in [`save.ts`](../../../packages/server/src/game/save.ts): `upgradeMoney`, `moveMoney`, `scale`, `COPPER_PER_OLD_GOLD`, the `raw.version < N` branches in `upgradeSave`, and the tests that load old fixtures (look in `tests/save.test.ts` and the `nX.test.ts` files for "older save" tests). Keep the history comment on `SAVE_VERSION`; add "11: clean break, older saves are set aside (N18)".
- **From v11 on, migrations are real again.** Every later save change bumps the version and adds a migration with a test from v11. "Throw away old saves" is a one-time decision, not a habit.
- **The roadmap's save items change:** N18's "tested from every past version (v10 onward)" and N25's "an older save keeps its people" are struck in the stage files.
- Because of the clean break, **design the schema for later phases now** where it's cheap: N18 adds the columns N20 (`caused_by`, `why`) and N24 (`site`, `kingdom`) need, so they don't each cost another version.

## 2. Determinism: a seed gives the same world, always

Every plan leans on this. Today it doesn't fully hold, and N18 fixes it before anything else is built on top.

**What's wrong today:**
- One RNG stream feeds everything: `Town` holds `this.rng` (defaulting to `Math.random`, [`town.ts:137`](../../../packages/server/src/game/town.ts)) and passes it to `advanceRealm`, `breedCreatures`, `familyNight` and the rest. Add a single roll anywhere and every later roll in the day changes. Lazy catch-up (N25) and replays (N23) can't work like that.
- `recordEvent` makes ids from `Date.now()` ([`events.ts`](../../../packages/server/src/game/events.ts)), so the same run gives different ids.
- `Math.random` and `Date.now()` are also used in `server.ts`, `cli.ts`, `NpcAgent.ts`, `save.ts` and `tts.ts`.

**The rule from N18 on:**
- **Named streams.** Add `streamFor(seed: number, ...keys: Array<string | number>): Rng` to [`dice.ts`](../../../packages/server/src/game/dice.ts): `seededRng(seedFrom([seed, ...keys].join(":")))`. Every system takes its own stream per day: `streamFor(realm.seed, "realm", day, "packs")`, per person where it matters: `streamFor(seed, "life", personId, day)`. Adding a system then can't change another's rolls.
- **No wall clock in the simulation.** `Date.now()` is allowed only for real-time things (time flowing in the browser, perf timers, the combat timer, log timestamps). Never in an id, a roll or anything saved that the simulation reads.
- **Deterministic ids.** Events: `e<day>-<hour>-<seq>`, where `seq` is a counter in the save (`world.nextEventSeq`). Same for any new id (stories, journeys, people born in play).
- **Stable iteration order.** `Object.values(record)` follows insertion order, which differs after a load if anything was inserted in a different order. Where order changes outcomes (who gets matched, who dies first), sort by id first.
- **The model's words never decide.** If a model call's result changes state (a faction's name does; a chronicle line doesn't), the result is recorded (N23's input journal) so a replay doesn't need the model.
- **Check it with a hash.** N18 adds `worldHash(world, store)`: sha256 of canonical JSON (sorted keys) of the save plus sorted dumps of the database tables that hold state. Tests run the same seed twice and compare hashes. N17 uses it to prove the admin view changes nothing; N22, N23 and N25 use it everywhere.

## 3. Truth and knowledge are two different views

- **The truth:** what really happened. The event log, the realm, the people table. The admin view (N17) shows it.
- **What someone knows:** each NPC's `knownBy` on events, lore, rumours (today), and the player's own knowledge (N24 adds `player.known`). The player's feed, journal and map only ever show the player's knowledge.
- Never let a player-facing feature read the truth directly. Every player-facing query goes through one function (`playerKnows(ref)`, N24). Tests assert a far event is invisible to the player until its news arrives.

## 4. Code decides, the model only writes words

Unchanged from every phase before. For these twelve phases the model writes, at most: story titles and summaries (N20), how an NPC phrases a callback (N21), place and POI names (N27, through the invented-name check in [`realm/director.ts`](../../../packages/server/src/game/realm/director.ts) `inventedWords`), and flavour text. Each has a **template fallback** that works with the model off (`DIRECTOR=off`, `PLANNING=off`), and tests run with the model off. N19's budget can turn any flavour call into its fallback at any moment, so no feature may *depend* on the model answering.

## 5. Time: one clock, a 48-day year

Decided 2026-10-23 ([realism gap 1](../README.md#realism-gaps-review-2026-10-23)): `config.daysPerYear` becomes **48** (it was 12), with four **12-day seasons**. One clock for everything: weather, the farming year, festivals, travel, news, armies, ageing, births, careers, how fast grudges fade. So "10 years" in a done-when is **480 game days**, a season is 12 days, a pregnancy is 36 days and a generation (~20 years) is ~960 days. Keep every rule in `config.daysPerYear`, never a literal 12, 48 or 365. When a plan says "a year", compute it. (Two clocks, a 48-day calendar beside a 12-day life year, were considered the same day and dropped: ages and dates would disagree.)

What it means:

- **Lives are 4× slower in game days.** Generations turn over through **time that passes faster where nothing happens**: sleeping skips the night, fast travel and "wait until" skip empty days (N35), and N35's **"the years pass"** skip runs a season or a year at once on N25's lazy catch-up. The player doesn't age (section 5a), so they can watch generations come and go.
- **Retune what is stated per day.** Rules stated per year and turned into daily chances (`people/rates.ts`, `life.ts` `dailyDeathChance`) follow `daysPerYear` on their own. Rules stated per day don't: `LIVES.conception`, `seeking`, `famineDaily`, `config.family.pregnancyDays` (9 → 36) and `restDays` (12 → 48), `courtshipNights`, and anything in N37/N38 counted in days. Grudge and relationship fades (`chatter/grievance.ts`, `chatter/rel.ts`) are in years, so they last 4× longer in days: check that's wanted. The "season = daysPerYear / 4" windows in `chatter/bounds.ts` and `choice/bounds.ts` become 12 days; retune those bounds. Rerun `npm run sim:lives` until N25's bounds hold.
- **Long tests run 4× more days** (N22: a 10-year, 10-seed run is 4,800 realm days); at N25's 20–60 ms a coarse day that's still a few minutes, nightly rather than per commit.
- ✅ **Built 2026-10-23**, alone, after G6 and before N40, following the [migration guide](migration-2026-10-23-one-year-ageless-player.md) part A ([what was done](migration-2026-10-23-one-year-ageless-player.md#what-was-done-2026-10-23)). No save bump of its own (old saves are disposable, section 1; a save from before just has older people than it should).
- **How to state a rule:** something that happens so many times a year is stated over the year and taken a day at a time with `weather.ts` `dailyChance(yearly)` (a chance) or `perDay(perYear)` (an amount); a season is `seasonDays()`. Stories told in days (a war, a journey, how long news is told) stay in days.

### 5a. The player doesn't age, and comes back from death

Decided 2026-10-23 (built code: [migration guide](migration-2026-10-23-one-year-ageless-player.md) part B). The player has no age and never dies of age. When they die (a fight, the law, nature) they comes back: they wake a day later where they last slept (home, an inn) or at a temple (N50 can make it a shrine of their faith), at low HP; what they carried stays where they fell, for others to take or for them to recover; and people who saw them die talk about it ("came back from the dead"), which can make them feared or revered. N49's setbacks (capture, ransom, prison, slavery) still come first where someone would rather keep them alive. `PLAYER_DEFEAT=permadeath` stays as an option. There is no heir handover (N66); the player's children grow up as people like any other.

Clock: `world.day`, `world.hour`, `world.minute`. A game minute passes every 2 real seconds while the player stands about (`TIME_FLOW_SECONDS`); a step on a map is a game minute (`MINUTES_PER_STEP`). The realm runs a day at a time (`realmDay`).

## 6. One way to name a person

Three kinds of people exist today, with three id styles:

| Kind | Id | Lives in | Example |
|---|---|---|---|
| The cast (talking NPCs from files, born in play, risen, visitors) | persona id | `npcStates`, `family.born`, `risen`, `visitors` | `brena`, `t_millbrook_12` once spoken to |
| Realm figures (notables, rulers, beasts with names) | figure id | `realm.figures` | `f_123` |
| Townsfolk (N16) | `t_<site>_<n>` | rolled by `rosterFor`, not saved | `t_thornby_841` |

N18 moves townsfolk into SQLite and N25 makes them live. From N18 on, add one facade, `server/src/game/people/index.ts`: `personRef(id)` → `{ kind, id }`, `getPerson(ref)`, `nameOf(ref)`, `isAlive(ref)`, `placeOf(ref)`. Everything new (admin search, pins, stories, death records, lineage) speaks in person refs through it, not in one of the three stores directly. Don't merge the stores in these phases; it isn't needed and it's a big risky change.

## 7. Where code goes

- [`server.ts`](../../../packages/server/src/web/server.ts) is 1,571 lines with routes as an `if` chain. **Don't grow it.** New routes go in `packages/server/src/web/routes/<area>.ts` as `(req, res, ctx) => boolean` handlers (true = handled), called from one line in the `if` chain. `ctx` gives read access to `world`, `town`, `store`. Move nothing old unless the phase needs it.
- New server areas: `server/src/admin/` (N17), `server/src/store/` (N18's people tables; leave `game/db.ts` for events and memories), `server/src/metrics/` (N19, N20), `server/src/stories/` (N20, N21), `server/src/game/people/` (N25), `server/src/game/road/` (N26, N27), `server/src/game/nature/` (N28).
- **Shared code** (anything the browser must compute the same way: chunk generation, wildlife placement, a traveller's position at a time) goes in `packages/shared/src/`, exactly like [`crowd.ts`](../../../packages/shared/src/crowd.ts). Pure functions of (seed, data, time). The server is still the authority: it re-computes and checks anything the client claims.
- **Shapes sent over the wire** go in `packages/shared/src/protocol.ts` or a new `shared/src/admin.ts`, typed, so client and server can't disagree.
- **Data** (species, roadside situations, balance bounds) is JSON in `server/src/data/<kind>/` with a zod schema, checked by `npm run check-npcs` (extend [`check-npcs.ts`](../../../packages/server/scripts/check-npcs.ts)) so CI catches a bad file.

## 8. How to work through a phase (for an agent)

1. Read the stage file's section for the phase, then its plan here, then every file the plan's **What exists** names. Don't start writing until you've read them; the plans name real functions, but the code may have moved since 2026-10-13. If a name in a plan no longer exists, find what replaced it before going on.
2. If the plan has **Questions for the user**, ask them first, unless the stage file's **Open decisions** already answers them.
3. Build in the plan's step order. Each step is sized to be one commit that leaves `npm run typecheck` and `npm test` green. Don't batch steps.
4. Write the step's tests with the step, not at the end. Tests are deterministic: fixed seeds, `DIRECTOR=off`, `PLANNING=off`, a stub LLM (`FakeProvider` in [`tests/helpers.ts`](../../../packages/server/tests/helpers.ts) returns canned replies; add a `NoModelProvider` there that throws, for code that must make no call).
5. Never weaken an existing test to make a step pass. If an old test really is wrong now (it tests save migration, which N18 deletes), delete it on purpose and say so in the commit.
6. Finish with the **Done when** check, ticked in the stage file (`[x]`, `[~]` for partly), the phase's status line, the ROADMAP.md status row, and README.md's "what NPCs can do" if players see something new. Write a **How it's built** paragraph under the phase in the stage file, like N14–N16 have.
7. **No site is special and nobody is hand-written** (from N25a): never compare a site id to a constant; every place and person is generated; test people are picked by job, not by name.
8. Play it. Anything a player sees gets checked in the browser (`npm run web`), not just in tests. Say what you saw.

**Commands:** `npm run typecheck`, `npm test`, `npm run check-npcs`, `npm run build`, `npm run sim:realm`, `npm run bench`, `npm run web`. CI runs typecheck, check-npcs, build and test ([`ci.yml`](../../../.github/workflows/ci.yml)).

## 9. Performance on the target machine

The game runs on an **M2 with 8 GB**, with one 3–4B model (`qwen3:4b-instruct`, 3.5 GB loaded) and maybe Piper. Memory is the tight resource. Rules of thumb for these phases:

- Never hold every person's full state in memory when only one place is being looked at. 50,000 small rows is fine in SQLite; 50,000 objects with nested arrays in the Node heap is ~100 MB and a slow `JSON.stringify`.
- Per-tick work must be O(people in view) at full detail and O(people) with a tiny constant at coarse detail. Anything O(people²) (matching, gossip pairs) is bucketed by place first.
- Anything the browser draws must come from data it already has (a roster, a seed, the clock) and shared code, not from per-step messages. N16's crowd is the model to copy.

## 10. Testing patterns

- One test file per phase: `packages/server/tests/n17.test.ts` … `n28.test.ts`; client logic in `packages/client/tests/`, shared logic in `packages/shared/tests/`.
- Each **Done when** clause becomes at least one test, named after the clause, so a reader can map them.
- Perf tests: take the median of a few runs and multiply the budget by `PERF_SLACK` (default 1, CI sets 3). They must not flake.
- Long runs (years, 50k people) go in `describe.runIf(process.env.LONG === "1")` locally and in a nightly CI job (N22 adds it), with a small version always on.
- Use `worldHash` for "nothing changed" and "same result" checks instead of comparing a few fields.

---

# Part 2: rules for N29–N68

Added 2026-10-14 with the N29–N68 plans. Everything in sections 1–10 still holds. These sections are the building blocks that many later phases share, so they are built once, by the first phase that needs them, and reused after that.

## 11. Where things stand, and the pieces that are missing

**Audit, 2026-11-16:** since the lines below were written, Stage 4 (N45–N53) and first cuts of N54 and N55 were built as rules with tests (2026-11-03 and after), without the player's side, admin cards or docs; [N70](n70-society-in-play.md) is the catch-up. N27 and N28 are built. N20, N21, N23 and N24 steps 2–3 are still not built: of the table below, only the last three rows are done. `causedBy` is filled by hand in about twenty files (chatter, choice, kin, secrets, leisure, road situations), with no `withCause` scope and no stories.

**Built (2026-10-23):** N17, N18, N19, N25, N25a, N25b, N26, N33, N37, N38 and N40 (see each stage file's **What differs**). **Since:** playtest pack 1 (2026-10-24), N69 (2026-11-02), the rest of Stage 2 (N27–N36, 2026-11-03) and the rest of Stage 3 (N39, N41–N44, 2026-11-03). **The vertical slice is built**, and the first play of it (2026-10-24) produced N26F–N26J (Part 3). **Not built:** N20–N24 (except `player.known`, `playerKnows` and `playerLearns`, built as N33's step 0 in `game/playerKnowledge.ts`), N27 and N28.

**N26 Part E is built on top of N26 (2026-10-14, save v14)** ([plan](n26-the-open-road.md#part-e-everyone-on-the-road-is-someone-rework-asked-for-2026-10-14), asked for 2026-10-14): every traveller is a real person row (`people.away` while on a journey), migrants arrive on the day their journey does, the messenger relay (`relay.ts`) is deleted, and **news spreads by people**: travellers carry what their place knew when they left (`journey.carries`) and swap it with places at every stop, inns most of all; `reachesAt(news, site)` becomes "the day the place first heard it, or not yet". **The N29–N68 plans assume Part E, which is built.** Where the plans say `SiteState.newsSeen` with a day, read `realm.heard[site][newsId]` (see the stage file's What differs). Where a plan says a journey, a traveller or a carrier, it means a real person on a Part E journey; where it says a place heard news, it means Part E's `newsSeen` day. N33 then makes that knowledge per person instead of per place. Several later plans lean on small parts of those phases. **The rule:** if a phase needs a part that doesn't exist yet, it builds that part (only that part, as written in its own plan) as **step 0**, and says so in the stage file. It doesn't build its own version.

| Missing piece | From | Needed by | Step 0 to build |
|---|---|---|---|
| `causedBy` on every event and realm news, the `withCause(ref, fn)` scope | [N20](n20-stories-drama-liveness.md) step 1 | N36, N37, N43, N44, N45, N56, N58, N68, and every "linked by cause" done-when | N20 step 1 only (the field already exists on `GameEvent`, unfilled) |
| Stories (chains of causes, scored) | N20 steps 2–4 | N68 (legends), N39 (incident hooks), N65 (journal stories) | N20 steps 2–4 |
| `player.known`, `playerKnows(ref)`, `playerLearns(ref, how, from)` | [N24](n24-global-reporting.md) steps 1–3 | N33, N34, N35, N43, N52, N63, N65, N67 | **Step 1 is built** (N33, `game/playerKnowledge.ts`: functions on `PlayerState`, not the table, so `NpcAgent` needs no store; refs are `n:<newsId>`, `d:<personId>`, `e:<eventId>`). Steps 2–3 (`deliverToPlayer`, the feed reading only knowledge) are not. Step 2b is done by N26 Part E. |
| The balance bounds runner | [N22](n22-long-run-balance.md) | every plan's **Balance bounds** list | Until N22 exists, put a phase's bounds in `game/<area>/bounds.ts` returning `Bound[]`, like [`road/bounds.ts`](../../../packages/server/src/game/road/bounds.ts), and check them at the end of a long test run. N22 gathers them into one list later. |
| Points of interest off the road (`pois`) | [N27](n27-the-wilds.md) steps 1–2 | N51 (ley lines, stones), N54 (lairs, warrens), N55 (battlefields), N59 (hidden camps), N62 (mines), N63 (finds) | N27 steps 1–2 |
| Species as data, `wildlifeAt` | [N28](n28-fauna-and-flora.md) steps 1–2 | N29 (animal calls), N60 (ecology) | N28 steps 1–2 |

## 12. Names in the done-whens

Since N25a nothing is authored, so the stage files' names are roles, not things to look up:

| Stage files say | Means | Tests find it with |
|---|---|---|
| Millbrook | the start town | `world.startSite` |
| Highdale | the start town's liege town (a day's walk) | `realm.settlements[start].liege`, or the nearest town above it |
| the Gilded Goose | the start town's inn | the building of kind `inn` on its map |
| the free kingdom | a kingdom with neither slaves nor serfs | `k.laws.slavery === false && k.laws.serfdom === false` |
| the slave kingdom | a kingdom with slavery | `k.laws.slavery === true` |
| Greyfang, Odo, Hale, "the mayor" | generated people of that role | pick by job, role or class, never by name |

The first phase that needs them adds `pickTestPlaces(world)` and `pickTestPerson(world, site, { job | role | cls })` to [`tests/helpers.ts`](../../../packages/server/tests/helpers.ts) and every later test uses them. If a seed lacks the kingdom a done-when needs (say, no slave kingdom), the test searches a short fixed list of seeds for one that has it, and that list lives in the helper.

## 13. The action menu is the spine of Stages 3–7

**Built (N38, 2026-10-22), in `server/src/game/choice/`.** What it looks like as built: `ActionDef.apply(ctx, option, why, host)` returns what the hour needs (`plan`, `sell`, `intent`) and does its deeds through `host.deed(...)` (events, feelings, grievances, goods), so one action serves a talker (`talker.ts`), a townsperson (`day.ts`) and the player (`player.ts`). To add an action: a file in `actions/`, a line in `ACTIONS` (`registry.ts`), its weights in `weights.ts`, a cooldown, a test; give it `habit: [...]` only if it is something the schedule already does. Scores are `scored(["label", value], ...)` so the reason is free. Violent actions say `violent: true`. The rest of this section is the original plan.

N38 builds **one action menu** for talkers, townsfolk and the player. After N38, every phase that adds something people *do* (bet at dice, take a job, blackmail, preach, enlist, run away, seek out the player) adds it as an **action** in that menu. It doesn't add its own little loop. The shape (detailed in the [N38 plan](n38-npcs-as-living-players.md)):

```ts
// server/src/game/choice/types.ts
export interface ActionDef {
  id: string;                         // "work", "gossip", "insult", "take_job", "blackmail", "enlist", "flee_master"…
  grain: "hour" | "day";              // talkers in the active place choose hourly; townsfolk choose daily
  who: "talker" | "townsfolk" | "both";
  violent?: true;                     // behind config.choice.violence
  available(ctx: ChoiceCtx): Option[];          // concrete options ({ action, target?, place?, item? })
  score(ctx: ChoiceCtx, o: Option): Scored;     // { score, parts: Array<[string, number]> } – the parts are the "why"
  apply(ctx: ChoiceCtx, o: Option): void;       // changes state through the normal systems and records an event with `why`
}
```

- Actions live one per file in `server/src/game/choice/actions/`, registered in `choice/registry.ts`, so a phase adds a file and a line.
- A phase that comes **before** N38 (N29–N37) does its work in code rules that N38 later turns into actions. Its plan says which.
- Score parts are named (`"hunger 0.6"`, `"grudge vs t_ashby_12 0.4"`, `"cautious −0.3"`), and the admin view shows them as the reason.

## 14. Kingdom policies: one mechanism for every law

Many phases give kingdoms a rule that a ruler picks, can change, and that play follows: inheritance (N45), crimes and punishments (N48), state faith and persecution (N50), magic per school (N51), how other peoples are treated (N54), levies (N55), the answer to unrest (N58), runaways (N59), and the laws a new kingdom is born with (N64). `laws.slavery`/`laws.serfdom` already exist. **Build one mechanism, in N45, and let the others add keys:**

```ts
// server/src/game/realm/policy.ts
kingdom.policy: Partial<Record<PolicyKey, { value: string; since: number; until?: number; why: string }>>
decidePolicy(realm, kingdomId, key, day, rng, pressures): PolicyChange | null   // ruler traits + opinion + pressures → value, logged as realm news kind "policy" with why
policyOf(realm, kingdomId, key): string    // with the key's default when unset
```

- Each key is declared once (`POLICY_KEYS` in `policy.ts`, with its values, its default and the function that scores the values for a ruler), so the admin view can list every kingdom's laws in one table.
- A change is always news (kind `policy`), with a `why` that names the pressure ("the queen banned necromancy after the plague in Ashby, 9 days ago").
- `until` gives temporary policies (curfews, crackdowns) that run out unless they are renewed (N58).
- Per-kingdom-pair policies (runaways: N59) use the key `runaways:<otherKingdom>`.
- Save: `KingdomSchema` gains `policy` (default `{}`), one migration, made in N45.

## 15. The empty tables are filled phase by phase

N18 made tables that are still empty. Who fills them, so two phases don't both claim one:

| Table | Filled by | Rule |
|---|---|---|
| `knowledge(who, ref, learned_day, source, accuracy, variant)` | N33 ✅ | what townsfolk know (news refs, deaths, later secrets from N46). Capped per person (keep the 24 most worth telling). `variant` is which detail was changed in the telling (`game/gossip/describe.ts`). The player's own knowledge is `player.known` in the save, not here. |
| `relationships(a, b, trust, affection, respect, fear, since)` | N37 ✅ | one person's view of another, only for pairs who have interacted (`since` is the day it last changed); written only through `adjustRel` (`game/chatter/rel.ts`: fades with a half-life of two years, pruned when every axis is under 3 and a year untouched, at most 50 a person); `credenceOf` is how gossip reads it |
| `grievances(id, who, against, cause_ref, weight, since, settled)` | N37 ✅ | every wrong; add only through `addGrievance` (`chatter/grievance.ts`; the id comes from who, whom and what so places worked out in a different order agree), read the weight through `weightOn(g, day)` (it fades by its owner's forgiveness), settle with `settle`/`easeGrievances`/`settleAll`. N45 makes them pass to children, N56 sums them by oppressor, N58 counts them by place |
| `ambitions(who, kind, target, progress, since, step, strength, frustration, route, urgent)` | N40 ✅ | one row per person (and per talker with no row, under their persona id); written only through `CareerStore.setAmbition` (game/ambition/day.ts picks and moves it); `step` is the rung of the kind's ladder (`ambition/kinds.ts`) |
| `jobs_held(who, job, site, from_day, to_day)` | N40 ✅ | a career history: `apprentice:<trade>`, `<trade>:journeyman`, `<trade>:master`, `shop:<site>:<trade>`, `land:<site>`, `seat:<seat id>` (a seat held is an open row: `ambition/seats.ts`), or a plain job; an open row has no `to_day`. N55 writes military service here too (`job = "soldier:<rank>"`) |

New tables after these: add them to `TABLES` and `ORDER_BY` in [`store/schema.ts`](../../../packages/server/src/store/schema.ts) (so the world hash, export and import include them) with a migration.

## 16. Save and schema versions from here on

**Now (2026-11-16): save v17, schema 18** (Stages 4–5: the generic `records` table, `people.will`, `claimed_father`, `faith`, `gift`; saves from v14 on load). Before that: the save is at **v16** and the database at **schema 17** (Stage 3, 2026-11-03: v16 adds only optional fields, so a v15 save loads as it is; schema 16 is N42's `jobs`, `parties` and `people.grade`, schema 17 N43's `notable_items`; schema 9 was N40's, 2026-10-23). Every phase that adds saved state bumps the save version, the schema version or both, **with a real migration and a test from the version before** (the clean breaks at v11 and v13 were one-time decisions). If a phase would rather start clean, ask the user first. Each plan has a **Save** line saying what it adds. Two phases in a row may share a bump if they're built together.

## 17. Three grains of detail, and what a daily rule may read

- **The player's place:** hour by hour; talkers act, the crowd walks (N16), and N38's hourly menu runs for talkers there.
- **Live places** (`PEOPLE_LIVE`): one step a day per person ([`people/step.ts`](../../../packages/server/src/game/people/step.ts)).
- **Lazy places:** caught up when the player arrives, and they must give the same result as a live place.

So **any new daily rule for townsfolk must be a pure function of their rows, their place's `site_days` and the day**. When a rule needs more of the realm (the season's stores, a curfew, the mood, a plague), add a field to `SiteDay` in [`people/conditions.ts`](../../../packages/server/src/game/people/conditions.ts), written by the realm's day, and read that. Several plans add one (N30 `season`, `stores`; N36 `mood`; N58 `curfew`, `crackdown`; N61 `plague`, already there but unfilled; N62 `disaster`). A test in each such phase checks a live place and a lazy place give the same world hash.

## 18. Client work goes in layers

> **Changed by G5 (2026-10-23) and G8 (2026-11-04); read this first.** The paragraph below was written for the old web client. Now: anything the player sees is decided on the server, in `server/src/view/frame.ts` (the world) and `server/src/view/ui.ts` (panels, as sections and rows), with types in `shared/src/view/schema.ts`; every client draws it. The web client is under `packages/client/src/adapter/web/` (`world/`, `iso/`, `voice/`, `panels.ts`, `audio.ts`); the Unity client is `unity/GardenOfEden`. Files named in older plans that no longer exist: `client/src/ui/*.ts` (sheet, realm, roadbar, modals: now `view/ui.ts` plus `adapter/web/panels.ts`), `client/src/world/CrowdLayer.ts` and `RoadLayer.ts` (now `adapter/web/world/actors.ts` and the frame), `client/src/game.ts`, `store.ts`, `simulate.ts` (now `core/` and the server), `server/src/game/realm/visitors.ts` and `home.ts` (removed by N25a), `server/src/game/road/sources.ts`. A plan that says "add a Phaser layer" means: add it to the frame or the UI model, then draw it in each adapter.

The browser draws from data it already has (N16's rule). New visual systems are their own Phaser layer like [`CrowdLayer.ts`](../../../packages/client/src/world/CrowdLayer.ts) and [`RoadLayer.ts`](../../../packages/client/src/world/RoadLayer.ts) (`world/MarksLayer.ts`, `world/InteriorLayer.ts`, `audio/` for sound); panels go in `client/src/ui/`; settings go in a small prefs module like [`voice/prefs.ts`](../../../packages/client/src/adapter/web/voice/prefs.ts); admin views go in [`client/src/admin/views/`](../../../packages/client/src/admin/views/). Logic the browser and server must agree on (placement, positions, what a sound bed is) goes in `packages/shared/src/` and is tested there.

## 19. New model call kinds

Each phase that wants words from the model adds a **call kind** to N19's budgets ([`budgets.ts`](../../../packages/server/src/budgets.ts)) with a priority, a token cap and a **template fallback**, and works the same with the model off. The kinds these plans add:

| Kind | Phase | Priority | Fallback |
|---|---|---|---|
| `chatter-line` (an insult, a sneer) | N37 | low | line tables by interaction and class |
| `choice-reason` (why an NPC did it, only when asked or pinned) | N38 | low | the score parts in words |
| `letter` | N34 | low | letter templates |
| `incident-line` | N39 | high (the first minutes matter) | incident templates |
| `banter` | N41 | lowest | none: no line |
| `item-name`, `item-legend` | N43 | low | "the <maker>'s <kind>", template legend |
| `taunt` | N44 | normal | templated from the meeting log |
| `hearing` | N48 | normal | the verdict's reasons as a clerk's record |
| `creed`, `sermon` | N50 | low | creed templates by tenet |
| `spell-words` | N51 | lowest | the effect in plain words |
| `culture-names` (a new culture's words) | N53/N64 | low, once per culture | syllable tables |
| `band-creed` | N56/N57 | low | creed templates by grievance |
| `song`, `tale`, `era-name` | N68 | low | templated verses and names from the facts |

Built with Stage 3 (2026-11-03): `incident-line` (ranked just after `summary`), `taunt` (after `retell`), `item-name`, `item-legend` and `banter` (the last before `identity`), each with its fallback as above.

Every name the model invents goes through the invented-name check (`inventedWords` in [`realm/director.ts`](../../../packages/server/src/game/realm/director.ts)).

## 20. Suggested order, and when to stop and play

**Reworked 2026-10-24.** The vertical slice (N17 → N18 → N25 → N25a → N25b → N26 → N33 → N37 → N38 → N40) is built, and the first play of it found the world too thin outside the town: a dead road, fields inside the village, no districts, buildings out of scale, and attacks that never change anything. Those come first now, before the rest of Stage 2 and before N69.

**Playtest pack 1 (N26F–N26J), in this order:** ✅ steps 1 to 7 built 2026-10-24 (uncommitted); what differs is in the [stage file](../stage-2-everyone-lives.md#n26f-a-road-worth-walking). Next is step 8, playtest 2.

| # | What | Why here |
|---|---|---|
| 1 | [N26F step 0b](n26f-a-road-worth-walking.md#step-0b-nobody-made-up): nobody made up | Fixes the six places that break the user's tracking rule today (§21) and adds the guard test every later step must pass. Small. |
| 2 | Foundations: the [N22](n22-long-run-balance.md) cut (`sim:years`, the bounds runner, §22), the `bench:busy` full-realm budget (§23), and the `transfer` ledger helper (§24) | Every later step adds state that can spiral, cost time or leak coin. The checks go in before the systems do. |
| 3 | [N26F](n26f-a-road-worth-walking.md): a road worth walking (with step 0c, pack beasts as rows) | The user's first complaint. Territories, beasts and commutes are used by everything after it. |
| 4 | [N26G](n26g-fields-outside-the-village.md): fields outside the village | Lays out the land around every place. N26I farms and ruins it. |
| 5 | [N26J](n26j-rough-justice-and-being-taken.md) steps 1–2: crimes and sentences, bribes found out | N26H's bribes, trespass and forced gates need consequences. |
| 6 | [N26H](n26h-districts-access-and-buildings-to-scale.md): districts, access and buildings to scale (with N32 steps 1–2) | Rebuilds every settlement map, so it goes after N26G has taken the fields out. N26I's strongholds use its posts and access. |
| 7 | [N26I](n26i-fallen-places-lairs-and-strongholds.md): fallen places, lairs and strongholds, with N26J step 3 (the player taken) | Needs all of the above. |
| 8 | **Play again** (playtest 2) | Run `sim:years` on several seeds, play a few in-game months, write down what feels alive and what is noise, and revise this list. |

**Save (as built):** no save version bump was needed: every new realm and player field is optional, and the database gained schemas 10–12 by migration, so a v15 save loads (its packs get beast rows on the first day). Planned: the five share **one save version**, bumped once at step 1 or 3 and added to by the rest while they're built in a row (§16 allows this). Old saves are disposable (user decision 2026-10-13), so it can be a clean break; confirm with the user when the bump is made.

**After playtest 2**, in this order unless the playtest says otherwise:

1. [N69](n69-offices-treasuries-and-renown.md) offices, treasuries and renown (builds full ledgers on §24's helper; was "right after N40", moved behind the pack). ✅ Built 2026-11-02: each place's and faction's books are summed from the helper's lines (`game/office/books.ts`), and tax on the road moves through it too (`toTransit`/`fromTransit`).
2. [N39](n39-the-first-hour.md) the first hour (with N26H's note: show one way into a closed district early). ✅ Built 2026-11-03 (without the closed-district pointer), with the rest of Stage 3 (N41–N44).
3. The rest of Stage 2: [N30](n30-seasons-and-the-farming-year.md) (✅ built 2026-11-02) (regional weather; its food curve now comes from N26G), [N27](n27-the-wilds.md) (✅ built 2026-11-02), [N28](n28-fauna-and-flora.md) (✅ built 2026-11-02), N31 (✅ built 2026-11-02), N32 (✅ built 2026-11-03), N34 (✅ built 2026-11-03), N35 (✅ built 2026-11-03, with N26 Part C), N36 (✅ built 2026-11-03), N29 (✅ built 2026-11-03), with N20, N21, N23 and N24 where the plans need them.
4. Then Stages 3–7 in order, minus what the pack already built (parts of N48 and N49 as N26J's stand-ins). Stop and play after each stage, write down what feels alive and what is noise, and change the next stage's plans from that before building it.

**Order from 2026-11-16** (after the audit; the look came first by the user's decision of 2026-11-04 until the user stopped the Unity work on 2026-11-26):

1. ⏹️ [G9](../../game/plans/g9-characters-face-body-plan.md) characters, then the rest of [G8](../../game/README.md#g8-the-unity-client). Dropped by the user on 2026-11-26; the plans stay as a record, unbuilt, and are not planned further.
2. ✅ [N70](n70-society-in-play.md) society in play: fix `n55`, close the two dead ends, wire the player's actions, admin, bounds (built 2026-11-22). Next: a playtest of Stages 2–4, then N20 step 1.
3. **Play** (skipped for now by the user on 2026-11-26, who went on to step 5 without it) Stages 2–4 (the playtests that were skipped: playtest 2, Stage 2, Stage 3, N39's first hours by hand) and revise the plans for Stages 5–7 from it.
4. [N20](n20-stories-drama-liveness.md) step 1 (causes on every event, the `withCause` scope) and [N24](n24-global-reporting.md) steps 2–3 (delivery to the player). N56, N58, N65 and N68 need them.
5. **In hand (2026-11-26).** Finish N54 and N55 against their plans, or cut the plans down to what was built and record why in the stage file.
6. N56 → N59 (first cuts built 2026-11-30, in `game/unrest/`; what is left is listed in the stage file), then Stage 6 (N60–N64 first cuts built 2026-11-30, in `game/ecology/`, `game/epidemic/`, `game/disaster/`, `game/explore/` and `game/kingdoms/`), then Stage 7 (N65–N68 first cuts built 2026-12-01 and finished 2026-12-02, in `game/known/`, `game/life/`, `game/repute/` and `game/legends/`, the pages in `view/known/`), with a play after each stage.
7. [N71](n71-upkeep-and-neglect.md) upkeep and neglect, asked for by the user on 2026-11-30 (first cut built that day, in `game/upkeep/`): places kept by their heads and residents or let go to filth, robbery and grievances. Built beside Stage 6, which reads it (N61's outbreaks use `squalorOf`).
8. ✅ **Built 2026-12-08** (PRs #29, #31–#37; the full CI run after them fixed in PR #39, 2026-12-09). Planned the same day: the user found the world too quiet for its 20,000 people, guild members who are only townsfolk with a matching trade, and faith and laws nobody can see. In this order, each step small enough for one PR:
   1. [N74](n74-faith-and-laws-that-matter.md) step 1: list every kingdom's laws and every faith (admin and the player's pages). Small, and it shows what the later steps change.
   2. [N72](n72-a-director-for-twenty-thousand.md) steps 1–2: pushes budgeted per kingdom from its people, quiet places first, the new light pushes, the adventurers' founding fixed.
   3. [N73](n73-members-with-real-jobs.md) steps 1–3: roles and rosters (members by role, not by trade), the watch on named streets, hired hands.
   4. N73 steps 4–5: adventurers by grade (townsfolk included), heads' agendas. Then N72 step 3 (heavy pushes, which need the roster and books).
   5. N72 steps 4–5: the chronicle per kingdom, and one log with the master (the steering thread's daily Haiku director).
   6. N74 steps 2–5 and N73 step 6: proclaimed laws, clergy, services, tithes and alms, faith pushes; the other trades.
   Each step runs the nightly bounds before it merges (more pushes must not mean more wars: the N56 lesson).
9. **Planned 2026-12-09, waiting for the user's go-ahead.** The user asked for a review of what keeps the world from feeling real, naming churches that weigh more in some kingdoms than others, kingdoms with no faith, democracies beside monarchies, and change over time. The [review](review-2026-12-09-what-feels-unreal.md) found every kingdom ruled the same way with no way to change it, faith weighing the same everywhere, and seven bugs (a capital that breaks free under its own king, pretenders who can never win, peoples' kingdoms left without a ruler, a church that rebukes its king forever). In this order, each step one PR:
   1. [N75](n75-who-rules-and-how.md) step 0: the bugs (A1–A7), with tests and the `capital-held` and `crown-not-headless` bounds.
   2. N75 steps 1–3: forms of rule (crown, elected crown, council, church, chief), succession by the kingdom's law with regents, houses and claims, councils that vote, legitimacy.
   3. [N76](n76-churches-with-power.md) steps 1–3: piety by kingdom, the ruler's own faith, church power that scales its pull on the laws, kingdoms with no state faith, crowning and refusal.
   4. [N77](n77-when-the-order-changes.md) steps 1–3: the pressures on each crown, then reforms, franchise, revolutions, coups and restorations. Step 4 (the player's part) after.
   5. N76 steps 4–5: the quarrel between church and crown (excommunication, seizure, investiture), great churches above crowns, holy wars and schism.
   6. [N78](n78-ties-between-crowns.md): ties between crowns, royal marriages and claims, wars with causes.
   Each step runs the nightly bounds before it merges; long runs go on the user's computer. The N56 lesson holds: more pressure must not mean every kingdom in revolt.
10. **Planned 2026-12-10, waiting for the user's go-ahead.** The user found the wilds too empty: no goblins, kobolds, orcs, hobgoblins, shamans or skeletons out in the land, no mystical creatures, serpents or fish by kind, too little game, and resources and plants not tracked. [N79](n79-a-full-and-tracked-wild.md) cuts the map into land cells holding named herds, waters, stands, herb patches and deposits, and puts everything that hunts or raids into bands of beast rows. In this order, each step one PR: (1) land cells and roster files; (2) herds and waters; (3) bands for every kind that acts; (4) hunting and raiding; (5) deposits and soil; (6) stands and patches; (7) admin, speed and balance. No art or Unity. Range tests across seeds; merge once local tests pass.

The plans for N27–N68 were written before the slice was played. They are a good starting point, not a contract: if a playtest shows a phase is noise, cut it and record why in the stage file.

# Part 3: rules for the playtest phases (N26F–N26J)

Added 2026-10-24. The vertical slice is built, and the user's first play of it asked for a road worth walking, fields outside the village, districts with real access, buildings to scale, and places that fall to beasts and bandits. Those became **N26F–N26J**. Everything in Parts 1 and 2 still holds. These rules apply to all five, and to every later phase that touches the same systems.

## 21. Every person is tracked (user rule, 2026-10-24)

"Every NPC needs to be tracked in the game; there shouldn't be an NPC that doesn't exist." Anyone who walks, talks, fights, works, guards, robs, is hired, is captured or dies is a `people` row or a realm figure, picked by job and place. Nothing makes a person for a scene; hiring moves a row, it never makes one. Pack beasts are tracked too (a `beasts` row each, which can rise to a named figure). Only unowned light wildlife (deer, hares, crows) is seeded and untracked until hunted, and livestock is a count per household. **[N26F step 0b](n26f-a-road-worth-walking.md#step-0b-nobody-made-up)** fixes the places that break this today and adds the `nobody-made-up` guard test, which every later phase keeps passing.

**The realm's own numbers (user rule restated 2026-12-01: "every NPC needs an id; no one is a random NPC who is not tracked").** Step 0b covered maps and roads; the realm's day still had people in numbers. Fixed: a gang fights with its named members only (`gangSide` has no nameless men, so nobody it loses is nameless); whoever "steps out of the crowd" for the realm (the hero of a fight, a new gang's or rebels' followers, a founder, an heir to an empty seat, a court captain or noble, a church's new priest) is one of the place's townsfolk raised by row through [`realm/crowd.ts`](../../../packages/server/src/game/realm/crowd.ts) `fromCrowd` (a lazy place is caught up to yesterday first, so the pick is the same either way); a pack's hero or new leader is one of its beast rows (`beastFromPack`); the men who stand against a band (N56) are the place's guards and the oppressor's own people by id. Only where a place's people are a count (no database, or a place not live) does a figure with its own id stand for one of them. The Society card's "Everyone tracked" section counts it, and its last row (figures from a crowd with no row, posts held by a nameless one where people are rows) must stay at 0. The last counts (2026-12-02): a fire's bucket line (N62) is the place's own people by id (`crowdHands`, recorded as the fire's `fought`); a noble who hires guards when the crown does nothing (N58) hires up to three townsfolk of their place by id (`privateGuards`), and they stand with the noble against a band; whoever is paid to do a revenge beating (N37's ambush, by a townsperson or a talker) or to burn the player's room for a nemesis (N44) is named, a row or a figure, and with nobody to hire the one with the grudge does it alone; a townsperson on the map who makes a name, or gets away from the player, is that person risen by row, never a second, made-up figure. A waystation's first three figures (N26) were already realm figures with ids, made with the hamlet like every place's first notables, and its townsfolk are rows. The Society card counts the bucket lines and the private guards.

## 22. The world must not spiral (long-run balance first)

These phases add many ways for things to get worse: crop damage, packs growing in lairs, places falling, raids emptying the next place. So **before N26G**, build the cut of [N22](n22-long-run-balance.md) the playtest phases need: one runner (`npm run sim:years`) that runs a fixed-seed realm for 5 and 10 game years with the model off, and checks every phase's bounds at the end. Each of N26F–N26J adds its bounds there. The bounds that matter most:

- `fallen-band` (no more than a tenth of places fallen at once) and `fallen-turn-over` (some are retaken and resettled within 5 years);
- `fields-feed` (a normal place feeds itself in a normal year) and `famine-band` (famines happen, but not in most places at once);
- `packs-band` (no pack larger than three times its cap; packs regrow after culls);
- `population-band` (the realm's population stays within a band over 10 years);
- `coin-conserved` (section 24).

When a bound fails, **tune the answers** (lords, bounties, hunters, resettlement, patrols), not hard caps.

## 23. Speed and memory budget

The new tracked state (plots and field events, beasts, captives, district maps, guard rotas) must fit the target machine (section 9). Extend N19's `bench:busy` with a **full realm running all five systems**, and set the budget there: a game day for the whole realm in under 2 seconds on the target machine, and the browser at 60 fps in a capital's busiest district. Each phase reports its share in its stage file's **What differs**. The rule for staying inside it: compute from seeds and pure functions where possible, store only what happened (events), and run full detail only near the player (section 17).

## 24. Coin and goods are moved, never made

Tribute, ransoms, sellswords' wages, tolls, fenced loot, bounties, harvest shares and tithes all **move** coin or goods from one holder (a treasury, a household, a gang's stores, the player) to another. Nothing creates coin except the places the economy already mints it (wages from work, sales to the outside), and nothing destroys it except what the economy already sinks. Every transfer goes through one helper (`transfer(realm, from, to, amount, why)`, in `game/realm/ledger.ts`) that writes a ledger line. N69 later builds offices and full ledgers on it. The `coin-conserved` bound checks that the realm's total coin changes only by what the mint and the sinks say. This starts on [realism gap 2](../README.md#realism-gaps-review-2026-10-23).

## 25. Who knows what

Facts the playtest phases create (where a camp is, that a captive is held, that a wolf has a name, that a field was burned, who took a bribe) are **knowledge** (N33), not public truth. Each plan says who learns each fact and how: witnesses, the people they tell, an escaped captive, the news at an inn. Quests are posted only by someone who knows; talkers mention only what they know; the player's map shows only what the player knows (N27's rule). The admin view sees everything. A test in each phase checks that a fact nobody has heard of isn't in any quest, line or map.

## 26. What talkers are told

A talking NPC's context (the persona and the turn's facts) must carry the new state that's theirs: their district and home, being a captive (and of whom) or a captor, gang membership, the field they hold and what happened to it, the named beasts and strongholds they know of (section 25), their post and rota if they're a guard. Add these to the talker context builder so the model can't contradict the world. Each new fact is a few words, so it fits N19's budgets. With the model off, the template lines read the same facts.

## 27. Skipping doesn't skip the world

Fast travel, the coach, sleep and "wait until" (N35) must pass through the same systems off screen: territories and hostiles (as N26F's off-screen meetings), field damage and harvest (N26G), raids and captives (N26I). Skipping is never a way round danger, and things that happened while skipping are told when the player stops ("While you slept, raiders took the Webbs' daughter").

## 28. Every phase brings its admin page, its art list and its stand-ins

- **Admin:** each phase adds the admin view that shows its state (territories, fields, districts and posts, fallen places and captives). These systems can only be tuned by looking at them.
- **Art:** each plan lists the sprites it needs for the G6 pipeline (`npm run art`), and the phase isn't done until they're drawn. Placeholders (tinted tiles) are fine while building.
- **Stand-ins for missing phases:** where a playtest phase needs a later phase that isn't built, it builds the smallest stand-in, named in the plan, and the later phase replaces it. For law and capture, that's [N26J](n26j-rough-justice-and-being-taken.md). For seasons, use the built 48-day calendar and today's realm-wide `weatherOn` until N30's regional weather. For coin, section 24's helper until N69.

## 29. How dark it gets (default, user may change)

Slavery, kidnapping, children raised in a gang, ransom and assassination are in the game. **Default:** shown plainly and with consequences (grief, grievances, news), never graphically; no cruelty in close detail, no harm to children on screen (a child may be taken and must be rescued or ransomed, and stories may say a child died of hunger or illness, as N25 already does). The model's prompts carry the same limits.
