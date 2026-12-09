[← Roadmap](../../ROADMAP.md) · [Living world overview](README.md)

# Stage 5: Power and conflict

Other peoples and monsters with settlements and kingdoms of their own, armies of real people, uprisings, how rulers answer them, and slaves who free themselves.

## N54: Peoples and monsters

**Status:** ✅ Built 2026-11-26 against the plan (Parts A–E, two items partial), on top of the first cut of 2026-11 (`game/peoples/`: `generate.ts`, `day.ts`, `intent.ts`, `repute.ts`; `data/peoples/<id>.json`; `tests/n54.test.ts`; `PEOPLES=off`). The first cut's warren, ogre, orc kingdom, dwarf hold, herd and dragon are made exactly as before; every other people is now placed and run from its data. **What differs from the plan:** intentions are rolled by the peoples' own season step with reasons in the news, not pushed by the director (N13.8); the client's multi-tile sprites are not built (dragon bargains were added 2026-12-01: `game/peoples/bargain.ts`); a non-human companion is a clever resident who talks, asked along like any talker (N8.2), with no hireling contract of its own; no save bump (every new field is optional; a realm made before has only the first cut).

**Implementation plan:** [plans/n54-peoples-and-monsters.md](plans/n54-peoples-and-monsters.md)

**Goal:** the realm isn't only human. Goblins, orcs, ogres, trolls, giants, dragons and other peoples and monsters live in it: some in settlements of their own, some nomadic, some with kingdoms, some independent, some plotting harm. They have their own friends and enemies, take sides with other species, and a rare few are intelligent enough to talk with humans and live among them where a kingdom allows it.

**What exists:** `world/species.ts` already has elves, dwarves, halflings and orcs as talking species (with ages and rank limits), beside humans and the beasts (wolf, bear, boar, giant spider, horse). The realm (N13) is generated with human settlements, kingdoms and factions; creatures are packs, gangs and dungeon things.

**The rules:** each species is data: body and life (size, strength, age bands, rank limit), intelligence (from beast to fully reasoning, with a share of rare clever individuals), how it lives (settled, nomadic, solitary, in a hoard, in a hive), its temperament and its stance toward every other species. Their settlements, bands, kingdoms and factions are N13's, with the same economy, politics, treaties, raids and wars, so code runs them the same way. The model writes only words (and only for those who can talk).

