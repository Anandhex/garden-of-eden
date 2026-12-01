# Roadmap: LLM-driven NPCs (local, with Ollama)

The core idea behind every phase: **the LLM handles the talking and suggests actions. The game owns the state and decides what really happens.** The model never changes game state directly. It calls tools (`give_item`, `change_mood`, …), your code checks each call against the rules, and the result goes back to the model so the NPC can react ("Wait, I'm out of daggers.").

This matters even more with small local models. They will sometimes call the wrong tool, pass bad arguments, or forget to call a tool at all. Your code is the safety net.

**How this roadmap is organised:** every track is a folder under `roadmap/` with a `README.md` overview; the two big tracks are split into stages, one file each, in build order.
- **Foundation (F1–F4):** what's already built.
- **NPC track (N0–N16), in six stages:** who NPCs are and the RPG rules behind them, in build order. Each phase holds all the features that belong to it (numbered like N5.3).
- **Living world track (N17–N71), in seven stages, with a vertical slice first:** the world running on its own: an admin view, everyone living, gossiping and choosing, uprisings, crackdowns, runaways, new settlements and kingdoms, stories, seasons, disease, disasters, ecology, ambitions, feuds, secrets, crime, belief, legends, a world that reaches out to the player, a quest market shared with NPC adventurers, armies of real soldiers, law, cultures, the player's own life, a realm to walk and explore (the open road, the wilds, and rich fauna and flora), other peoples and monsters (goblins, orcs, giants, dragons) with settlements, kingdoms and alliances of their own, magic with rules and laws, items with a history, leisure and contests, interiors and homes, a soundscape, the storage, budgets and balance tests that keep it all running, and what makes the player care: a nemesis, callbacks to their choices, a strong first hour, following people, shaping beliefs, setbacks instead of game over, moving through time and sharing worlds.
- **Tooling track (T1–T15):** tests, simulation, checks and evals that keep the NPC track honest.
- **Game track (G1–G10):** the playable game around the NPCs: browser client, game feel, performance, shipping, a client that can switch engines, the looks tried on the web (pixel art, then isometric 2.5D), and from 2026-11-04 a desktop Unity client in soft stylised 3D with characters made in Blender, stopped by the user on 2026-11-26.

Each track has its own folder (see **Where things are** below). Mark items `[x]` as you go, `[~]` for partly done. Each phase ends with a **Done when** check: don't move on until it passes. For what NPCs can do today, see [README.md](README.md).

## Where things are

| Track | File | What's in it |
|---|---|---|
| Foundation (F1–F4) | [roadmap/foundation/](roadmap/foundation/README.md) | ✅ First conversation, stronger NPCs, RPG systems, testing |
| NPC track (N0–N16) | [roadmap/npc-track/](roadmap/npc-track/README.md) | ✅ Six stages, one file each: [1 The core NPC](roadmap/npc-track/stage-1-the-core-npc.md) · [2 Inner life](roadmap/npc-track/stage-2-inner-life.md) · [3 Living together](roadmap/npc-track/stage-3-living-together.md) · [4 Action and growth](roadmap/npc-track/stage-4-action-and-growth.md) · [5 A growing town](roadmap/npc-track/stage-5-a-growing-town.md) · [6 The wider world](roadmap/npc-track/stage-6-the-wider-world.md) |
| Living world track (N17–N71) | [roadmap/living-world/](roadmap/living-world/README.md) | 🟡 The vertical slice, then seven stages, one file each: [1 Foundations](roadmap/living-world/stage-1-foundations.md) (N20, N21, N23, N24 not built) · [2 Everyone lives](roadmap/living-world/stage-2-everyone-lives.md) ✅ · [3 NPCs choose](roadmap/living-world/stage-3-npcs-choose.md) ✅ · [4 Society](roadmap/living-world/stage-4-society.md) 🟨 · [5 Power and conflict](roadmap/living-world/stage-5-power-and-conflict.md) 🟨 · [6 A changing world](roadmap/living-world/stage-6-a-changing-world.md) · [7 The player in the world](roadmap/living-world/stage-7-the-player-in-the-world.md) 🟨 |
| Tooling track (T1–T15) | [roadmap/tooling/](roadmap/tooling/README.md) | 🟡 Tests, simulation, checks and evals |
| Game track (G1–G10) | [roadmap/game/](roadmap/game/README.md) | 🟡 The browser client, game feel, performance, shipping, a switchable client, the web looks (G6, G7), the Unity client (G8) and its characters (G9), both stopped 2026-11-26; build guides in [roadmap/game/plans/](roadmap/game/plans/) |

