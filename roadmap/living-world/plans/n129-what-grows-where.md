# N129: what grows where (2026-12-24)

Anand: the flora was very minimal and not diverse, for a world with so many cultures, seasons and kinds of country. More of it, in both the web view and the 3D version, from research into real plants.

**What was there.** A tile could hold a tree or reeds. Every tree was one of a few, the same from the marsh to the steppe, and the ground between was grass.

**The catalog** (`shared/src/nature/floraKinds.ts`). 213 kinds, each a line of data: its form (a round crown, a spire, a daisy, a fern), height, colours, when it flowers and fruits, what it does in winter, which lands it likes and how much, how warm it must be, the spots it grows on, and which peoples plant it. A new plant is a new line at the end of the list, then `npm run flora` for the 3D version. Patches carry a kind's place in the list, so lines are never moved.

**Where it grows** (`nature/flora.ts`, `server/src/view/flora.ts`). Worked out from the land's seed, so it is always the same and nothing is saved.

- *Land and warmth.* The far north is cold and the south warm, and the hills are colder. Spruce, birch and cloudberry in the northern woods; oak, beech and bluebells in the middle; stone pine, olive and lavender on the warm coast; feather grass, saxaul and wild tulips on the steppe; alder, cotton grass, sundew and cattails in the marsh; heather, bilberry and gentian on the hills.
- *Spot.* Woods, open grass, waysides, banks, reeds, open water, sand, bog and rocks each have their own.
- *Stands and drifts.* Trees keep to stands of a kind or two, and flowers come in drifts with bare ground between.
- *People.* Each way of life has its own yard trees and garden beds: cypress, box and roses for the imperial towns, olives and rosemary on the coast, rowan and Scots pine in the highlands, hollyhocks and willows by the river.
- *Fields.* The crop that is really sown, as shoots, green and ripe, with poppies and cornflowers among the corn; orchards in rows, of apples, pears, almonds or olives by the warmth.

**The year.** Bare, young, in leaf, turned; blossom, flowers and fruit in their own weeks. Evergreens stay. Snowdrops and bluebells come up, flower and are gone. Every plant is a little early or late.

**Drawn.** In the web view each kind is painted in code, in three shapes and every state (`web/flora/paint.ts`), and drawn in one go (`iso/flora.ts`). The 3D version builds each kind from soft lumps of leaf and small painted cards (`World/FloraShape.cs`), leaning to the rounded, animated-film look Anand sent. Trees are copies with a light shape for far off; what is low is one mesh a patch. It draws about as much as the old trees did.

**Left on purpose.** The plants a player can pick (N79, N125) stay their own thing, but use these pictures where the kinds match. Plants don't change what the land yields. The grass under them in 3D is as it was, green all year, and so is snow on branches.
