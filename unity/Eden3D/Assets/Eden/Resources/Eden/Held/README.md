# Models for hands that are still empty

The game already knows who carries each of these and moves them as if they had it. Put a model here under exactly this name and it appears in every hand it belongs in, with nothing else to change:

| File name | Who has it |
| --- | --- |
| `sword` | guards, knights, sellswords, adventurers, those at drill |
| `spear` | guards, patrols, armies |
| `bow` | guards, sellswords, adventurers, hunters, those at the butts |
| `dagger` | sellswords, adventurers, the player |
| `lance` | riders at the tournament |
| `club`, `whip` | overseers and the like |
| `axe` | whoever splits firewood |
| `scythe` | mowers and reapers |

Any format Unity reads will do (`sword.fbx`, `sword.prefab`...). A prefab is the easiest, because the model can be moved and sized inside it:

- metres, as large as it is in life;
- **y** is up along it, **z** points ahead, past the knuckles;
- the zero point is in the grip; for `spear`, `lance`, `axe` and `scythe` it is the foot of the shaft instead.

A model bought or downloaded comes with its own licence: keep that file next to it.