- [x] **Species:** goblins, hobgoblins, orcs, ogres, trolls, giants (hill, frost, stone), dragons, kobolds, gnolls, lizardfolk, harpies, centaurs, minotaurs, and the existing elves, dwarves and halflings; each with terrain and climate (dwarves under mountains, lizardfolk in marshes, frost giants in the high north) — *every people and animal is a data file (`data/peoples/<id>.json`, 32 in all; the three giants apart), with body, mind, way of living, habitat, climate, temperament, culture, magic, a fight template, size class, names, speech and stances (Part A)*
- [x] **Ways of living:** goblin warrens and orc strongholds as settlements with heads and ranks; nomadic orc warbands and centaur herds that follow the seasons and grazing (N30); solitary dragons with lairs and hoards; troll bridges and ogre caves; giants in steadings; some species in kingdoms of their own (an orc kingdom, a dwarf hold, an elf realm) with rulers, laws (N16's `kingdomLaws`), taxes and armies (N55) — *the first cut's places, plus every other people placed by habitat (B1): settlements for settled and hive peoples, wandering bands with four grazings (B2), lairs for lone ones, an elf realm, up to three dragons; their places breed and farm by their own lights (B3)*
- [x] **Intentions:** each group has goals by temperament and needs: trade, raid, conquer, hoard, be left alone, take revenge for an old war; some plot harm (a dragon's raids, a goblin chief's plan to take the mine, an orc warlord gathering tribes) and the director (N13.8) pushes their needs like anyone's — *each place picks raid, trade, hoard, be left alone or revenge each season by temperament and plight, with its reason (C2); rolled by the peoples' step, not the director*
- [x] **Relations between peoples:** old hatreds and friendships (dwarves and goblins, elves and orcs), alliances of convenience (goblins serving an ogre, orcs hiring giants, a human lord paying an orc band), tribute to a dragon; treaties and wars between species as between kingdoms; a weak group seeks the support of a stronger one — *beasts taken into service, giants hired by crowns that like them, the weak under a strong friend (C1); old hatreds between any crowns of peoples become wars with a call for help (C2); tribute to every dragon*
- [x] **Rare intelligent individuals:** a small share of beast-minded species (a goblin, a troll, a dragon, a wolf) are clever enough to speak; they can become talking NPCs (N11's templates, N13's rise rules), with their own view of humans and of their own kind; old dragons are nearly always clever — *a clever resident gets a figure worth a talk (`fig-r-<row>`), and rises to a talker who speaks as one of their people with their view of humans and their own kind (D1)*
- [x] **Living among humans:** each kingdom has a policy per species: welcome as residents, tolerated with limits (a quarter of the city, a tax, no arms), allowed only as slaves where slavery exists, or banned and hunted; chosen by the ruler's traits and history with that people, changeable like N59's runaway policy. Non-human residents appear in N16's townsfolk, with jobs, class and how people treat them (prejudice in chatter, N37) — *any people that talks comes to live where its kingdom's `species:<id>` law allows (fifteen peoples have laws); prejudice from the stances makes sneers likelier in chatter (C3)*
- [~] **In the land:** their settlements, camps and lairs on the realm map and in the wilds (N27); their tracks and signs (N28); travellers of other peoples on the road (N26); their cultures and tongues (N53) — *places and lairs on the realm map, wandering bands moving; tracks, travellers of other peoples on the road and multi-tile sprites still not drawn*
- [~] **Dragons especially:** few, ancient, enormously strong; lairs and hoards; raids that burn villages (N31's marks); tribute, bargains or dragon-slayer quests (N42); a dead dragon is realm news for years and a song (N68) — *up to three per realm, each on its own long sleep; burns a hamlet and takes tribute; a tribute-paying place posts a dragon-slayer's job (N42), and a slain dragon is importance-10 news and its hoard goes to the slayers (D2); songs wait for N68; bargains (2026-12-01): at a place under tribute the player can buy the dragon off (four tax days of tribute, into its hoard) or plead (renown and dragonkind's view of them; heard, the tribute halves; not, it burns them)*
- [x] **For the player:** trade, ally, fight or live among them; a non-human companion; earning a people's trust or hatred (reputation by people as well as by place, N67) — *reputation by people (`society.peoples`): a kill lowers it with that people and raises it with those who hate them; an hour among residents (`society` op `befriend`) raises it a little; a clever resident talks and can be asked along (D3)*
- [x] Balance bounds for peoples and monsters in N22 (no species wiped out by default, no dragon flattening the realm) — *N70: `peoples-survive`, `dragon-burns-rarely`*
- [x] Tests, README, this roadmap — *tests ✅; README section and admin (place cards, Society tab) added by N70 (2026-11-22)*

- **Done when:** the realm generates a goblin warren in the hills near Millbrook, an orc kingdom in the east, a nomadic centaur herd moving with the seasons and a dragon in the northern peaks; the goblins raid the mine road and make a pact with an ogre; the orc kingdom wars with the dwarves and the dwarves seek help from a human crown; a clever goblin talks with the player and lives in Highdale's outer quarter because its kingdom tolerates goblins, while the slave kingdom keeps orcs only as slaves; the dragon burns a hamlet, demands tribute, and the hamlet's head pays.

## N55: Armies, soldiers and the war dead

**Status:** ✅ Built 2026-12-01 (`game/war/armies.ts`, `game/war/campaign.ts`, `game/war/pay.ts`; `ARMIES=off`): armies march, camp, eat and besiege; knights and volunteers go before the levy; battles make heroes, deserters and prisoners; officers rise to figures. Added 2026-12-01: sellswords (real rows hired from places outside the war), wages, signing money and loot through the ledger, pensions by the new `war_pensions` law, camp fever, memorials after the peace, and armies on the player's realm map (their own kingdom's and those within sight). Added 2026-12-05 (`war/aftermath.ts`, `war/fever.ts`): war graves dug at the battlefield the day after each battle, ransoms that buy prisoners back before the peace (the home place for commoners, the crown for knights and officers, paid to the captor's crown through the ledger), and camp fever joined to N61's outbreaks (a sick camp may start the camp fever (`camp_fever`, a flare that dies down within weeks) in the place it sits at, a sick place sickens the camp, and soldiers stood down from a fevered camp may carry it home). Not built: army sprites, commands for officers. The leftovers' tests are `n55-aftermath.test.ts`. The full scenario test is `n55.test.ts` (about half a minute); the realm-only tests are in `n55-campaign.test.ts`.

**Implementation plan:** [plans/n55-armies-soldiers-and-the-war-dead.md](plans/n55-armies-soldiers-and-the-war-dead.md)

**Goal:** wars are fought by real people. NPCs join armies and rise through the ranks; those who die in war are counted and remembered as war dead, distinct from other deaths.

**What exists:** wars (N13) are strength rolls between sides (`realm/military.ts`'s `fight`). Named fighters can die with a free-text cause ("killed in …"); nameless losses come off a place's population number (`bury`). There is no soldier role, no military rank, no army that moves.

**The rules:** all in code.
- **Recruitment:** armies are raised from real townsfolk (N25): levies by kingdom law (serfs owe service, slaves may be sent as fodder where allowed), volunteers by ambition (N40) and pay, mercenaries by contract, knights and nobles by duty.
- **Ranks:** a military ladder (levy, soldier, sergeant, lieutenant, captain, commander, marshal; knights alongside), with promotion from battles survived, deeds, renown and a commander's favour, and demotion or execution for cowardice or failure.
- **How a soldier died is part of N25's typed death record:** war causes (battle, siege, skirmish, execution for desertion, disease in camp) plus the war, the battle, the side and who killed them when known. Missing, captured and dead are separate states.

- [~] **Armies as things on the map:** raised, supplied, marched along roads (N14, N63), camped, besieging; supply from places (N30's stores); hunger in camp, and disease once N61 exists — *each army has a camp: it musters at its seat, marches on the front at an army's pace (slower in winter, as the crow flies, not along roads), eats its wagons and draws on its own places' stores or forages in enemy land, goes hungry and loses heart; an attacker before walls besieges and starves the place out (`war/campaign.ts`); disease in camp (2026-12-01): sitting still, hunger, winter and a siege raise `camp.sick`, and its soldiers may die of camp fever, a war death on the roll as `camp_disease`; since 2026-12-05 it is part of N61's outbreaks (`war/fever.ts`): a sick camp may start the camp fever in the place it sits at, a sick place sickens the camp, and soldiers stood down from a fevered camp may bring it home; on the admin map and on the player's realm map (their own kingdom's armies, and any within sight); no sprites*
- [~] **Joining up:** NPCs (and the player) enlist or are levied; families left behind; soldiers' wages and loot — *a knight of the place's nobles by duty and the bold who volunteer go first, then the levy picked from real townsfolk by the kingdom's `levy` law (never the only grown one of a household); the player enlists with the `society` op `enlist` and rises with the army's battles, and a heavy levy reads a summons in the square; mercenaries, wages and loot (2026-12-01, `war/pay.ts`): a crown with coin hires sellswords from the nearest places outside the war (real rows with soldier records); every few days each soldier's wage goes home through the ledger (levies serve for nothing, volunteers 1, sellswords 3 a day); an unpaid sellsword walks off, an unpaid volunteer resents the crown; a won battle on enemy ground carries a little of that place's coin home*
- [~] **Military ranks and promotion** for NPCs and the player; officers with commands; a famous soldier can rise to a named or talking NPC (N13's rise rules); veterans come home changed (traits, N9's drift) — *levy → soldier → sergeant → lieutenant → captain by battles survived and deeds, as `jobs_held` rows; a lieutenant or better becomes a figure (`fig-s-<row>`); veterans come home braver or broken, and against their own ruler if their side lost; no commands*
- [~] **Battles with real people:** casualties drawn from the soldiers present, not a number; heroes and cowards; prisoners and ransoms; deserters who flee (and may become bandits) — *a battle's dead are drawn from the soldiers present; each battle tests each soldier by bravery: a hero's deed, a coward's desertion (home, a gang, or hanged when caught under a heavy levy), or capture; prisoners are exchanged at the peace; each side fights as well as its food and morale let it; no ransoms*
- [~] **The war dead distinguished:** N25's typed death record gains the war, battle and side; rolls of the fallen per war and battle; missing in action until found or given up; widows, orphans and pensions (or none); grief that differs from other deaths (pride or bitterness, a grudge against the enemy side or one's own commander); war graves and memorials (N31); songs of the fallen (N68) — *a roll of the fallen by battle, the missing who may come home, a grievance of the family against the enemy's ruler, and bitterness against their own crown for a death in a lost battle; pensions and memorials (2026-12-01): where the `war_pensions` law grants them the widow or nearest kin is paid each season for two years (to the place's coffers: rows have no purse), and where it doesn't one may resent it; after the peace each place that lost people raises a `memorial` mark in its square naming them; war graves at the field (2026-12-05, `war/aftermath.ts`): the dead of each battle are buried where they fell, a `war_grave` mark at the edge of the place it was fought at; no songs*
- [~] **War weariness:** a kingdom's losses, levies and taxes feed unrest (N56, N58) and the will to make peace — *a kingdom's weariness rises with its battle dead as a share of its people, and feeds the peace; unrest waits for N56*
- [x] The admin view shows armies, their soldiers and ranks, and each war's dead by battle and place — *N70: the Society tab (each army, its camp, supply, morale and siege, its soldiers by state and how they were raised, its levy by place; each war's roll by battle; deaths by cause with war deaths counted apart), person and place cards*
- [x] Tests, README, this roadmap — *N70: bounds `levies-bounded`, `nobody-serves-an-ended-war`; README section*

- **Done when:** a war raises levies from real Millbrook serfs who march to a battle; a levy survives three battles and is promoted to sergeant; those killed are on the war's roll of the fallen with the battle named, their families grieve and one carries a grudge against the enemy; a missing soldier comes home after the peace; the admin view counts the dead by cause, and war dead are never mixed with plague or famine deaths.

> **N56–N59 first cuts built (2026-11-30)**, with ambush, sabotage, faction orders and splits, freed serfs, bounties and the treaty clause added 2026-12-01 (tests `stage5-extras.test.ts`), and the leftovers on 2026-12-05 (tests `unrest-leftovers.test.ts`): the band's creed in its own words, its marks on the map, the defend order, a liberation group's own order, curfew guards, longer slave hours, prices, the watch and the bands meeting the player, and a liberation leader who talks, in `packages/server/src/game/unrest/`, behind `config.society.unrest` and `config.society.runaways`, with tests `n56`–`n59`. What is not built is listed under each step.

## N56: Grievances and uprisings

**Status:** 🟨 First cut built 2026-11-30; ambush and sabotage added 2026-12-01; the creed in the band's own words (the model's `band-creed`, `unrest/words.ts`, kept only if it names the target and invents nobody; the template stands otherwise) and its marks on the map (a threat nailed up, the place it sabotaged, a gibbet after a rising put down: `marks/rules.ts` `bandMark`) added 2026-12-05. Not built: sprites beyond the marks.

