# N106: one open world (built 2026-12-22)

Anand, 2026-12-22: "I feel the map should be open right now as a player enters the village the village gets loaded. I think it would be
better if the world loads as a some x by x grid around the player."

> **Outdoors there is one map. Villages, towns and the country between lie on one grid of tiles; what is near the player loads in a square
> round them, and what is far is let go. Walking into a village loads nothing afresh.**

## How it works

- **The sim is unchanged.** Road data (N26) keeps each settlement as a small block with gates; distances, journeys and every seeded roll
  are the same. The real village map is laid over its block on the same tile grid (`game/road/placed.ts`), at its true size.
- **Set down when near.** Places within 140 tiles of the player are set down (`placeNear`); the far ones are lifted once there are many.
  A map slides up to 14 tiles to keep clear of passing roads and rivers. Rivers and roadside places it would still cover go round it.
- **Joined up.** Where a road crosses a map's edge, a lane runs on to the nearest street. The ring of trees round the map is opened, and
  the outer band of grass takes the country's own ground, so a village has no straight edge.
- **Over the edge.** The player may walk in or out anywhere the edge is open, not only by a gate. Being held, banished or wanted still
  stops them. Travel from inside a village walks them out by the right road first.
- **The view.** Every outdoor frame has map id `road` and is in the land's tiles (`view/world.ts`). A village seen from the road is drawn
  with its buildings, lights and people, and people on the road are seen from inside it.
- **Coming up on a place.** Within 60 tiles of its edge its notables and the animals of its village are made, as a part of the player's step
  (`Town.comeNear`), so its talkers and creatures show from the road where they stand once the player is inside.
- **The square.** The land comes in patches of 16 by 16 tiles: what the screen shows at once, then the ring out to 40 tiles, two patches a
  frame. Patches past 72 tiles are dropped by the server and the client with one rule (`shared/src/view/land.ts`).
- **One pace of time.** A step on the road passes a game minute, as in a village (`config.roadStepMinutes`; Anand, 2026-12-22: "Match the
  time as a step in a village"). A day's walk is so about 70 game hours for the player on foot. Food, rest and the mount go by the
  distance as before. The realm's travellers still cover it in ten hours, so they stop as the player comes near (`game/road/hold.ts`).
  Fast travel, the coach and going along with a party keep the travellers' pace.
- **No edge, no gate.** Roads out have a signpost with where they lead. Townsfolk who work outside go out where the road to their work
  crosses the edge (`game/road/leaving.ts`).
- **Places grow outwards.** A place starts with room for half as many houses again. Once that is full it takes in a strip of the land beside
  it, one side at a time, with a lane from the nearest street and houses along both sides (`web/outgrow.ts`). Every building and street
  that stood stays where it is on the land, and homes keep their index. A strip on the west or north changes the tiles' numbers, so what
  is kept by tile goes by the first map's corner (`mapGrown`, `MarkStore.corner`, `Town.followGrowth`).
- **Switch.** `OPEN_LAND=off` brings back a map per village.

## Not done

- Interiors, woods, camps and mines are still maps of their own.
- Wild creatures out on the road don't show from inside a village.
