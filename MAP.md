# Map of the codebase

What each part does, how the parts connect, and where to change things. Read this first, then open only the files it points to.

- For how to run it and what NPCs can do: [README.md](README.md). For what is built and what is next: [ROADMAP.md](ROADMAP.md). For why a system works the way it does: its plan in [roadmap/living-world/plans/](roadmap/living-world/plans) (files are named by N-number).
- Almost every source file opens with a comment saying what it does and which N-number it belongs to. This map stops at folders and key files; `head -15 <file>` tells you the rest.
- **Keep it true:** a change that adds, moves or removes a folder or a key file updates this page in the same pull request.

## The whole thing in one picture

One game server holds every rule and all state. Clients only draw what it sends and send back what the player wants. The language model writes words and proposes actions; code decides.

```mermaid
flowchart LR
  subgraph server["packages/server (the game)"]
    WS["view/<br>frames, panels, walking"]
    SRV["web/server.ts<br>act, move, tick, snapshot"]
    TOWN["game/town.ts<br>what happens around the player"]
    SIM["game/realm, people, society...<br>the world's day"]
    NPC["npc/<br>one talking NPC"]
    LLM["llm/<br>Ollama, Hermes, Claude"]
    DB[("store/, game/save.ts<br>world.db + world.json")]
    ADM["admin/"]
  end
  SHARED["packages/shared<br>protocol + code both sides run"]
  WEB["packages/client<br>browser game (2.5D and flat)"]
  U3D["unity/Eden3D<br>3D game"]
  APG["/admin page"]

  WEB <-->|"WebSocket /ws"| WS
  U3D <-->|"WebSocket /ws"| WS
  APG -->|"/api/admin/*"| ADM
  WS <--> SRV --> TOWN
  TOWN --> SIM
  TOWN --> NPC --> LLM
  SIM --> DB
  ADM -.->|reads| SIM
  SHARED -.- WS
  SHARED -.- WEB
```

## Top-level folders

| Folder | What it is |
|---|---|
| [`packages/server`](packages/server) | The game: rules, world simulation, NPC agents, saves, the server, the terminal game. By far the biggest part |
| [`packages/shared`](packages/shared) | The view protocol, and pure code the server and browser must work out the same way (crowds, land, plants, weather) |
| [`packages/client`](packages/client) | The browser game and the `/admin` page |
| [`unity/Eden3D`](unity/Eden3D) | **The current 3D game** (Unity 6, URP). A client like the browser one; holds no rules |
| [`unity/GardenOfEden`](unity/GardenOfEden) | The earlier Unity client, dropped. Kept for reference; don't build on it |
| [`protocol`](protocol) | The view protocol written down for other clients: [README](protocol/README.md), [how to write one](protocol/ADAPTERS.md), JSON Schema, recordings |
| [`art`](art) | The browser game's pixel art as text, packed by `npm run art` ([README](art/README.md)). `models3d/` is an older 3D trial that nothing uses |
| [`art3d`](art3d) | Blender characters and creatures for the **earlier** Unity client. `unity/Eden3D` has its own in `Tools/` |
| [`roadmap`](roadmap) | Stage files (what and status) and plans (how) |

## How things happen

### The player does something
1. The client sends an intent (`step`, `click`, `say`, `act`...) over `/ws`. All intents and messages are defined in [`shared/src/view/schema.ts`](packages/shared/src/view/schema.ts).
2. [`view/socket.ts`](packages/server/src/view/socket.ts) checks it; [`view/session.ts`](packages/server/src/view/session.ts) turns it into a game call through [`view/host.ts`](packages/server/src/view/host.ts), the only door between the view and the game.
3. [`web/server.ts`](packages/server/src/web/server.ts) runs it, one at a time ([`web/queue.ts`](packages/server/src/web/queue.ts)): `move`, `runTick`, or `act`, a long chain of `if (action === ...)`.
4. Rules run in `game/`, usually through [`game/town.ts`](packages/server/src/game/town.ts), which both the server and the terminal game ([`cli.ts`](packages/server/src/cli.ts)) use.
5. The new state goes back out as below.

### The player sees something
`snapshot()` in `web/server.ts` gathers the state → [`view/frame.ts`](packages/server/src/view/frame.ts) and [`view/world.ts`](packages/server/src/view/world.ts) build the frame (what to draw), [`view/ui.ts`](packages/server/src/view/ui.ts) builds the panels and every sentence → only what changed is sent → the client's mirror ([`core/mirror.ts`](packages/client/src/core/mirror.ts), or [`Net/Mirror.cs`](unity/Eden3D/Assets/Eden/Net/Mirror.cs) in Unity) → drawn.

