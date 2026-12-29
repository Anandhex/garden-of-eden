# Garden of Eden in 3D

The game as a full 3D world in Unity 6 (6000.3.28f1, URP). The game server still decides everything; this draws what it sends and lets the player walk. All models are made from scratch, in a drawn, anime-like style.

## Open it

1. In Unity Hub choose Add, pick this folder (`unity/Eden3D`), and open it with 6000.3.28f1. The first import takes a few minutes and needs the internet for Unity's packages.
2. Start the game server in the repository's root: `npm run web`.
3. Open `Assets/Eden/Scenes/Town.unity` and press Play.

With no server within four seconds it plays a recorded minute of Marlmere instead (282 people), so there is always something to walk through. Press R to look for the server again. Host and port are on the `Eden` object. A built game takes them as `-edenHost <name> -edenPort <number>`.

## Keys

W A S D or arrows walk, Shift runs, Space jumps (keep walking at a rock to climb it), drag looks round, the wheel moves closer or further. Point at someone for their name. E talks, F fights, hunts or picks what is beside you, a click walks there or meets someone, Esc stops, leaves a talk or closes a page. In a fight F strikes and R runs. Enter puts you in the box to speak.

Tab opens the menu where you left it, I the pack, C your character, Q quests, J the journal, M your map, N the list of every city, town and village to jump to, G what you can make. With the pack open, drag beside it to turn your figure round. F3 shows how fast it runs. `[` and `]` change the hour, `\` goes back to the game's own.

## What is where

- `Assets/Eden/Net`: the connection and the mirror of what the server sent. It knows nothing of looks.
- `Assets/Eden/World`: `Eden.cs` runs everything; `Land` and `Layout` decide what stands where (no Unity types); `Ground`, `Crags`, `Kit`, `Works`, `Day` draw the land, the cliffs and waterfalls, the town, its fountains, statues, porticos and flags, and the light; `Glow` works out the light that the ground and walls throw back, `Film` the clouds, the sunbeams, the mist and the lens; `Marks` lays the traces of weather and use over walls and streets; `Behind` leaves out what a house hides; `Person`, `Creature`, `Folk` are the living; `Acts` says which move goes with what the game says someone does, `Held` puts the tool, the basket or the cart where it belongs, `Grip` closes the hands round it, `Finish` gives it the metal of its tier, its wear and the light of its enchantment; `Hud` makes the screens and shares out the keys.
- `Assets/Eden/Screens`: the screens, in UI Toolkit, built in code. `Front` is always there (place, small map, health, needs, what just happened, what you can do), `Talk` a conversation, `Book` the menu and the pack with its slots for weapon, armour and clothes, `Ask` dialogs and questions (making and inventing, enchanting, wares, a choice on the road), `Maps` the player's map and the realm's, `Icons` the small pictures (SVG paths) and which thing gets which, `Ui` the buttons and rows they share. Every word and button is the server's; a new panel or row shows without a change here. How they look is in `Resources/Eden/Screens/screens.uss`. The letters are Alegreya SC and Alegreya Sans (free licence, `OFL.txt` beside them).
- `Assets/Eden/World/Flora*.cs`: the plants. `FloraBook` reads the catalog the web view uses (`npm run flora` copies it here) and says how a kind looks on a day, `FloraShape` builds it, `Flora` sets it out. Colours and heights come from the catalog, the leaves and petals from `Textures/flora.png` (`Tools/flora/paint.py`). A tile may hold two; low plants are drawn whole to 30 m and lightly to 105 m.
- `Assets/Eden/World/Lands.cs`: how each kind of land is coloured (`lands.bytes`, from `landLooks.ts`), and the colours of snow, sand, broken rock, ash, heath, dry grass and red earth. `Mites.cs`: butterflies, dragonflies and fireflies, which nobody tracks. After a change to the plants, `npm run recording` sets them into the recorded minute; its header says how to see Marlmere in another land.
- `Assets/Eden/World/Rooms.cs`: the room you stand in: walls, windows with the street behind them, beams, stairs, fires and lamps. It is the size of the house outside, and round in a round tent. `Carve.cs` cuts yards, stalls and scenes off at its wall; what stands loose within a metre of the wall is left out, because the camera steps back that far in a small room. `Stuff.cs` makes the furniture (28 kinds, plain or fine by the house); which pieces a room has and where comes from the server (`shared/src/interior/generate.ts`). `Doors.cs`: doors that swing for you and for anyone going through. All three are built with `Shape.cs`, which puts simple shapes together in the kit's materials.
- `Assets/Eden/World/Scenes*.cs`: what goes on in a place, from `map.locale`, `stage` and `marks`: feasts, stalls, sieges, courts, building sites, boats, herds, mines, camps, defences, graves, fires. `Scenes.cs` holds the props and what moves; `ScenesFeast`, `ScenesTown` and `ScenesFields` hold the scenes. The server sends real people to the same spots, so no people are drawn here.
- `Assets/Eden/World/Yards.cs`, `Goods.cs`, `Houses.cs`: what stands about in a place, and how its houses are built. The server says what stands where and what each house is made of; `Goods` builds the meshes a block at a time. `npm run props` copies the list of things from the web view. What reaches over three tiles up (towers, spires) is drawn as far off as the houses, and lamps are listed in `Yards.cs` with the height of their light.
- `Assets/Eden/Resources/Eden`: baked models, pictures and shaders. The shaders write real light, not picture colours (`EdenCore.hlsl`: rough and smooth surfaces, metal, relief, rain and mud), times how wide the eye is open. The lens (`Film.cs`, a URP volume made in code) turns it into a picture with the ACES curve and adds glow, a soft distance, a little grain and split light at the edges, so a new shader must end with `edenFinish` and add no film curve of its own. The pipeline asset must keep HDR colour grading on.
- `Tools`: how the models are made and checked.

## Pictures of people without playing

`Editor/People.cs` takes pictures of any person in any move, from the command line; how is written at the top of it. `Editor/Events.cs` does the same for rooms, doors and scenes in the recorded town, and says how long each takes to draw.

## How people move

The server sends one word with each person (`look.act`, from `packages/server/src/view/act.ts`): forge, wash, sell, sit, sleep. `Acts.cs` turns it into one of the 90 moves in `moves.bytes`, with the tool for it, and picks how they walk from what they carry and who they are. All bodies share the one set of moves, because it turns the bones from their own rest; a new body needs the same bones, in the same order. There are no finger bones: `Grip.cs` measures the hands when a model is loaded and bends the fingers for a half-closed hand, a grip and a fist. Things are made in code in `Held.cs`. What the thing in hand is like comes with the person too (`look.make`: tier, wear, material, enchantment, name) and `Finish.cs` shows it, on what is built in code and on added models alike. To add a move, write it in `Tools/moves/people.py`, run that, and name it in `Acts.cs`. Work that needs a thing to work at (an anvil, a bench, a table, a loom, a stall) is only shown at one: the server gives each place its stands (`frame.stands`, `packages/server/src/view/stands.ts`) and `Stands.cs` sets them out.

## What it does not have yet

- 28 painted people (humans get one of eleven by age, sex and work, with their own skin and mostly their own hair and cloth colours; elves, dwarves, halflings and orcs have a man and a woman each; goblin, hobgoblin, ogre, the three giants, ghoul, wight and dryad have one each and move as people do). Other folk still have the older drawn models. 112 kinds of creature (`Stable` in `Creature.cs` picks one by the game's own name for it; a kind it doesn't know shows as a hound); all but the wisp, a ball of light, are in the painted look. Fish have no model.
- Signs' words are not drawn.
- Swords, spears, bows and the other weapons have no model, nor have axes and scythes. Everyone who has one is moved as if they held it; `Assets/Eden/Resources/Eden/Held/README.md` says how to add the models.
- There are no voices and no microphone, as the browser has.
