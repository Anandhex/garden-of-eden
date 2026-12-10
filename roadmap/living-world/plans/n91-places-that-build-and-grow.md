[← Plans](README.md) · [Stage 6: N91](../stage-6-a-changing-world.md#n91-places-that-build-and-grow)

# N91 plan: Places that build their defences and grow

**In one line:** a place that feels **threatened** (bands of the wild near it, raids on it or its neighbours, a war on its border) **digs a ditch**, then **raises a palisade**, and if the danger stays, **builds stone walls**; each work needs **hands** (its own people by id) and **coin**, takes days, **wears out** when it is not kept, and stands in the fight. A place that is defended and does well **grows** from village to town to city, and **takes in more land** round it.

**Asked for by the user (2026-12-10):** "buildings are very static, they are always there, there is no new construction initiated. If the beasts are going to attack, a village might dig temporary trenches and a palisade wall, and eventually they might think of investing in stone walls; they need people and funds for this. If that works as expected a village can also grow into a town and expand its area, making more area its own."

**Seen, not only simulated** (the user, 2026-12-10: "all these things should be there visually too"): the defences go out with every frame and the three.js view draws them.

**Read first:** N13.2 (the realm economy: `build`, `neededBuilding`, `growOrEmpty`), N71 (care), N79 (cells, bands, raids, deposits), N73 (hired hands, `hire`), the user's rule that every NPC has an id (`crowdHands`, never `makeFigure`). Founding new places is N83's (the liveness thread); this phase only builds and grows places that stand.

## What existed

- `buildings.walls` 0..5 (stone walls), built by `build()` like any building: the coin is paid and the level appears some days later, with nobody doing the work. The walls branch fired only after a raid, near a full pack, or at war.
- `settlementSide` (military.ts) counts walls in defence (×1 + 0.3 a level); N79 bands weigh that strength before they raid (`fear`).
- Promotion (hamlet → village → town → city) by head count alone, and a place's land (N79 cells) fixed when the realm is made.

## Decisions

1. **One record on the settlement**, `works` (absent: nothing built yet): `fear` (0..1), `ditch` and `palisade` (condition 0..100, absent: none), `ring` (the head count the earthworks were dug round), the current `job`, the cells it has taken in (`land`), and a short log for the admin.
2. **Threat** (`threatOf`, works/threat.ts) is worked out each day from: raiding bands of N79 within three cells (by their size against the place's), full packs by the place, a raid on it in the last two seasons, a raid on a road neighbour in the last season, a war its kingdom is in. **Fear** follows threat up at once and fades slowly (2% a day), so a scare lasts about a season.
3. **The ladder:** fear ≥ 0.3 and no ditch → **dig a ditch** (its own people, unpaid, a few days). Fear ≥ 0.4, a ditch, 20+ people and the coin → **a palisade** (timber and paid hands). Fear high for a long time (two raids in a year, or a palisade breached), a village or bigger with 80+ people and the coin → **stone walls** (the old walls building: the stone dug from its deposits, masons paid). A place too poor or too small stops at the rung it can afford.
4. **Hands by id.** A job's crew is the place's own grown people, picked with `crowdHands` (labourers, porters, carpenters, farmers first), written as N73 `hire` records ("digging the ditch of Ashby"), paid from the treasury for the palisade and walls (unpaid for the ditch, as a levy). Where a place's people are a number, the crew is a number. The work goes at a man-day a hand (less in winter); a crew member who dies is not replaced.
5. **Wear and repair.** A ditch silts up (≈0.15 a day, more in spring) and a palisade rots (≈0.1 a day, faster in a dirty place, N71); a won raid breaks the palisade (−25) and fills the ditch (−10). While the fear lasts, a place repairs what falls under half; once it is safe, it lets them go, and a ditch at 0 is gone (news).
6. **In the fight:** `settlementSide` adds up to +10% for a ditch and +20% for a palisade (by condition), less when the place has outgrown its ring (more than half again the heads they were built round). Stone walls count as before. A stronger place is raided less (N79's fear), so works that work make a place safer.
7. **Growth.** A village becomes a town only with a defensive ring (a palisade over half kept, or stone walls) and a market; a town becomes a city only with stone walls. Short of that it waits, and the works build what it lacks ("to become a town"). On growing, a place **takes in land**: the nearest wild cell next to its own with no band, den or other place in it becomes its own (N79 `owner`), a town up to 2 cells, a city 4, a capital 6; and a place bursting its kind (a third over) takes one more a year. Each cell taken in adds 2% to its food (fields and pasture).
8. **Switch:** `WORKS=off` (`config.society.works`): the old walls branch comes back, promotion is by head count, nothing is dug.

## Steps

1. Threat, fear, the ladder, crews, wear and repair, the defence bonus, raid damage (works/). **Built 2026-12-10.**
2. Growth gate, land taken in, food from it. **Built 2026-12-10.**
3. Admin: a Works card section on the Society card (places at work, crews, rings, land taken in) and rows on the place card; N17.12 test. **Built 2026-12-10.**
4. Tests (`tests/n91.test.ts`): a threatened village digs and raises a palisade with named hands; a poor one stops at the ditch; works wear when safe; a palisade adds to defence; a village waits to be a town until it has its ring; growth takes in a wild cell; replay is the same.
5. Seen in the game (the user's ask, 2026-12-10): each frame's `map.locale.defences` carries the ditch, palisade, stone level, how far they reach and the work under way; the three.js view (`iso/defences.ts`) draws a dark ditch, a stake palisade with stakes missing as it rots, grey stone walls, gate gaps, and part-built works in raw wood or pale stone. **Built 2026-12-10.**
6. Not built: the player hired onto a crew or paying for the walls; walls round the map (art); gates and towers.

## Speed

A few sums a place a day; the band-threat map is made once a day from the bands list (a few hundred bands × 49 cells). Hands are picked once a job. Well inside the 2 s a realm day budget.
