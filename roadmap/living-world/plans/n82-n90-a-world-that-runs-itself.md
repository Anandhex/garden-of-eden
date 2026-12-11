[← Plans](README.md) · builds on [N40](n40-ambitions-and-careers.md), [N41](n41-leisure-and-contests.md), [N45](n45-family-feuds-and-inheritance.md), [N47](n47-the-underworld.md), [N54](n54-peoples-and-monsters.md), [N62](n62-disasters.md), [N63](n63-exploration-roads-and-new-settlements.md), [N68](n68-legends-songs-and-history.md), [N79](n79-a-full-and-tracked-wild.md), N80 (memories), N81 (asking for help)

# N82–N90 plan: A world that runs itself

**In one line:** nine things that make the realm move on its own: people chase bold dreams (N82), lead parties out to found new places (N83), act on reports that are often wrong (N84), live beside monster tribes that grow, split, move and rise under warlords (N85), through years with their own weather (N86), meet at feasts, fairs and pilgrimages (N87), fear gangs that the watch hunts from town to town (N88), are moved by the legends they hear (N89), and fall into rivalries with their peers (N90).

**Asked for:** Anand, 2026-12-10: "plan all the 9 and implement". The direction is a world that runs on its own, with everything tracked and people acting on what happens to them.

**Rules that hold for all nine:** every person who acts is a real row or figure with an id (never `makeFigure`; new figures through `fromCrowd`, hired hands through `crowdHands`/`handsFrom`). Everything is code and the realm's dice (`streamFor(realm.seed, …)` hashed by id, so no step moves another's rolls). Each phase keeps its state in `realm.society.<key>` (optional, no save bump) or `store.records` by kind, writes its happenings as news or life events (so N80 memory books, N20 stories and N68 legends pick them up), has a switch in `config.society`, and shows on /admin's Society card. Every step runs weekly or seasonally and is capped, to stay inside the 2 s realm day. Marriage stays slow: N87 adds meetings, not weddings. No art and no Unity.

## What exists (audit, 2026-12-10)

| Idea | Already built | The gap |
|---|---|---|
| Ambitions | N40: ten kinds (trade, guild seat, land, office, wealth, match, revenge, freedom, knighthood, quiet life) with strength, frustration, routes and vents; N80 memory books | Nobody dreams past their own street: no one sets out to found a place, slay a beast that killed their father, make a name or find a relic, and nobody takes a real gamble whose result can kill them |
| Founding | N63: finds, claims, roads, hamlets founded by households from the claiming place | A hamlet comes only from a find, is led by nobody, and no one leaves because there is no land, because they were driven out, or because they dreamed of it |
| Rumours | N7/N33 gossip loses accuracy per telling; N68 songs drift | News of the wild (a band, a lair, a raid) is never wrong, and places never act on what they only believe |
| Monsters | N79 bands breed, split, dig dens, raid; N54 peoples with homes | Bands of one home are not a people with a chief; they never move house, never quarrel with each other, never unite under a warlord |
| Weather | N6 weather by season and place; N62 drought from too few wet days; N30 seasons | Every year is alike: no hard winters, wet harvests or storm years, so the cold never kills herds or the old, and no year is remembered |
| Festivals | N41 fairs, tournaments and contest days, called by hosts | No fixed feasts of the year in every place, no pilgrimages, and feasts are not where young people meet |
| Crime | N47 thieves' guilds with dens, ranks, heat, crackdowns, smuggling | No gangs with a leader and a name, no gang wars, no manhunt for a named thief, no one fleeing to another town |
| Legends | N68 legends, songs, eras, monuments | Hearing a song changes nobody's life; legends leave no relics to seek |
| Rivalries | N45 feuds, N37 grudges, N40 seat contests | No standing rivalry between two peers that heats and cools over years and can tip into a feud |

## N82: Dreams and daring

**Goal:** a few people want something bigger than their next rung, and take a real risk for it.

1. **Dreams.** A dream is a record on a row (`store.records`, kind `dream`, `a` = the person): `found` (a place of their own), `avenge` (a band, beast or person that killed kin), `renown` (to slay a named beast or band leader), `relic` (to find a relic named in a legend, N89) or `rise` (to beat a rival, N90). It is picked in code from the person's memory book (N80), their N40 ambition and their temperament: a parent killed by wolves gives `avenge` against that band; a `land` ambition stuck with no plots gives `found`; a song heard (N89) gives `renown` or `relic`. Only the bold, ambitious or wronged dream (bravery or ambition over 0.6, or a memory of importance 7+), between 16 and 45, and at most one dreamer per 60 people of a place.
2. **Steps.** Each dream has three steps: *ready* (put coin by, find one or two companions among friends and kin), *the gamble* (a code roll with real stakes: hunt the band with companions, delve the ruin, lead the founding party through N83, challenge the rival), and *after* (got it, failed, hurt or dead). The roll uses the person's skill, bravery, companions and the true size of what they face (N84: they may have believed it smaller).
3. **Outcomes** are life events (`dream-won`, `dream-failed`) with witnesses, so they go into memory books, gossip and stories. Winning gives renown (N69 support) and sometimes a new N40 ambition; failing builds frustration; dying is a death with a cause. A strong failed dream may pass to a child as `avenge`.
4. **Cadence:** checked weekly per place, a sample of its people; the gamble at most once a season per dreamer. Admin: dreams by kind and step, the last gambles.

