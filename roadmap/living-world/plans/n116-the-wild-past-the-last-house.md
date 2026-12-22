# N116: the wild past the last house (2026-12-22)

The last gap of the realism review: a village and the land around it are one map (N106), but its animals were only there for a player on the road. And every kind of them was drawn as the same grey beast the size of a wolf, one picture for a flock of ten.

**Seen from inside.** `wildNear` (N26F) and `animalsNear` (N28) take the spot they are looked at from, so a player in a village sees the animals of the land outside it, at the very places the road would show them. None stand among the houses. To hunt one, walk out after it.

**Drawn as what they are** (`iso/wildlife.ts`, the 2.5D view). Every animal of the species files has its own shape, colours and size beside a person: deer, goats, foxes, cats, hares, badgers, snakes, frogs, seals, waders, geese, songbirds. A group is drawn as that many animals (eight at the most), each on its own bit of ground; hawks, buzzards, gulls and bats are on the wing. `look.herd` in the frame carries the number. The kind and number show when pointed at.

**The nightly lives as the game does.** The ten-year balance runs keep people living in two places only, and the game has them living everywhere. A second nightly job (`everyone`) lives two seeds for two years with all of them. Its first run found 84 sorcery cases and 72 burnings a year, so a place that has tried a witch now rests three seasons (`magic.hunt_rest`).

**One wedding each.** A talker who rose from the townsfolk could marry in the cast while married among the townsfolk, and two men could be expecting. Neither happens now (`family.ts`).

Not done: woods, camps, mines and interiors are still maps of their own, so nothing outside is seen from them.
