# N105: everything needs something (plan; first cut built 2026-12-16, second, third and fourth cuts 2026-12-17)

Anand, 2026-12-16: buildings, piers, ships and carts should be made of counted stuff that takes damage and wears; and, more widely,
"lamps require oil, walls require planks or wood or stone, horses require grain ... please think better". The rule this plan builds:

> **Everything in the world that lasts, works or lives needs inputs to keep going, wears down when it doesn't get them, can be damaged,
> and is mended, fed or replaced by someone. Nothing runs for free.**

## What the game already does (2026-12-16)

- N94 goods: 16 goods (grain, flour, bread, meat, ale, wool, cloth, timber, stone, iron, tools, weapons, salt, herbs, horses, luxuries),
  each with a stock and price per place and a need per head per day. Needs are a place-wide average, not tied to the thing that uses it.
- N60/N79 ecology: people log the woods for fuel and building, hunt game, draw soil. Fuel is cut from the wild but is not a good anyone
  holds or runs short of.
- N71 care (one number per place), N91/N96 works, roads and bridges that wear unless kept, houses that burn and are rebuilt.
- N102 animals are counts (cattle, oxen, horses, dogs). Nothing feeds them; a murrain kills them. The player's mount eats (road/mounts.ts).
- Lights (frame `lights`: windows, lamps, fires, torches, forges) are lit by the hour and by who's home. Nothing burns.
- Items (weapons, armour, tools) mostly don't wear for NPCs.

## The model: needs, wear, damage, care

One small model, driven by the N95 catalog, so every kind of thing (and every kind the director invents) gets it by data, not by code:

