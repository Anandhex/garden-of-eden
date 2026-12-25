# Models for hands that are still empty

The game already knows who carries each of these and moves them as if they had it. Put a model here under exactly this name and it appears in every hand it belongs in, with nothing else to change:

| File name | Who has it |
| --- | --- |
| `sword` | guards, knights, sellswords, adventurers, those at drill |
| `spear` | guards, patrols, armies, adventurers |
| `bow` | guards, sellswords, adventurers, hunters, those at the butts |
| `dagger` | sellswords, adventurers, the player |
| `lance` | riders at the tournament |
| `club`, `whip` | overseers and the like, some adventurers |
| `axe` | whoever splits firewood, some adventurers and sellswords, dwarves most of all |
| `scythe` | mowers and reapers |

Any format Unity reads will do (`sword.fbx`, `sword.prefab`...). A prefab is the easiest, because the model can be moved and sized inside it:

- metres, as large as it is in life;
- **y** is up along it, **z** points ahead, past the knuckles;
- the zero point is in the grip; for `spear`, `lance`, `axe` and `scythe` it is the foot of the shaft instead.

## One model does for every tier

The game puts the look of the piece on the model by itself (`World/Finish.cs`): whatever is **grey** on it becomes the metal of its tier (dark and rough for G and F, up to pale blue with a light of its own for SS and SSS) or the colour of its own material, a worn one darkens and rusts, and an enchanted one glows in the colour of its school, with sparks when the magic is strong. So keep blades and heads grey, and grips and shafts in any colour. Nothing has to be set up in the model.

## More than one look

All of these are optional. The most particular file that is there is used:

| File name | Used for |
| --- | --- |
| `greyfangs_bane` | the one piece with that name (small letters, `_` for a space, no apostrophe) |
| `iron_sword`, `moon_glaive` | that kind of item, also one that a smith invented |
| `sword_fine`, `sword_poor` | tier A and up; tier G and F (also `iron_sword_fine`...) |
| `sword_2` ... `sword_9` | other looks of the same kind: each person keeps to one of them |
| `sword` | everything else |

A new kind of weapon with no file of its own is drawn as the kind it was made after, or the nearest one by its name.

A model bought or downloaded comes with its own licence: keep that file next to it.