What a town looks like today travels as `frame.map.locale`: each system's `view.ts` adds its part in [`view/locale.ts`](packages/server/src/view/locale.ts), and a module of the same subject in [`iso/`](packages/client/src/adapter/web/iso) draws it.

### An NPC talks
`say` → [`NpcAgent.respond`](packages/server/src/npc/NpcAgent.ts) → prompt from [`npc/persona.ts`](packages/server/src/npc/persona.ts) (who they are, plus a `<situation>` block of what is true now) → [`llm/`](packages/server/src/llm) → any tool the model calls is checked and carried out by [`npc/actions.ts`](packages/server/src/npc/actions.ts) → `town.consequences()` deals with witnesses, crimes and deaths. Sentences are spoken by [`voice/tts.ts`](packages/server/src/voice/tts.ts) (Piper) or the browser.

### A day passes
Order matters here, and each step has its own seeded dice.
1. **The realm's day:** `realmDay` in [`game/realm/day.ts`](packages/server/src/game/realm/day.ts): ageing, succession, economy, works, trade, offices, taxes, factions, director, raids, wars, beasts, dungeons, market. Then `societyRealmDay` in [`game/society/day.ts`](packages/server/src/game/society/day.ts) runs most later systems (N45 on), and mood comes last.
2. **The people's day:** `lifeDay` in [`game/people/world.ts`](packages/server/src/game/people/world.ts): journeys and moves, then each place in turn: births and deaths, reviews, chatter, gossip, choices, leisure, fields, justice, ambitions, then `societySiteDay`.
3. **The player's day:** `realmNights` in `game/town.ts` calls both, then what touches the player (sickness, their house, nemesis, letters).

Simulations and tests run steps 1 and 2 with `advanceWorld` (same file as `lifeDay`). A place left behind is brought up to date by `catchUp` there, which must stay in step with `lifeDay`.

**Within the day**, where the player is, `game/town.ts` runs hours and minutes: schedules ([`simulation.ts`](packages/server/src/game/simulation.ts), [`village.ts`](packages/server/src/game/village.ts)), what townsfolk are up to ([`occasions/`](packages/server/src/game/occasions)), and scenes that break out and can be joined ([`live/`](packages/server/src/game/live)). Where each townsperson stands at a given minute is worked out by `CrowdSim` in [`shared/src/crowd.ts`](packages/shared/src/crowd.ts).

### The model works in the background
[`director/background.ts`](packages/server/src/director/background.ts) queues low-priority calls (nightly chronicle, plans, summaries, stories) and stops when the player acts. Every call has a kind and a daily cap in [`budgets.ts`](packages/server/src/budgets.ts). [`game/master.ts`](packages/server/src/game/master.ts) picks NPCs to nudge once a day. The *code* director that pushes places and factions is [`game/realm/director.ts`](packages/server/src/game/realm/director.ts).

## Where the state lives

| What | Where |
|---|---|
| The realm: kingdoms, settlements, figures (named people), factions, wars, news | `Realm` in [`game/realm/types.ts`](packages/server/src/game/realm/types.ts); one object in memory, saved to the database |
| Each later system's own part of the realm | `realm.society.<name>`, made with `societyPart` ([`liveness/common.ts`](packages/server/src/game/liveness/common.ts)), typed in that system's `state.ts` or `model.ts` |
| Every townsperson, one row each | `people` table, [`store/peopleStore.ts`](packages/server/src/store/peopleStore.ts) |
| Relationships, knowledge, memories, jobs, fields, marks, cases and secrets | The other files in [`store/`](packages/server/src/store); tables in [`store/schema.ts`](packages/server/src/store/schema.ts) |
| Talking NPCs and the player | `world.json`, [`game/save.ts`](packages/server/src/game/save.ts); types in [`npc/types.ts`](packages/server/src/npc/types.ts) |
| What happened | The event log, [`game/events.ts`](packages/server/src/game/events.ts); realm news, [`game/realm/log.ts`](packages/server/src/game/realm/log.ts) |
| Kinds of things (creatures, crops, spells, games...) | JSON in [`data/`](packages/server/src/data) seeds a new world's catalog; after that the database is the truth ([`catalog/`](packages/server/src/catalog)) |
| Tunable numbers | `knob(...)` in the system that uses them, [`catalog/tuning.ts`](packages/server/src/catalog/tuning.ts); changed live in `/admin` |
| Settings and on/off switches | [`config.ts`](packages/server/src/config.ts), from environment variables |

