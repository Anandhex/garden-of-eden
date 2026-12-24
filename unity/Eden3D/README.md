# Garden of Eden in 3D

The game as a full 3D world in Unity 6 (6000.3.28f1, URP). The game server still decides everything; this draws what it sends and lets the player walk. All models are made from scratch, in a drawn, anime-like style.

## Open it

1. In Unity Hub choose Add, pick this folder (`unity/Eden3D`), and open it with 6000.3.28f1. The first import takes a few minutes and needs the internet for Unity's packages.
2. Start the game server in the repository's root: `npm run web`.
3. Open `Assets/Eden/Scenes/Town.unity` and press Play.

With no server within four seconds it plays a recorded minute of Marlmere instead (282 people), so there is always something to walk through. Press R to look for the server again. Host and port are on the `Eden` object. A built game takes them as `-edenHost <name> -edenPort <number>`.

## Keys

W A S D or arrows walk, Shift runs, drag looks round, the wheel moves closer or further. Point at someone for their name. E talks, a click walks there or meets someone, Esc stops or leaves a talk. `[` and `]` change the hour, `\` goes back to the game's own.

## What is where

- `Assets/Eden/Net`: the connection and the mirror of what the server sent. It knows nothing of looks.
- `Assets/Eden/World`: `Eden.cs` runs everything; `Land` and `Layout` decide what stands where (no Unity types); `Ground`, `Crags`, `Kit`, `Works`, `Day` draw the land, the cliffs and waterfalls, the town, its fountains, statues, porticos and flags, and the light; `Glow` works out the light that the ground and walls throw back, `Film` the clouds, the sunbeams, the mist and the lens; `Person`, `Creature`, `Folk` are the living; `Hud` is a plain first screen.
- `Assets/Eden/World/Flora*.cs`: the plants. `FloraBook` reads the catalog the web view uses (`npm run flora` copies it here) and says how a kind looks on a day, `FloraShape` builds it, `Flora` sets it out. Colours and heights come from the catalog, the leaves and petals from `Textures/flora.png` (`Tools/flora/paint.py`).
- `Assets/Eden/Resources/Eden`: baked models, pictures and shaders. The shaders do their own light and film curve; post-processing (`Film.cs`) only adds glow, a soft distance, colour and grain, and no second film curve.
- `Tools`: how the models are made and checked.

## What this first step does not have yet

- 22 people (everyone in the game gets the nearest of them) and 85 creatures (`Stable` in `Creature.cs` picks one by the game's own name for it; a kind it doesn't know shows as a hound). Birds stand and walk, but don't fly yet. Fish have no model.
- Rooms are a floor, low walls and stand-in furniture. Plants to pick, marks, graves, scenes and signs' words are not drawn.
- The screens are plain text. Fights have no keys.
