# N134: the later lands in full leaf (2026-12-25)

N131 made desert, snow, mountain, steppe, moor, jungle, volcanic, badlands and lakeland, each with its essential plants. N132 gave the older lands a second layer. This joins the two: Anand asked for every kind of land to be full, not only the green ones.

## What there is

- **81 new kinds** at the end of `KINDS` (`nature/floraKinds.ts`), 368 in all. Each land has thickets of its own (`shrub`), things lying about (`litter`: sun-baked stones, heaps of snow, red slabs, black lava, great roots) and more flowers and trees.
- **Older second-layer kinds** that suit these lands have weights in `WIDER` (young spruce in the snows, tussock on the moor, grey willow by the lakes).
- **`UNDER` rows** in `nature/flora.ts` for snow, broken rock, ash, heath, dry grass and red earth, and more in the first layer there. Under trees and beside water these grounds grow a wood's floor or a bank's plants (`SOIL`).
- **Web view**: sand, paths and water now meet hill grass, dry grass, snow and the other covers with a soft edge.
- **Trees and stones stand on the ground round them** (`seatGround` in `view/flora.ts`): a birch on the heath no longer has a square of snow under it. This holds within a patch; the old lands are as they were.

## How full

Share of tiles with nothing on them, on open land at middle warmth: desert 40%, snow 34%, mountain 32%, badlands and volcanic 30%, lakeland 29% (much of it open water), steppe 19%, moor 13%, jungle 9%. Deserts and snows are meant to keep open ground.
