# N133: places with lives in them (2026-12-25)

Anand: "Villages/towns/cities are too boring in terms of details add more." They should differ by their customs, look dirty where they are dirty, and fit the high hills, the snow, the desert, the marsh "and everything". In the web view and in Unity.

**What was there.** Houses, a street, a square and stalls. The web view already changed a house's walls and roof by culture and land. Unity drew the same timbered house in every village of the world.

## What was built

| Part | Where |
|---|---|
| About 110 things: fences, beds, stacks, coops, racks, boats, awnings, rubbish | `packages/shared/src/view/propKinds.ts` |
| Where they stand, by people, land, size, wealth, upkeep, season and snow | `packages/shared/src/view/dressing.ts` |
| The server's part: works it out once and sends it as `frame.dressing` when it changes | `packages/server/src/game/town/dressing.ts` |
| How a house is built in each land (web tiles and shapes) | `packages/shared/src/view/styles.ts`, `shapes.ts` |
| The same answer in plain words, sent with the plan as `look` | `packages/shared/src/view/houses.ts` |
| The web view | `packages/client/src/adapter/web/iso/dressing.ts`, `propMesh.ts`, `ground.ts` |
| Unity | `unity/Eden3D/Assets/Eden/World/Yards.cs`, `Goods.cs`, `Houses.cs`, `Kit.cs` (`Clad`) |

**Two layers.** `layYards` is the lasting one: fences and yards behind the houses. The crowd walks round them, and no yard may cut a door off from the rest of the place. `layDressing` is what comes and goes, and it is never in anyone's way.

**Dirt.** The settlement's `care` (N71) decides it. Low care brings mud, slops, dung, rubbish heaps, stained walls and broken things, and brown streets in both views. High care brings swept streets, brooms by doors and flowers.

**Adding a thing:** put it in `propKinds.ts`, name it for a people or a land in `dressing.ts`, then run `npm run props` to copy the list to Unity. A test fails if the copy is old.

## How each people lives

| People | Yard and street | From |
|---|---|---|
| River | Toft behind the house: vegetables, pigs, hens, bees, a wattle fence | [Medieval settlement in Buckinghamshire](https://heritageportal.buckinghamshire.gov.uk), [Historic England](https://historicengland.org.uk/images-books/publications/iha-medieval-settlements/) |
| Highland | Houses in loose clusters, dry-stone yards, kail, peat, a midden by the byre | [Blackhouse](https://en.wikipedia.org/wiki/Blackhouse), [Society of Antiquaries of Scotland](https://journals.socantscot.org) |
| Coastal | Whitewash, fish racks, nets on poles, creels, boats drawn up | [Fishing in Cornwall](https://en.wikipedia.org/wiki/Fishing_in_Cornwall), [Petty Harbour](https://hakaimagazine.com) |
| Forest | Raised storehouse (stabbur), log fences, hay racks, turf roofs | [Vesterheim](https://vesterheim.org/?p=80), [European hay racks](https://feal-future.org/eatlas/en/node/73) |
| Steppe | Doors to the south, carts, dried dung for fuel, curd drying in the sun | [Yurt](https://www.worldhistory.org/Yurt), [Life in a ger](https://factsanddetails.com/asian/cat65/sub422/entry-8221.html), [National Geographic](https://www.nationalgeographic.com/travel/article/what-i-learnt-about-mongolia-by-eating-with-its-nomadic-families) |
| Imperial | Raised pavements, stepping stones, fountains, shop counters, corner shrines | [Roads of Pompeii](https://mymodernmet.com/pompeii-roads), [Mau, Pompeii (1899)](https://digi.ub.uni-heidelberg.de/diglit/mau1899) |

## How each land builds

| Land | What it makes people do | From |
|---|---|---|
| High mountains | Stone laid with timber courses, high footings, slate held down with stones | [Kath-khuni building](https://www.sahapedia.org) |
| Snow | Steep roofs the snow slides from, low log walls, wood stacked by the door | [Shirakawa-go](https://bunka.nii.ac.jp), [snow-country roofs](https://www.mlit.go.jp) |
| Desert | Thick mud brick, flat roofs on palm trunks, shaded lanes, jars, cisterns | [Ghadames](https://greenprophet.com), [Ancient ksour](https://whc.unesco.org), [Yazd's cisterns](https://archnet.org/sites/2891) |
| Badlands | Flat earth roofs on beams, ladders, beehive ovens, drying shades | [Taos Pueblo](https://www.nps.gov/articles/000/taos-pueblo-world-heritage-site.htm), [Pueblo architecture](https://smarthistory.org/pueblo-architecture-place) |
| Moor | Low granite walls, one room deep, thatch over turves, peat for the fire | [Dartmoor farmsteads](https://www.dartmoor.gov.uk/__data/assets/pdf_file/0023/81761/CS-1-Dartmoor-Farmsteads-Char-Statement-final.compressed.pdf), [Dartmoor longhouse](https://www.wikipedia.org/wiki/Devon_longhouse) |
| Burning hills | Dark lava walls; vines in pits behind low half-round walls | [Lanzarote (FAO)](https://www.fao.org/giahs/giahs-around-the-world/agricultural-systems-lanzarote-spain) |
| Jungle | Floors on posts for air and damp, steep palm thatch, long eaves | [Lao stilt houses](https://historyrise.com/lao-stilt-houses-and-pre-modern-architecture/), [Stilts](https://en.wikipedia.org/wiki/Stilts_(architecture)) |
| Lake country | Houses on piles by the shore, of timber, reed and clay | [Pioneers of lakefront living](https://archaeology.org/issues/online/features/pioneers-of-lakefront-living/) |
| Marsh | Reed houses and mats, reed cutting, willow eel traps | [Mudhif](https://en.wikipedia.org/wiki/Mudhif), [Museum of Cambridge](https://www.museumofcambridge.org.uk/2025/09/eel-traps-and-haunted-inns/), [Great Fen](https://www.greatfen.org.uk/node/111) |

**Towns.** Booths on the street with workshops behind and privies at the back ([Leiden](https://archaeology.org)). Householders swept before their doors each Saturday, and there were fines for dunghills and loose pigs ([Coventry, 1421](https://www.environmentandsociety.org/arcadia/city-sanitation-regulations-coventry-mayors-proclamation-1421)).

**Not from a source.** General knowledge, used because it fits: horse lines, prayer flags, terraces, sledges, how peat is stacked, boardwalks, punts, ropes and stones over moor thatch, hot-spring pools. The dwarves', orcs', goblins', elves', centaurs', lizardfolk's and ogres' ways are invented.

## Left

- Unity's temples, markets and great halls keep their shapes everywhere, in the land's own stone and roofing. Only where roofs are flat are halls and inns built anew.
- Other peoples have their own shapes in Unity. In the web view they have only their own walls and roofs.
- The nine new lands come with N131, and their ground and plants with N132.
