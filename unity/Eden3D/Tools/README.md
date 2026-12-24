# How the models and checks are made

None of this is needed to open the game in Unity. The baked results are in `Assets/Eden/Resources/Eden`.

- `kit/`: the town's houses, trees and props, the bodies and the people's heads, built in headless Blender (`pip install bpy`).
- `maker/`: the creature and people maker (three.js). Every kind of creature and every face is a small set of numbers.
- `town/`: the web trial of Marlmere, the reference for light and colours.
- `bake/`: turns the maker's results into Unity files. `bake.js` writes the models, `port.py` turns the maker's shaders into HLSL, `chk.py` compiles every shader against Unity's own URP headers.
- `moves/`: writes every move people make (`python3 people.py`, needs numpy). A move is a few poses, each given by where the hands and feet are; `rig.py` works out the joints.
- `flora/`: paints the sheet of leaves, petals and grass every plant is put together from.
- `world/`: `make.py` makes the cliffs, boulders, statues, columns, pedestals, steps and ivy, and the pictures of rock, marble and noise (`numpy`, `scipy`, `scikit-image`, `pillow`; about 40 seconds). `sky.py` makes the block of noise the clouds are cut from.
- `check/`: runs the client without Unity. `Engine.cs` and `Math.cs` stand in for the parts of Unity the client uses, `Run.cs` drives it (walk, look, open a door, talk) against the recording or a real game server and writes down one moment, `conv.py` and `gl/` draw that moment with the client's own shaders in a browser, with bloom, the depth picture and the film finish imitated. `b.sh` builds it, `dotnet bin/out/fake.dll <Resources folder> shots offline t=1 hour=9 at=9,0 yaw=60 dist=7 shot=name` writes moments down, `go.sh name` draws them.

The scripts expect `EDEN_REPO` (this repository) and `EDEN_WORK` (a work folder with `maker`, `page` (this `town`), `uni` (this `bake`) and `fake` (this `check`) in it, served on port 8123). The large Blender results (`town.glb`, `people.glb`) are not in the repository.
