# N110: war on the ground (2026-12-22)

Gap 7 of the realism review: armies were numbers on the realm's map, and a battle was a line of news at midnight.

- **Marching** (`war/march.ts`): an army sets out for its field by the roads as a journey of kind `army` (its id is the army's), up to 40 of its soldiers in column, resting where travellers rest. Its place on the realm's map (`camp.pos`) and the day it arrives follow the column. Where no road goes it crosses country as before.
- **In camp:** at the field its soldiers are in the place (`soldiersAt`, up to 60 an army): the attackers round tents in their crown's colours, on watch, eating, asleep at night; the defenders along the edge of the houses. They are the levied people themselves, of their own species.
- **The battle** (`live/battle.ts`): where the player is, or a neighbouring place, `warsDay` leaves it for an hour of the day. For 45 minutes the sides draw up (the attackers, the soldiers holding the place, 16 of its own fighting folk) while everyone else runs home (`CrowdDay.alarm`); for an hour the lines stand against each other; then `battleDay` settles it by the same rules as anywhere else. Who fell is settled then too (`CasualtyOrder.who`), and they lie there until the day is over.
- **The player** can stand in either line (a turn is a quarter of an hour and costs blood; it tilts the fight a little, more by level), or drag the wounded clear (fewer dead). Both sides remember.
- **Drawn:** the camp with walls or without, the lines jabbing at each other, trodden mud, broken shafts and shields for five days.

Still to do: raids on a place show at most five raiders; a homeward march after the peace.