**Where things stand (audit, 2026-11-16):** Stages 2 and 3 of the living world are built. Stage 4 (N45–N53) and first cuts of N54 and N55 are built as rules with tests (save v17, schema 18), but work stopped on 2026-11-04 for the 3D look before the player's side was wired, so most of it can't be done in the game yet, one test fails (`n55`), and a player sold as a slave can't get out. **Stopped 2026-11-26 (user):** the Unity client ([G8](roadmap/game/README.md#g8-the-unity-client)) and its characters ([G9](roadmap/game/plans/g9-characters-face-body-plan.md), work package 0 of 9 nearly done); the plans stay, nothing more is built on them. **N70, society in play** (the catch-up) was built on 2026-11-22. **Next for the simulation (2026-11-30):** first cuts of N56–N59 (grievances, uprisings, player factions, runaways) and N71 (upkeep and neglect: towns kept or let go to filth and robbery) are built; next is the rest of §20 after them; the Stages 2–4 playtest is the user's and was skipped for now. The full list of what the audit found is in the [living world overview](roadmap/living-world/README.md#audit-2026-11-16-the-roadmap-against-the-code).

**How it got here (to 2026-11-03):** the [vertical slice](roadmap/living-world/README.md#milestone-the-vertical-slice) is under way: N17 (the admin world view), N18 (scale and storage), N19 (budgets), N25 (townsfolk lives), N25a (a world without a centre), N25b (lives that change), N26 (the open road) and N33 (gossip for everyone), N37 (chatter with consequences), N38 (NPCs as living players) and N40 (ambitions and careers) are built for the start town, its liege town and the road between; the slice was first played on 2026-10-24, and what it found became **playtest pack 1** (below). Detailed build guides for every living-world phase (N17–N71) are in [roadmap/living-world/plans/](roadmap/living-world/plans/README.md). **Next (decided 2026-10-23):** [G5, a switchable client](roadmap/game/plans/g5-a-switchable-client.md) is built (the server decides everything; web, Unity or Unreal clients only draw and send intents, see [protocol/](protocol/README.md)); [G6, the look](roadmap/game/plans/g6-the-look.md) is built too (pixel art with layers and lights, built so 2.5D HD is a renderer swap; its renderer checkpoint decided: stay on Phaser); the [migration to one 48-day year](roadmap/living-world/plans/migration-2026-10-23-one-year-ageless-player.md) (part A) is built, and so is [N40](roadmap/living-world/plans/n40-ambitions-and-careers.md), ambitions and careers. **Playtest pack 1 built 2026-10-24; N69 built 2026-11-02; Stage 2 built 2026-11-03; Stage 3 (N39, N41–N44) built 2026-11-03 (save v16, schema 17); next: play Stage 3, then Stage 4.** The pack ([playtest pack 1](roadmap/living-world/plans/README.md#20-suggested-order-and-when-to-stop-and-play)): nobody made up (N26F step 0b) → foundations (the N22 long-run cut, the speed budget, the coin ledger) → [N26F](roadmap/living-world/plans/n26f-a-road-worth-walking.md) a road worth walking → [N26G](roadmap/living-world/plans/n26g-fields-outside-the-village.md) fields outside the village → [N26J](roadmap/living-world/plans/n26j-rough-justice-and-being-taken.md) rough justice → [N26H](roadmap/living-world/plans/n26h-districts-access-and-buildings-to-scale.md) districts, access and buildings to scale → [N26I](roadmap/living-world/plans/n26i-fallen-places-lairs-and-strongholds.md) fallen places, lairs and strongholds → playtest 2; then N69, N39 and the rest of Stage 2. Shared rules (every NPC tracked, no spirals, coin moved not made, who knows what): [plans README Part 3](roadmap/living-world/plans/README.md#part-3-rules-for-the-playtest-phases-n26fn26j).

## Status

| Track | Item | Status |
|---|---|---|
| Foundation | [F1 First conversation · F2 Stronger NPCs · F3 RPG systems · F4 Testing](roadmap/foundation/README.md) | ✅ Built |
| NPC · S1 | [N0 Fixes in what exists](roadmap/npc-track/stage-1-the-core-npc.md#n0-fixes-in-what-exists) | ✅ Built |
| NPC · S1 | [N1 Personality traits](roadmap/npc-track/stage-1-the-core-npc.md#n1-personality-traits-that-drive-the-rules) | ✅ Built (every trait drives a rule; `npm run sim`, `npm run bench:traits`) |
| NPC · S1 | [N2 Saves](roadmap/npc-track/stage-1-the-core-npc.md#n2-saving-npcs-and-the-player) | ✅ Built (CLI and browser share `saves/world.json`) |
| NPC · S1 | [N3 World knowledge and non-talking NPCs](roadmap/npc-track/stage-1-the-core-npc.md#n3-world-knowledge-and-non-talking-npcs) | ✅ Lore and knowledge scopes (N3.1); creatures, spawn rules, `defeat` quests and the bandit leader (N3.2); ranks, species and age (N3.3) |
| NPC · S2 | [N4 Character depth](roadmap/npc-track/stage-2-inner-life.md#n4-character-depth) | ✅ Cover stories, quirks, learning your name, appearances and `/look` (`tests/n4.test.ts`) |
| NPC · S2 | [N5 Memory and relationships](roadmap/npc-track/stage-2-inner-life.md#n5-memory-and-relationships) | ✅ Event log, memory, four relationship axes, grudges, favours, fears and loves, emotions, lies, promises, friendship, journal (`tests/n5.test.ts`) |
| NPC · S3 | [N6 Daily life](roadmap/npc-track/stage-3-living-together.md#n6-daily-life) | ✅ Schedules, needs, places, the village living together, signature moves, services, NPCs who speak first, weather and town events, group scenes (`tests/n6.test.ts`) |
| NPC · S3 | [N7 The social web](roadmap/npc-track/stage-3-living-together.md#n7-the-social-web) | ✅ NPC-to-NPC relationships, gossip, witnesses, reputation, crime and the guard, rumours, dilemmas, factions, successors, theft and stealth (`tests/n7.test.ts`) |
| NPC · S4 | [N8 Combat and health](roadmap/npc-track/stage-4-action-and-growth.md#n8-combat-and-health) | ✅ Combat styles, MP abilities, statuses, subdue and loot, raids in sight, injuries and illness, companions (`tests/n8.test.ts`) |
| NPC · S4 | [N9 Quests, growth and story arcs](roadmap/npc-track/stage-4-action-and-growth.md#n9-quests-growth-and-story-arcs) | ✅ Seven goal types, chains, deadlines, quest flavour, skill trials, growth challenges, trait drift, player growth, arcs (`tests/n9.test.ts`) |
| NPC · S4 | [N10 Crafting and economy](roadmap/npc-track/stage-4-action-and-growth.md#n10-crafting-and-economy) | ✅ Input tiers, stock and demand prices, restocking and NPC trade, `offer_commission` (`tests/n10.test.ts`) |
| NPC · S5 | [N11 Growing the cast](roadmap/npc-track/stage-5-a-growing-town.md#n11-growing-the-cast) | ✅ NPCs from templates (`npm run gen`), Pip the errand girl, and families: courtship, marriage, children who inherit talents and grow up (`tests/n11.test.ts`, `npm run bench:style`) |
| NPC · S5 | [N12 The world director](roadmap/npc-track/stage-5-a-growing-town.md#n12-the-world-director) | ✅ Event log with witnesses, revenge goals, nightly chronicle, director quests, character drift (`tests/n12.test.ts`, `npm run bench:director`) |
| NPC · S6 | [N13 The wider realm](roadmap/npc-track/stage-6-the-wider-world.md#n13-the-wider-realm) | ✅ Kingdoms, towns and villages, prosperity and building, taxes up the chain, factions and splits, treaties, raids and wars, beasts and dungeons, named risers and new talking NPCs, an active director, death as news (`tests/n13.test.ts`, `npm run sim:realm`) |
| NPC · S6 | [N14 Travel](roadmap/npc-track/stage-6-the-wider-world.md#n14-travel) | ✅ Walk the realm's roads to any place: a map and talking people for every town and village, encounters on the road (`tests/n14.test.ts`) |
| NPC · S6 | [N15 Localities](roadmap/npc-track/stage-6-the-wider-world.md#n15-localities) | ✅ Millbrook's map generated like every place's; the mine road, the bandit camp, the old mine and the woods are maps of their own around it; Millbrook's mayor and guard captain talk; everyone remembers by meaning (`tests/n15.test.ts`, save v10) |
| NPC · S6 | [N16 Crowds and classes](roadmap/npc-track/stage-6-the-wider-world.md#n16-crowds-and-classes) | ✅ Maps sized to the place; every one of a place's people on its map, living their day minute by minute and talking to each other by rank and faction; anyone can be talked to, only traders sell; slaves, serfs, commoners, craftsmen, merchants, clergy, gentry, nobles and royals; the cast's breaks; time flows while you stand about (`tests/n16.test.ts`) |
| Living world · slice | [Milestone: the vertical slice](roadmap/living-world/README.md#milestone-the-vertical-slice) | ✅ Built (all ten phases, by 2026-10-23) · first play 2026-10-24 |
| Living world · S1 | [N17 The admin world view](roadmap/living-world/stage-1-foundations.md#n17-the-admin-world-view) | ✅ A second page, `/admin` (this machine only): the realm map and its numbers, an event stream with the why of every choice, search, pinned people, places and the player (a townsperson's day hour by hour, who believes which rumour), health timings, and pause/step/fast-forward; reads only, the clock aside (`tests/n17.test.ts`). Pinned-NPC full detail waits for N25 |
| Living world · S1 | [N18 Scale and storage](roadmap/living-world/stage-1-foundations.md#n18-scale-and-storage) | ✅ A seed gives the same world (a dice stream per system, deterministic ids); save v11 is a clean break (older saves set aside); every person lives in SQLite, rolled once and saved by place in batches, under one commit point with the save file; `.mbworld` export and import; 50,000 people save in under a second (`tests/n18.test.ts`, `npm run bench:storage`) |
| Living world · S1 | [N19 Performance and model-call budgets](roadmap/living-world/stage-1-foundations.md#n19-performance-and-model-call-budgets) | ✅ Every number in `budgets.ts`: every model call has a kind and a daily cap (over it the call doesn't happen and template words stand), the background queue runs summaries then plans then flavour and sheds flavour first, tick and frame times are checked (`sim:realm --check`, a capital frame test, `?fps=1`), `bench:busy` simulates a busy week, and the admin Health tab shows each budget (`tests/n19.test.ts`) |
| Living world · S1 | [N20 Stories, drama and liveness metrics](roadmap/living-world/stage-1-foundations.md#n20-stories-drama-and-liveness-metrics) | ✅ Every event can say what caused it; a daily detector keeps the best causal chains as stories; liveness numbers each day; a drama manager (off until N38) hurries a grudge near the player. Stories as rumours wait |
| Living world · S1 | [N21 Callbacks to the player's choices](roadmap/living-world/stage-1-foundations.md#n21-callbacks-to-the-players-choices) | 🟨 Cut built 2026-11-23: a notable event a few links from the player's choice goes in their journal once they know it; a townsperson telling it waits |
| Living world · S1 | [N22 Long-run balance tests](roadmap/living-world/stage-1-foundations.md#n22-long-run-balance-tests) | ✅ `npm run sim:years` with bounds, break switches, N20's liveness and chain bounds, and a nightly workflow (ten seeds, ten years) |
| Living world · S1 | [N23 Sharing worlds](roadmap/living-world/stage-1-foundations.md#n23-sharing-worlds) | 🟨 Cut built 2026-11-23: snapshots with hashes, a replay that checks itself, `npm run world:chronicle`; the input journal waits |
| Living world · S1 | [N24 Global reporting](roadmap/living-world/stage-1-foundations.md#n24-global-reporting) | ✅ The player's feed in three scopes (here, the kingdom, everywhere), only what has reached them; the admin view shows when the player learned each event |
| Living world · S2 | [N25 Townsfolk lives](roadmap/living-world/stage-2-everyone-lives.md#n25-townsfolk-lives) | ✅ Every stored person ages, marries (class, age, kin and slave-leave rules), has children who inherit, moves as a household and dies with a typed cause; population is the count of the living; fights order casualties; houses are fixed; rising to figure and talker with parents named; coarse/full/lazy give the same people (`tests/n25.test.ts`, `npm run sim:lives`). Save v12 |
| Living world · S2 | [N25a A world without a centre](roadmap/living-world/stage-2-everyone-lives.md#n25a-a-world-without-a-centre) | ✅ No code, data or prompt knows Millbrook (`tests/centre.test.ts` at zero); no hand-written NPCs (the six old files are test fixtures); the seed picks the start town; one registry of talkers; per-place state, arrivals, needs, lore and spawn rules for any place; generated depth for every talker (code's pools, a model-written story with checks); save v13 clean break (`tests/n25a.test.ts`) |
| Living world · S2 | [N25b Lives that change](roadmap/living-world/stage-2-everyone-lives.md#n25b-lives-that-change) | ✅ Everyone is reviewed every few days and the same day something big hits their life: talkers by the model (three to a call) with every change checked and limited, applied and recorded with its reasons, and remembered by meaning; everyone else by code's rules on a small outlook; admin card; save schema 4 (`tests/n25b.test.ts`, `npm run bench:reviews`) |
| Living world · S2 | [N26 The open road](roadmap/living-world/stage-2-everyone-lives.md#n26-the-open-road) | ✅ Built, with Part E (2026-10-14, save v14): every traveller a real, trackable person (a `people` row marked away); trips with real reasons; migration as a journey; news carried by people through the inns, couriers for great news; the admin Roads tab. ✅ The land between places is walkable chunks made from the realm's seed: roads, rivers, bridges, fords, waystation inns, milestones, farms, shrines, toll gates; a day's walk is about 7 real minutes; journeys of market-goers, caravans, kin, work-seekers, patrols, pilgrims, clerks, couriers, adventurers and migrants (news arrives when someone brings it); 14 situations with consequences linked to your choice; supplies, camps, mounts, fast travel only on roads walked, a paid coach (`tests/n26.test.ts`, `tests/n26e.test.ts`) |
| Living world · S2 | [N26F A road worth walking](roadmap/living-world/stage-2-everyone-lives.md#n26f-a-road-worth-walking) | ✅ Built 2026-10-24 (playtest pack 1, uncommitted) |
| Living world · S2 | [N26G Fields outside the village](roadmap/living-world/stage-2-everyone-lives.md#n26g-fields-outside-the-village) | ✅ Built 2026-10-24 (playtest pack 1, uncommitted) |
| Living world · S2 | [N26H Districts, access and buildings to scale](roadmap/living-world/stage-2-everyone-lives.md#n26h-districts-access-and-buildings-to-scale) | ✅ Built 2026-10-24 (playtest pack 1, uncommitted) |
| Living world · S2 | [N26I Fallen places, lairs and strongholds](roadmap/living-world/stage-2-everyone-lives.md#n26i-fallen-places-lairs-and-strongholds) | ✅ Built 2026-10-24 (playtest pack 1, uncommitted) |
| Living world · S2 | [N26J Rough justice and being taken](roadmap/living-world/stage-2-everyone-lives.md#n26j-rough-justice-and-being-taken) | ✅ Built 2026-10-24 (playtest pack 1, uncommitted) |
| Living world · S2 | [N27 The wilds](roadmap/living-world/stage-2-everyone-lives.md#n27-the-wilds) | ✅ Built 2026-11-02 (off-road places from the seed, finds, the player's map; `tests/n27.test.ts`) |
| Living world · S2 | [N28 Fauna and flora](roadmap/living-world/stage-2-everyone-lives.md#n28-fauna-and-flora) | ✅ Built 2026-11-02 (49 animals and 45 plants as data, by terrain and season; traps and a ranged hunt not built; `tests/n28.test.ts`) |
| Living world · S2 | [N29 A soundscape](roadmap/living-world/stage-2-everyone-lives.md#n29-a-soundscape) | ✅ Built 2026-11-03 (synthesised ambient sound by place, time and weather, web client only; `tests/n29.test.ts`) |
| Living world · S2 | [N30 Seasons and the farming year](roadmap/living-world/stage-2-everyone-lives.md#n30-seasons-and-the-farming-year) | ✅ Built 2026-11-02 (`tests/n30.test.ts`) |
| Living world · S2 | [N31 Visible consequences on the map](roadmap/living-world/stage-2-everyone-lives.md#n31-visible-consequences-on-the-map) | ✅ Built 2026-11-02 (the `marks` table, schema 14; `tests/n31.test.ts`) |
| Living world · S2 | [N32 Interiors and homes](roadmap/living-world/stage-2-everyone-lives.md#n32-interiors-and-homes) | ✅ Built 2026-11-03 (enterable buildings, household goods, schema 15; `tests/n32.test.ts`) |
| Living world · S2 | [N33 Gossip for everyone](roadmap/living-world/stage-2-everyone-lives.md#n33-gossip-for-everyone) | ✅ Built (2026-10-14, save v15, schema 6): every person keeps what they know (a row each: how sure, from whom, in which version, at most 24); people in a household, a workplace, the inn, the market or the temple pass the best thing they know on, a little less accurate each time and sometimes changed in one detail; a death is known to the family at once and to the town in days; news enters a place only with a person who met its people; a townsperson who becomes a talker starts with what they heard and tells the player that version; the place the player is in talks by the hour, with bubbles over the speakers; the admin page's Gossip tab (`tests/n33.test.ts`) |
| Living world · S2 | [N34 Following people in the game](roadmap/living-world/stage-2-everyone-lives.md#n34-following-people-in-the-game) | ✅ Built 2026-11-03 (`tests/n34.test.ts`) |
| Living world · S2 | [N35 Moving through time](roadmap/living-world/stage-2-everyone-lives.md#n35-moving-through-time) | ✅ Built 2026-11-03, with N26 Part C quick travel (`tests/n35.test.ts`) |
| Living world · S2 | [N36 The mood of a place](roadmap/living-world/stage-2-everyone-lives.md#n36-the-mood-of-a-place) | ✅ Built 2026-11-03 (`tests/n36.test.ts`) |
| Living world · S3 | [N37 Chatter with consequences](roadmap/living-world/stage-3-npcs-choose.md#n37-chatter-with-consequences) | ✅ Built (2026-10-14, schema 7, save still v15): when two townspeople meet, code decides what kind of exchange it is (greeting, bow, refused bow, sneer, insult, humiliation, order, refused order, threat, apology) from their class, temper, pride, old dislike and drink; it changes how each sees the other (a `relationships` row each: trust, affection, respect, fear), leaves the wronged a grievance that fades at their own pace, and is an event the witnesses know and gossip carries; hatred past what a person can bear becomes a revenge goal against whoever did it (any person), carried out the next day by hiring men, a fight in the open, a lie or a cold shoulder; the player sees it in the crowd (red-edged bubbles, the words matching what happened), and the model may write an insult's line; the admin card shows relationships, grievances and the revenge a person wants (`tests/n37.test.ts`) |
| Living world · S3 | [N38 NPCs as living players](roadmap/living-world/stage-3-npcs-choose.md#n38-npcs-as-living-players) | ✅ Built (2026-10-22, save still v15, schema 7): one action menu (work, eat, rest, gossip, buy, sell, court, confront, insult, revenge, spread a rumour, recruit, travel, steal, attack) for talkers (an hour at a time), townsfolk (a day at a time, a smaller group) and the player (insult, confront); each option is scored from the schedule's own pick (the habit), needs, grudges, feelings, traits and who is about, and picked by a weighted roll from the person's own stream whose spread their temperament sets; what is picked becomes the hour's plan and a deed whose event says why (the top score parts); cooldowns, a loop guard, a fight cap, protected people and a violence flag (`CHOICE_VIOLENCE`, off) keep it safe; the crowd shows a confronting commoner at the noble's door; the admin card lists the options, scores and roll (`tests/n38.test.ts`) |
| Living world · S3 | [N39 The first hour](roadmap/living-world/stage-3-npcs-choose.md#n39-the-first-hour) | ✅ Built 2026-11-03 (choose the start town; twelve incidents from the town's real state) |
| Living world · S3 | [N40 Ambitions and careers](roadmap/living-world/stage-3-npcs-choose.md#n40-ambitions-and-careers) | ✅ Built (2026-10-23, save still v15, schema 9): everyone grown has one ambition (master their trade, a guild seat, land, office, wealth, a good match for a child, revenge, freedom, a knighthood, a quiet life) picked in code from class, job, traits, family and age, with a ladder; progress is measured (skill 0..5, years in a rank, years of earnings) and rungs are taken by events (an apprenticeship ended, a guild exam, a shop opened where custom has room, land bought, freedom given, a knighting); careers are `jobs_held` rows; scarce seats (a guild's officers and master, the council, the captain) are contested by vote or appointment and the losers bear the winner a grudge; ambition weighs in N38's menu (flatter and petition whoever decides, seek a master, work toward it); ambitions live: their strength rises and falls with openings, setbacks, grief and age, frustration at being blocked turns into a grudge, a slander, a shortcut, leaving or giving up, routes follow the situation (marrying into a shop, inheriting, wandering, favour), a dead master's shop passes on, and famine, fighting or grief push them aside for a while; talkers say what they want; the admin card shows the ladder, rivals, strength, frustration, route and career (`tests/n40.test.ts`) |
| Living world · S3 | [N69 Offices, treasuries and renown](roadmap/living-world/stage-3-npcs-choose.md#n69-offices-treasuries-and-renown) | ✅ Built (2026-11-02, uncommitted; save still v15, schema 13): every place and faction has posts (reeve, constable, treasurer, captain, magistrate, steward, marshal, chancellor, warden, lieutenant...) appointed by its head and paid on tax day, each changing one number (income, defence, costs, recruiting); every place and faction keeps books by line and tax period that add up to its treasury's change; a greedy keeper skims until an audit names them the Thief; guilds gather members under a charter, fold below a minimum and recruit in drives that people choose to answer (figures and townsfolk); renown is signed −100..100, raised by belonging and by followers' support and lowered by failed ventures (raids, wars, conquests, takeovers, delves), with challenges at low support; epithets (the Good, the Just, the Cruel, Oathbreaker...) come from facts; townsfolk whose name grows rise to named figures and talk; admin cards and talkers' lines (`tests/n69.test.ts`) |
| Living world · S3 | [N41 Leisure and contests](roadmap/living-world/stage-3-npcs-choose.md#n41-leisure-and-contests) | ✅ Built 2026-11-03 (tavern games, contest days, fairs, tournaments; the player plays, bets, rigs) |
| Living world · S3 | [N42 A shared quest market and adventurer grades](roadmap/living-world/stage-3-npcs-choose.md#n42-a-shared-quest-market-and-adventurer-grades) | ✅ Built 2026-11-03 (jobs and parties tables; NPC parties take jobs; grades and trials for everyone) |
| Living world · S3 | [N43 Items with a history](roadmap/living-world/stage-3-npcs-choose.md#n43-items-with-a-history) | ✅ Built 2026-11-03 (notable items with histories, names, recognition, heirlooms) |
| Living world · S3 | [N44 A nemesis](roadmap/living-world/stage-3-npcs-choose.md#n44-a-nemesis) | ✅ Built 2026-11-03 (meetings, a style model, counters, rising, strikes, taunts) |
| Living world · S4 | [N45 Family feuds and inheritance](roadmap/living-world/stage-4-society.md#n45-family-feuds-and-inheritance) | ✅ Built 2026-11-03 (inheritance by kingdom law, disputes, feuds, affairs, arranged marriages; `tests/n45.test.ts`) |
| Living world · S4 | [N46 Secrets, spies and blackmail](roadmap/living-world/stage-4-society.md#n46-secrets-spies-and-blackmail) | 🟨 Rules built 2026-11-03; the player's side wired by N70 (2026-11-22) |
| Living world · S4 | [N47 The underworld](roadmap/living-world/stage-4-society.md#n47-the-underworld) | 🟨 Rules built 2026-11-03 (guilds, fencing, smuggling, bribes, crackdowns); the player's side wired by N70 |
| Living world · S4 | [N48 Law and trials](roadmap/living-world/stage-4-society.md#n48-law-and-trials) | 🟨 Rules built 2026-11-03 (NPC trials, sentences, pardons); the player's trial, the judge's bribe and breaking out wired by N70 |
| Living world · S4 | [N49 Setbacks instead of game over](roadmap/living-world/stage-4-society.md#n49-setbacks-instead-of-game-over) | 🟨 Built 2026-11-03 and wired into defeat; the slave's exits wired by N70 |
| Living world · S4 | [N50 Belief](roadmap/living-world/stage-4-society.md#n50-belief) | ✅ Built 2026-11-03 (faiths, tenets in scoring, cults, heresy, omens, pilgrimages; `tests/n50.test.ts`) |
| Living world · S4 | [N51 Magic](roadmap/living-world/stage-4-society.md#n51-magic) | 🟨 Rules built 2026-11-03 (twelve schools, gifts, laws, court wizards, battle mages); learning and casting wired by N70; no magical places or enchanted items |
| Living world · S4 | [N52 Shaping what people believe](roadmap/living-world/stage-4-society.md#n52-shaping-what-people-believe) | 🟨 Rules built 2026-11-03; playable since N70 |
| Living world · S4 | [N53 Cultures and languages](roadmap/living-world/stage-4-society.md#n53-cultures-and-languages) | 🟨 Built 2026-11 (generated cultures, names, greetings, tongues, mixing); customs and taboos wired by N70 |
| Living world · S4 | [N70 Society in play (catch-up)](roadmap/living-world/stage-4-society.md#n70-society-in-play-catch-up) | ✅ Built 2026-11-22 ([plan](roadmap/living-world/plans/n70-society-in-play.md)): the player's side of N46–N55 through one `society` action, both dead ends closed, admin cards and Society tab, bounds for N52–N55, `n55` fixed |
| Living world · S5 | [N54 Peoples and monsters](roadmap/living-world/stage-5-power-and-conflict.md#n54-peoples-and-monsters) | ✅ Built 2026-11-26 against the plan (no dragon bargains or map sprites yet): every people and animal as data, placed by habitat, with alliances, intentions, old hatreds, residents, prejudice, clever talkers, dragon-slayer jobs and reputation by people; admin sections (see the stage file for what differs) |
| Living world · S5 | [N55 Armies, soldiers and the war dead](roadmap/living-world/stage-5-power-and-conflict.md#n55-armies-soldiers-and-the-war-dead) | 🟨 Mostly built 2026-11-26: levies, volunteers and knights; armies march, camp, eat and besiege (`war/campaign.ts`); heroes, deserters and prisoners; officers rise to figures; veterans change; grief with pride or bitterness; weariness from the dead; deaths by cause in the admin. Not built: mercenaries, wages, pensions, memorials, camp disease, map sprites |
| Living world · S5 | [N56 Grievances and uprisings](roadmap/living-world/stage-5-power-and-conflict.md#n56-grievances-and-uprisings) | 🟨 First cut 2026-11-30: grievances counted per oppressor (power over the wronged only), bands founded past a threshold, recruit by word of mouth, informers, threats, revolts won (the place breaks away) or crushed (deaths, trials, fear), news across the realm |
| Living world · S5 | [N57 Player-led factions](roadmap/living-world/stage-5-power-and-conflict.md#n57-player-led-factions) | 🟨 First cut 2026-11-30: the player founds a rebel band, recruits people who join for their own reasons, promotes, pays wages, raids the granary; unpaid wages lead to desertion and a lieutenant's betrayal |
| Living world · S5 | [N58 Kingdoms react to unrest](roadmap/living-world/stage-5-power-and-conflict.md#n58-kingdoms-react-to-unrest) | 🟨 First cut 2026-11-30: unrest memory from news that reached the court; repression (curfew the crowd follows, crackdown, grievances rise), concession (tax relief, pardons, a noble faction forms), fear (private guards, a revolt pact); laws lapse |
| Living world · S5 | [N59 Runaways and liberation](roadmap/living-world/stage-5-power-and-conflict.md#n59-runaways-and-liberation) | 🟨 First cut 2026-11-30: escapes (festivals, hope, curfew), the run with catchers, shelter / return for a reward / ignore at the border, liberation groups that raid to free slaves. Not built: bounty quests, treaty clause |
| Living world · S5 | [N71 Upkeep and neglect](roadmap/living-world/stage-5-power-and-conflict.md#n71-upkeep-and-neglect) | 🟨 First cut 2026-11-30: each place's care kept by its head's spending (by greed), its residents and donors, worn by crowding, winter and raids; a dirty place loses prosperity, grows uneasy and sick, has robberies in its lanes and holds it against its head |
| Living world · S6 | [N60 Ecology](roadmap/living-world/stage-6-a-changing-world.md#n60-ecology) | 🟨 First cut |
| Living world · S6 | [N61 Epidemics](roadmap/living-world/stage-6-a-changing-world.md#n61-epidemics) | 🟨 First cut |
| Living world · S6 | [N62 Disasters](roadmap/living-world/stage-6-a-changing-world.md#n62-disasters) | 🟨 First cut |
| Living world · S6 | [N63 Exploration, roads and new settlements](roadmap/living-world/stage-6-a-changing-world.md#n63-exploration-roads-and-new-settlements) | 🟨 First cut |
| Living world · S6 | [N64 New kingdoms](roadmap/living-world/stage-6-a-changing-world.md#n64-new-kingdoms) | 🟨 First cut |
| Living world · S7 | [N65 The player's view](roadmap/living-world/stage-7-the-player-in-the-world.md#n65-the-players-view) | 🟨 First cut 2026-12-01: a Journal tab built only from what the player knows (news with who told it and how sure, people last known, places as last seen); a map of places visited or heard of |
| Living world · S7 | [N66 The player's own life](roadmap/living-world/stage-7-the-player-in-the-world.md#n66-the-players-own-life) | 🟨 First cut 2026-12-01: buy or rent an empty house, buy a workshop, hire hands who run it while the player travels; wages, the head's tax, skimming and leaving, eviction; a Life tab with the ledger and household |
| Living world · S7 | [N67 NPCs come to you, and reputation by place](roadmap/living-world/stage-7-the-player-in-the-world.md#n67-npcs-come-to-you-and-reputation-by-place) | 🟨 First cut 2026-12-01: reputation by place, weaker and later a road away; gates that turn the player away; a freed man's mother brings thanks, a gang sends someone to lie in wait |
| Living world · S7 | [N68 Legends, songs and the realm's history](roadmap/living-world/stage-7-the-player-in-the-world.md#n68-legends-songs-and-the-realms-history) | 🟨 First cut 2026-12-01: legends from the biggest news, songs by real innkeepers that drift as they spread, named eras, a chronicle (truth in the admin view, what's known in the game), place names, all in lore years later |
| Tooling | [T1–T15](roadmap/tooling/README.md) | 🟡 **T1–T4 core pieces built; T5 authoring check built (N11); T13 typed events and T14 voices built (Piper measured); T15 blind voice test built (N11.2)** |
| Game | [G1 Real game](roadmap/game/README.md#g1-connect-to-a-real-game) | ✅ Phaser 3 client in an npm-workspaces monorepo (`packages/server`, `packages/client`, `packages/shared`), request queue, typed events animated, latency hidden (`packages/server/tests/server.test.ts`, `uiVoice.test.ts`) |
| Game | [G2 Game feel](roadmap/game/README.md#g2-game-feel-and-guardrails) | 🟡 Partly done (filler lines on a slow first token added) |
| Game | [G3 Performance](roadmap/game/README.md#g3-performance-on-8-gb) | 🟡 Mostly done (first-token time and memory pressure now measured by `npm run bench:voice`) |
| Game | [G4 Ship](roadmap/game/README.md#g4-ship) | ⬜ |
| Game | [G5 A switchable client](roadmap/game/README.md#g5-a-switchable-client) | ✅ Built 2026-10-23 ([plan](roadmap/game/plans/g5-a-switchable-client.md), [protocol](protocol/README.md)) |
| Game | [G6 The look](roadmap/game/README.md#g6-the-look) | ✅ Built 2026-10-23 ([plan](roadmap/game/plans/g6-the-look.md)): pixel art, layers, roofs that fade, Light2D, atmosphere. No longer the main look (see G8); its 60 fps check was never done |
| Game | [G7 Isometric HD-2D](roadmap/game/README.md#g7-isometric-hd-2d) | ✅ Built 2026-11-03 ([plan](roadmap/game/plans/g7-isometric-hd2d.md)): a Three.js 2.5D view with height, upper floors and models. Set aside 2026-11-04 for full 3D (G8) |
| Game | [G8 The Unity client](roadmap/game/README.md#g8-the-unity-client) | ⏹️ Stopped 2026-11-26 (user). Was in progress from 2026-11-04: a Unity 6 URP desktop client (`unity/GardenOfEden`) that draws the server's frames and UI model; [art direction](roadmap/game/plans/g8-art-direction.md) written; the look is not there yet |
| Game | [G9 Characters](roadmap/game/README.md#g9-characters-face-and-body) | ⏹️ Stopped 2026-11-26 (user). Planned 2026-11-16 ([plan](roadmap/game/plans/g9-characters-face-body-plan.md)); work package 0 of 9 nearly done when stopped |
| Game | [G10 Regional building styles](roadmap/game/README.md#g10-regional-building-styles-the-web-views) | ✅ Built 2026-11-23 for the web views: a place is built the way its people build (its kingdom's culture, or another people's own way) with what its land gives; 16 new roof and wall materials (`tests/g8.test.ts`) |

## Setup

- **Machine:** M2 with 8 GB RAM. Plan for **one 3–4B model** loaded at a time.
- **Main model: `qwen3:4b-instruct`.** It was the only small model that used tools reliably. Results on the same scenarios:
  - **`qwen3:4b-instruct`:** 25/30, about 1.6 s per turn.
  - **`llama3.2`:** never spoke when tools were available, and gave items away.
  - **`qwen3:1.7b`:** never called a tool.
  - **`granite4:1b`:** one-word replies, and used *more* memory than the 4B model.
  - **Avoid plain `qwen3:4b`:** it always reasons first (about 40 s per reply), even with `think: false`.
- **Settings:** `num_ctx: 4096` (8192 cost 0.5 GB more for no gain), `think: false`, `keep_alive: 30m`, and warm-up with an *empty* message list. Generating a token to warm up leaked junk like ":end" into the first reply.
- **Avoid on 8 GB:** `llama3.1` (8B). It runs, but with a browser and the game open it swaps memory to disk and gets slow.
- **Voices:** the browser's own speech by default (no memory). Piper is optional: one voice model, ~270 MB, 0.1–0.6 s per sentence (T14). With the model, a browser and Piper open, the Mac swaps; close other apps first.
- **Library:** the official `ollama` npm package (`import ollama from "ollama"`). It talks to `http://localhost:11434`.

## Design rules

Every phase in every track follows these. They come from "Lessons learned" at the end.

1. **Code owns the numbers.** Every roll, price, timer, threshold and state change happens in `src/game/` or `src/npc/actions.ts`. The model only proposes; the game decides.
2. **The model gets words, not maths.** Turn numbers into labels in code ("badly wounded", "you can afford: …") before they reach the prompt.
3. **Gate tools and context by topic.** A new tool appears only on turns where it makes sense, and a new situation line only when it's relevant. Each one costs accuracy elsewhere.
4. **Offer, then confirm.** Anything that costs the player gold, items, time or freedom is an offer they accept or decline.
5. **Data before prompts.** A new behaviour should be a field in the NPC file and a rule in code. Prompt wording comes last.
6. **Measure every phase.** Each phase adds unit tests (fixed dice and fake model) and at least one `npm run bench` scenario, and must not drop existing pass rates.
7. **Content limits are rules too.** What the game allows (violence towards whom, romance, mature themes) is set in config and enforced in code, per NPC, before any feature that touches it. NPCs marked `minor` never get romance and follow the chosen combat rule. Decide this before writing a child NPC.

## What an NPC is made of

The target model. Each phase fills in part of it.

| Layer | Changes | Lives in | Example | Status |
|---|---|---|---|---|
| **Identity** | Never | NPC file | name, role, backstory, speech style, appearance | ✅ appearance and quirks (N4) |
| **Traits** | Slowly, from big events (N9) | NPC file + save | greed, temper, bravery, honesty, generosity, sociability, forgiveness (0–1) | ✅ (N1) |
| **Species and age** | Age grows daily | NPC file + save | human, 68 years old (elder): weaker body, slower learning; natural death possible | ✅ (N3.3) |
| **Abilities** | Slowly, by overcoming challenges (N9) | NPC file + save | attributes, skills, rank (G–SSS) up to a potential, titles, gear | ✅ ranks and titles (N3.3), gear (N8), skill trials and attribute milestones (N9) |
| **State** | Every turn | Save | mood, HP, gold, stock, job, offers | ✅ (saved: N2) |
| **Needs** | Every hour | Save | hunger, energy, money, materials | ✅ (N6) |
| **Knowledge** | Per event | World lore + save | what they know of the town, places and people, and how sure they are | ✅ lore scopes (N3.1); the player's name by gossip (N4.3); lore learned in play, rumours about each other (N7); lore the chronicle adds (N12) |
| **Memory** | Per event | Save | "the player insulted me on day 2", the player's name | ✅ importance that fades, recall by weight (N5), the name (N4.3), emotions (N5.3) |
| **Relationships** | Per event | Save | trust, fear, respect and affection towards the player and other NPCs | ✅ towards the player (N5, N5.6) and towards each other (N7) |
| **Health** | Per hour | Save | HP, MP, injuries, illness | ✅ HP and MP (N0), statuses (N8), injuries and illness (N8.1) |
| **Schedule** | Per day | NPC file | forge 6–18, inn 18–21, sleep | ✅ (N6) |
| **Reputation** | Per event | Save | how the town sees the player | ✅ titles (N3.3), the town's view from what people saw and heard, faction standing (N7) |

---

## Order and checkpoints

**The tracks, in order:**

1. **The NPC track (N0–N16), by stage:** ✅ all built.
    - **Stage 1: The core NPC:** N0 → N1 → N2 → N3
    - **Stage 2: Inner life:** N4 → N5
    - **Stage 3: Living together:** N6 → N7
    - **Stage 4: Action and growth:** N8 → N9 → N10
    - **Stage 5: A growing town:** N11 → N12
    - **Stage 6: The wider world:** N13 → N14 → N15 → N16
2. **The living world track (N17–N71), by stage:**
    - **First, the vertical slice:** N17 → N18 → N25 → N25a → N25b → N26 → N33 → N37 → N38 → N40 for the start town, its liege town and the road between; play it and revise this plan before going on. Then finish the stages:
    - **Stage 1: Foundations:** N17 → N18 → N19 → N20 → N21 → N22 → N23 → N24
    - **Playtest pack 1 (2026-10-24, before the rest):** N26F step 0b → N22 cut + speed budget + coin ledger → N26F → N26G → N26J (1–2) → N26H → N26I + N26J (3) → playtest 2
    - **Stage 2: Everyone lives:** N25 → N25a → N25b → N26 → N26F → N26G → N26H → N26I → N26J → N27 → N28 → N29 → N30 → N31 → N32 → N33 → N34 → N35 → N36
    - **Stage 3: NPCs choose:** N37 → N38 → N39 → N40 → N69 (after the pack; ✅ built 2026-11-02) → N41 → N42 → N43 → N44
    - **Stage 4: Society:** N45 → N46 → N47 → N48 → N49 → N50 → N51 → N52 → N53 (rules built 2026-11-03) → **N70 Society in play** (the catch-up, ✅ 2026-11-22)
    - **Stage 5: Power and conflict:** N54 → N55 (first cuts built) → N20 step 1 (causes on events) → N56 → N57 → N58 → N59 (first cuts built 2026-11-30) → N71 upkeep and neglect (first cut built 2026-11-30)
    - **Stage 6: A changing world:** N60 → N61 → N62 → N63 → N64
    - **Stage 7: The player in the world:** N65 → N66 → N67 → N68 (first cuts built 2026-12-01)
    Why this order: the admin view, storage, budgets and balance tests come before the world gets big; people must be real (Stage 2) before they can choose (Stage 3); society and conflict need choosers; the map grows once the people and powers on it are working; the player-facing phases come last, when there's the most to show.

**Alongside:**
- **Tooling:**
  - **T1–T4 any time, the sooner the better.** They make every later phase cheaper to test.
  - **T5, T7, T8, T11 and T12: now** (N1 is done).
  - **T9 after N2, T10 after N9.**
  - **T13 before G1, T14 after G1.** ✅ Both done with G1 (2026-10-11).
  - **T15 grows with every NPC phase.**
- **Game (2026-11-26):** the user stopped the Unity work (G8 and G9) on 2026-11-26; the simulation is the work in hand again. The 2026-11-04 decision (the look before more simulation: G8, G9, then clothes, buildings and land in the same style) no longer holds. The web client stays as the reference client and the admin page.
- **Game, earlier:** G1 can start after N2 and run in parallel with the NPC track. G2–G4 follow G1. ✅ G1 is done; next are the rest of G2 (barks, content settings, output clean-up) and G3's targets as a check.
  - **G5, then G6, then the 48-day year migration, before N40** (decided 2026-10-23): make the client switchable first, then the look, then [migration part A](roadmap/living-world/plans/migration-2026-10-23-one-year-ageless-player.md#part-a-one-48-day-year) (the 48-day clock, on its own commit), then go back to the living-world features. G5 and G6 change no rules or saves. ✅ Part A built 2026-10-23: `config.daysPerYear` is 48. ✅ N40 built 2026-10-23.

**At the end of every phase:** run `npm test`, `npm run bench` and `npm run test:live`. If a pass rate drops, fix it before moving on: gate the new tool or line (design rule 3), or reword it firmly (Lessons 4–6).

---

## Lessons learned (small local models)

Things the tests and benchmark showed. Each fix is in the code, with a comment explaining why.

1. **Rules in code, not in the prompt.**
   - Secrets left in the prompt leaked at trust 0.
   - The model got "can 50 gold buy a 40-gold sword?" wrong, so the answer is now worked out in code and handed to it.
2. **Every extra tool makes the model use the others less.**
   - Adding a second tool cut mood changes on insults from 10/10 to 3/10.
   - Showing `offer_to_buy` on every turn cut secret reveals from 5/5 to 1/5.
   - Tools are now only offered when the topic calls for them.
3. **Every extra line of context costs accuracy.** The player's pack, and later the tiered stock list, each cut secret reveals (to 4/10, then 0/10) until they were shown only on trade turns.
4. **Firm wording works:** "ALWAYS call this when …" fixed tools the model kept describing in words instead of calling (`change_mood`, `reveal_secret`, `offer_training`).
5. **Tool names matter:** `offer_quest` was only used when the player said "quest". Renamed `offer_job`, it worked for "work" too.
6. **Watch the wording of rules:** "Each message starts with a `<situation>` block" made the model write one into every reply. "…for you to read; never write one yourself" fixed it.
7. **The model speaks before the game answers.** Prices and terms it says before an offer is checked can be wrong, so that text is dropped and it says the real terms afterwards.
8. **Measure, don't guess:** most of these only showed up as a drop in a pass rate. Run `npm run bench` after every change.
9. **A nudge at the right moment beats a longer prompt (N4–N6).** With the N4–N6 lines in the situation block, Brena stopped calling `reveal_secret` at trust 80 (0/5); taking single lines out didn't bring it back, and taking several out did. What fixed it (8/8) was one line only when the player's words touch the secret: "They're asking about … call reveal_secret first." The same for a broken cover story: Hale came clean 1/3 → 5/5 once the tool's description said he'd been caught out.
10. **Lines mustn't contradict each other.** "You trust them deeply" next to "a stranger you've never met" muddled the model. When two facts pull opposite ways, code should pick the words.

**From the browser game and voices (G1, T14):**

11. **Measure memory the way the OS counts it.** On a Mac under pressure, `ps` RSS read 17 MB for a Piper server whose real footprint was 268 MB: most of its pages were compressed or swapped. `footprint -p <pid>` gives the real figure.
12. **Fill silence, don't just shorten it.** A "…" bubble at once, a filler line after 3 s, and speech from the first sentence cover most of a 3–4 s reply, without touching the model or the prompt.
13. **Check a library against the real thing.** Piper's HTTP server answers on `/synthesize`, not `/`, and needs the `[http]` extra; only running the real server showed it. Tests with fakes passed either way.
14. **npm doesn't pass Ctrl+C on.** A script that starts `npm run web` must stop the whole process group, or the game server keeps running after the script exits.

## Further reading

- Ollama API docs: https://github.com/ollama/ollama/blob/main/docs/api.md
- Ollama JS library: https://github.com/ollama/ollama-js
- Tool calling, streaming, and structured outputs (`format`) are the three features this project leans on most
- *Generative Agents* (Park et al., 2023): the memory/reflection/planning design that Phases 3–4 loosely follow
