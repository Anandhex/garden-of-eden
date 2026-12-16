# N105: things wear and break (plan)

Anand, 2026-12-16: "all the buildings like brick and ship and cart and pier ... the wood is counted so it can be damaged or it can take
damage and it has some wear and tear". Today nothing built has a condition of its own. What exists:

- N71 `Settlement.care`: one number for the whole place (dirty streets, robbery, illness).
- N91/N96: defence works, roads and bridges wear when not kept, and are mended by hands and coin.
- N31/N96 B3: a house burns (a mark), stands as a ruin, and is rebuilt. Houses fall in when a place empties.
- N94 carts and N103 boats are counts and shipments. A wrecked cart or a sunk boat is news and a drawing, not a thing that was worn down.

N105 gives every building, pier, cart and boat what it is made of and how sound it is, wears it down, lets people mend it or let it go,
and shows it. It reuses N96's hands, coin and materials, N79's deposits and timber, N86's seasons and weather, and N95's catalog.

## Decision for Anand: how fine-grained

Counting every plank and brick would cost a lot of memory and speed for little that a player can see. The plan is **parts**: each thing
has three to five parts, each with a material, an amount of it, and a condition from 0 to 100.

| Thing | Parts (material and amount) |
|---|---|
| House, shop, hall, temple | frame (timber beams), walls (wattle, timber boards, brick or stone, in courses), roof (thatch, shingle, slate or tile), door and shutters (timber) |
| Pier, quay | piles (timber or stone), deck (planks), rails, mooring posts |
| Cart, wagon | wheels (2 or 4, spokes and rims), axle, bed (planks), harness |
| Boat, ship | hull (planks), mast and sail, oars or rigging |

The amount (for example "a pier of 40 planks on 12 piles") is counted, so damage takes away a real number of planks and a repair needs
that many. It is not tracked one plank at a time. If you want true plank-by-plank counting, say so; it can be done for piers, carts and
boats (small things), but not for every house in the realm.

## Items

- **W1 What things are made of.** When a building is built (N96 B1), its parts get materials from the place's culture and land (G8/G10
  styles, so a highland house is stone and slate and a marsh house is wattle and reed), from what the builder could afford, and from what
  the place's N79 deposits and woods give. Brick needs clay and a kiln, and stone needs a quarry. Existing places get materials at load
  from their style, wealth and size, without a save bump: the field is optional and filled in lazily.
- **W2 Wear.** Each place's weekday, every part loses a little condition. How much depends on the material (thatch fastest, stone
  slowest), the weather and season (N86: rain and frost wear roofs, damp rots timber, salt air rots piers and hulls on the coast, the
  marsh rots everything), age, and use (a crowded house, a busy pier, a cart's miles on a bad road from N96 roads).
- **W3 Damage.** Events take condition or count off parts directly: fire (N62) burns timber and thatch, a flood (N62) takes piles and
  walls, a raid or siege (N55, N101) breaks doors, walls and carts, a storm (N86, N103) breaks masts, piers and roofs, sabotage and
  vandalism (N57, N100) break windows and wheels, and the player can break things too (arson already exists).
- **W4 Mending.** The owner mends: a household from its own purse (N97), a guild or church from its coffer, the town or lord for
  public works, and a carter or boatman for their own vehicle. A mend is a small N96 job: hands, coin, and the material (timber from
  the woods, clay, stone, from deposits or bought through N94 trade). Craftsmen do it: a carpenter, a thatcher, a mason, a wheelwright,
  a shipwright. Their trades get work, and a place without one pays more or waits for one to come. A poor or greedy owner lets things
  go, which ties into N71 care: a street of failing houses lowers care, and low care makes owners mend less.
- **W5 Breaking.** Below a part's thresholds things go wrong. A leaking roof makes a home cold and wet (illness from N61, unhappiness
  from N98). A sagging frame lowers the house's worth (N97 rents and prices). A failed part collapses: a roof falls in (can hurt the
  people inside, who are tracked), a pier deck breaks (boats can't land, so N94 trade by water stops), a wheel breaks on the road (the
  cart is stuck and robbers or the player can find it), and a hull holes and sinks (the `boat-sunk` news now has a cause). A collapsed
  building becomes a ruin that N96 B3 already handles.
- **W6 Piers, carts and boats as things.** River and coastal places get piers or quays as built things, each with an owner. N94
  shipments get a real cart or boat, by id, with an owner. It wears with each journey, is mended at home, is sold or handed down, and
  is lost when it breaks for good. A carter with a bad cart travels slower and loses loads. N103 fishing and trading boats become counted
  boats with conditions.
- **W7 The player.** Hovering a building, pier, cart or boat shows its condition in words ("sound", "worn", "failing", "about to go")
  and what is wrong ("the roof leaks, 6 planks gone from the deck"). Board jobs (game/boardjobs) ask for help mending, paid by the owner.
  The player can buy materials and mend their own home and cart. The player can also break things, with the law (N100) caring if seen.
- **W8 Data in the catalog.** Materials, how fast they wear in each weather, what mends them and what they cost go in the N95 living
  catalog, so the director can change them (a new rot, a new timber).

## How it shows (everything visible)

In the 2.5D view, on the real buildings and things, not as extra drawn people:

- Roofs with patches and missing shingles, thatch gone dark and thin, walls with cracks and boarded holes, a sagging ridge, scaffolding
  and a ladder while a mend is going on, and a collapsed roof as a broken shell.
- Piers with missing planks and leaning piles, broken rails, and a gap where the deck fell in.
- Carts with a patched wheel or one stuck on its side on the road, and boats with a torn sail or a hole, beached for mending.
- Names and news: "the Millers' roof fell in", "the quay is broken; no boats today", "Davio's cart broke a wheel on the north road".
- Admin: a condition page for each place (each building, pier, cart and boat, sorted worst first) and a realm chart of average condition.

## Order

1. W1 + W2 for buildings, with the hover text (W7). This is the base, and it is cheap: one small array per place, worked on its weekday.
2. W4 mending with craftsmen, and the N71 care tie.
3. W3 damage from the existing events, and W5 breaking.
4. W6 piers, carts and boats as things.
5. Drawing in the 2.5D view, then W8 catalog entries and the admin page.

Switch: `WEAR=off` (`config.society.wear`). Bounds for the nightly run: average condition stays between 35 and 90 in thriving places,
no thriving place has more than a tenth of its buildings failing, and collapses stay rare (a few a year in the realm).

## Cost

Parts are stored compactly (a few bytes a part) on the place, and worked once a week on the place's weekday. Lazy places are settled by
days passed when they wake, as N80 does. Expected cost: under 3 ms a realm day, within the N25.5 budget work now under way.
