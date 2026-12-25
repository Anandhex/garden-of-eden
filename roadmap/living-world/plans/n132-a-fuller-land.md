# N132: a fuller land (2026-12-25)

Anand: "the world looks too bare and uninviting and the flora and fauna are less". Asked for in the web view and in Unity, for every kind of land.

## Why it looked bare

- 63% of tiles had no plant, and a tile could hold one at most.
- In Unity grass stopped 34 m from the player and low plants 62 m.
- About 1.3 groups of animals to a stretch of country 96 m square. A marsh had almost none: its birds need water near, and only open water counted.
- A world begins on the first day of spring, when every tree was still bare and most flowers were under the ground.
- The recorded minute Unity plays with no server held no plants at all.

## What there is now

- **A second layer** (`underFor` in `nature/flora.ts`, `under` on a patch): long grass, saplings, thickets, fallen logs and boughs, stones, leaf fall, shells, ant hills. 36 new kinds, 6 new forms, 2 new spots (`shrub`, `litter`). It stops nobody and no rule reads it. Tree tiles are unchanged, since they are rules.
- **More of the first**: the share of tiles with a plant is higher everywhere, and small kinds stand two or three to a tile.
- **Each land its own look** (`nature/landLooks.ts`, `land` on a patch): what its grass, soil and rock are multiplied by, how dry, tall and thick the grass is, how many butterflies, dragonflies and fireflies there are.
- **Grounds of their own**: snow, broken rock, ash, heath, dry grass and red earth, in both views. A client that does not know one draws grass.
- **Further off** (Unity): low plants to 105 m, thin grass to 84 m, made a few rows a frame.
- **Animals**: up to eight groups to a stretch instead of four, about 4 on average; game among them as often as before. Marsh, reeds and fords count as water.
- **Spring opens green**: trees are bare from late autumn to the last days of winter.

## Rules

- Butterflies, dragonflies and fireflies are weather, drawn by the client. Every beast and bird is still one the server placed, with an id.
- `under` and `land` are for drawing. Do not make a rule read them.
- New kinds go at the end of `FLORA`; patches carry places in that list.