There are three kinds of people: **talkers** (full NPC agents), **figures** (named, in the realm, don't talk) and **townsfolk** (rows). One person can move from one to the next; [`people/index.ts`](packages/server/src/game/people/index.ts) names them all the same way.

## Where to change things

| To change | Go to |
|---|---|
| What the model may do in a talk | A tool in `npc/actions.ts`; what they are told, `npc/persona.ts` and [`npc/living.ts`](packages/server/src/npc/living.ts) |
| Which model speaks | [`llm/index.ts`](packages/server/src/llm/index.ts), `config.ts`, `.env` |
| Something townsfolk choose to do | A file in [`choice/actions/`](packages/server/src/game/choice/actions) and a line in [`choice/registry.ts`](packages/server/src/game/choice/registry.ts); how likely it is, [`choice/weights.ts`](packages/server/src/game/choice/weights.ts) |
| Something the player can do | A society action: `societyAct` in [`society/player.ts`](packages/server/src/game/society/player.ts). Anything else: `act` in `web/server.ts`. Its button: `view/ui.ts` |
| A system of the world | Its folder below. Usual shape: `state.ts` or `model.ts` (what it keeps), `day.ts` or `week.ts` (what happens), `view.ts` (what shows), `player.ts` (the player's part), `bounds.ts` (long-run limits) |
| Add a system | A folder in that shape, a call in `society/day.ts`, a switch in `config.ts`, `heartbeats.ts` for the health board, a card in [`admin/society.ts`](packages/server/src/admin/society.ts), and how it shows (next row) |
| How a system shows in town | Its `view.ts` → `view/locale.ts`, typed in [`shared/src/view/shapes.ts`](packages/shared/src/view/shapes.ts) → a module in `iso/` hooked into [`IsoWorld.ts`](packages/client/src/adapter/web/iso/IsoWorld.ts). Its ground: [`shared/src/view/stage.ts`](packages/shared/src/view/stage.ts). Who stands in it: [`view/cast.ts`](packages/server/src/view/cast.ts), real people only |
| What is sent to clients | `shared/src/view/schema.ts`, then `npm run schema`, then [`Net/Frame.cs`](unity/Eden3D/Assets/Eden/Net/Frame.cs) by hand |
| How people move and look in the browser | `iso/walk.ts`, `iso/actors.ts`, `iso/dress.ts` (clothes), `iso/gear.ts` (held things) |
| Town maps and buildings | [`web/sites.ts`](packages/server/src/web/sites.ts), `web/districtLayout.ts`, `web/streets.ts`, `web/outgrow.ts`; building looks, `shared/src/view/styles.ts` and `shapes.ts` |
| The open land and roads | [`shared/src/road/`](packages/shared/src/road) (the land itself), [`game/road/`](packages/server/src/game/road) (who and what is on it) |
| Hills and slopes | [`view/height.ts`](packages/server/src/view/height.ts): `height` for every client, `relief` (taller) for the 3D one. Only for drawing, no rule reads it |
| What people do and hold in 3D | [`view/act.ts`](packages/server/src/view/act.ts) says which move, whose weapon and what it is like (`look.act`, `look.make`); `World/Acts.cs`, `Held.cs`, `Grip.cs` and `Finish.cs` show it. Models to add: [`Resources/Eden/Held`](unity/Eden3D/Assets/Eden/Resources/Eden/Held/README.md) |
| Where people work: anvils, benches, tables, looms, counters | [`view/stands.ts`](packages/server/src/view/stands.ts) gives each place its stands for the day and puts workers at them (`frame.stands`, `actor.at`); drawn by [`World/Stands.cs`](unity/Eden3D/Assets/Eden/World/Stands.cs) and [`iso/stands.ts`](packages/client/src/adapter/web/iso/stands.ts). Doorways are kept clear by [`view/doors.ts`](packages/server/src/view/doors.ts) |
| Rock, marble, statues and ivy in 3D | [`Tools/world/make.py`](unity/Eden3D/Tools/world/make.py), which writes the models and pictures; where they stand, `World/Crags.cs` and `Works.cs` |
| Kinds of country (desert, snow, hills, marsh…) | [`shared/src/land/lands.ts`](packages/shared/src/land/lands.ts): the list and what is true of each; which places of a new world get the later ones, [`realm/lands.ts`](packages/server/src/game/realm/lands.ts). Tables by land elsewhere are found by searching for `lakeland` |
| Plants | [`floraKinds.ts`](packages/shared/src/nature/floraKinds.ts), then `npm run flora` to copy it to Unity |
| How a kind of land looks (grass, soil, rock, butterflies) | [`landLooks.ts`](packages/shared/src/nature/landLooks.ts), then `npm run flora`. Snow, ash and other grounds: [`Lands.cs`](unity/Eden3D/Assets/Eden/World/Lands.cs) in Unity, [`iso/skin.ts`](packages/client/src/adapter/web/iso/skin.ts) in the web view |
| Yards, lanes, markets, dirt | What there is: [`propKinds.ts`](packages/shared/src/view/propKinds.ts), then `npm run props` to copy it to Unity. Where it stands: [`dressing.ts`](packages/shared/src/view/dressing.ts) |
| How houses are built by people and land | [`styles.ts`](packages/shared/src/view/styles.ts), [`shapes.ts`](packages/shared/src/view/shapes.ts) and [`houses.ts`](packages/shared/src/view/houses.ts); in 3D, `World/Houses.cs` |
| Creatures | `data/creatures/` (stats), `data/peoples/` (body and mind), `data/wild/kinds/` (where they live); `npm run check-npcs` checks the files |
| Kinds of person | A template in `data/templates/`, mapped in [`realm/notables.ts`](packages/server/src/game/realm/notables.ts) or [`realm/townsfolk.ts`](packages/server/src/game/realm/townsfolk.ts) |
| Pixel art | `art/sprites/*.txt`, then `npm run art`; ids in `shared/src/view/art.ts`, mapped in [`adapter/web/art.ts`](packages/client/src/adapter/web/art.ts) |
| A table in the database | A new migration at the end of `MIGRATIONS` in `store/schema.ts`, and `TABLES` if it is world state |
| The admin page | Data in [`server/src/admin/`](packages/server/src/admin), routes in [`web/routes/admin.ts`](packages/server/src/web/routes/admin.ts), tabs in [`client/src/admin/views/`](packages/client/src/admin/views) |

## The server's folders (`packages/server/src`)

| Folder | What it does |
|---|---|
| `npc/` | One talking NPC: turn loop, prompt, tools, memory, feelings, traits, secrets, growth. `depth/` writes a new talker's story, `review/` changes them as life goes on |
| `llm/` | Model providers behind one interface (`provider.ts`), with budgets |
| `director/` | Model work done in the background, and the checks on what it proposes |
| `game/` | Every rule of the world (next section) |
| `view/` | What a client is sent; `known/` holds what only the player knows |
| `web/` | The server, routes, and town map generation |
| `admin/` | What `/admin` shows, one file per card. Read-only except for time, steering, tuning and the catalog |
| `store/` | SQLite tables, one class per table; export and import; the save lock |
| `catalog/`, `data/` | Kinds of things and tuning (above) |
| `balance/` | Long-run limits a world must stay inside, and the runner that checks them |
| `metrics/`, `budgets.ts` | Timings, and the limits on time and model calls |
| `voice/`, `world/` | Piper speech; species, starting player, display names |

## The game's systems (`packages/server/src/game`)

Loose files here are mostly rules of one NPC or the player: talk, trade, quests, fights, health, gear, crime, family. The two hubs are `town.ts` and `events.ts`; [`dice.ts`](packages/server/src/game/dice.ts) has the seeded dice everything uses.

**The realm and its people**

| Folder | What it does |
|---|---|
| `realm/` | Kingdoms, settlements, economy, taxes, factions, treaties and wars, beasts, director, news; making a realm and its townsfolk |
| `people/` | A townsperson's day and life: births, deaths, moves, memories, traits, conditions |
| `lifecourse/`, `kin/` | Mourning, wounds, old age, the poor; inheritance, feuds, affairs |
| `ambition/`, `dreams/`, `rivals/`, `mind/` | What people want from life, chase, compete over, and carry inside |
| `choice/` | The scored menu of what people do |
| `chatter/`, `gossip/`, `shaping/`, `reports/` | How they treat each other; news and rumours, true, planted or mistaken |
| `occasions/`, `live/` | What today asks of a place's people; scenes going on right now |

**Money, work and things**

| Folder | What it does |
|---|---|
| `trade/`, `market/`, `boardjobs/` | Goods and prices; the shared job board and adventurers; cures, rescues and errands on it |
| `estates/`, `office/`, `roles/` | Purses, rent, debts and class; posts, treasuries and renown; guild members' real jobs |
| `works/`, `upkeep/`, `supply/` | Building and defences; how well streets are kept; wear, fuel, lamp oil, fodder |
| `fine/` | Fine shops of towns and cities, and what the player can do at the baths, the theatre and the hospice (N135) |
| `farm/`, `husbandry/`, `table/` | Fields; animals, pests and climate; eating places and larders |
| `items/`, `arms/` | Items with a history; weapon types smiths and the player invent (`design.ts` holds the base types and materials) |

**Power, law and faith**

| Folder | What it does |
|---|---|
| `rule/`, `kingdoms/`, `statecraft/` | Forms of rule and succession; new kingdoms; envoys, plots, sieges, edicts |
| `war/`, `unrest/` | Armies on the ground; uprisings, runaways, the player's own faction |
| `law/`, `justice/`, `thieves/`, `gangs/`, `secrets/` | Trials and sentences; gaol, rackets, outlaws; thieves' guilds; gangs; spies and blackmail |
| `faith/`, `devotion/`, `magic/`, `culture/`, `peoples/` | Creeds and church power; saints, clergy, witch hunts; spells and mages; languages and customs; elves, orcs, dragons |
| `pleas/` | Asking for help up the chain of authority |

**The land**

| Folder | What it does |
|---|---|
| `road/` | The open world: walking, journeys, encounters, camps, the player's own map |
| `nature/`, `ecology/`, `wild/`, `tribes/` | Plants and animals near the player; stocks per region; tracked herds, packs and deposits; monster tribes |
| `seasons/`, `disaster/`, `epidemic/` | Weather years; fire, flood, drought, mine falls; sickness |
| `explore/`, `founding/` | Expeditions and new settlements |
| `town/`, `interior/`, `marks/` | Gates and districts; inside buildings (a room is as big as its building, `shared/src/interior/generate.ts`); what an event leaves on the map |

**The player and the story**

| Folder | What it does |
|---|---|
| `society/` | The hooks that run most systems (`day.ts`) and what the player can do in them (`player.ts`, `deeds.ts`) |
| `body/`, `life/`, `time/` | Hunger and rest; the player's house and business; waiting and skipping time |
| `known/`, `follow/`, `repute/`, `setback/` | What the player knows; following people and letters; their name abroad; what happens instead of death |
| `firsthour/`, `nemesis/`, `leisure/`, `feasts/`, `learning/`, `commons/` | The opening; a sworn enemy; games and tournaments; festivals; schools, books and healers; neighbours and street life |
| `stories/`, `legends/`, `chronicle/`, `mood/` | Cause links and stories; songs and history; the daily record; how a place feels |
| `invent/`, `share/`, `liveness/` | New kinds made in play; snapshots and replay; what the weekly systems share |

## The clients

**Browser** ([`packages/client/src`](packages/client/src)): `core/` is the connection and mirror, with no drawing. [`adapter/web/main.ts`](packages/client/src/adapter/web/main.ts) starts the game: `iso/` is the 2.5D Three.js view (the default), `world/` the flat Phaser view, `panels.ts` the panels, `voice/` speech, `flora/` plants, `chart.ts` the player's map. `adapter/canvas/` is the smallest possible client. `admin/` is the `/admin` page.

**3D** ([`unity/Eden3D`](unity/Eden3D), [README](unity/Eden3D/README.md)): in `Assets/Eden`:

| Where | What it does |
|---|---|
| `Net/` | Connection and mirror, a hand-kept copy of the protocol in C# |
| `World/Eden.cs` | Runs everything; plays a recording when there is no server |
| `World/Land.cs`, `Layout.cs`, `Works.cs` | What stands where; `Works` adds columns, statues, fountains, ivy, flags and lanterns (no Unity types, so it runs outside Unity) |
| `World/Ground.cs`, `Crags.cs`, `Kit.cs`, `Flora*.cs` | Land and water, cliffs and waterfalls, town, plants |
| `World/Footing.cs` | What the player stands on: rocks as ground (the server does not know of them), jumping, climbing. Walking round things is `Slide` in `Eden.cs` |
| `World/Rooms.cs`, `Stuff.cs`, `Doors.cs`, `Shape.cs`, `Carve.cs` | The room you are in, its furniture, doors that swing, the builder of simple shapes they use, and what cuts everything outdoors off at the room's wall |
| `World/Scenes*.cs` | What goes on in a place (feasts, sieges, courts, sites, boats, herds, camps, fires), from `map.locale`, `stage` and `marks`. Props only: the people in them are real ones the server sends there |
| `World/Marks.cs`, `Behind.cs` | Cracks, rain streaks, grime, moss, stains and puddles laid over walls and streets (`EdenMark.shader`); what is not drawn because a house stands in front of it |
| `World/Day.cs`, `Heaven.cs`, `Glow.cs`, `Near.cs`, `Film.cs` | Sun, rain and lamps by the hour; the colours of sun and sky worked out from the air; light thrown back by ground and walls; shade and light between things that stand close; clouds, sunbeams, mist and the lens |
| `Tools/surfaces/make.py` | Makes the pictures of stone, wood, plaster, roofs and ground, with their bumps, hollows, shine and height |
| `World/Folk.cs`, `Person.cs`, `Faces.cs`, `Creature.cs`, `Rig.cs` | Who is in view, their bodies, faces and moves |
| `World/Acts.cs`, `Held.cs`, `Grip.cs` | What each person is doing, what they hold, and hands closing round it (from `server/src/view/act.ts`; moves made in `Tools/moves/`) |
| `World/Stands.cs` | The things people work and sit at outdoors, where the server says each one is |
| `Screens/` | The screens (UI Toolkit in code): `Front`, `Talk`, `Book` (menu and pack), `Ask` (dialogs), `Maps`. Made and given their keys by `World/Hud.cs`; styles and fonts in `Resources/Eden/Screens/`. Words and buttons come from the server's [`view/ui.ts`](packages/server/src/view/ui.ts), what a thing is from [`view/itemLook.ts`](packages/server/src/view/itemLook.ts) |
| `Resources/Eden/` | Baked models, textures and shaders. Models are made by [`Tools/`](unity/Eden3D/Tools) ([how](unity/Eden3D/Tools/README.md)), not edited by hand |
| `Tools/villager/` | How the painted people of every folk, giants, undead and all kinds of creature are made |

## Tests, scripts and CI

- Tests: [`packages/server/tests`](packages/server/tests), named by N-number (`n105.test.ts`) or subject; a few in `client/tests` and `shared/tests`. Start from a ready-made world with `worldAt(seed, day)` ([`worlds.ts`](packages/server/tests/worlds.ts)); long runs go in `longOnly` ([`long.ts`](packages/server/tests/long.ts)). Fakes are in [`helpers.ts`](packages/server/tests/helpers.ts).
- Scripts: [`packages/server/scripts`](packages/server/scripts); every `npm run` command is in [`package.json`](package.json).
- CI: [`ci.yml`](.github/workflows/ci.yml) on each pull request and push to main (typecheck, data check, build, quick tests); [`nightly.yml`](.github/workflows/nightly.yml) for years-long balance runs. CI does not build or check the Unity projects.
- Made by a command, so never edit by hand: `protocol/schema/` (`npm run schema`), the packed art and `shared/src/view/templates.json` (`npm run art`), Unity's `flora.bytes` and `lands.bytes` (`npm run flora`), the plants in Unity's recorded minute (`npm run recording`). Tests fail when they are out of date.
- Made by a command, so never edit by hand: `protocol/schema/` (`npm run schema`), the packed art and `shared/src/view/templates.json` (`npm run art`), Unity's `flora.bytes` (`npm run flora`) and `props.bytes` (`npm run props`). Tests fail when they are out of date.

## Rules that are easy to break

- **Same seed, same world.** Roll with `streamFor` or `unitFor` from `dice.ts`; no `Math.random` or `Date.now` in the simulation; sort by id where order matters.
- **Clients hold no rules.** If it is true or allowed, the server says so.
- **Everyone is a real person** with an id. Take people for an event from [`realm/crowd.ts`](packages/server/src/game/realm/crowd.ts); never invent or draw stand-ins.
- **Coin moves, it isn't made.** Use `transfer` in [`realm/ledger.ts`](packages/server/src/game/realm/ledger.ts).
- **A place caught up later must match one lived daily**, so a place's day reads only its own rows and that day's stored conditions.

The full list, with reasons: [plans README](roadmap/living-world/plans/README.md).

## On its way (2026-12-24)

Not in `main` yet; each updates this page or this section when it merges.

- Nothing at the moment.
