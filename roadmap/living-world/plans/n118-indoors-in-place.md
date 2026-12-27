# N118: indoors, in place (2026-12-22)

A house was a map of its own: the street went, and a room stood in the dark. Now the player goes in at the door and the village stays where it is.

The room's floor and furniture are laid on the land where the house stands, its door on the house's door (`roomOf` in the web server, `roomInPlace` in `view/world.ts`). The roof is off that building. The room is as big as the building (since 2026-12-27; it was bigger before): its floor is the building's tiles, its walls stand in the ring of tiles round them, and a building that reaches into that ring is lifted with the roof while the player is inside. The street, its people and its weather go on outside, a little darkened. The frame carries `map.room`; the 2.5D view comes closer by it and keeps rain off the floor.

Upstairs and cellar are the same: the floor in view changes, the street does not.
