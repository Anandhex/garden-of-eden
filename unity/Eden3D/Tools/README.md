# How the models and checks are made

None of this is needed to open the game in Unity. The baked results are in `Assets/Eden/Resources/Eden`.

- `kit/`: the town's houses, trees and props, the bodies and the people's heads, built in headless Blender (`pip install bpy`).
- `maker/`: the creature and people maker (three.js). Every kind of creature and every face is a small set of numbers.
- `town/`: the web trial of Marlmere, the reference for light and colours.
- `bake/`: turns the maker's results into Unity files. `bake.js` writes the models, `port.py` turns the maker's shaders into HLSL, `chk.py` compiles every shader against Unity's own URP headers.
- `villager/`: people built from parts in Blender 4.3 (one man's and one woman's body, with hair, beards and clothes that swap). `people_a.py` and `people_b.py` make the full models for pictures. For the game, in order, each with the person's name after `--`: `rest_a.py` (girl, man), `rest_b.py` (smith, maid, trader) or `rest_c.py` (boy, lass, gaffer, granny, guard, priest; their bodies and clothes are in `more.py`) stands them at rest (`rest_d.py` and `folk.py`, for elves, dwarves, halflings and orcs, a man and a woman of each, are written but have not been run yet); `game1.py` makes a model of about 34,000 triangles; `game2.py` paints the fine one onto it (two pictures of 2048); `game3.py` hangs it on the 19 bones, gives the face its moves, makes the far model and writes `person_hero_….bytes` and the pictures. About three minutes a person. Example: `Blender -b --factory-startup -P game1.py -- girl`.
- `moves/`: writes every move people make (`python3 people.py`, needs numpy). A move is a few poses, each given by where the hands and feet are; `rig.py` works out the joints.
- `flora/`: paints the sheet of leaves, petals and grass every plant is put together from.
- `check/`: runs the client without Unity. `Engine.cs` and `Math.cs` stand in for the parts of Unity the client uses, `Run.cs` drives it (walk, look, open a door, talk) against the recording or a real game server and writes down one moment, `conv.py` and `gl/` draw that moment with the client's own shaders in a browser.

The scripts expect `EDEN_REPO` (this repository) and `EDEN_WORK` (a work folder with `maker`, `page` (this `town`), `uni` (this `bake`) and `fake` (this `check`) in it, served on port 8123). The large Blender results (`town.glb`, `people.glb`) are not in the repository.