**Implementation plan:** [plans/n56-grievances-and-uprisings.md](plans/n56-grievances-and-uprisings.md)

**Goal:** people band together against someone who keeps wronging them: commoners against a cruel noble, serfs against a harsh lord.

**The rules:** code counts grievances per oppressor across a place. Past a threshold, a small rebel faction (N13's `rebel` kind) is founded with the aggrieved as members and the oppressor as its target. Gossip does the recruiting.

- [x] Grievance totals per oppressor; threshold by place size
- [x] Founding a local band: leader (the boldest, most aggrieved), members, target, creed (model-written) — *the template creed at once; the model words it in the background when the player is in the place, from the wrongs its members hold (2026-12-05)*
- [x] The band acts: recruit, hide, threaten, ambush, sabotage, revolt — *ambush (2026-12-01): two or three of the boldest lie in wait for one of the watch, a real row; won, he's killed or beaten; lost, one of them dies or goes to court; sabotage: the lord's granary, mill or well (the place's food and coffers), or a row's hayricks*
- [x] A revolt that succeeds can take a settlement (a breakaway, N13 politics); one that fails ends in punishment and fear
- [ ] Tests, README, this roadmap

- **Done when:** a noble who abuses several commoners is targeted by a band they founded, which recruits through gossip and revolts; the revolt's outcome is news across the realm.

## N57: Player-led factions

**Status:** 🟨 First cut built 2026-11-30; more orders, splits and how others treat it added 2026-12-01 (`unrest/orders.ts`). Taking a board job as a faction built 2026-12-04 (`boardjobs/faction.ts`: a cull, cure or rescue on the board where the player is; those loyal enough go, and the pay goes to the faction's purse). Defend, and a liberation group's own order to free slaves, added 2026-12-05 (`unrest/orders.ts` `orderDefend`, `orderFree`), with a "Found a liberation group" button on the panel.

**Implementation plan:** [plans/n57-player-led-factions.md](plans/n57-player-led-factions.md)

**Goal:** the player can found and lead their own band, guild, company or rebel group, and be followed, doubted and betrayed by its members like any leader.

**What exists:** the player can join factions (N7, N13's guilds, `/joinguild`) but never found or lead one. NPC leaders already found, recruit and split factions (N13.4).

**The rules:** a player faction is an N13 faction like any other, with the player as its leader. Members are NPCs who join by N38's scoring (pay, cause, loyalty to the player, fear, ambition) and keep judging the player: unpaid wages, defeats, cruelty or a broken promise lower loyalty; an ambitious, disloyal lieutenant can split off or betray the player (N13.4's split rule).

- [x] Found a faction (a sellsword company, a trading house, a rebel band, a liberation group): a name, a creed, a seat, starting coin — *all four on the player's panel (2026-12-01)*
- [x] Recruit NPCs (townsfolk, adventurers, veterans, runaways) who choose to join or refuse; ranks and offices the player hands out
- [x] Give orders: raid, trade, recruit, spread a rumour, go to war (N55) — *trade (a house's profit out of a market into its purse, which pays wages first), go to war (a company's members become sellswords on a crown's roll), talk against the head (grievances N56 counts), take a board job (2026-12-04); defend (2026-12-05: those loyal enough at the seat stand guard for eight days, and fight the lord's men on a traitor's word or raiders on the place); free slaves (a liberation group, by night, against the watch about: those freed join it)*
- [x] Loyalty per member; desertion, splits and betrayal — *splits (2026-12-01): a passed-over lieutenant, ambitious and cooling, walks out with those who think as little of the player and founds a faction of their own*
- [x] Other factions and kingdoms treat it: each season a repressing crown puts a price on a rebel band that has won; rival guilds turn on a growing trading house; a company's paymaster thinks better of it and that crown's enemies worse
- [ ] Tests, README, this roadmap

- **Done when:** the player founds a rebel band in Millbrook, recruits aggrieved serfs who join for their own reasons, leads a raid on the lord's granary, and an ambitious lieutenant later betrays the band to the lord when wages stop.

## N58: Kingdoms react to unrest

**Status:** 🟨 First cut built 2026-11-30; freed serfs added 2026-12-01 (`unrest/freed.ts`); the effects in play finished 2026-12-05: curfew guards on the map, longer slave hours, prices, the watch stopping the player and bands sounding the player out (`unrest/encounters.ts`).

**Implementation plan:** [plans/n58-kingdoms-react-to-unrest.md](plans/n58-kingdoms-react-to-unrest.md)

**Goal:** a kingdom that has seen revolts (its own, or a neighbour's) becomes scared, repressive or conciliatory.

**The rules:** each kingdom keeps an **unrest memory**: recent revolts, uprisings and rebel factions, weighted by distance and age; a neighbour's revolt counts once its news reaches the court (N33). The ruler's traits and the court's mood pick a response. Policies are temporary and decay unless renewed, so a kingdom can swing between them.

- [x] **Repression** (harsh or fearful rulers): more guards and patrols, curfews, heavier tithes or labour, public punishments, hunts for rebels. Revolts get rarer for a while; grievances build faster
- [x] **Concession** (cautious or pragmatic rulers): lower taxes, freed serfs, pardons; nobles who lose out resent the crown (a noble faction) — *freed serfs (2026-12-01): a crown with serfs that concedes frees a share (three in ten, by lot) in each place's own day; real rows become commoners*
- [x] **Fear without action** (weak rulers): nobles hire private guards, flee, or ally with other crowns for mutual defence against revolts (a treaty kind)
- [x] Effects in play: townsfolk's schedules (curfew, longer slave hours), chatter (whispers, guards harassing), prices, taxes and how guards treat the player; rebels may approach the player — *2026-12-05: a crackdown where slavery is law gets slaves up an hour earlier and works them late (`CrowdDay.slaveHours`), and that wrong is held against their master; under a crackdown blades are dearer (×1.3) and food and ale (×1.1), tax relief makes everything 5% cheaper; one of the place's own guards stops the player (a quarter of crackdown days, a tenth under a curfew alone, twice as often for one sworn to a band or wanted) and takes a fine into the coffers; a band with a reason (the player leads rebels, has a name, is liked by the leader, is hated by the target, was just shaken down) draws them aside, and the panel offers to join or tell the watch; the curfew posts guards at the ways out on the map*
- [x] Every response logged with its reason ("the queen tightened the curfew because of the Ashford revolt, 9 days ago, 2 places away")
- [ ] Tests, README, this roadmap

- **Done when:** after a revolt next door, a harsh ruler's kingdom imposes a curfew that the townsfolk's day follows, and grievances there rise faster; a cautious ruler lowers taxes instead and a noble faction forms against them; both policies fade if unrest stays quiet.

## N59: Runaways and liberation

**Status:** 🟨 First cut built 2026-11-30; bounties, the treaty clause and the player hunting or helping runaways added 2026-12-01 (`unrest/bounty.ts`); a liberation leader who talks from their own history added 2026-12-05 (`unrest/leader.ts`).

**Implementation plan:** [plans/n59-runaways-and-liberation.md](plans/n59-runaways-and-liberation.md)

**Goal:** a slave can run away, survive, and found a group that frees other slaves. Free kingdoms choose how to treat runaways, which drives diplomacy and war.

**The rules:**
- **Escape:** a slave's daily chance comes from grievances, mistreatment by their master, boldness, a missing guard or a festival, and rumours of a free kingdom nearby.
- **Runaway policy:** each free kingdom chooses, per slave kingdom, from its ruler's traits and its opinion of that kingdom: **shelter** (refuge; relations fall per runaway; the slave kingdom may demand them back and refusal can lead to raids or war), **return for a reward** (border guards hand them back for coin; relations improve; its own commoners and any abolitionist faction resent it), or **ignore** (no help, no hunting; runaways more likely to join gangs or the liberation group). A new ruler re-decides; a treaty can include it ("return runaways"); pressure (war threat, bribe, a liberation hero's renown, unrest at home) can shift it. Every change is news.

- [x] Escapes, and the run: travel toward a free place or the wilds; road encounters can catch them; caught runaways are punished and returned, and other slaves hear of it
- [x] Bounty on a runaway: a board job (kind `runaway`) at the place they ran from, which the player can take or leave; taken, they catch the runaway where they're making for and are paid from that place's coffers
- [x] **Liberation group:** a runaway who survives and has renown founds a faction with a hidden camp (like N15's bandit camp); it raids to free slaves, recruits the freed and grows
- [~] Ripples: slave kingdoms tighten control after escapes or raids (feeds N58); hope among slaves raises escape chances; a strong group can take a settlement (feeds N64)
- [x] Runaway policy per free kingdom, its changes and its treaty clause — *a slave kingdom buys a `return_runaways` clause in its treaty with a free neighbour (a greedy or timid ruler agrees); the law stays `return` while it holds; sheltering one breaks it*
- [~] Border guards, NPC talk and bounties follow the policy in play
- [x] The player can join the group, hunt runaways, or help one in — *help: no catcher finds them, and a border that would hand them back is crossed by night*
- [x] A liberation leader can rise to a talking NPC with their own history — *2026-12-05: the founder is ready to talk at once (realm/rise.ts `readyToTalk`), and their file is written from the records: where they were a slave and to whom, how they ran and where to, their group and camp, the raids and how many they freed; each raid is a deed*
- [ ] Tests, README, this roadmap

- **Done when:** a mistreated slave escapes during a festival, is sheltered by a free kingdom whose relations with the slave kingdom then fall, founds a liberation group that frees others in a raid, and the slave kingdom cracks down; a free kingdom with a "return" policy hands a runaway back for coin and its commoners resent it.

## N71: Upkeep and neglect

**Status:** 🟨 First cut built 2026-11-30 (`game/upkeep/`; `UPKEEP=off`); the player's part added 2026-12-01 (`upkeep/player.ts`), asked for by the user that day ("the mayor or people of the place invest in the place where they stay; if not, the streets might get dirtier and then there might be robbery and other things"). Placed here because it builds on N69's heads and treasuries and feeds N56's grievances; N61's outbreaks read it (its spread and its starts, more for rats and foul water). Not built: an admin chart over time, sprites for refuse and broken shutters.

**Implementation plan:** [plans/n71-upkeep-and-neglect.md](plans/n71-upkeep-and-neglect.md)

**Goal:** a place is only as good as what its people put into it. A head who spends on the streets keeps the place, a greedy one lets it rot, and its well-off residents can step in; a place let go grows dirty, and dirt brings robbery, sickness, unease and anger at the head.

**The rules:** each place has a **care** number (0..100). Each day the head spends on the works from the treasury, by their greed (a skilled steward or clerk makes it go further); the people keep their own doorsteps, more when they prosper; crowding, winter, raids and war wear it down. Twice a year a generous, well-off resident pays for a street in a place gone dirty. Under 50 the place is dirty: prosperity and mood fall, illness rises, the thieves' guild steals more and is seen less, the poor rob their neighbours in the dark lanes, and the people hold it against the head (counted by N56).

- [x] Care per place, the head's spending through the ledger, the people's own care, wear from crowding, winter, raids and war
- [x] Residents who invest: a donor pays for the streets (coin, a deed, renown, news)
- [x] Dirt lowers prosperity and raises unease; more illness deaths (until N61); `SiteDay.squalor` for N61
- [x] Robbery in the lanes, and more and less-seen guild thefts
- [x] Neglect grievances against the head, counted into bands
- [x] Talkers know when their place has gone dirty; falling filthy and cleaning up are news with the why
- [x] Bound `care-band`; tests (`tests/n71.test.ts`)
- [x] The player pays for the streets, petitions the head, or takes a cleaning-up job — *2026-12-01: coin buys days of the works; a petition once a season moves a generous head to spend a fortnight's works; a day's sweeping, paid by a head who spends on the works*
- [x] The admin place card shows the streets
- [ ] Sprites (refuse heaps, broken shutters, unlit lanes) and an admin chart over time

- **Done when:** under a greedy head a town goes filthy within a few years while a generous head's town stays kept; the filthy town has robberies in its lanes and grievances against its head; a rich resident pays to mend its streets and it is news.

## N72: A director for twenty thousand

**Status:** ✅ Steps 1–5 built 2026-12-08. Steps 4–5: **a chronicle per kingdom** (`director/regionChronicle.ts`, call kind `region-chronicle`, budget 12 a day: one call a night for each kingdom with news of importance 3+, over its top 8; tools `add_news` (realm news at a named place of the kingdom, carried on by the road), `add_lore` (news of kind "history"), `propose_job` (a cull or delve on a place's board, only against a pack or dungeon really near it, paid by the place), `propose_trait_shift` (a named figure of the day's news, ±0.03); refused: invented names, places of other kingdoms, unknown people; at most 3 accepted a kingdom; queued by `Town.regionChronicle` beside the town's, only when DIRECTOR is on); the town's chronicle now reads `4 + talkers/8` events (at most 12) and accepts three quarters; **one day's log** (`realm.directorDay`, `game/realm/directorDay.ts`): the morning's pushes, the master's nudges (and the master's prompt now lists the morning's pushes, "already done"), the night's chronicle decisions; admin "Directors" table. Not yet: the `director-busy` bound, `mission`/`alms`/`pilgrimage` (N74), lore into N68's legends. Step 3: **muster** (heavy: after a raid in the last 4 days or under a crackdown, a place with 120 in its treasury has its captain hire 2–4 watchmen, sellswords first, for 12 days, paid from the treasury, given beats on the rough streets and the gate, and sent back to their own work after; `settlement.muster`, `roles/watch.ts` `musterWatch`) and **rivalry** (heavy: two guilds of one trade seated within a day undercut each other, stances −25 and 4% of each coffer; at −60 the stronger, if twice the other, buys it out with N69 `merge`, else they are at daggers drawn); heavy pushes also capped at one a kingdom a day (`HEAVY_PER_KINGDOM`). 96-day realm runs: 16–19 musters; rivalries are rare (few same-trade guilds sit a day apart). Steps 1–2 built 2026-12-08 (`game/realm/director.ts`, admin `admin/director.ts`, `tests/n72.test.ts`): budgets per kingdom (`budgetOf`, `PEOPLE_PER_PUSH` 1500, env `DIRECTOR_PEOPLE_PER_PUSH`), one push a place a day, quiet places first (`quietDays`, `quietBonus`), cooldowns by kind, `HEAVY` pushes capped at 2 a day, outlaw foundings 1 a day, other foundings 1 a day per kingdom, `MAX_FACTIONS` 24 → 36 (seed 1 sat at 24 from its first year, so no guild could be founded), the adventurers' guild for a village in danger (in its nearest town, score by danger, 5 founders), `open_branch` and `festival` (a tournament in a quiet town), bounties sooner in quiet places. In 96-day realm runs pushes went from about 1.5 a day to 3, adventurer figures from 5 to 17 (seed 1) and 3 to 27 (seed 2); 4 seeds × 3 years held every bound. Not yet: `post_jobs` (the market already posts realm jobs), `hire_hands` and `match` (they need rows: N73 and a place-day push), heavy `muster`/`rivalry`, the chronicle per kingdom, the shared log with the master. Planned 2026-12-08, asked for by the user ("the realm director and nightly chronicle, 3 for 20,000 NPCs, is very little; the world will be boring").

**Implementation plan:** [plans/n72-a-director-for-twenty-thousand.md](plans/n72-a-director-for-twenty-thousand.md)

**Goal:** the director's pushes grow with the people (per kingdom, at most one per place a day), quiet places are pushed first, there are more kinds of push than crises, the chronicle runs for every kingdom each night, and the code director, the master and the chronicles share one day's log.

## N73: Members with real jobs

**Status:** ✅ Built 2026-12-08. Step 6, **the other trades** (one small file each under `game/roles/`, run by `trades.ts` `tradesDay` in a place's offices day after the watch): smiths swear their **apprentices** with them (`apprentices.ts`, a roster role, never recruited); in autumn farmers of an association take on **harvest hands** for 6 days, paid from its coffer, who join their household's crew in the fields (`harvest.ts`, farm/day.ts); **healers' rounds** (`rounds.ts`): healers and nurses keep districts (the rough quarters first, twice over in a sickness) and nurse an outbreak (`nursed` by the guild); **hunters' grounds** (`grounds.ts`, record `grounds`): each hunter keeps a pack's range a road away at most and thins it (3% a day, 8% with a bounty, never the last); **thieves' streets** (`thieves.ts`): cutpurses in the crowds, footpads in the dark lanes, lookouts where they work (a lookout steals nothing; a theft on their street is seen at `LOOKOUT_COVER` 0.6); **gangs' lookouts** (`lookouts.ts`): a gang pays 1–2 of its place's people a week to watch the road (hire role `lookout`), and springs on travellers near it at 0.45 instead of 0.3 (`faction.lookouts`, travel.ts `LOOKOUT_SPRING`). Shared posts in `posts.ts`; one who leaves the guild goes back to the streets. Admin: "Works" on a person, "Trades at work" on a place. Healers', hunters' and smiths' guilds are rare in generated realms, so those parts seldom run yet. Not yet: quitting unpaid, meeting contracts, discipline, clergy roles, director `hire_hands`. Steps 4–5: **adventurers by grade** (`roles/adventurers.ts` `musterDay`, in the market's day: an adventurers' guild whose halls have room and jobs waiting two days unclaimed near a hall, more than its parties there could take, takes on one of the place's people a day through `fromCrowd`, keeping their row's grade; adventurers and hunters about doubled in 2-year runs, seeds 1–2), **heads' agendas** (`roles/agenda.ts` `agendaDay`: each guild or association head picks lead, recruit, books or meet a day, scored with parts kept on `fac.agenda` and an importance-3 `head-agenda` event; lead forms the head's own party with the best free hands for the hardest job left on the board; recruit sets `fac.drive` (+12 drives a year for three days); books raises dues on a bare coffer and eases them on a full one; meet warms both heads and the two guilds' stances). Not yet: contracts from meetings, discipline, rows in parties without rising. Steps 1–3 (`game/roles/`, `tests/n73.test.ts`): **rosters** (`rosters.ts`: roles per trade with the jobs that hold them and a cap per hall by the place's size; recruiting only into an opening; a place's day lets go sworn townsfolk who fit no role or are past the cap; adventurers no longer take in guards), **the watch on named streets** (`watch.ts`: each district a need, more where thieves keep a den, in filth or under a crackdown; the captain sets beats weekly, most guards keep their street; work `zone:d:<kind>` walks them there; gates kept by the guards of that quarter; a theft is seen by the guards on its street), **hired hands** (`hire.ts`: hire records with employer, wage and end day, paid from the guild's coffer; merchants hire porters and caravan guards, asking past hands first). Admin: roster rows on a faction, "The watch" on a place, role, beat and hire on a townsperson. Not yet: quitting when unpaid, harvest hands, the director's `hire_hands`, a measured theft-by-coverage check. Planned 2026-12-08, asked for by the user (guards on a particular street, adventurers taking quests by level, guild masters taking hard quests, recruiting, keeping the books and meeting people, traders hiring carriers instead of counting townsfolk as members).

**Implementation plan:** [plans/n73-members-with-real-jobs.md](plans/n73-members-with-real-jobs.md)

**Goal:** every member of a guild or faction holds a role with a duty their day runs; work a guild doesn't want as members is done by hired hands on a wage; heads have a daily agenda.

## N74: Faith and laws that matter

**Status:** ✅ Steps 1–5 built 2026-12-08. Steps 2–5 (`game/faith/life.ts`, `game/realm/laws.ts`): **laws proclaimed** on market day in the kingdom's capital, cities and towns (`proclaimDay`, news of kind "proclamation"; `kingdom.proclaimed`), and **talkers told the laws that touch them** (`lawsTouching`: curfew and crackdown for all, runaways for the unfree, heresy for another faith, the crown's faith for the devout; added to the talker's standing line); **holy days** (one in seven per faith, `holyDay`): in a place with a temple the devout (devotion 0.35+) attend and **tithe** (0.6 copper × devotion, minted with their work; 35% sunk as the priest's keep and the temple), the place's mood gets hope +4, and in hunger the flock's devotion rises if a faith brought alms within the season and falls if not; **faith pushes** in the director: `alms` (the place's faith pays a neighbour for grain: food +12 there, −6 at the giver, coin moved), `mission` (a faith with 200+ sends a preacher within 3 days' travel, into N50's missions), and heavy `bless` (a crown at war: ruler support +4) and `denounce` (a state church against a cult in its kingdom: stances −30, the ruler leans to persecute); **laws lean on the state faith** (`TENET_LAWS` in `PRESSURES`: mercy → lenient punishments, purity → persecute heresy, charity → tax relief, martial → heavy levy, obedience → repress unrest, liberation → shelter runaways) and each season a ruler whose laws go against them is rebuked (support −2 a law); bound `tithes-band`. Admin: each faith's next holy day, "Faith at work" counts, laws against a crown's faith. Not yet: the crowd walking the devout to the temple, N38 faith actions (`pray`, `attend`, `confess`...), clergy as roster roles, pilgrimages beyond N50's festival ones. Step 1 built 2026-12-08: the admin's "Laws of …" sections (every key of `policyKeysOf`, in words, `game/realm/laws.ts`) and "Faiths" (`admin/society.ts`); the player reads a kingdom's laws posted in its places (`player.laws`, the journal's "Laws you know") and sees each place's faith. Planned 2026-12-08, asked for by the user ("there is no religion influence, and domain laws and religion are not listed").

**Implementation plan:** [plans/n74-faith-and-laws-that-matter.md](plans/n74-faith-and-laws-that-matter.md)

**Goal:** every law and faith is listed for the admin and the player; faith shows in daily life (services, tithes, alms, clergy, missions); laws are proclaimed and known, and lean on the state faith.

## N75: Who rules, and how

**Status:** Planned 2026-12-09, waiting for the user's go-ahead. From the [2026-12-09 review](plans/review-2026-12-09-what-feels-unreal.md), asked for by the user ("some churches have more influence on the rules and kingdom, some kingdoms who don't follow religion have less, some kingdoms are democratic and some monarchy, and things can change").

**Implementation plan:** [plans/n75-who-rules-and-how.md](plans/n75-who-rules-and-how.md)

**Goal:** kingdoms ruled in different ways (crown, elected crown, council, church, chief), the throne passing by the kingdom's own law with regents, houses and claims, councils that vote, and a legitimacy that decides how hard a ruler is to unseat; step 0 fixes the crown bugs of the 2026-12-09 review.

## N76: Churches with power, and kingdoms without

**Status:** Planned 2026-12-09, waiting for the user's go-ahead. From the [2026-12-09 review](plans/review-2026-12-09-what-feels-unreal.md), asked for by the user ("some churches have more influence on the rules and kingdom, some kingdoms who don't follow religion have less, some kingdoms are democratic and some monarchy, and things can change").

**Implementation plan:** [plans/n76-churches-with-power.md](plans/n76-churches-with-power.md)

**Goal:** kingdoms differ in piety, a church's hold on a crown grows and shrinks with its flock, clergy and coffer and the ruler's own faith, worldly kingdoms may keep no state faith, and great churches crown, refuse and cast out kings while crowns tax, seize or change their church.

## N77: When the order changes

**Status:** Planned 2026-12-09, waiting for the user's go-ahead. From the [2026-12-09 review](plans/review-2026-12-09-what-feels-unreal.md), asked for by the user ("some churches have more influence on the rules and kingdom, some kingdoms who don't follow religion have less, some kingdoms are democratic and some monarchy, and things can change").

**Implementation plan:** [plans/n77-when-the-order-changes.md](plans/n77-when-the-order-changes.md)

**Goal:** how a kingdom is ruled changes for visible reasons: charters, a franchise widened or narrowed, revolutions, coups, usurpations, restorations, theocracies rising and falling.

## N78: Ties between crowns

**Status:** Planned 2026-12-09, waiting for the user's go-ahead. From the [2026-12-09 review](plans/review-2026-12-09-what-feels-unreal.md), asked for by the user ("some churches have more influence on the rules and kingdom, some kingdoms who don't follow religion have less, some kingdoms are democratic and some monarchy, and things can change").

**Implementation plan:** [plans/n78-ties-between-crowns.md](plans/n78-ties-between-crowns.md)

**Goal:** kingdoms like and hate each other for lasting reasons (faith, marriages, claims, borders, the way the other is ruled), and wars have causes.
