[← Plans](README.md) · [Stage 6: N79](../stage-6-a-changing-world.md#n79-a-full-and-tracked-wild) · builds on [N60](n60-ecology.md), [N54](n54-peoples-and-monsters.md), [N28](n28-fauna-and-flora.md)

# N79 plan: A full and tracked wild

**In one line:** the land between the places fills up and everything in it is counted where it lives: the whole map is cut into **land cells**, each holding named **herds** of game, **waters** of fish, **stands** of trees by species, **patches** of herbs by species and **deposits** of stone, clay, ore and salt that get used up; everything that hunts or raids (wolf packs, bears, goblin and orc warbands with their shamans, kobold clutches, hobgoblin chiefs, skeleton hosts, serpents, unicorns and wyverns) lives in a **band** of beast rows with ids and a home, breeds or rises, dies of something, and goes out to hunt and raid for reasons the news can name.

**Read first:** [plans README](README.md) sections 2, 9, 17, 21 (nobody made up). Builds on N60 (regions, stocks, deposits, prospectors), N13.6 and N26F decision 14 (packs as beast rows, `beastFromPack`), N54 (peoples, warrens, the dragon's kobolds, `living` in `data/peoples`), N55 (war graves), N51 (rogue mages, peoples' magic), N61 (`herbDemand`), N62 (fire, drought), N63 (finds, prospectors, new hamlets), N30 (seasons and fields), N71 (upkeep) and the board jobs (bounties, rescues). Rule from 2026-12-01: everyone who acts has an id.

## What exists (audit, 2026-12-10)

**Creatures.**
- **Packs** (`realm/wilds.ts`, `realm/beasts.ts`, `store/beastStore.ts`): only four kinds, set once at world making (`realm/generate.ts`: wolves in forest and valley, bears in hills, boars on plains, spiders in marsh), one pack beside a place, never beside a city or capital, and 45% of places get none. Every beast in a pack is a row with an id, a mother, wounds and kills; heroes are named. This is the pattern to grow.
- **Peoples** (`peoples/generate.ts`, `data/peoples/*.json`): goblins, kobolds, hobgoblins, orcs, gnolls, harpies, lizardfolk, giants and the rest exist, but each settled or hive people gets **one** home in the whole realm, and the solitary ones (troll, ogre, minotaur) one great beast each. With some 20,000 people across the map, the player almost never meets them in the wild. There are no wild warbands of any people and no shamans as a role.
- **Creature templates** (`data/creatures/`, 27 of them) already give goblin, kobold, hobgoblin, gnoll, ogre, troll, harpy, centaur, minotaur, dragon, spider, wolf, bear, boar, deer, fox fight stats. **No undead** anywhere in the code (no skeleton, ghoul or wight), **no mystical creatures** besides the dragon, centaur and harpy, **no serpents** beyond adders and grass snakes, **no orc** creature template.
- **Light wildlife** (`nature/wild.ts`, `data/species/animals`, 49 species including red and roe deer, lynx, wild goat, otter, seal, pike, trout, salmon, eel, carp, herring): drawn near the player by a pure function and **never saved**. The N60 stocks only scale how many are drawn.
- **N60 stocks** (`ecology/model.ts`): one number per group per place (`deer`, `small_game`, `fish`, `boar`, `wolves`, `bears`, `foxes`, `timber`, `herbs`). Fish are one number with no species. Wild regions exist only once the player draws on one; the packs never live in them.
- **Dungeons** keep a `danger` number, not the things inside.

**Resources.**
- **Ore**: one deposit per place with a mine (`Deposit`), drawn down by mine level, prospectors when low, closed when empty. N63 finds (`explore/model.ts`) can be ore, timber, peat, salt, herbs, fish or a dungeon; only ore finds become deposits, and a find's finder is words, not an id.
- **No stone, clay, sand, soil, coal, other metals or gems.** Buildings cost coin only. Fields have no soil that tires.

**Plants.**
- `timber` and `herbs` are single numbers per place. 45 plant species exist as data (oak, ash, birch, hazel, willow, rowan, elder, hawthorn, comfrey, yarrow, feverfew, mandrake, kingsroot and more), placed near the player by a pure function; only the player's own gathered patches are remembered. N61's `herbDemand` raises herb prices in an outbreak but takes from no actual plant.

**Scale.** The realm map is 1,000 × 700 units (about 93,000 × 65,000 tiles). Three human kingdoms make about 40 places, the peoples about 15 more, and waystations the rest, so roughly 100 places whose land reaches a day's walk (`CATCHMENT`, 1,800 tiles). The rest of the map, more than four fifths of it, is wild and holds nothing today. `realmDayMs` is budgeted at 2,000 ms.

## Decisions made in this plan

### The land is cells

1. **Land cells.** The map is a grid of cells of `WILD_CELL` chunks (2,048 tiles, about a third of a day's walk across): about **1,470 cells**, minus open sea. Every cell is made at world making (or on the first day of N79 for an old save), with its terrain mix, rivers, lakes and coast from the road data, its features (peaks, caves, deep forest, barrows, ruins, war graves, a dragon's lair) and its **owner**: the place whose catchment covers it, or none. N60's place region becomes the **sum of the cells it covers**, so every caller of `regionOf`, `abundanceAt`, `take` and `playerTake` keeps working, and its old totals (`deer`, `timber`) are read from the cells. Wild regions stop being made lazily.
2. **What is tracked, and how finely.** Everything is tracked, at the grain that fits what it does:
   - **Bands (rows):** anything that acts on people or places: hunts them, raids, guards a lair, can be fought or named. Every member is a beast row with an id (the existing `BeastStore`), the band has an id, a kind, a home cell and a lair. This generalises `Pack`.
   - **Herds (named counts):** game that is hunted but does not act: deer, roe, elk, boar sounders, wild goats, aurochs, hares as warrens, game birds as coveys. A herd has an id, a species, a home cell, its count split by young, does and stags (or sows, boars), and its own history (born, starved, eaten by band X, hunted by person Y). A beast of a herd becomes a row only when someone meets it alone or it does something worth a name (a white stag, a great boar that kills a hunter), through the same path as `beastFromPack`. Who took from a herd is always an id.
   - **Waters (named counts):** each river reach, lake, marsh pool and stretch of coast in a cell is a water with its fish by species (trout, salmon, pike, eel, carp, herring, cod, sturgeon, crayfish, oysters) and whoever fishes it.
   - **Stands and patches (named counts):** each cell has its tree stands by species and age (oak, ash, beech, birch, pine, yew, willow, alder, hazel coppice, rowan, elder, hawthorn) and its herb patches by species (comfrey, yarrow, feverfew, sage, thyme, nettle, mandrake, kingsroot, foxglove, nightshade and the rest of `data/species/plants`), each with an id.
   - **Deposits (named counts):** each body of stone, clay, sand, peat, coal, ore or salt in a cell, with what is known of it and what is left.
   - **Light life** (songbirds, squirrels, frogs, insects) stays drawn by the pure function: it acts on nobody and is never taken in numbers. It reads its cell's stands and waters, so a felled wood falls quiet. This is the one thing not counted, and it is said so in the admin.
3. **Storage.** Cells live in a new SQLite table `land` (one row a cell: compact JSON of its herds, waters, stands, patches, deposits; written only when dirty, like the people store). Bands stay in `realm.packs` (renamed in code to bands, keeping the saved key) with members in `beasts`. Old saves are filled in on the first day: each N60 stock is split into herds and stands in the cells it covers, so totals carry over.

### The creature roster

4. **Roster as data.** Each kind is a file: the `data/peoples` body and temperament it already has (or a new one), a `data/creatures` fight template, and a new `wild` block: where it lives, how it is grouped (herd, band, lone), breeding, food, what it hunts or raids, what it leaves (pelts, tusks, scales, bones, ectoplasm, horn). Adding a creature is adding files, checked by `npm run check-npcs`. The first roster:

| Group | Kinds | Lives in | Grouping |
|---|---|---|---|
| Game | red deer, roe deer, elk, wild boar, wild goat, aurochs, hare, rabbit warren, partridge and pheasant coveys | forest, valley, hills, plains by kind | herds |
| Predators | wolf, brown bear, lynx, fox, wildcat, eagle | forest, hills, peaks | packs, lone bands |
| Fish and water | trout, salmon, pike, eel, carp, perch, crayfish (rivers, lakes); herring, cod, mackerel, oysters, seals (coast) | waters | waters (counts); seals and otters as herds |
| Serpents | adder, grass snake (light), giant marsh serpent, river wyrm, sea serpent | marsh, deep rivers, open coast | lone bands |
| Monsters of the peoples | goblin warband (with a shaman, often led by a hobgoblin), kobold clutch (serves a dragon), orc warband (with a shaman), hobgoblin war party, gnoll pack, bugbear, ogre, troll | hills and caves (goblins, kobolds), wild borders of the orc kingdom, plains (gnolls), crossings (trolls) | bands; their members are rows of that people |
| Undead | skeletons, ghouls, a wight or barrow lord leading them | barrows, old battlefields and N55 war graves left unburied, plague pits, ruins, deep dungeons | hosts (bands) that do not breed |
| Mystical | unicorn, griffon, wyvern, basilisk, will-o'-the-wisp, kelpie, black dog, dryad (bound to an old oak stand), giant spider | deep old forest, high peaks, marsh, lakes, old woods | lone or pair bands, few in the realm |

   Folklore kinds only; the names, looks and rules are the game's own.
5. **Shamans and chiefs are roles in a band**, not kinds: a goblin or orc band rolls a shaman (casts with N51's peoples' magic: heals the band, curses a hunter, calls fog for a raid) and a chief (the strongest grown member, or a hobgoblin over goblins). They are the members `beastFromPack` names first. Killing the shaman makes a band timid for a season; killing the chief splits it or makes it leaderless.
6. **Wild bands answer to their people.** Goblin, kobold, orc and gnoll bands come from their people's homes (N54) and their cells nearby: a warren that grows past its land sends a band out (N54 Part C's `raid` intent sends a real band, not a number), a band that settles a new cave can become a new warren (a new N13 settlement of that people, as N63 makes hamlets). Outcast orc bands also form when the orc kingdom loses a war or a chief loses a fight for rule (N77). So the single warren of today becomes a spread of homes and bands over the hills.

