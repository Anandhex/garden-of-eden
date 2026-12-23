# N111: one walking pace (2026-12-22)

Gap 4 of the realism review: since a step on the road passed a whole game minute, the player walked seven times slower than everyone else. The nearest village was three days off on foot and ten hours for a pedlar.

- **The pace** (`config.roadStepMinutes`): a tile of the road passes a seventh of a minute, `WALK_PACE` like every journey's. A mount, the weather and weariness change it as before, and needs go by the distance.
- **The step** (`RoadPlay.stride`, `view/session.ts`): Anand's rule that a step on the road takes the time a step in a village does still holds. In open country one press of a key is a stride of seven tiles, a minute. Within 16 tiles of a traveller, a beast, a place beside the road or a village's edge a press is one tile, so nothing is overshot, and a stride is cut short when something comes near.
- **Meeting people:** travellers still stop as the player comes near (`road/hold.ts`), or nobody passing could be spoken to.

**Changed 2026-12-23** (Anand: shorter steps, so the townsfolk don't race about while the player walks): a step in a village or a room now passes a seventh of a minute too, the same as a tile of the road (`config.stepMinutes`, `player.stepClock`). Before, it was the village step that was a whole minute.

Shrinking the land between villages was looked at and left: their real maps would lie on top of each other.