## N83: Parties that found new places

**Goal:** the map grows because people choose to leave, not only because a find was claimed.

1. **Who leads:** a dreamer of `found` (N82), a younger child who inherits nothing (N45), someone outlawed or shamed in their place (N48 sentence, a lost feud), or the head of a crowded place with no plots left (N40 `plotRoom` 0 and three or more stuck `land` ambitions).
2. **Where:** a wild cell of N79 with no owner, good land (fit for farms), a water, no band den within two cells and no place too close, chosen among those the party has heard of (cells within reach of their place, or an unclaimed N63 find). The leader's pick is the best by land, water and safety, but what they know of the danger comes from N84's reports, so a party may walk into a wolf country it thought empty.
3. **The party:** the leader's household, then kin and friends, then the landless and the restless, as whole households, walking out the way N63's settlers do (`departHouseholds`). A founding that goes wrong (a band nearby raids in the first season) can end with the place given up (abandon.ts).
4. **The new place:** a hamlet with the leader as its head (the leader rises to a figure through the realm's own `fromCrowd`/rising path), with `founded.by` naming them and `founded.why`. Outcasts found free places (no liege); the others take their old place as liege. At most four foundings by parties a realm year.

## N84: Reports that can be wrong

**Goal:** people act on what they believe, and what they believe of the wild is often wrong.

1. **Reports:** when a band is seen (a hunter's track near a place, a raid, a herder's loss), the place gets a report (`realm.society.reports`): which band, the believed number, how sure, from whom and on what day. The first sighting is near the truth; each hop along the roads to the next place may grow it (fear), shrink it (scorn) or change the kind ("orcs" for goblins), by the teller's temper and the place's mood. A false alarm can begin from nothing: a scare in a frightened place, worse in a hard winter.
2. **Acting on belief:** a place whose believed threat is far over its guard panics (market days lost, mood down, people stay in); calls for fighters or asks its liege (N81's chain, where built; otherwise a bounty); or sends a hunt sized to what it believes. A hunt sized to a belief that was too small loses; one sized to "a hundred orcs" for ten wastes coin and makes the place a laughing stock. When the truth comes out (a fight, a hunt that finds nothing), the report is corrected and the false one is news.
3. **Admin:** each place's beliefs beside the truth, and the false alarms of the year.

## N85: Monster tribes and warlords

**Goal:** the peoples of the wild are forces, not spawns.

1. **Tribes:** the bands of one people that share a home or den are a tribe (`realm.society.tribes`): a name ("the Split-Ear goblins"), a chief (the strongest band's leader, a beast row), its bands, its strength, its hunger (from N79's hunger), its grudges (places that killed its own) and its mood.
2. **Seasonal life:** a tribe grows (its bands breed, N79); **splits** when it is large and a second leader is strong (the rival takes some bands to dig a new den far off); **moves** when its land's prey is spent or it lost its last raids (all its bands move to a new home cell); and **quarrels** with a tribe of another people close by (a fight between their bands, the loser shrinks or flees).
3. **Warlords:** once in a while a strong chief of a strong tribe unites the tribes of its people around it under its name, and the host marches on a place that wronged them or is weak (a great raid using N79's raid, with the host's combined strength). A warlord's host is big news, a legend if it wins, and breaks apart when the warlord falls or after a season.
4. **Admin:** tribes with their chiefs, bands, strength, moves and splits; the warlord, if any.

## N86: Years with their own weather

**Goal:** no two years are alike, and the bad ones are remembered.

1. **The character of a season:** every kingdom's land gets, each season, a character rolled from the realm's seed (no save needed): `mild`, `hard` (winter: deep cold and snow; summer: heat), `wet`, `dry` or `stormy`, most seasons ordinary. It weighs the day's weather (`weatherAtSite`), so N62's drought now follows a dry year, and floods follow a wet one.
2. **What a bad season does:** a **hard winter** kills some of the herds (N79) and the very old and the sick in poor places, eats more food and firewood, and closes the high roads; a **wet harvest** cuts the harvest (N30); a **stormy** season breaks roofs (N71 care) and wrecks boats. Each is news once, at its start, and a hard one is recorded in the chronicle as "the hard winter of year 4", so legends and lore remember it.
3. **Hardship asks for help:** a family that loses its herd or stores to the weather gets a trouble (N81 `plea`, where built), so the help chain answers bad years.
4. **Admin:** this season's character for each kingdom and the bad seasons of the past years.

## N87: Feasts, fairs and pilgrimages

**Goal:** the year has days that bring people together.

1. **Feasts of the year:** every place keeps three feasts: Midsummer, Harvest Home (end of autumn) and Midwinter, on fixed days of the year. A feast costs the place's coffers and stores in proportion to its size, lifts its mood, and draws people from places within a day's walk. A place in famine, plague or war keeps a poor feast or none.
2. **What happens at a feast:** news is swapped between the visitors and the hosts (N33 knowledge: each visitor carries home a few things they heard); a game or contest (N41's games) is played and its winner is named; quarrels start (a grudge or a rivalry, N90); and young unmarried people meet: at most a few new acquaintances a feast between singles of nearby places, which N25's courting may later take up. This gives meetings, not weddings, so marriage stays slow.
3. **Pilgrimages:** once a year the faithful of each faith (N50) with a holy seat walk there: a few from each place, as a journey on the roads, with the chance of a cure (N61), a vow, or being robbed on the way (N88). They come back with news of the seat's place.
4. **Admin:** the next feast days, the last feasts with how many came, pilgrims on the road.

## N88: Gangs and the hunted

**Goal:** crime has faces, and they run.

1. **Gangs:** inside a thieves' guild's den (N47), its members form gangs of three to eight under a leader (`store.records`, kind `gang`): a name ("the Lantern Boys"), a turf, a count of jobs, and heat of its own. Where a place has two gangs, they fight over turf (beatings, now and then a death).
2. **Manhunt:** a gang whose heat passes a line has its leader named by the watch: a `wanted` record with a price on them (a bounty job on N42's board where the market runs). The watch hunts them; each week they may be taken (N48 trial).
3. **Fleeing:** a hunted leader (and some of their gang) flees to another town, by road, out of the crown's reach where they can. They keep a wanted name that travels as news more slowly than they do; in the new town they may join its den or start a gang there.
4. **Admin:** gangs, their leaders and turf, the wanted and where they went.

## N89: Legends that move people

**Goal:** the past changes what the young do.

1. **Heroes and relics:** a legend of a battle, a fallen city, a dragon or a great death names its hero (who did it) and, for the heaviest, a relic lost there (a named item of N43, lying at the place or in its ruin).
2. **Inspired:** a young person (16–25) of a place where a song of the legend is sung may be stirred: weighted by bravery and by how much they hate their life (N40 frustration, N80 memories). They take a dream (N82): `renown` (to become an adventurer: they join the adventurers' guild where there is one), or `relic` (to seek the legend's relic). At most a few a year in the realm.
3. **Ruins retold:** an old ruin or dungeon with a past (N43) that has no legend gets one when a party delves it or a relic is found there, so ruins come back into the songs.
4. **Admin:** the inspired, the relics and who seeks them, relics found.

## N90: Rivalries between peers

**Goal:** small competitions that grow into feuds, or into respect.

1. **Rivals:** two people of the same trade in one place (two smiths), two heirs of one estate (N45), or two guilds of one trade in one place (N13 factions), become rivals (`store.records`, kind `rivalry`, `a` and `b`), seeded when one takes something from the other: a customer, a seat (N40 contest), a prize at a contest (N41), a match.
2. **Heat:** a rivalry has heat 0..1. Each month it rises with every new loss between them and falls with time and with the temper of the two. Acts by heat: undercutting (one's shop takes the other's custom), slander (N52, when dishonest), a challenge at a contest or feast (N87), sabotage (rare, the dishonest and angry). Past a line it becomes a grudge (N37) and between families a feud (N45); cooled for a year it ends in respect.
3. **Admin:** the hottest rivalries with what fed them.

## Build order (four pull requests)

1. **N90, N82, N89:** rivalries, dreams and daring, legends that move people (the people-centred three, which feed each other).
2. **N85, N84:** monster tribes and warlords, then reports that can be wrong about them.
3. **N86, N87:** years with their own weather, feasts and pilgrimages.
4. **N88, N83:** gangs and the hunted, parties that found new places.

Then the roadmap rows, the plans README and /admin coverage. No local tests are run (the rule of 2026-12-10): each PR is merged and CI on main decides what to fix.

## Built (2026-12-11)

All nine are built and merged: part 1 (N90, N82, N89) PR 68; part 2 (N85, N84) PR 70; part 3 (N86, N87) PR 73; part 4 (N88, N83) PR 78; CI fixes PR 75; the view in the next PR. Each has a switch in `config.society` and a section on /admin.

**In the 2.5D three.js view** (`client/src/adapter/web/iso/life.ts`, from `map.locale.life`): feast-day bunting with a maypole, sheaves or a bonfire; a notice board with a sheet per wanted name; red daubs where gangs work; braziers in a panic; a black banner outside a place a warlord's host is bound for; a cairn where a relic lies; a standing stone in a hamlet a party founded. The weather years already show through the shared weather.

**Still to draw:** rivals and dreamers (in `life` as counts, best drawn as marks over people when people carry them), pilgrims on the road (a count per place now; a walking band on the road map would need them as travellers), a tribe's camps and moves on the world map, the champion of a feast's game (a wreath on them), a party walking out to found a place, a wanted leader running by road. Also not built: outcasts founding free places, and a bounty job on the N42 board for the wanted.