### Where they live

7. **Fit by cell.** Each kind has a score for a cell from its terrain share, features and neighbours (deer need forest edge and grass, trout need clear rivers, a basilisk needs dry rock and caves, a unicorn needs old forest far from people, undead need a grave or barrow). World making seeds each cell to a share of its capacity from the seed (`unitFor(seed, "wild", cell, kind)`), so the same seed makes the same wild. Bands avoid cells owned by places in proportion to the place's size (no wolf pack beside the capital's walls, but a goblin band may sit in the hills behind a village).
8. **Rough numbers at the realm's scale** (first targets, tuned by the bounds below): about **3,500 herds** (some 50,000 head of game), **1,500 waters**, **900 bands** (about 450 predator packs and lone beasts, 250 monster bands, 50 undead hosts, 40 serpents, 30 mystical creatures, the rest giant spiders and solitary peoples) holding about **7,000 beast rows**, about **12,000 stands and patches** and about **3,000 deposits**, most of them not yet found.

### How they breed and die

9. **Herds** breed in their season (N30) toward their cell's capacity, which comes from its stands (browse and mast) and its grazing; they lose to winter, age, predators (a named band's kill comes off a named herd), hunters (a named person's take) and fire. A herd past its cell's capacity splits and the young half moves to the best free neighbour cell; one too small joins another of its kind. The N60 predator and prey equations stay, run per cell and summed, so the tuned cycles hold.
10. **Bands** age by their kind's life (`data/peoples` body: adult, elder and greatest age). Beasts breed in season into the band (rows born with a mother, as now); monster bands grow by births in their warren and by joiners sent from it; a band past its cap with two named members splits (as packs do). They die by age, hunger (no prey in reach), wounds, people (hunters, bounties, the watch, armies, the player), other bands (wolves against a bear, orcs against goblins) and disease (N61 may add animal sickness later).
11. **Undead don't breed; they rise and crumble.** A host rises from a source: unburied war dead (N55 war graves left unburied for a season), a looted or cursed barrow, a plague pit (N61), a rogue necromancer (N51 rogue mages; the host follows that figure), or a deep dungeon past its spill. Each risen member is a row, and when it comes from a named dead person, the row says whose bones it is (the row keeps the dead person's id, so a widow can hear her husband walks). A host crumbles by a share a season unless its source still feeds it; consecrating the graves (N74 clergy service), burying the dead or killing the necromancer ends the source.
12. **Mystical creatures are few and fixed.** Each has a realm-wide count from the seed (one to four of a kind), lives long and breeds rarely (a new one only when one dies and its home still fits). Their deaths matter: a slain unicorn leaves its old forest's herb patches weaker for years and is a crime under most faiths (N74 law); a wyvern's death frees the peaks for goats again.

