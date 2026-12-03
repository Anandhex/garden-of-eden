[← Roadmap](../../ROADMAP.md) · [Living world overview](README.md)

# Stage 7: The player in the world

What the player sees, the life they lead, the world reaching out to them, and what the world remembers.

> **First cuts built 2026-12-01** (all four phases, each behind its own switch, all on by default). **Finished 2026-12-02:** what the first cuts left out is built (each phase's status says what), with tests in `tests/stage7-rest.test.ts`. What the player sees is built once in `server/src/view/ui.ts` (new **Journal** and **Life** tabs) and drawn by every client; the admin view shows each phase in the realm card's Society section and on place pages (`admin/playerWorld.ts`). Every new state keeps its own id counter (never `realm.next`), and every chance is a hashed die, so seeded replays are unchanged by these systems running. Tests: `tests/n65.test.ts`–`tests/n68.test.ts`.

## N65: The player's view

**Status:** 🟨 First cut built 2026-12-01, in `game/known/` (the player's notes) and `view/known/` (the pages, which never import the admin; switch `KNOWN_MAP=off` for the whole map). The journal lists news heard with who told it and how sure, stories, deeds and a chronicle; people known with where they were last known (stale until word arrives); places as last seen, dated; the map shows only places visited or heard of, a heard-of place with no numbers. Finished 2026-12-02: the map's borders and wars are **as last heard** (a place's crown and whether it is at war are what the player saw there or was last told, dated `asOf`; a war shows once word of it comes and stays on until word of the peace; news, beasts and notables only as known), a place's page has the **prices** of a few staples as last seen, dated, and a person's page has what they are, their **family** and whom they are **sworn to**, as learned with news of them or on meeting them. How they feel stays the player's own sense of it (`feelWords`), by decision 4.

**Implementation plan:** [plans/n65-the-players-view.md](plans/n65-the-players-view.md)

**Goal:** the player can see the living world they know about, without the admin view.

**The rules:** everything shown is what the player knows (N24's rule): heard, seen or been told, with how sure they are.

- [x] A journal: news heard (with who told them and how reliable), stories (N20) they know, quests, their own deeds
- [x] People they know: who they are, where they were last seen, how they feel about the player as far as the player can tell, their family and allegiances as known
- [x] A world map that fills in: places visited or heard of, roads (N63), borders and wars as last heard
- [x] Places: what the player knows of each (head, mood, prices, dangers)
- [x] Tests, README, this roadmap

- **Done when:** after a week of play the journal lists the rumours the player heard with their sources, the map shows a far city only once someone has told them of it, and a person's page shows a stale location until the player learns where they went.

## N66: The player's own life

**Status:** 🟨 First cut built 2026-12-01, in `game/life/` (switch `OWN_LIFE=off`), through the one `society` action (offered with the price, then confirmed). The player buys or rents an empty house (one whose household has died out), buys a workshop lot in a trade, hires hands at their asking wage (more where the player has a bad name), and the workshop makes and sells every day whether the player is there or not; the takings pay wages first, then the head's tenth weekly; unpaid hands grow sullen, pay themselves from the till and leave; unpaid rent is warned of and then the player is turned out; the hand sends word weekly while the player is away. The Life tab shows holdings, the ledger, the hands and the household (spouse and children from N11's marriages; "You don't age; they do."). Finished 2026-12-02: a business buys its **raw stock** at the place's market (paid into the place from the day's till) and keeps what the market didn't take on the shelf, up to three days' worth; a **field lot** (its grain goes into the town's stores) and a **shop** (wares bought at market and sold on), one of each, hired for like the workshop; **courting** anyone free and grown about the place through the `society` action (`court`, once a day each) and **marrying** them (`wed`: N11's proposal for a talker, N11's rules for a townsperson); **handing on** (`bequeath`) everything to whom the will names, or, with no will, by the kingdom's law (N45's `lawAt`: the eldest, or eldest son, of the player's grown children, then the spouse); and the player's **grown children** who live where a family business is come to work in it as apprentices.

**Implementation plan:** [plans/n66-the-players-own-life.md](plans/n66-the-players-own-life.md)

**Goal:** the player lives in the world like its people: a home, property, work and a family; the player doesn't age and comes back from death (decided 2026-10-23).

**The rules:** the same rules as NPCs (N25, N40, N45) apply to the player where they fit.

- [x] Rent or buy a house; own land, a shop or a workshop; hire people to run it (wages, theft, loyalty)
- [x] Run a business: buy, make and sell through N10's economy; taxes to the place's head (N13)
- [x] Court, marry and have children (N11's rules); a spouse and children with their own lives
- [x] No age for the player; their spouse and children age and inherit by the kingdom's law (N45); a will for the player's property
- [x] Tests, README, this roadmap

- **Done when:** the player buys a workshop in Millbrook, hires an apprentice who runs it while they travel, marries and has a child, and, after a few years pass (N35), the child is grown and works in the workshop while the player, unchanged, travels on.

## N67: NPCs come to you, and reputation by place

**Status:** 🟨 First cut built 2026-12-01, in `game/repute/` (switch `REPUTE=off`). Each deed moves how the place it happened in sees the player (N7's rule, a share for each person there who learns of it); elsewhere it is known only as word travels, about a third as strongly a road away and two days a road later, never more than where it happened. A stranger's first impression uses their own place's view, and a gate turns the player away where they are banished or the place's trust is low enough. A real person with a reason to find the player (the mother, father or spouse of someone the player freed; a gang member whose fellow the player killed) sets out for where they believe the player is, asks along the player's trail, and gives up after a few tries; a grateful one brings coin from their place's treasury, a vengeful one lies in wait by the gate road (an ambush spawn rule). At most two set out a week. Finished 2026-12-02: seekers **walk the roads** place by place (`route`, `at`) and meet the player in a town on their way or on the same stretch of road; besides thanks and revenge, a place that thinks well of the player sends its innkeeper to **warn** them of someone coming, a rebel band that respects them sends an **offer**, a lender whose loan is overdue comes to **collect**, and a place that respects them with a pack at its door sends someone to **ask for help** (a cull job on its board, posted by that person). **Factions and crowns** keep their own view of the player (deeds against a faction's people, deeds in a crown's lands). A place whose trust has sunk far enough sets a **bounty** that goes up as an N42 job on its board and on every board of its crown that word has reached, shuts those gates, and sends a guard or adventurer after the player; it is lifted when the place's view mends. Fine arms and armour earn a stranger's respect and a brand costs trust (`gearImpression`). Coaches won't take the player and fast travel stops at the gate where the guards would turn them away.

**Implementation plan:** [plans/n67-npcs-come-to-you.md](plans/n67-npcs-come-to-you.md)

**Goal:** the world reaches out to the player, and what they've done follows them, place by place.

**The rules:** N38's menu gains "seek out the player": an NPC who needs something the player can give, wants to warn or threaten them, or has an offer, travels to find them. Reputation is kept per place and per faction, and spreads by N33's carriers.

- [x] NPCs seek out the player with requests, offers, warnings, threats or debts to collect; quests come from people turning up
- [x] Reputation per place and faction: a hero in one town, wanted in the next; bounties that travel
- [x] People react to the player's renown, gear and deeds when they meet them
- [x] Tests, README, this roadmap

- **Done when:** an NPC whose son the player saved travels to find them with a reward, a gang whose leader the player killed sends someone after them, and the player is welcome in Millbrook but turned away at Highdale's gate after a crime there.

## N68: Legends, songs and the realm's history

**Status:** 🟨 First cut built 2026-12-01, in `game/legends/` (switch `LEGENDS=off`). The biggest realm news (a revolt that won, a war, a fallen city, a great death) becomes a legend that keeps its facts; news of the same kind at the same place within a year's quarter adds to it. A real innkeeper at or next to the place makes a song of it and sings it at their inn; the song is taken up at inns along the roads, and each retelling may drift (the dead, the place or who did it) while the legend keeps the truth; a player at an inn hears the version sung there. The weightiest legend names an era in the chronicle (at most one a year), a deadly one names a feature of the place ("the Rebels' Square"), and the era, songs and names are in every place's lore years later, so the people there can speak of them. The chronicle reads the truth in the admin view and only what the player knows in the Journal. Finished 2026-12-02: songs made today are **worded by the model** in the background (`song` call kind, through the invented-name check; the template ballad stands otherwise); the best closed **N20 stories** become legends too; a heavy legend gets a **monument** in its place's square, paid for by its crown's seat (a memorial mark, in lore); an unsung legend loses weight each year and, light and old, **fades** from lore; and every fortnight an innkeeper whose inn sings songs **takes them on the road** to the biggest inn town within two roads that doesn't sing them.

**Implementation plan:** [plans/n68-legends-songs-and-history.md](plans/n68-legends-songs-and-history.md)

**Goal:** the world remembers its past.

**The rules:** big events and N20's stories become legends: code picks them and keeps the facts; the model writes the song or tale from those facts (invented-name checks apply). Each retelling drifts, like N7's rumours.

- [x] Bards who make songs of great deeds and disasters and sing them in inns; NPCs refer to them years later
- [x] Named eras ("the Ashford Revolt", "the Long Winter") from the biggest stories
- [x] A chronicle of the realm the player can read (in the game, what's known; in the admin view, the truth)
- [x] Monuments and place names from events (the Weeping Bridge, Greyfang's Hollow)
- [x] Tests, README, this roadmap

- **Done when:** a revolt becomes a song sung in a Highdale inn within a season, its details drift with retelling, the era is named in the chronicle, and an NPC years later refers to it.
