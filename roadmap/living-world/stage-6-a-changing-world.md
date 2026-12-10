[← Roadmap](../../ROADMAP.md) · [Living world overview](README.md)

# Stage 6: A changing world

Nature, disease and disaster, and a map that grows new places and new kingdoms.

> **In progress** (2026-11-30; the player's part and the missing pieces built 2026-12-01). Every phase has a first cut (`game/ecology/`, `game/epidemic/`, `game/disaster/`, `game/explore/`, `game/kingdoms/`); each phase's status says what is left. Still from the audit of 2026-11-16: policy keys for later laws in `realm/policy.ts`.

## N60: Ecology

**Status:** ✅ First cut built 2026-11-30, in `game/ecology/` (switch `ECOLOGY=off`); the rest built 2026-12-09: regions of chunks with wild cells, boar and fox stocks, the player's kills, catches and gatherings drawing the stocks, the tree density the server sends, and miners moving on when a mine closes. Not built: the browser drawing fewer trees from the density (the client does not read `RoadView.trees` yet), and the people rows of a closed mine's miners moving to another mine (they take other work; named figures can move).

**Implementation plan:** [plans/n60-ecology.md](plans/n60-ecology.md)

**Goal:** nature has its own balance, and people change it.

**The rules:** predator and prey populations per area rise and fall together (prey grows, predators eat prey, predators starve without it); hunting, clearing and mining draw on stocks that regrow slowly or not at all.

- [~] Prey and predators per area from N28's species (deer, small game, fish; wolves, bears), linked to N13's packs and breeding; plants (herbs, timber) as stocks that are gathered and regrow
- [x] Overhunting empties woods; hungry predators come for herds and villages
- [x] Forests cleared for building and fuel; mines that run out (driving N63's exploration)
- [x] Stocks visible in the admin view
- [x] **Regions of chunks (2026-12-09):** `regionIdAt` puts a point on the road map in the region of the nearest place if one stands within a day's walk (1800 tiles), else in a wild cell of 32×32 chunks (`wild:cx:cy`). A wild cell is made when the player first draws on it (from the terrain there, with wider capacity and fuller stocks), and stepped each day by nature alone. Light wildlife reads the region at the spot.
- [x] **Boar and foxes (2026-12-09):** boar are a prey stock (wolves take some, hunters a little; a boar pack's `cap` follows it); foxes live on small game as wolves on deer, more lightly (small game settles higher with them). Lands saved before are filled in on the next day.
- [x] **The player's draws (2026-12-09):** a kill (a hunted animal, or a wild beast killed on the road that isn't a pack's), a fish landed and a plant gathered come off the region's stock at their feet (`playerTake`, the season's draws under `player`). A stock under 8% of what the land carries is bare: nothing to hunt, catch or gather there.
- [x] **Tree density (2026-12-09):** `treeDensityAt` (0.2 to 1) from the region's timber; `RoadView.trees` carries it when the land is cut back. Walkability is never changed.
- [x] **Miners move on (2026-12-09):** when a mine is worked out, once, its named miners go to the nearest place with ore still in its mine (half, by hashed dice) or take other work; miner people rows become labourers; places with a worked-out mine no longer roll new miners. News says where they went.
- [x] Tests, README, this roadmap

**What differs from the plan (first cut, 2026-11-30):**
- **Regions:** one region a place (its catchment), with capacities from its terrain (`ecology/model.ts` `CAPACITY`), not the plan's Voronoi of chunks; there are no wild regions yet. Parameters are in code (`step.ts` `RATES`), not `data/ecology/groups.json`.
- **The model:** discrete Lotka–Volterra with logistic deer, per-year rates taken a day at a time, spring births and winter losses, a trickle of game back in from the wild (so nothing is wiped out unless people keep taking it). Wolves and deer swing with the seasons, the wolves a season behind; the long multi-year cycle damps out over a few years (logistic prey), which the test and `cycles-exist` accept.
- **Packs:** a region keeps a continuous predator stock; a wolf or bear pack is the part of it that lives by people. Kills by hunters and fights come off the stock, and the pack's `cap` follows the stock, so packsDay breeds toward it and starves past it. Hunger (deer under half the land's capacity) lets a pack attack before it is full, sooner after its last attack, and more often. Boars and spiders aren't in the model.
- **Draws:** hunters (figures, plus 2% of a village's people; townsfolk live less off the land) take deer and small game, fishers fish, herbalists gather, everyone burns wood (more in winter) and a building project takes timber. A hungry place hunts twice as hard. Yields scale with the stock. Effects: hunters' families go a little short where game is all but gone (`gameFood`, at most 3%); building costs up to a quarter more where the woods are cut (`timberCost`); cut woods carry fewer deer.
- **Mines:** a deposit per mine (a few decades of work); the last fifth yields less, under a quarter sends prospectors out (`ecology.prospects`, news), empty closes it (news) and it isn't dug again. N63 takes up the prospectors.
- **Light wildlife:** `animalsNear` draws fewer beasts where the land's deer or small game is under half its capacity (`abundanceAt`).
- **Admin:** a place's land, draws, hungry attacks and ore on its Society section; the Society card's Nature section (realm totals each season, the emptiest lands, low mines).
- **Bounds:** `no-extinction-without-cause` and `cycles-exist` in `society/bounds.ts`; `eco-cost` measured by hand (about 3 ms a day for the whole realm of seed 1).

- **Done when:** over a few simulated years wolf and deer numbers rise and fall out of step, a village that overhunts finds empty woods and wolves at its herds, and Millbrook's mine runs low and its prospectors go looking for more.

## N61: Epidemics

**Status:** ✅ First cut built 2026-11-30, in `game/epidemic/` (switch `EPIDEMICS=off`); the player's part built 2026-12-01 (`epidemic/player.ts`). Cure jobs on N42's board built 2026-12-04 (`game/boardjobs/`: the place posts for the disease's herb; a party forages it or the player brings it, and the sick are nursed with it for six days). Camp fever in armies spreads through it since 2026-12-05 (`war/fever.ts`, N55's leftovers). The rest built 2026-12-09: the talking cast fall ill in a sick place (`epidemic/cast.ts`, N8's `fallIll`; it shows in their talk and sapped work, and the town's talk names the sickness), herbs dearer in a sick place (`herbDemand`, through `priceFactor`), breaking a quarantine as a crime (`epidemic/quarantine.ts`: the crime `quarantine`, seen by the gate watch or not), flight of the well-off (`epidemic/flight.ts`: merchant households walk out as journeys, a number leaves from places without rows, and they may carry it), starts from a caravan from far lands and from a dungeon's delvers, and the endemic ague (autumn, dirty and crowded places; no gates, no blame, news only when it kills many). Not built: sprites, and the talking cast never die of it by this route (their deaths stay the life step's).

**Implementation plan:** [plans/n61-epidemics.md](plans/n61-epidemics.md)

**Goal:** disease spreads through the world.

**The rules:** an outbreak is modelled per place as susceptible → infected → recovered (or dead), with contact rates from crowding (N16's roster and places) and spread between places by N33's carriers. Code decides; nothing is narrated until someone knows.

- [~] Outbreaks start from caravans, wars, famine or a dungeon; spread within and between places
- [~] Illness and death for the cast (N8's illness) and townsfolk (N25)
- [~] Responses: closed gates, quarantine, healers and herbs in demand, flight from cities, blame (a scapegoat faction or cult, N50)
- [x] The player can catch it, carry it, or help (nursing, herbs); cure quests are not built
  - **Built 2026-12-01** (`epidemic/player.ts`, `tests/n61-64-player.test.ts`): plague, pox and flux are illnesses (N8.1); a day in a sick place may give one to the player (by the share sick), it costs HP each day by how deadly it is (halved when tended) but never kills (N49), and kingsroot, feverfew and willow brewed cure it (N28). While sick, a clean place they spend the day in may catch it from them (an outbreak "by" the player). The `nurse` society op (four hours, a herb from the pack if they have one) cuts the deaths of that outbreak for two days (to 80%, 60% with herbs, on the counts and on the rows' plague rate alike), is news once, and risks catching it. Once over a disease they're spared it for four years. Admin: nursing and lives saved on the place's outbreaks; the player view's "A changing world".
- [x] Tests, README, this roadmap

**What differs from the plan (first cut, 2026-11-30):**
- **Diseases** are in code (`epidemic/model.ts` `DISEASES`: plague, pox, flux), not `data/diseases/*.json`. Their days are game days (a year is 48), so one runs its course in a season or two.
- **The counts** (SEIR) live on the outbreak in `realm.society.epidemics`, not an `outbreaks` table: no schema bump. β is r0 over the sick days times how closely people live there (size, N25's crowding, winter, and N71's squalor once its `care` is on the place: rats and foul water spread most in dirt).
- **Who dies:** where a place's people are a number, the counts' dead come off its population; where they are rows, the life step kills them through the plague term (`SiteDay.plague` = share sick, `plagueRate` = the disease's daily death rate, `disease` its name on the death record). One source of deaths, not two. Rows get no `ill` field yet.
- **Carriers:** a journey that sets out from a sick place may carry it (a sick traveller in the party) to where it's going; between places whose people are numbers, the road's travellers carry it (by the smaller place's size and the share sick). Shut gates stop both, and `launch` refuses journeys out of or into a shut place.
- **Starts:** rats in a crowded town's granaries in summer, the plague after a famine, the flux in a besieged place, the pox among a big place's crowds; dirt raises all of them. About one a year in seed 1's realm.
- **Responses:** news once three are dead (it then travels like any news); the head shuts the gates (more readily in a big walled place); a cult with a foothold is blamed (N50's persecution policy). N50's and N51's existing blame rules read the open outbreaks.
- **Admin:** a place's outbreaks on its Society section; an Outbreaks section on the Society card.
- **Bounds:** `outbreaks-burn-out` (none open for more than two years), `plague-not-apocalypse` (outbreaks kill at most 2% of the realm a year).

- Dirty places (N71, [`squalorOf`](../../packages/server/src/game/upkeep/model.ts)) breed outbreaks and speed their spread.

- **Done when:** a plague that starts in a capital reaches Millbrook only after a carrier arrives, kills people at a rate that depends on crowding, a city closes its gates, and it burns out.

## N62: Disasters

**Status:** ✅ First cut built 2026-11-30, in `game/disaster/` (switch `DISASTERS=off`); arson, flooded fords and the player's dig built 2026-12-01. Rescue jobs on N42's board built 2026-12-04 (`game/boardjobs/`). Migration after a fire and `burn` as an NPC choice built 2026-12-09 (below). Not built: floodwater drawn on the map, and fire and flood drawn on the map beyond the burned marks (art).

**Implementation plan:** [plans/n62-disasters.md](plans/n62-disasters.md)

**Goal:** fires, floods, droughts and collapses happen, tied to the world.

**The rules:** each disaster's chance comes from the place: fires from dense wooden houses, forges and dry weather; floods from rivers and storms; drought from the season (N30); collapses from mines (N63). Seeded and logged.

- [x] Fire that spreads house to house, fought by townsfolk; floods; droughts; mine collapses that trap miners
- [~] Deaths, ruined stores and buildings (marks in N31), rebuilding, migration, relief or neglect from the liege (feeds N58)
- [x] Rescue as quests for the player (the `dig` society op, offered while miners are trapped) and as N42 jobs (2026-12-04): a fallen mine posts for diggers (miners brought out by name), a flood for hands (the stranded got out, half the spoiled stores saved), a fire that burned two homes or more for hands to clear them (rebuilt in half the time). NPC parties, the player and the player's faction can take them
- [x] **Arson (2026-12-01):** the player's `burn` society op (offered, then confirmed) sets the building they're inside alight: the same fire as any other, the player named on the record, and a case for `arson` (a new crime, weight 5) if anyone saw. A sworn band (N56) that has left two threats and isn't lying low may burn its target's house or the head's hall (4% a day in a lived place): its leader, a named row, is the arsonist.
- [x] **Floods close roads (2026-12-01):** a flood shuts the roads out of the place that cross a river at a ford or by ferry (bridges stand) for its three days: `closedOn` (road/snow.ts) adds them to the snowed-in passes, so journeys go round or wait, the player's route finder does too, and a walker is stopped at the ford (`floodAt`). News names the roads shut.
- [x] **Migration after a fire (2026-12-09):** two days after a fire that burned homes, each free household whose home burned (serfs, slaves and captives stay) is looked at by the dice (40% leave). It goes to the near place where kin live (a parent or a grown child at home there), else the roomiest well-off neighbour, by the road like any household (`game/disaster/migrate.ts`, run after N25's moves). The fire's record keeps `moved` (place, kin or not, the people by id), news names where they went, the admin tracked card counts them. Their arrivals are not judged by `migration-follows-need`.
- [x] **`burn` as an NPC choice (2026-12-09):** a townsperson (day grain, violence setting and disasters on) with a grudge of 0.6 or more against someone may set fire to that person's home (`choice/actions/arson.ts`). Rare: a heavy cost in the score (the rope, honesty, fear) that only a long grudge plus a hot head or desperation (hungry, broke, sour) outweighs, a 90-day cooldown, and the place's fight cap. It is the realm's own fire with the arsonist named on its record, an `arson` event (importance 6, a one-in-three chance someone saw it, then it is an arson case before the law) and a heavy grievance against them.
- [x] Tests, README, this roadmap

**What differs from the plan (first cut, 2026-11-30):**
- **Records** are in `realm.society.disasters`, not a `disasters` table (no schema bump).
- **Fire** (`fire.ts`) spreads on the place's real map at hour grain in one go, lived or caught up alike: buildings within six tiles are neighbours, catching by closeness and what they're built of (hovels most, halls and temples least), faster when it hasn't rained, in a drought or a storm's wind. A bucket line of townsfolk (a share of the people, at most eight who can reach) gathers over the first hours. Starts are by the place's density, crowding, forges and inns, dryness, winter hearths and dirt (N71). Burned buildings get N31's `burned` marks (rebuilt by `repairDays`), one burned home in ten costs a life (a new `accident` casualty order where the people are rows), and a burned granary or market loses stores. About three fires a year in seed 1's realm, most of one or two buildings, now and then fifteen.
- **Drought:** judged on the first day of autumn from the spring's and summer's wet days at each place (regional, because the weather is): under 18% is a drought year. Its harvest comes in at 60% (formula places in `harvest.ts`, kept fields in `farm/day.ts`), its land carries less (N60), and fires come easier. News grouped by kingdom.
- **Flood:** valleys, marshes and coasts in spring, on a storm day after wet days: stores spoiled, a few drowned. No water on the map or closed roads yet.
- **Collapse:** by the mine's level and how far its deposit is worked (N60). Where the people are rows it traps named miners working there; each day their fellows may dig one out, some die, and after six days nobody is left alive. The mine earns nothing until shored up (8 days). `rescueMiners` is the player's dig (a strength check; one or two brought out).
- **Aftermath:** for a fire with three homes lost, a flood with dead or spoiled stores, or a collapse with dead, the liege sends relief (coin moved through the ledger) if it can spare three times the need and its head is minded to; otherwise the families of the dead bear a grievance against the liege's head (N58 reads `owed.grievances`).
- **Bounds:** `disasters-not-apocalypse` (at most 0.5% of the realm a year), `fires-bounded`, `collapses-end`.

- **Done when:** a fire in a crowded town spreads more than one in a hamlet, the burned houses show and are rebuilt, a drought hits harvests, and a mine collapse traps named miners the player can try to save.

## N63: Exploration, roads and new settlements

**Status:** ✅ First cut built 2026-11-30, in `game/explore/` (switch `EXPLORATION=off`); the player's finds and hamlets breaking away built 2026-12-01. Guild adventurers' finds, herb, fish and dungeon-mouth finds, new roads known by trade and raiders only once word comes, and new places and dungeon mouths on the player's map only once heard of built 2026-12-09 (`game/explore/roads.ts`, `game/known/`). Not built: timber as the player's own find (N27 has no timber place; the player reports herbs, ore and ruins).

**Implementation plan:** [plans/n63-exploration-roads-and-new-settlements.md](plans/n63-exploration-roads-and-new-settlements.md)

**Goal:** the map grows. Explorers find things near their village, roads are built to them, and new hamlets are founded that can grow into towns.

**The rules:** all in code, seeded; the model writes place names and news lines only.

- [~] **Exploration:** prospectors (N60's, when a mine runs low) and hunters (a place's yearly look round) and guild adventurers (a hall's party, 2026-12-09) are built, and the player's finds. Prospectors, hunters, guild adventurers and the player (walking N27's wilds) go into unexplored land within a day's reach; each trip rolls for a find weighted by terrain (ore in hills, timber in forest, peat and herbs in marsh, fish and salt on the coast, ruins or a dungeon mouth anywhere)
- [x] **Discoveries:** a find is news and a place on the realm map; a nearby settlement can claim an ore deposit and build a mine (the building N13 already has)
- [x] **Roads:** built from a settlement to a find with labour and time; a road becomes a new edge in the travel graph (N14), changing routes and travel times; trade, caravans and raids are easier along it
- [x] **The player's finds (2026-12-01):** ore and ruins the player found with their own eyes and reported to a head (N27's `reportFind`) become realm finds at the spot (`playerFind`), the player named as finder; the place claims them by the same rule as its prospectors' finds, and roads and hamlets follow.
- [x] **Breaking away (2026-12-01):** every 12 days a hamlet founded in play, a year old and with a head, weighs its parent (`breakawayPush`): an ambitious or disloyal head, no help after a disaster, heavy taxes, or having grown near the parent's size push it; it breaks away by N13's `breakAway` (its head founds rebels, the crown may come) and is noted as born of `settlers` for N64 (keeping the parent's laws).
- [x] **New settlements:** a claimed find with a road and spare settlers (from a place with food to spare) gets a hamlet, which grows by N13's size bands; it joins the nearest liege or can break away
- [x] New places get maps, localities and townsfolk like every other (N14–N16, N25); places founded in play are laid on the road map after the first ones, so nothing already there moves
- [x] Tests (`tests/n63.test.ts`), README, this roadmap

- **Done when:** over a simulated year Millbrook's prospectors find iron in the hills, a road is built, a mine is worked and a hamlet founded there, which the player can travel to and which shows on their map once they've heard of it.

## N64: New kingdoms

**Status:** ✅ Built. First cut 2026-11-30, in `game/kingdoms/` (switch `NEW_KINGDOMS=off`, cap `MAX_KINGDOMS`, default 12); the player as founder and ruler and the N63 breakaway 2026-12-01; the rest 2026-12-09: allied free clusters (`league.ts`: free places within a day's walk, held out a fortnight, band into a league with pacts of mutual defence; a league that together has a kingdom's people, coin and defenders rises through its strongest place, the others under it), a culture of its own (`culture.ts`: written down as `c:<kingdom>` at founding with its own tongue, then one change a year for six years, each news), war and peace from the court panel (`court.ts`: declare war on a crown, sue for peace; the enemy yields, wants tribute or refuses by the score, weariness and opinion), and merging by royal marriage (`union.ts`: a marriage of six years with a living heir of both, warm crowns at peace, a yearly chance; the smaller crown is folded into the larger, never the player's). Left: the player proposing a union from the court.

**Implementation plan:** [plans/n64-new-kingdoms.md](plans/n64-new-kingdoms.md)

**Goal:** new kingdoms form: a free settlement or cluster that holds out becomes a state.

**The rules:**
- **Trigger:** a free settlement (or cluster) that has held out 60+ days, with enough people, wealth and defenders, and a ruler with renown. Crushed breakaways don't count.
- **Founding:** a capital, a crown faction and a ruler; opinion of the old kingdom starts negative.
- **Recognition:** other kingdoms accept it, go to war with it or ignore it, by opinion and interest, recorded as treaties.
- **Endings:** it can be conquered, merge back or split again; all news.
- **Cap:** at most `config.maxKingdoms` kingdoms standing, other peoples' included: 12 by default (the overview's open decision; 6 would be full from the first day, with three human and three other peoples' kingdoms).

- [x] Founding, recognition and endings (in `game/kingdoms/`, using `diplomacy.ts`'s wars and treaties)
- [x] Causes that lead here (the N63 breakaway built 2026-12-01, birth `settlers`): a successful uprising (N56), a liberation group holding a settlement (N59), a new settlement that breaks away (N63)
- [x] Laws for the new kingdom (serfs, slaves or neither, as N16's `kingdomLaws`), from how it was born (a liberation kingdom keeps no slaves)
- [x] The player can found one by holding a free settlement that meets the rules (2026-12-01, `kingdoms/player.ts`): when the free place where the player's band (N57) sits meets the rules (its head's renown aside), the crown is offered to the player instead of the head. They take it (`takecrown`, needs renown 30, confirmed) or refuse it (`declinecrown`); left unanswered for 14 days it lapses and the head is crowned. Taking it founds the kingdom as any other, with the place's head as steward (the throne's figure in the realm's books, so every rule that asks who rules has a person); the court panel lists each realm law with the values the player can decree (`decree`). Laws they leave alone the council keeps as any ruler's.
- [x] Tests (`tests/n64.test.ts`, `tests/n64-rest.test.ts`), README, this roadmap

- **Done when:** a settlement that broke away after a revolt holds out, becomes a kingdom with a crown and laws, is recognised by one neighbour and attacked by its old liege, and never pushes the count past the cap.

## N79: A full and tracked wild

Plan: [N79](plans/n79-a-full-and-tracked-wild.md) (planned 2026-12-10, waiting for the go-ahead).

- [ ] Land cells over the whole map; N60 regions read from them
- [ ] Roster files: game, predators, fish, serpents, monster bands of the peoples (with shamans and chiefs), undead, mystical creatures
- [ ] Named herds and waters that breed, move and get hunted and fished
- [ ] Bands of beast rows for every kind that acts, across the wild; undead that rise and crumble
- [ ] Hunting and raiding with reasons, lairs and loot
- [ ] Deposits of stone, clay, ore, salt and more that run out; soil per field
- [ ] Tree stands and herb patches by species that grow and get harvested
- [ ] Admin Wilds card, speed budget, balance bounds, and director renewal when the wild runs low

- **Done when:** every kind lives somewhere in every seed, everything that acts or is taken has an id, and the N79 day stays under 150 ms at full scale.

## N91: Places that build their defences and grow

Plan: [N91](plans/n91-places-that-build-and-grow.md) (asked for and built 2026-12-10).

- [x] Threat and fear from bands, packs, raids on the place and its neighbours, and war (`game/works/threat.ts`)
- [x] A ditch dug by the place's own people, a palisade paid for, stone walls when the danger stays; crews by row id as hired hands
- [x] Wear and mending; raids break the palisade and fill the ditch; the works count in `settlementSide`
- [x] A village becomes a town only with a ring and a market, a town a city only with stone walls; growing places take in wild cells as land
- [x] Admin (Society card "Works (N91)", place rows) and the view: `map.locale.defences`, drawn round the place in the three.js view
- [ ] The player on a crew or paying for walls; walls in Unity; gates and towers; land taken in shown on the realm map

- **Done when:** a raided village digs, raises and pays for its defences with named hands, they wear away once it is safe, and a village grows into a town only once it is defended.