### How they hunt and raid

13. **Hunting is a draw on named herds.** Each day a predator band takes from the herds in its home cell and its neighbours by its need; when prey is short the band ranges further, and then turns to flocks and people. This is N60's hunger, now per cell, with every kill tied to a band and a herd.
14. **Raiding is a choice with a reason.** A band chooses once a day from what it wants (food, loot, captives, revenge, its people's order, its master's order) and what it fears (the place's walls, watch and garrison against its own strength, N13's `fight` sides). Targets: a herd or flock, a farm or field (N26G), a road (it becomes a road hostile, as packs and gangs are now in `road/hostiles.ts`), a caravan, a hamlet or village (an attack that kills or takes named townsfolk rows), another band or a people's home. Raids write news with the band's name and its leader's name, put a bounty or rescue on the board (board jobs), and leave signs the player can track to the lair.
15. **Lairs and loot.** A band keeps what it takes (coin, goods, captives as named rows) at its lair. Clearing a lair returns real things to real owners (N43 items with a history). A dungeon's `danger` becomes the bands that live in it: delving fights them, and the spill is a band leaving.

### Resources that get used up

16. **Deposits by kind:** building stone (granite, limestone, slate), clay, sand, peat, coal, iron, copper, tin, lead, silver, gold, salt, gems, and the magical ones N51 already has (as deposits so they can run out). Each has a size, a quality, a depth and whether it is known. Rocky hills hold stone and ore, valleys and riversides clay and sand, marsh peat, coasts salt. A cell's deposits are fixed from the seed; most start unknown.
17. **Who works them.** A place's mine works its known ore deposits in its cells (the N60 `Deposit` becomes one of these), a quarry its stone, a clay pit its clay (two new building kinds, levels like the mine). Building and repair (N71 upkeep, N26H buildings) cost **stone, timber and clay** from the place's own cells where it has them, bought in at a higher price where it doesn't, so a place in clay country builds in brick and a place in the hills in stone (this also feeds the regional styles of G8 later). When a deposit runs low the prospectors go out (N60 decision 7, N63), and what they find is a real deposit in a real cell with an id for its finder.
18. **Soil.** Every field (N26G) has a soil record: fertility 0 to 1, drawn down by each harvest by crop, rebuilt by fallow, manure (from the place's herds) and marl or lime (a deposit). Tired soil yields less (N30's harvest). This is the "dirt" of the world: it is tracked per field, not per tile.

