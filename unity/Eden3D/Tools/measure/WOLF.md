# Wolf, grey shape, against real sizes

Real sizes and sources are in [REFERENCE.md](REFERENCE.md). Targets are for one very large male, 84 cm at the shoulder.

## Check 4 (90ca3ce7): passes

The chin is 2.5 cm behind the nose tip. Nothing else moved. In one-sided light the lower lip looks lopsided, but its left and right sides match to about 1 mm: that is the shadow of the nose.

This is the bare grey shape. Fur and colour have not been checked.

## Check 3 (44a19312)

**Passes except the chin.** All sizes from check 2 are unchanged, measured again on the new mesh.

| From check 2 | Now | State |
|---|---|---|
| Lower lip | Smooth, rounded, meets the upper lip | Fixed |
| Chin behind the nose tip | 3.2 cm; it was 2.5 | Too far back: bring it to about 2 to 2.5. By eye, there is no published size for this |
| Eyes | Clean opening, lids lie on the eyeball | Fixed. Fine ridges at the front corner and rough skin below it will be under fur |
| Tail root | Runs out of the croup; a faint dent is left | Good enough under fur |
| Elbow, forearm, thigh | Blended | Fixed |
| Claws, loose pieces | One single piece | Fixed |
| Upper lips, ear tips | Tight; smooth | Fixed |

The building thread compared it by eye with a side photograph of a standing wolf: https://commons.wikimedia.org/wiki/File:Black_and_grey_wolf_(female_from_Druid_pack,_%22Half_Black%22)_standing_in_road_near_Lamar_River_bridge_(16239820971).jpg . I could not open it here.

## Check 2 (`villager/wolfcheck/wolf.npz` at 22e573ca)

**All sizes pass.** What is left is shape and clean surfaces.

| Size, cm | Now | Target | Result |
|---|---|---|---|
| Shoulder height, bare skin | 84 to 85 | 84, never over 90 with fur | Right |
| Nose to tail root, along the back | 136 | 125 to 151 | Right |
| Tail | 46 | 42 to 50 | Right |
| Ear, front notch to tip | about 13 | 11.8 to 13.4 | Right |
| Hind foot, hock to claw tips | 28, theirs; my rough check 27 | 27 to 30 | Right |
| Point of the hock above ground | 22.3 | about 21 to 23 | Right |
| Front pads | 9.4 by 7.3 | 9.0 to 10.5 by 7.0 to 8.1 | Right |
| Hind pads | 8.4 by 6.5 | 8.2 to 9.5 by 6.4 to 7.4 | Right |
| Face, eye sockets to front teeth | about 15.9, worked out from check 1 and the new head size | 15.5 to 17 | Right |
| Width at the cheeks | 16.3 | 16 to 17.5 | Right |
| Chin behind the nose tip | 2.5 | about 2, by eye | Close enough |

Fixed by eye: ears, toes pressed together with the middle two ahead, withers, nape, point of the shoulder.

### Left to do

1. **Front of the lower lip:** a loose, lopsided lobe hangs out under the nose, like a scrap of tongue. Give the lower jaw a smooth rounded front that meets the upper lip.
2. **Eyes:** the opening is filled with torn, spiky triangles, and the eyeballs are not in the file. Clean the lid edge as on the men's faces, and put the eyeballs in the export so the fit can be checked.
3. **Tail root:** a ring-shaped pinch, so the tail looks stuck on. Let the croup run into it.
4. **Steps on the legs:** behind the elbow, on the back of the forearm about 32 above the ground, and a round ball at the back of the thigh, just above the knee's height. Blend them.
5. **Claws:** four outer claws are loose pieces that stick out of the toes. Join them to the toe.
6. **Upper lips from the front:** they flare out and hang below the jaw like a hound's. A wolf's lie tight.
7. **Ear tips:** a small cap with a ridge under it. Smooth it.
8. Three small loose pieces inside the mouth can go.

Points 3, 4, 6 and 7 are by eye. No photograph of a standing wolf has been compared yet by anyone.

## Check 1 (bbead2f)

Not passed. Built here with Blender 5.3 from the script, then measured on the mesh, without fur. Real sizes and sources are in [REFERENCE.md](REFERENCE.md).
Targets are for one very large male, 84 cm at the shoulder. That is my choice: the largest measured in the Balkans was 82.

| Size | Now | Now, if the whole wolf is made 0.876 as big | Target at 84 cm | Result |
|---|---|---|---|---|
| Shoulder height, bare skin | 96 cm | 84 | 84, never over 90 with fur | Not right: bigger than any figure found |
| Nose to tail root, along the back | about 153 cm | 134 | 125 to 151 | Right once scaled |
| Tail | about 50 cm | 44 | 42 to 50 | Right once scaled |
| Ear, front notch to tip | about 8 cm | 7 | 11.8 to 13.4 | Not right: little more than half |
| Hind foot, hock to claw tips, straightened | about 40 cm | 35 | 27 to 30 | Not right: about a fifth too long |
| Point of the hock above ground | 30 cm | 26 | about 21 to 23, worked out from the foot | Not right: too high |
| Front pads, length by width | 12.2 by 10.3 cm | 10.7 by 9.0 | 9.0 to 10.5 by 7.0 to 8.1 | Too wide |
| Hind pads, length by width | 10.7 by 9.1 cm | 9.4 by 8.0 | 8.2 to 9.5 by 6.4 to 7.4 | Slightly too wide |
| Face, eye sockets to front teeth | about 16.6 cm | 14.5 | 15.5 to 17 | About a tenth short: make the whole head about 1.1 as big for its body |
| Width at the cheeks, with skin | 17.0 cm | 14.9 | about 16 to 17.5 | Right once the head is 1.1 as big |

"About" marks a size where the start or end point had to be judged on the mesh. The head sizes compare Polish skulls with Balkan bodies, so they are the least certain.

By eye, from views without lens distortion. These are judgements, no measurement behind them:

1. Ears: from the side they are thin cones with a knob at the tip and ridges like a screw. They should be a broad cupped triangle, seen from the side too, with a clean thin edge.
2. Feet: four long separate fingers with round balls beneath, like a bird's or a lizard's. Toes should be short, arched and pressed together, the two middle ones ahead, with a triangular main pad.
3. Shoulder: the neck runs straight into the back, so there are no withers. Add the top of the shoulder blades as a slight rise, then a dip.
4. Nape: a hump behind the ears is higher than the crown. Lower it.
5. Chin: it ends about 3.6 cm behind the tip of the nose, which gives an overbite. Bring it to about 2.
6. Lumps: the point of the shoulder, the knee and the hock are round balls. Blend them into the muscle and cord.
