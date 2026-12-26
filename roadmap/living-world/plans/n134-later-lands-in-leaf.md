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

## What it costs in Unity

Measured in the editor on an 8 GB MacBook Air at 1920x1080, a capital's market with 732 people (seed 22, Salthurst):

- **Standing still**, a picture takes about 20 ms. Without the people it takes about 11 ms; without all the grass, or without all the low plants, the change is within a millisecond.
- **Walking there**, the longest stop was 247 ms and is now 28 ms; the middle frame's own work went from 4.1 to about 1.4 ms (this is without waiting for the picture to be drawn).

What was slow, and what was done:

- `Mirror.PatchAt` made a piece of text for every tile asked for. It now tries the last patch first, and finds others by number. Everything that asks about the land gains, the people's walking too.
- `Ground.Grow` set out all the near grass in one frame every 3 m. It now does 12 rows a frame, and the old grass stands until the new is done.
- `Copies.Set` made every house and tree again whenever a patch came. A block where nothing has changed is now kept.
- The country beyond is laid on the frame after the rest.

## Light under the trees

The floor of a jungle or a thick wood was nearly black at noon in the 3D view, because crowns were as solid as walls.

- `EdenKit.shader`, shadow pass: crowns have gaps, the same ones all along a line to the sun, so beams reach the floor through several crowns and show in the air. Only what stands more than 1.6 m high in its own shape has them.
- `Glow.cs`: a good part of the sky is seen through a crown, and leaves in sunlight throw a soft green light on what is under them.
- It costs about 2 ms a picture in thick jungle (editor, 1920x1080, 8 GB MacBook Air: 17.2 ms before, 19.4 ms after, runs vary by up to 3 ms).
- **The camera keeps out of trunks.** Every trunk used to count as 30 cm wide and only up to about 3 m; now its real shape counts (`FloraShape.stem`, `Flora.Inside`, `Eden.Blocked`). The check tool's `trunks=60` command counts views from inside a trunk beside 60 trees: 48 of about 16,000 before, in forest, jungle, plains and mountain together, and 1 after.
- **The camera keeps out of the edges of roofs.** Roofs hang up to 0.85 m past the walls, from 2 m up, and the camera knew only the walls. Beside a house it now looks out from under the roof, or comes nearer (`Eden.Beside`, `Eden.Blocked`). The check tool's `roofs=40` command counts views from in a house or the edge of its roof, round the 40 nearest houses: 4,797 of 29,088 before, none after.
