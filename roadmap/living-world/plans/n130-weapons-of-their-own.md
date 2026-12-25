# N130: weapons of their own (2026-12-25)

Anand: people should be able to create new weapons of different tiers and types. Asked whether smiths should invent types from a base type, a material and a name, with the game working out the strength: yes.

**What was there.** Six recipes, the same for everyone. A better smith made a better *grade* of the same sword; nobody could make a new kind of thing.

**A type** (`game/arms/design.ts`) is a base (dagger, sword, spear, club, hammer), a material (iron, bronze, steel, silver, wyvern scale) and a name.

- *The base* gives the damage die, the skill it is used with, the loads of metal, the hours and the smithing it takes.
- *The material* moves the die, the usual grade, how long it lasts and its worth. Steel cuts better, bronze lasts, silver is grand and soft, a wyvern's scale is the best and must be won first.
- *The smith's roll* (d20 + twice their smithing) says whether the design comes to nothing, is sound, fine, or a stroke of genius. Nobody can type in a strength.
- *The name* is 3 to 30 letters, and neither taken nor too like one people know.

A type is a kind in the living catalog (N95, `weapons/<id>`, `catalog/weapons.ts`), so it is saved, hashed, shown as a banner in the view and listed in /admin, where it can be retired: the pieces about stay what they are, and nobody makes more. `itemDef(name)` in `game/items.ts` finds the game's own items and these alike, so an invented weapon is bought, wielded, worn down, stolen and handed down like any other.

**The player** (`arms/player.ts`) invents at the forge, from the craft dialog or with `/invent`. The smith whose forge it is sells the ore and coal they lack at a smith's price. A failed try spoils the metal and takes the hours, and teaches a little. They can make their own designs at any forge, and those the smiths of the place know.

**Townsfolk** (`arms/day.ts`), each place on its own day of the week:

- *Invent.* The best smith of a place, at smithing 3 or more, may try. A week of raids, beasts or war makes it three times likelier, is written down as the cause, and says what they reach for (spears for beasts). At most `arms.per_season` 1 in the realm.
- *Copy.* A smith good enough learns a design made one road away.
- *Sell.* A guard, knight, sellsword or adventurer with no named weapon of their own buys one if their household has the coin, which goes to the smith's household. The piece is an item with a history (N43).

A smith you can talk to puts up to two designs known in the place on their price list, forges and sells them, and people speak of them.

**Switch and knobs.** `ARMS=off` stops the townsfolk (the player can still invent). Knobs `arms.*` in /admin's Tuning tab.

**What a client is sent.** `like` (the game's own weapon it was made from) and `metal` (a colour) on the item, for drawing it.

**Left on purpose.** New armour, bows and staves; pieces of townsfolk's own weapons wearing out; and shapes of their own, since an invented weapon is drawn as its base type in its own metal.
