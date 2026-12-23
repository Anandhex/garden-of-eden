# N125: the wild worth walking (2026-12-23)

Anand: "can't hunt animals in the wilds can't pick any herbs there or no monsters in the wild the wild seems to be too boring". All three existed in the simulation and none of them reached the player. (The map he asked for in the same message is N126.)

**What was wrong.** A click on an animal in open country only walked there. An animal keeps a few tiles past the distance it bolts at, and hunting needed the player beside it, so nothing could ever be hunted. Herbs were never drawn: they were a button that showed within three tiles of a patch nobody could see. Monsters came out only on stretches of road that a pack holds; the bands of N79, tracked in every land cell, never crossed the player's way.

**Hunting** (`nature/wild.ts huntAnimal`, `huntReach`). Click an animal, or press F when one is near: the player follows it and tries from as near as it lets anyone come (deer and the shyer game now let the player into sight before they bolt). One check on agility and the hunting skill; a dog, a bow or a long weapon help, and the skill grows. A boar or an adder turns and fights. The lord's deer are still the lord's. Each chunk may hold two more groups, of game only.

**Herbs, berries and mushrooms** (`plantsSeen`, `iso/plants.ts`). Every patch is drawn in its own shape and colours, with leaves only when there is nothing on it to pick. Point at one for its name; click it, or press F beside it, to pick it. Low plants have a layer of their own, one patch to about two hundred tiles, so there are a few in sight. Patches stand on open ground only. Lookalikes still fool the unskilled.

**Bands of the wild** (`road/bandsAbout.ts`). Each game hour the bands of the land cell the player is in, those of the next cells, and a pack near its lair may cross the player's way: wolves, bears, goblins, gnolls, and rarer things. They are the tracked beasts, so what is killed is gone from the band. Once a day for each, one lot at a time, no more of them than the player's level and company could live through, and never within 90 tiles of a settlement. By day they stop twelve tiles off and the player is told they have not noticed: go round, or go for them. Within seven tiles, or in the dark, those that hunt people come on. Goblins, orcs, gnolls, trolls, skeletons, unicorns, griffons and the rest have pictures of their own (`iso/wildlife.ts`); they were all one grey beast.

**Lost, but not stuck.** Walking by click stopped short once the player had lost their bearings: a step could stray against water again and again. Steps now stray only onto open ground, and the walk finds its way again from there.

**Knobs.** `road.band_rate`, `road.band_next_door`, and the hunt's minutes.

**Left.** Bands do not hunt the game animals round the player. Beasts of the deep water (sea serpents, river wyrms) are not met from the bank.