### Plants that grow and get harvested

19. **Stands.** A stand is a species, an area and an age class (young, grown, old, ancient). It grows each year by its species' rate, seeds into cleared ground nearby, and is cut by woodcutters by what the place needs: oak and pine for building, ash for tools and spears, yew for bows, willow and hazel for baskets and hurdles, any for fuel. Cutting an old stand takes decades to come back. Fire (N62) burns stands, and the burnt ground comes back as birch and bramble first. A cell's tree density for the browser is read from its stands (N60 decision 8 holds).
20. **Patches.** A herb patch is a species with a count of plants and a potency, following its species' calendar (bud, flower, fruit, dormant). Herbalists, healers and the player pick from named patches; picked plants regrow by `regrowDays`. N61's `herbDemand` now takes from the patches round the sick place, so an outbreak can strip the comfrey and feverfew for miles, raise prices for real, and send gatherers into the wild cells where bands live. Rare herbs (mandrake, kingsroot) sit in a few patches in the realm and are worth an expedition.
21. **The player reads the same records.** Hunting, fishing, gathering, logging and tracking near the player draw their animals and plants from the cell's herds, waters, stands and patches (the pure function places them; how many and which come from the records). What the player takes comes off the named record. The bestiary and herbarium say where a kind is known to live.

### Speed and the realm's scale