- **Made of**: parts, each a material and a counted amount (a pier is 40 planks on 12 piles; a cart has 2 wheels of 12 spokes).
- **Needs**: what it uses up per day or week to work (a lamp: oil or tallow; a forge: charcoal and iron; a horse: hay, oats and water;
  a house: firewood in the cold; a ship: pitch, rope and a crew's food).
- **Wear**: how its condition falls (by material, weather, use, age), faster when its needs go unmet.
- **Damage**: what events take off it (fire, flood, storm, raid, theft, sabotage, the player).
- **Care**: who supplies its needs and mends it (owner, household, guild, church, lord, town), which craft does the work, and what
  happens when nobody does (it goes dark, goes hungry, goes lame, falls in, is sold, dies).

Granularity: parts with counted amounts, not each plank one by one. A storm knocks 6 planks out of a pier, and the mend needs 6 planks.
Plank-by-plank tracking can be added for small things (piers, carts, boats) if wanted, not for every house in the realm.

## What gets needs (the full list)

**Buildings and works**
- Houses, shops, halls, temples: frame, walls, roof, door. Need firewood or peat in the cold months (more in the north and highlands),
  rushes and straw for floors, lime-wash. Roofs need re-thatching every few years; timber needs tarring near water.
- Walls, palisades, ditches (N91): timber or stone to repair, hands to clear a ditch that silts.
- Wells and cisterns (N96): rope, buckets, a cleaning now and then; a well can run dry in a drought.
- Mills (N94): millstones wear and are re-dressed; sails (cloth) and wheels (timber) wear; a mill without grain stands idle.
- Forges and kilns: charcoal (from the woods via charcoal burners), iron or clay in; tools out. A forge without charcoal is cold.
- Roads and bridges (N96): already wear. Add gravel and timber as what mends them.
- Piers and quays: piles and planks; salt air and ice wear them; a broken deck stops boats landing.
- Granaries and storehouses: stores rot and rats eat them unless the roof and the cats are kept (N102 cats and rats, N61 disease).

**Lights and fires**
- Lamps and street lanterns: oil (olive or fish, by culture and coast) or tallow (from cattle and sheep, N102). Candles: tallow cheap,
  beeswax dear (churches use wax: N99). No oil, no light: dark streets raise crime (N100) and lower care.
- Hearths and fires: firewood daily, more in winter; cooking needs it all year. Woodcutters and charcoal burners supply it from the
  woods (N79), which then thin out. A cold winter with little wood is a hardship (illness, deaths of the old, burning furniture).
- Forge, kiln, bakery and brewery fires: charcoal or wood, part of what their goods cost.
- Beacons (N96): wood and pitch kept ready.

**Animals (N102)**
- Horses: hay and oats, water, a farrier's shoes (iron, every few weeks), a stable. Work and riding wear them; unfed they weaken,
  go lame and are sold or die. War horses need more.
- Oxen and cattle: grazing in summer, hay in winter (a hay harvest that must be cut, dried and stored: N102 meadows). Milk, hides and
  tallow out. A bad hay year means slaughter in autumn.
- Sheep: grazing, shearing (wool out), a shepherd and dogs. Pigs: forage in the woods (pannage) or scraps.
- Dogs and cats: scraps; cats keep rats down (stores rot less), dogs guard.
- Poultry: grain or scraps; eggs out.
- Hunting hawks and hounds (nobles): meat and a keeper.

**Vehicles and boats**
- Carts and wagons: wheels, axle, bed, harness. Wheels wear by the mile and by the road; grease (tallow) for axles; the beast that
  pulls it needs feeding on the road (inns sell fodder: N96). A broken wheel strands the cart.
- Boats and ships: hull planks, pitch and caulking, rope and sail cloth, a crew who eat. Hulls rot without hauling out and tarring.

**Things people use**
- Tools (N94): wear with work; a worker without good tools works slower; smiths re-make and mend them.
- Weapons and armour: wear in fights and drills, rust without oil; the watch and soldiers need mending and replacing (lords pay).
- Clothes and shoes: wear out (cloth and leather); the poor go ragged (already a look: N93), cobblers and tailors mend.
- Furniture, beds, pots: slow wear, burned for fuel in a hard winter.
- Books and scrolls (N103): damp and fire; copied to last.

**People and bodies** (already partly done)
- Food (done: grain, bread, meat), ale and water, warmth (new: firewood), clothes (new), rest and care when sick (N61, N93).

## More that makes it real (added 2026-12-16)

- **Nothing is wasted: by-products and waste.** Slaughter gives meat, hides (to tanners, then leather), tallow (candles, axle grease),
  bones and horn. Ash from hearths makes lye and soap; dung and night soil go back on the fields (better harvests) or are dried as fuel
  where wood is scarce. Waste that nobody carts away piles up in middens and cesspits, fouls wells and feeds rats (N61, N71 care).
- **Spoilage and keeping.** Food and fodder go off: grain gets damp and rats, meat rots in days, hay moulders if stored wet. Keeping
  needs salt, smoke, drying, cool cellars and sound granary roofs, so salt and the salt road matter. Autumn is for slaughter and salting.
- **Salvage and reuse.** Old timber, stone and iron are reused: a fallen house is stripped for beams, a ruin for stone (N104 ruins
  already lose stones), old nails melted down, worn clothes cut into rags and then paper or tinder.
- **Seasons decide supply.** No fresh greens in winter, no hay after a wet summer, a frozen river stops the water mill and the boats,
  a dry summer slows it; mud roads in spring slow every cart (N96 roads, N86 weather).
- **Hours and daylight.** People have only so many hours. Work is shorter in winter daylight, and lamp oil buys longer evenings for
  those who can pay. Fetching water and wood eats the poor's day; a well or a woodpile nearby gives time back.
- **Pests and decay.** Woodworm and rot in timber, moth in wool and cloth, rust on iron, mice in grain; cats, tar, oil and dry stores fight
  them.
- **Quality and fraud.** Goods come good, middling or poor (a master's tools last longer), and short weights and watered ale are cheats the
  market reeve (N100) catches or doesn't.
- **Distance has a cost.** Every load takes a beast, a cart, a carter and days; heavy cheap things (stone, firewood, hay) are used near
  where they are found, so places far from woods burn peat or dung and build in clay or stone.

## How it fits together

- **New goods** in N94 (through the N95 catalog, so they can grow): firewood, charcoal, oil, tallow, wax, hay, oats, pitch, rope,
  leather, gravel, plus straw and rushes. Each has makers (woodcutters, charcoal burners, chandlers, ropers, tanners, haymakers),
  sources in the wild (N79) and in the fields (N102), and prices that follow stock.
- **Who holds what**: needs are paid by the owner of the thing, from the right purse (household N97, guild, church N99, lord, town).
  The place-wide per-head need in N94 is replaced, for these goods, by the sum of what the place's things actually use.
- **Craft work**: mending and feeding are small jobs for the place's own people by id (N73 hands, N96 sites): carpenter, thatcher,
  mason, wheelwright, farrier, shipwright, smith, chandler, tailor, cobbler. Trades without enough of these pay more or wait.
- **Scarcity chains**: a thin wood means dear firewood and charcoal, a cold forge, dear tools, slow work, worn houses; a bad hay year
  means thin horses, slow carts, dear grain. These knock-ons are the point: one shortage spreads through what depends on it.
- **The director** can invent new materials, needs and wear (a new rot, a blight on oats, a better lamp oil) through the catalog.

## The player

- Hover any building, light, animal, cart or boat: its state in words ("sound", "worn", "failing"), what it lacks ("no oil", "hungry",
  "6 planks gone from the deck"), and who looks after it.
- The player's own things need the same: their horse eats (already), their home needs firewood, their gear wears and needs mending.
- Board jobs: fetch firewood for a widow, shoe a horse, mend a pier, escort the oil cart.
- The player can supply, mend, steal or break things, and the law (N100) cares if seen.

## How it shows (2.5D view)

On the real buildings and things, never as extra drawn people:

- A lamp that runs dry goes out; a dark street. Chimneys smoke only where there's wood. A cold forge has no glow.
- Woodpiles by houses that grow in autumn and shrink through winter; hay ricks in the fields; oil jars at the chandler's.
- Thin, ribby horses and cattle when hungry; a lame horse limping; a farrier shoeing at the smithy.
- Roofs patched or bare, walls cracked or boarded, scaffolding and a ladder while mending, a fallen roof as a broken shell.
- Piers with missing planks, carts with a patched or broken wheel, boats beached for tarring with a torn sail.
- Admin: a page per place showing every thing's state and needs, worst first, and realm charts of fuel, fodder and condition.

## Order

1. The model (made of, needs, wear, damage, care) and the new goods, wired to the catalog, with hover text. Buildings and fires first.
2. Lights and fuel: lamps, candles, hearths, forges; woodcutters and charcoal burners; the cold-winter hardship.
3. Animals: fodder, hay harvest, farriers; hungry and lame animals.
4. Mending by craftsmen, and damage from existing events (fire, flood, storm, raid, sabotage); collapses.
5. Carts, boats and piers as owned things that wear by use.
6. Tools, weapons, armour and clothes wearing.
7. Drawing everything in the 2.5D view, the admin page, and nightly bounds.

Switch: `SUPPLY=off` (`config.society.supply`), with sub-switches per area. Nightly bounds: average condition between 35 and 90 in
thriving places; fuel and fodder shortages happen but end; collapses and animal deaths from hunger stay rare outside famine and war.

## Cost

Things are worked per place on its weekday (as N96), stored compactly, and lazy places settle by days passed when they wake (as N80).
Lights and fires are settled per place, not per lamp per tick. Target under 4 ms a realm day, inside the N25.5 day budget.

## Fourth cut (built 2026-12-17)

- Hides and leather (game/supply/byproducts.ts): hides from the slaughter and from starved beasts go into the tan pits and come out as
  leather after `supply.tan_weeks` (twice as long where the woods are thin); leather re-soles households' shoes; barefoot winters cost care.
  New N94 goods `hides`, `leather`, `soap` (households buy and sell them, extrasMarketWeek); the cobbler's shop now works leather.
- Ash and soap (byproducts.ts): hearth ash plus spare tallow boil soap; households and washerwomen wash; unwashed places lose care; spare ash
  goes on the fields as potash.
- Quality and fraud (quality.ts): tools and clothes are poor, middling or good by the maker's N40 skill and wear at that rate; dishonest
  sellers give short weight, water the ale, chalk the flour or pass poor work off as good; the watch catches them (more with sharp arms),
  they pay back, are fined to the town, face a case, and the shop shows shut.
- Pests (pests.ts): woodworm in timber until tarred (pine tar from the charcoal burning), moth in clothes without herbs, rust on tools
  without oil, mice in the stores unless there are cats.
- Shown (client iso/needs.ts): tan pits and hides on frames, the ash heap and soap kettle, washing on lines, tarred timbers and sawdust at
  wall feet, mice by the stores, masters' gilt signs, boarded shops with the town's notice. Hover tips name quality, worm and bare feet.
