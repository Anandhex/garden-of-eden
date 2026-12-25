# N131: every kind of country (2026-12-25)

Anand: some villages, towns and cities should be in high hills, some in snow, some in the desert, the marsh and everything else; think it through.

**What was there.** Six lands: valley, hills, forest, plains, coast and marsh. Every rule that asked about the land asked for one of those six by name.

**The list** (`shared/src/land/lands.ts`). Nine more, and one line of facts for each land, old or new: how cold and wet, what its weather makes of a rain cloud, whether it is high, dry, watery, damp, wooded or rough, whether there is ore, and what its people are called. Rules ask for the fact ("is it dry?") or keep a small table of their own by land.

| Land | What life there is like |
|---|---|
| Desert | Gardens round the wells: dates and barley. Salt, camels, gazelle. Hot days, cold nights; rain seldom reaches the ground, and floods the gullies when it does |
| Snow | Rye, oats and barley in a short summer, fish, reindeer, furs and timber. Roofs of shingle, walls of logs |
| High mountains | Stone and slate, mines, goats and hard cheese, rye in small fields. Ibex, eagles; griffons on the peaks |
| Steppe | Horses, wool, meat, grain where it is sown. Saiga, wolves, few trees |
| Moor | Sheep, peat, tin, oats. Fog, grouse, barrows |
| Jungle | Hardwood, herbs, plantains, much rain, no winter. Tapir, jaguar, great spiders |
| Burning hills | Black earth that bears wheat and vines, ore, homes of dark stone |
| Badlands | Red rock and caves, copper and iron, little grass. Wild sheep, rattlesnakes, gnolls |
| Lake country | Fish and water-meadows, reed and wattle houses, boats. Cranes and beavers |

**Left out.** Savanna is too near the steppe. Tundra and northern forest are parts of the snow country, and salt flats and oases parts of the desert.

**Which places get them** (`server/src/game/realm/lands.ts`). When a world is made, the old lands are rolled as before. Then stretches of neighbouring places are given over: snow, desert and high mountains in every world, two or three of the rest. Snow goes north, desert and jungle south, mountains where the hills were. The shore stays the shore. In half of all worlds a crown sits in one of them. `LANDS=off` makes a world with the old six.

**Saved worlds** keep the lands they were made with, as a place's land is saved with it. No old land's number changed: with `LANDS=off`, seeds 1 to 3 gave the same realm, roads, maps, weather, crops, wild and plants as the code before.

**From research.** Oasis gardens under date palms, with salt and dates traded far ([Saharan oases](https://pmc.ncbi.nlm.nih.gov/articles/PMC10490980)); farming to about 1,600 m in the Alps, on cattle, goats and cheese ([the Walser](https://blog.nationalmuseum.ch/en/2022/11/the-walser-migrations/)); barley barely ripening in Norse Greenland, so hay, herds and hunting ([Greenland](https://pmc.ncbi.nlm.nih.gov/articles/PMC3309771)); rich soil that keeps people living under volcanoes ([BGS](https://www.bgs.ac.uk/discovering-geology/earth-hazards/volcanoes/living-with-volcanoes/)).

**Drawn.** The 2.5D view has ground, plants and animals for all of them. In the 3D view the 27 new animals have bodies of their own (`Tools/villager/lands.py`), and settlements' own look in each land is separate work.

**Left on purpose.** Avalanches, wells that run dry, herds driven up to summer grass, camels to ride, and crops found only in one land (dates grow wild and are picked).