22. **Budget:** N79's whole day (cells, herds, bands, raids, stands, patches, deposits) adds at most **150 ms** to the realm day's p95 at full scale (the realm day's budget is 2,000 ms), and the save grows by at most **2 MB**. How:
   - Cells far from every place and from the player (owned by nobody and not next to an owned cell) step **once every 7 days** with the week's rates, on a day set by the cell's hash so the work is spread; the result is the same as seven daily steps within the bounds' tolerance (tested).
   - Herds, waters, stands and patches are numbers in typed arrays per cell during the day and JSON only when saved; the day is one pass over 1,470 cells.
   - Bands decide once a day; only bands with something to do (hungry, ordered, in reach of a target) run the costly choice. Rows are synced only for bands whose log changed (as `syncBeasts` does now).
   - Lazy places (N25) keep their own rules: a band's raid on a lazy place catches it up first (as `fromCrowd` does).
   - `bench` gets an N79 case; `sim:realm --check` fails if the budget is passed.

### When the world runs low: the director renews it

24. **Renewal pushes (asked for by the user, 2026-12-10).** The realm director (N72) watches the wild's totals beside its other crises: game, fish, timber, herbs, each deposit kind, and each roster kind's living count, as a share of the realm's capacity. When one falls below a **low line** (game or fish under 30% of capacity, a roster kind under a quarter of its start, a building resource with fewer than two known deposits left in a kingdom, healing herbs stripped round a sick place), the director may spend a push on renewal, and always does when it falls below a **doom line** (under 10%, or a kind down to its last band). Renewal always has a cause the world can tell, never a number set from nowhere:
   - **Game and fish:** herds and shoals wander in from beyond the realm's edge into the emptiest wild cells (new named herds, with "came down from the north" in their history); a closed season is proclaimed by a crown (N74 law) that halves hunting for a year.
   - **Creatures:** a kind near its end gets a new band from a cell far from people (wolves from the mountains, a unicorn foal born in the oldest forest); undead and monsters are never renewed this way (they have their own sources).
   - **Deposits:** prospectors (N63) are sent with good odds to cells whose hidden deposits are still unfound, and when none are left a **new seam** is revealed by an event (a landslide, a flood that cuts a bank, a dwarf hold that trades its knowledge) in a hill or river cell, a real deposit with an id and a cause.
   - **Stands and herbs:** a lord or church plants a wood or a herb garden (a new young stand or patch), a wet year makes every patch regrow twice as fast in a kingdom, and wild seed comes back into cleared ground.
   Each renewal is a push with a kind (`renew_game`, `renew_kind`, `new_seam`, `plant_wood`, `closed_season`), a cooldown (a season for each kind of renewal in a kingdom), news, and a line on the admin. Renewals stay rare: the bounds check that most of the wild's stock over three years comes from the world's own breeding and growth, not from pushes, and the master (the steering model) can ask for a renewal through the same push.

### Seen and checked

23. **Admin.** A "Wilds" card: a map of cells shaded by what they hold; counts by kind over time; each band with its members, leader, shaman, home, lair, raids and kills; herds, waters, stands and patches per cell; deposits known and unknown, worked and left; and the **"Everyone tracked"** section gets wild rows (bands without rows, raids without a band, takes without a taker: all must stay 0).

## Steps (each one PR, range tests across seeds, merge when local tests pass)

### Step 1: land cells and the roster files
- `game/land/` (cells, terrain mix, features, owner), the `land` table and its store, world making and the old-save fill. N60 regions read from cells.
- Roster `wild` blocks, new peoples and templates (orc creature, skeleton, ghoul, wight, unicorn, griffon, wyvern, basilisk, wisp, kelpie, black dog, dryad, marsh serpent, river wyrm, sea serpent, elk, aurochs, lynx, eagle, bugbear), checked by `check-npcs`.

### Step 2: herds and waters
- Herds and waters seeded per cell, breeding, winter, splitting, moving; the N60 equations per cell. Hunters, fishers and the player take from named records.

### Step 3: bands for every kind that acts
- Packs become bands; bands placed by fit across the whole map, wild cells included. Monster bands from the peoples' homes, shamans and chiefs, outcast orcs, new warrens. Undead sources and hosts. Mystical creatures. Breeding, joining, splitting, dying.

### Step 4: hunting and raiding
- Bands hunt named herds; hunger widens their range; raids choose targets with reasons; road hostiles, farm and village attacks, lairs with loot; bounties and rescues on the board; signs to track. Dungeons hold bands.

### Step 5: deposits and soil
- Deposits per cell, quarries and clay pits, building and repair costing stone, timber and clay, prospectors finding real deposits; N63 finds become deposits and stands with a finder's id. Soil per field with fallow and manure.

### Step 6: stands and patches
- Stands by species and age, felling by use, regrowth and fire; patches by species with calendar and potency; herbalists, healers, `herbDemand` and the player take from them; tree density for the browser read from stands.

### Step 7: admin, speed, balance and renewal
- The director's renewal pushes (decision 24) with their low and doom lines.
- The Wilds card and the tracked rows; the weekly stepping of far cells; `bench` and `sim:realm --check` numbers; the bounds below in the nightly run.

## Balance bounds (N22, across seeds 1–5, three game years)

- Every roster kind is present somewhere in every seed's realm at year 0 and, unless a recorded cause wiped it out, at year 3.
- Game totals stay between 40% and 110% of the realm's capacity; no herd species falls below 10% of its start without hunting or fire recorded as the main cause.
- Bands: total between 600 and 1,300; monster bands raid each human kingdom at least once a season and no place is raided more than once a fortnight on average; undead hosts shrink where their sources end.
- Raids, kills and takes: 100% name a band or a person (the tracked bound).
- Deposits only fall by recorded draws; at least one mine somewhere runs low and sends prospectors within three years on most seeds.
- Stands near cities shrink, wild stands hold within 10%; herb patches recover within a year after an outbreak ends.
- Renewal: on seeds where something nears its end, a renewal comes before it is gone, and pushes give under 15% of the wild's growth over three years.
- N79's realm day p95 under 150 ms on the full realm (with `PERF_SLACK` in CI).

## Edge cases and traps

- **The N56 lesson:** more raiders must not mean every village burns. Raids are capped by the bounds and fear of walls; tune before merging.
- **Old saves:** the fill must keep N60 totals, pack rows and named beasts; no beast row may lose its id.
- **Determinism:** each cell and band has its own dice stream, so adding a kind does not change other cells' rolls more than its own share.
- **Lazy places:** a band never kills or takes a row of a lazy place without catching it up.
- **The tests that hash the realm** (seed-3 hash and others) will change once; update them in step 1 with a note of why.
- **Sea:** cells of open sea hold only coastal waters and sea serpents, never herds or deposits.
- **No art:** new kinds show in the browser and 3D view with the nearest existing sprite or a plain marker; drawing them is not part of this phase.

## Tests (`packages/server/tests/n79.test.ts` and the nightly bounds)

- Cells cover the map once, owners match catchments, N60 totals equal the sum of cells.
- Roster files all load and check; every kind can live somewhere.
- Seeds 1–5: each roster kind present; counts within the ranges above at years 0, 1, 3.
- A goblin warren past its land sends a named band; a band with a shaman heals and is bolder; killing its chief splits it.
- Unburied war graves raise a host whose rows name the dead; burying them ends it.
- A hunter's take comes off a named herd; a raid's dead are named rows; a felled stand and a picked patch shrink and regrow.
- A quarry draws its deposit down; a place builds from its own stone; prospectors find a real deposit.
- Weekly stepping of far cells stays within tolerance of daily stepping.
- Speed: the N79 day at full scale under budget.

## Done when

All seven steps are merged, the bounds pass in the nightly run on the user's computer, and the admin's tracked rows for the wild stay at 0 over three years.

## Out of scope

Art, sprites and Unity (the user's rule since 2026-12-09). Animal diseases (N61 later). Taming beyond N28's strays. Farming animals by household. Sea fishing fleets and sea trade. Weather beyond what N30 and N62 give.

## As built (2026-12-10, PRs 47, 48, 52, 54, 56, 57 and step 7)

- Code lives in `packages/server/src/game/wild/`: `cells`, `roster`, `fit`, `herds` (herds and waters), `bands`, `raids`, `deposits` (deposits and soil), `plants` (stands and patches), `renew` (director renewal), `day` (order: bands, raids, herds, plants, deposits). Admin: `src/admin/wilds.ts` on the Society card.
- Kept in `realm.society.wild` (JSON), not a SQLite `land` table. Bands are realm packs with a `cell`; their members are beast rows.
- The wild's wolves and bears are kept in step with N60's stocks per 2×2 range of cells. A people's new homes are **dens** in the wild, not new N13 settlements. Undead rows don't carry dead people's ids.
- The far wild (wild regions nobody took from today) is stepped once a week, on a day set by its id. Places' land is stepped daily.
- A band's kills are counted on the band (`kills`, `lastKill`) rather than in the wild's log.
- Not built yet: raids on roads and caravans, captives, quarries and clay pits as their own buildings, stone and clay for N71 repairs, and the master asking for a renewal.
