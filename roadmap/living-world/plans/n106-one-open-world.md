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
- **Switch.** `OPEN_LAND=off` brings back a map per village.

## Not done

- Interiors, woods, camps and mines are still maps of their own.
- The clock still runs at two speeds: a minute a step in a village, about a seventh of that on the road.
- Wild creatures out on the road don't show from inside a village.
- Townsfolk who leave for the road still walk out by the old west gate.
