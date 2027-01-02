# Wolf, grey shape, against real sizes

Real sizes and sources are in [REFERENCE.md](REFERENCE.md). Targets are for one very large male, 84 cm at the shoulder.

## Check 20: the wolf in the game at 99ed5a5a. Both points right, ready for approval

Measured on `wolf-outdoors-4.jpg` and on the model in the studio light of the approved pictures.

| | approved | 785f544d | now | |
|---|---|---|---|---|
| Chest, whole ruff: variation outdoors | 0.121 | 0.063 | 0.108 | right |
| Chest, the box of the earlier checks | 0.122 | 0.068 | 0.090 | on the target of 0.09 |
| Chest, darkest tenth | 84 | 99 | 91 | a little light |
| Crown, studio light | 90 | 116 | 96 | right |
| Temples | 103 | 126 | 112 | close |
| Brows | 128 | 146 | 130 | right |

Unchanged outdoors: mane 0.136 (was 0.144), back 0.081 (0.079), throat blue to red 0.75. Flank 0.081 (was 0.067).

Small differences left, not worth another round: close up the chest tufts look painted rather than deep, because the approved fur has real strands and the game fur does not; the cheeks are smoother (contrast 10 to 11, approved 15 to 20); a pale streak behind the shoulder, there in the last round too.

Not checked: him moving, other light than morning, and his speed in the game.

## Check 19 (785f544d, the chest): better, but not there yet; and the top of the head got lighter

From `wolf-outdoors-3.jpg` at the same size as check 18, and from the model's own files.

1. **The chest is still too plain.** Light and dark in the box of check 18: 0.054 before, 0.068 now, 0.122 approved, target 0.09. Over the whole ruff from throat to forelegs: 0.044, 0.063, 0.121. The mean is right (112). The dark parts are not dark enough: the darkest tenth is 99 of 255, approved 84; the middle is 115 against 109, the lightest tenth is 135 in both. The new streaks are also too fine: by eye, the approved dark tufts are about 2 to 3 cm wide and 8 to 10 cm long, where the new ones are 0.5 to 1.5 cm wide.
2. **New: the top of the head, temples and brows got lighter.** In the painted picture the crown went from 91 to 102. In the approved studio light it is now 116 (101 before, 90 approved), the temples 126 (115, 103), the brows 146 (134, 128). It makes his mask weaker. Likely cause: `chest_` in `gameb.py` has no upper limit, so its factor of 1.17 also reaches the head.

Mane (0.144), back (0.079) and flank are as they were, the throat is not green (0.75), and the shape is unchanged to the point.

Picture: `model-checks/wolf-outdoors-3-chest.png` (approved, last round, now; the red line is the part measured).

## Check 18 (c7f30aca, outdoors again): the five points are right, one place left: the chest

From `wolf-outdoors-2.jpg`, measured in the same boxes and at the same size as check 17, and from the model in the approved studio light.

| From check 17 | Before | Now | Approved / target |
|---|---|---|---|
| Light and dark in the mane | 0.088 | 0.153 | 0.165 / 0.13 |
| The same on the back | 0.058 | 0.081 | 0.12 / 0.10 |
| Throat, blue over red | 0.64 | 0.77 | 0.92 / 0.75 |
| Chest, blue over red | 0.58 | 0.70 | 0.80 / 0.75 |

- **Mane:** the dark strokes are back and lie along the hair. **Back:** a little under my target. In the picture the dark streaks are plain to see, so it can stay.
- **Throat and chest:** no longer green. The chest reads as tan; it was 0.66 in the test scene that passed in check 16, where there was no grass.
- **Mouth** shut while he sniffs. **Pack:** small differences in size and shade. The **pink piece** is gone; what it was is not known.
- **The rest of the scene** keeps its colours: wall 0.75 to 0.78, stone 0.70 to 0.73, grass 0.56 to 0.57, a woman's arm 0.58 to 0.67. Nothing looks grey.
- **Shape and size** unchanged. In studio light the mean colours of mane, back, flank, thigh, foreleg and cheek are within 11 of 255 of the approved ones (flank 141 against 133; the rest within 3).

**Left: the front of the neck and the chest are too plain.** The approved wolf has dark strokes all down his ruff to the forelegs; in the game it is almost one pale colour. Light and dark there, measured the same way: 0.054 in sun and under cloud against 0.122 approved; in the same studio light 0.063 against 0.103, the same as before this round. It shows at normal distance. Check 17 asked only for mane and back, so this was missed there. Target: 0.09 or more in the sun, with the mean kept (112 in both).

The ruff is also a little thinner than in the studio, which can stay. Not checked: settled snow. The bite and howl were checked at 8d9c8d3b; the shape has not changed since.

Picture: `model-checks/wolf-outdoors-2-beside-approved.jpg`.

## Check 17 (8d9c8d3b, outdoors): one more round before approval

From `wolf-outdoors-1.jpg`: grass in the morning, nose down, dusk, rain, night, a pack of eight. This takes back "ready" in check 16: the test pictures hid how plain he looks in sunlight.

Shows at normal distance:

1. **Mane and back too plain.** Variation of light and dark at the same picture size (a wolf 246 px wide, less its own blur of 4 px, over the mean): mane 0.088, approved 0.165; back 0.058, approved 0.12. In check 16's pictures it was already 0.084 and 0.067; I called that "a little smoother", which was too mild. Target: mane 0.13, back 0.10, with the mean colours kept.
2. **Throat and chest yellow-green in the sun.** Throat 126, 123, 80: blue is 0.63 of red, against 0.92 approved and 0.76 in the test scene. Probably the light thrown back by the grass (`bounce` in `edenAround`). Target 0.75 or more.

Smaller: a row of teeth shows along the lip with the nose down; a flat pink piece of the scene lies through a paw in the rain; the pack has one coat and one size.

Right: shape, size, feet on the ground, wet coat, dusk and night. No picture in snow yet.

## Check 16 (8d9c8d3b, the wolf in the game): PASSED, ready for Anand's approval

Measured as in checks 14 and 15, with the 14 pictures of `wolf-in-the-game-3.jpg`.

| From check 15 | State |
|---|---|
| 1. Notch in the right ear | Gone. The edge is whole; the tip is 0.5 cm short, as before |
| 2. Black nick on the neck | Gone in every view |
| 3. Mouth | Right: solid teeth, one dark throat. The far teeth are greyer because they are in shade |
| 4. Loose hairs at the throat | They lie against the coat now; a few thin ones stand off by a centimetre or so |
| 5. Head down | The nose is 4 to 6 cm above the ground (it was 32), worked out from the bones. All four feet stay where they were. The back slopes down to the head without a hump |

**What was right has stayed right.** Mane 114, 105, 93 and back of the neck 87, 81, 72, as in check 15; back, flank, thigh and cheek are within 1 of check 15. The back line is within 1 cm of the approved one. The dip behind the ears in the standing pose is 1.6 cm, soft. The change to the middle model looks as it did.

Small things that can stay. Only very close up: a dark hollow at the foot of the ear, pale dots on the side of the nose, the few hairs at the throat. At normal distance: the ruff at the throat and chest is 1 to 3 cm thinner than in the studio (5 cm in one narrow place), so he looks a little smoother there.

Not checked here: the speed, and how he looks in the real world of the game with its grass, weather and night.

Pictures for approval, in the project files (`model-checks`): `wolf-game-passed-beside-approved.jpg` and `wolf-game-passed.jpg`.

## Check 15 (8c06b7b8, the wolf in the game): neck, mane and mouth opening are right. Five smaller things left

Measured as in check 14: the model from its file, in the approved light and pose, and the pictures from the game (`wolf-in-the-game-2.jpg`).

| From check 14 | Before | Now | Approved | State |
|---|---|---|---|---|
| Step behind the ears, standing pose | wall of 3.7 cm | soft dip of 1.4 cm over 6 cm | none at rest | Fixed |
| Mane, side (red, green, blue) | 131, 122, 109 | 114, 105, 93 | 110, 101, 88 | Fixed |
| Back of the neck | 103, 96, 86 | 87, 81, 72 | 80, 74, 66 | Fixed |
| Back | 95, 89, 81 | 91, 85, 77 | 89, 84, 75 | Right |
| Flank | 144, 134, 119 | 142, 132, 117 | 133, 122, 105 | Closer, can stay |
| Dabs on the face, flecks on the neck | many | a few faint ones | none | Can stay |
| Mouth | closed skin | opens; teeth, tongue, palate | - | Opens; see 3 |
| Chest outline, further in by | 2 to 3 cm | 1 to 2.5 cm | 0 | Can stay |
| Throat outline, further in by, in one narrow place | 5 cm | 5 cm | 0 | Not changed; can stay, the ruff reads well from the front |
| Ear tips | 0.6 cm short, 1.5 cm wide | 0.5 cm short, 1.2 cm wide | 0.9 cm wide | Length can stay; see 1 |

**What was right has stayed right:** back line within 1 cm, legs, feet, tail, face and cheeks.

**The change to the middle model at 9 m can stay.** In the two game pictures the mean colours differ by no more than 10 of 255, and by 4 or less away from the white cheek. The outline is the same but for the throat, which loses up to 3 cm.

### To fix before Anand is asked

1. **Notch in his right ear,** in the outer edge just under the tip. It is in the model and shows in the game (bite, three-quarter).
2. **Black nick on the left side of the neck,** behind the ear. It shows in every near view from that side, standing too. One triangle of the under-coat there, at (-0.116, 0.900, 0.521), faces inwards and may be the cause; there is another at (-0.001, 1.007, 0.591).
3. **Inside of the mouth.** The far upper teeth are flat grey discs, as if seen from their open back, and in the throat there are straight edges and a small ribbed strip. Close the teeth, and make the throat one dark, smooth surface.
4. **Loose dark hairs** hang in the air in front of the throat when he bites.
5. **Head down.** The nose stops about 32 cm above the ground, in the picture and by the sums in `Grazing()`: the loop ends at its limit before the nose gets there. The neck bunches into a hump instead. Real wolves also lower the chest and bend the forelegs. Lower the front of the body for the rest of the way, and let the neck slope down from the shoulders.

The pictures are in `wolf-game-2-against-approved.png` in the project files (`model-checks`). Speed is the building thread's own measurement; I cannot check it here.

## Check 14 (8464ba68, the wolf in the game): not passed. The body is right; the neck, mouth, mane, face and ears need work

I read `beast_wolf.bytes` and its colour picture and drew the near model with the light, the cameras and the pose of the approved pictures (beb35304), so the two can be laid on each other. The strips of fur are cut into hairs roughly as the shader does it. My pictures show shape and colour, not the game's own light. I also used the six pictures from the game.

### To fix before Anand is asked

1. **Step behind the ears.** Standing in the game, the mane starts behind the ears as a wall about 3.7 cm high, and from the front it stands round the head like a collar. This is the fault of check 10 again, for another reason: the model is smooth at rest, and the step comes from the pose. `Creature.cs` line 350 bends the neck down by 37 degrees in all and the head back up by 25, and the hold of the bones on the top of the neck goes from nearly all head to nearly all neck within about 8 cm. With about half the bend there is only a shallow dip. Spread the change over 15 cm or so, for skin and strips alike, and bend less if that is not enough.
2. **Mouth.** It has no opening. When I turn the jaw by 0.5 (a bite uses up to 0.75, a howl 0.35), the skin between the lips stretches into a striped sheet. This is from my own drawing; a picture from the game must confirm it. It needs lips that part, a dark inside, teeth and a tongue.
3. **Mane too pale and too thin.** Same light, mean of red, green and blue:

| Place | Approved | Game |
|---|---|---|
| Mane, side | 110, 101, 88 | 131, 122, 109 |
| Back of the neck | 80, 74, 66 | 103, 96, 86 |
| Flank | 133, 122, 105 | 144, 134, 119 |
| Back | 89, 84, 75 | 95, 89, 81 |
| Thigh | 159, 150, 136 | 160, 151, 138 |
| Cheek, side | 166, 161, 153 | 165, 161, 153 |

   Under the throat the outline lies up to 5 cm further in, and along the chest 2 to 3 cm, so the hanging ruff is gone. Bring the strips there back to the colour and length of the hairs they stand for.
4. **Dark dabs** on the forehead, crown, cheeks and chest. They show from the front at normal size, not only very close. There are also white flecks on the side and back of the neck. Give each strip the colour of the coat right under it.
5. **Ear tips.** They are cut off blunt, with a notch in one edge, and about 0.6 cm shorter: just below the tip they are 1.5 cm wide where the approved ones are 0.9. Keep more triangles at the tips.

### Can stay

Sizes of body, legs, feet, tail and head: the back line is within 1 cm of the approved one all along, and the legs, feet and face lie on it. White cheeks are as bright as approved. The smooth nose and slightly browner eyes are fine. The mid, far and tiny models keep the shape (85 to 87 of 100 of the approved side area, the near one 92) and need only the mane colour.

### Pictures needed from the game

Standing from the side and the front; a bite and a howl from the side and three-quarter; head up; grazing or sniffing the ground; the change from near to mid model; and the drawing speed with a pack.

The picture `wolf-game-1-against-approved.png` in the project files (`model-checks`) shows all five.

## Check 13 (beb35304, `wolfcheck/fur.jpg` and `face.jpg`): PASSED, ready for Anand's approval

| From check 12 | State |
|---|---|
| Dark line in front of the haunch | Gone: only loose hairs, 6 to 19 of 255 darker than the fur beside them, as at 5343a227 (6 to 20). It was 29 to 39 |
| Withers | Still right: 1.3 cm above the back, running out over about 15 cm, no hump from the side, in the three-quarter view or from behind |

**Nothing else moved.** I compared all ten views of `fur.jpg` with 5343a227, point by point. Only the withers and the neck hair round them differ. The front view, the face, the legs and the feet show no difference, so the head sizes of check 11 still hold. The skin (`wolf.npz`) is the same file.

Pictures for approval, in the project files (`model-checks`): `wolf-passed.jpg` (the ten views) and `wolf-passed-against-photos.png` (beside real wolves, photos 15, 20, 35 and 43).

## Check 12 (d8feadcf, `wolfcheck/fur.jpg` and `face.jpg`): the withers are right; one dark line before the haunch is new

**The tuft from check 11 is fixed.** I measured the top line in the side view myself, without the building thread's figure for the hair base:

| Top of the hair above the back behind it | Check 11 | Now | Asked for |
|---|---|---|---|
| Where the tuft stood highest | 4.5 cm | 1.3 cm | 1.5 cm or less |
| 3 cm further forward | 4.8 cm | 1.9 cm | neck running in |
| Length over which it runs out | 10 cm | about 15 cm | about 15 cm |

The dip in front is filled. In the three-quarter view and from behind the neck also runs into the back without a hump, as on photos 15 and 35. What is left of the dark edge is colour, and photo 15 has the same.

**What was right has stayed right**, apart from the haunch. In pupil distances the head is 2.9 wide just above the eyes (was 2.8; photos 2.7 to 3.0) and the face 3.2. Crown, ears, eyes, nose, legs and feet look the same. The mean colours of back, flank, mane and legs are within 3 of 255 of check 11. The skin (`wolf.npz`) is the same file.

### To do: the dark line in front of the haunch

In the view from behind (`fur.jpg`, second row, left) a thin dark line now runs down in front of the haunch, about 15 cm long, like a seam where the hair parts. It is 29 to 39 of 255 darker than the fur on both sides, without a break; in check 11 there were only loose hairs there, 11 to 20 darker. It can be seen at normal size. Let the flank and haunch hairs cross over each other there, as they did at 5343a227, and change nothing else.

The picture `wolf-coat-8-haunch-line.png` in the project files (`model-checks`) marks the place.

## Check 11 (5343a227, `wolfcheck/fur.jpg` and `face.jpg`): everything right but the tuft at the withers

| From check 10 | State |
|---|---|
| 1. Step behind the ears | Fixed: one smooth line down the neck, as at 13b71e54 |
| 2. Pale patches from behind | Fixed: 82 and 90 of 255 now, like the mane round them (79); they were 114 and 128 |
| White dot behind his left ear | Gone |

**What was right has stayed right.** In pupil distances: head 2.8 wide just above the eyes, crown 1.4, ears 0.45 above it, ear tips 2.6 apart, face 3.2, nose pad 0.63. The fur under the ears, the face, eyes, body, legs and feet look the same. The skin (`wolf.npz`) is the same file.

### To do: lower the tuft at the withers

The building thread asked whether the tuft can stay. It should come down. From the side it stands about 4.5 cm above the back behind it and drops within about 10 cm; in the three-quarter view it is a round hump with a dip in front. On photos 15 and 35 the hair at the withers lies flat, and the line runs on into the back with no hump. Photo 15 does have a step, but it is further forward, where the neck mane ends. In checks 7 and 8 I let this step stay, judging from the side only; the three-quarter view shows I was too lenient.

Lay that hair down and back until it stands no more than about 1.5 cm above the back, let it run out over 15 cm or so, and fill the dip in front, so that the neck runs into the back in one line. The dark colour there can stay.

Photos used: 15, 20, 35 and 43 from the list in check 5.

## Check 10 (22af3efa, `wolfcheck/fur.jpg` and `face.jpg`): the edge under the ears is gone; a step on the back of the neck is new

**The fault from check 9 is fixed.** From the side, the dark temple fur now thins out into the white cheek and the mane, with hairs of different lengths and colours. From behind there is no groove and no pale strip beside the ear, and the grey tip in the three-quarter view is gone.

**What was right has stayed right**, apart from the back of the neck. The head is 2.8 pupil distances wide just above the eyes (photos 2.7 to 3.0). Crown 1.4, ears 0.45 above it, ear tips 2.6 apart, face 3.2 and nose pad 0.63 are as in check 9. Face, eyes, body, legs and feet look the same. The skin (`wolf.npz`) is the same file.

### To do, both on the back of the neck

1. **Step behind the ears (new).** The top line of the mane runs level behind the ears and then breaks off in a blunt tuft, about 3 cm high, before it goes on down to the shoulders. In check 9 it was one smooth curve. It shows in the three-quarter views. Let the hairs behind the ears lie down along the neck and end at different lengths, as was done under the ears, until the curve of check 9 is back.
2. **Pale patches from behind.** In the new close view, two places on the back of the neck are as pale as the wall behind him: a small one just below that step, and a longer one where the neck meets the shoulders. They look like bare spots. The second could be seen faintly before, and I had not named it. Cover both with the dark hair around them, and make the wool under it the same dark grey. If it is only light shining off the wool, make the wool duller.

Small: a tiny white dot behind the foot of his left ear, in the second view of `fur.jpg`.

The picture `wolf-coat-6-back-of-neck.png` in the project files (`model-checks`) marks the places.

## Check 9 (13b71e54, `wolfcheck/fur.jpg` and `face.jpg`): corrected head. One thing left

From the front he is right now: laid beside two real wolves at the same scale, the outline of the head matches. The fur that gives him this width still ends in an edge under the ears, which shows from the side and from behind. The skin (`wolf.npz`) is the same file as in checks 7 and 8.

| In pupil distances | Check 8 | Now | Photos | State |
|---|---|---|---|---|
| Head width just above the eyes (0.3 above) | 2.2 | 2.9 | 2.7 (43), 3.0 (20) | Right |
| Face width with cheek fur | 3.2 | 3.2 | 3.0 to 3.2 | Right |
| Crown above the eyes | 1.4 | 1.4 | 1.3 to 1.4 | Right |
| Ear showing above the crown | 0.45 | 0.45 | 0.3 to 0.4 | Near enough |
| Distance between ear tips | 2.6 | 2.6 | mostly over 2.4 | Right |
| Nose pad width | 0.63 | 0.63 | 0.54 to 0.65 | Right |

| From check 8 | State |
|---|---|
| 1. Grey patch on the crown | Fixed: the same dark fur everywhere, and a rounder dome |
| 2. Sides of the head | Width fixed. How the new fur ends is not, see below |
| 3. Pupils, pale tuft | Pupils fixed (about 29 of 255, were 47). The tuft is shorter, and what is left can stay |

Body, mane, back, legs and feet look as they did in check 8.

### To do

**The end of the new temple fur, on both sides.** From the side it stops in a ragged dark band about 13 cm long below and behind the ear, like a torn edge lying on the cheek. From behind, a dark groove and a pale strip run between it and the mane. In the three-quarter view it ends as a rounded grey tip on the white cheek. On real wolves this fur runs into the cheek and the mane without an edge (15, 35).

Keep the width at eye level and everything in front of the ear. Over the last 4 to 5 cm let the hairs get shorter and thinner and lie flat, down and back, so that they end at different lengths among the cheek and mane hairs. Mix dark, grey and white hairs there, and let the first mane hairs start under them, so that no groove is left.

Photos used: 15, 20, 35 and 43 from the list in check 5.

## Check 8 (d9ef0364, `wolfcheck/fur.jpg` and `face.jpg`): fourth winter coat. Nearly there, two things left on the head

Body, neck, back, legs and feet are right now, from the side, the front and behind. What is left is on the head, seen from the front. The skin (`wolf.npz`) is the same file as in check 7. Measured from the pictures, good to about a tenth.

| In pupil distances | Check 7 | Now | Photos | State |
|---|---|---|---|---|
| Face width with cheek fur | 3.2 | 3.2 | 3.0 to 3.2 | Right |
| Head width just above the eyes (0.3 above) | 2.2 | 2.2 | 2.7 (43), 3.0 (20) | Too narrow |
| Crown above the eyes | 1.3 | 1.4 | 1.3 to 1.4 | Right |
| Ear showing above the crown | 0.6 | 0.45 | 0.3 to 0.4 | Near enough |
| Distance between ear tips | 2.6 | 2.6 | mostly over 2.4 | Right |
| Nose pad width | 0.63 | 0.63 | 0.54 to 0.65 | Right |

### The six points

| | State |
|---|---|
| 1. Fold under each ear | Fixed |
| 2. Front edge of the mane | Fixed: no collar, no pale band, an even line down to the shoulders |
| 3. Dark shoulder patch | Good enough: softer, and the back behind it is darker too. Real wolves show such a patch (15) |
| 4. Crown | Height right. Partly: the dome is a narrow ridge with a grey patch, see 1 below |
| 5. Inside of the ears | Fixed |
| 6. Temple and thigh | Both fixed. With the lobe gone, the head now shows as too narrow there, see 2 below |

### To do

1. **The grey patch on the crown has to go before he passes.** From the front it runs from the top of the head down to the foot of his left ear. It is smooth, pale and ragged at the edge, like a bare spot, and only on one side. Cover it with the same dark fur as the rest. At the same time widen the dome: now it is a narrow ridge that drops steeply beside the ears. On photos it is one round curve from ear to ear (20, 43).
2. **Sides of the head above the cheeks.** From the front, the head goes straight down from the ears, and then the white cheek fur juts out like a shelf at eye level. On real wolves the outline widens steadily from the outer foot of the ear to the cheek. Let the dark temple fur lengthen from the ear's foot down to the cheek, lying outwards and down, until the head is 2.7 to 2.9 pupil distances wide just above the eyes. That is about 2 cm more on each side. It should stay one smooth outline, with no fold and no lobe. It was this narrow in check 7 too, but the fold hid it and I did not measure it.
3. **Small:** the pupils are dark grey with a line across, as the robin's eyes were. Make them nearly black, with the same change. A tuft of stiff pale hairs stands up at the foot of his left ear; lay it down.

Photos used: 15, 20, 35 and 43 from the list in check 5.

## Check 7 (ca7c57d2, `wolfcheck/fur.jpg` and `face.jpg`): third winter coat. Better, not passed yet

Eyes, belly and toes are done, and the brow no longer looks like a hood. What is left sits in two places: round the ears, and where the mane begins and ends. The fold under the ears and the mane's front edge are new in this version. Measured from the pictures as in check 6, good to about a tenth.

| | Check 6 | Now | Photos | State |
|---|---|---|---|---|
| Between the eyes, centre to centre, in the mesh | 66 mm | 66 mm | | Right |
| Face width with cheek fur, in pupil distances | 3.1 | 3.2 | 3.0 to 3.2 | Right |
| Crown above the eyes | 1.3 | 1.3 | 1.3 to 1.4 | Right, but flat between the ears |
| Ear showing above the crown | 0.55 | 0.6 | 0.3 to 0.4 | Still too much |
| Distance between ear tips | 2.5 | 2.6 | mostly over 2.4 | Right |
| Nose pad width | 0.62 | 0.63 | 0.54 to 0.65 | Right |
| Neck behind the cheeks, in shoulder heights | 0.34 | about 0.38 | 0.37 | Right |

**What moved in the mesh:** only the skin round the eyes (up to 5 mm) and the ears (up to 4 mm; tips 2 mm lower). Eyeballs, body, legs, feet, claws, jaw and nose are exactly as they were.

### The six points

| | State |
|---|---|
| 1. Crown fur like a hood | Mostly fixed: no lip over the brows. At the temple the dark fur still lies as a raised lobe on the white cheek |
| 2. Bare strip on the head | Covered from the front. Forehead to nape is still not one line: see 1 and 2 below |
| 3. Ears | Tips, short pale fur and dark rim are there. Partly: the inside is one flat pale sheet |
| 4. Back of the neck | Not fixed: the cliff halfway is gone, but a new one starts behind the ears, and the shoulder edge is now a straight line |
| 5. Eyes | Fixed: calm, and the pale wedge is gone |
| 6. Belly and toes | Fixed |

### To do, most important first

1. **Dark fold under each ear. Has to go before he passes.** It sticks out past the ear's foot like a second, smaller ear, and from the front it is the first thing one sees. On real wolves the outer edge of the ear runs straight down into the temple and cheek (20, 35, 43). Shorten this fur to about 1 cm at the ear's foot, lay it down and back, and let it lengthen only towards the cheek. Do the same for the smaller dark tufts at the inner foot of each ear.
2. **Front edge of the mane.** From behind, the mane begins as a raised ridge like a collar, with a short pale band between it and the ears. From the side it then rises level with the crown and falls steeply. Start it short at the crown, lengthen it slowly over the first 10 cm or so, and let the top line fall evenly from crown to shoulders (15).
3. **Shoulders.** The slight step in the outline can stay; real wolves have a small ridge there (15). What has to change is the dark patch ending in a straight upright line, with plain grey behind it. Let the dark hair thin out along the back over 10 cm or more, with an uneven edge.
4. **Crown between the ears** is flat or slightly hollow; on photos it is a dome. About 1 cm more height in the middle gives the dome and also brings the ears down to about 0.45 above it.
5. **Inside of the ears:** flat like card. Make it a hollow: darker and shorter fur in the middle and towards the outer edge, paler and longer only along the inner front edge (20, 43). In the front picture, a small curled ring at the foot of the ear on the left should go.
6. **Small:** smooth the height step at the temple, where the dark lobe lies on the white cheek; the change of colour there is right. From behind, a parting runs down from the back in front of the thigh; it was there in check 6 too and I did not mention it.

The picture at top left of `face.jpg` is not the second coat (164752c0) but an older one, so I compared with the pictures saved from check 6.

Photos used: 15, 20, 35 and 43 from the list in check 5.

## Check 6 (164752c0, `wolfcheck/fur.jpg` and `face.jpg`): second winter coat. Close, not passed yet

He reads as a wolf now, and every size asked for in check 5 is right or nearly so. What is left is how the fur joins up on the head and the back of the neck. Measured from the pictures as in check 5, good to about a tenth.

| | Check 5 | Now | Photos | State |
|---|---|---|---|---|
| Between the eyes, centre to centre, in the mesh | 82 mm | 66 mm | a fifth closer | Right |
| Face width with cheek fur, in pupil distances | 1.9 | 3.1 | 3.0 to 3.2 | Right |
| Crown above the eyes | 0.8 | 1.3 | 1.3 to 1.4 | Right |
| Ear showing above the crown | 0.8 | 0.55 | 0.3 to 0.4 | Better; rounder tips will take off the rest |
| Distance between ear tips | 1.6 | 2.5 | mostly over 2.4 | Right |
| Nose pad width | 0.44 | 0.62 | 0.54 to 0.65 | Right |
| Neck behind the cheeks, in shoulder heights | 0.21 | 0.34 | 0.37 | Right |
| Foreleg halfway down | 0.08 | 0.12 | 0.11 to 0.12 | Right |
| Chest depth with fur | 0.46 | 0.46 | 0.46 | Right |

**What moved in the mesh:** body, legs, jaw and nose not at all. Around the eyes the skin moved up to 12 mm with the eyeballs, which also came 18 mm forward and are 2 mm smaller. The ears lean out (tips 208 mm apart, were 153) and are 94 mm from foot to tip, were 97. Claws and front toes moved by up to 5 mm. Nothing else.

### The eight points

| | State |
|---|---|
| 1. Ruff and cheeks | Fixed |
| 2. Eyes | Spacing and dark corners fixed. Partly: he scowls, see below |
| 3. Ears | Set wider: fixed. Tips, rim and inside: not fixed |
| 4. Face markings | Fixed. The cap is paler than on most photos, which is within what wolves show |
| 5. Body colour | Fixed: blended, less orange, black-tipped hairs, dark shoulder band |
| 6. Legs | Fixed |
| 7. Fur surface | Flank fixed. The belly still has no soft fringe |
| 8. Feet | Claws fixed. The lines between the toes are still faint |

### To do, most important first

1. **Crown fur sits on the head like a hood.** It ends in a thick rounded lip over the brows and temples, with a step down to the cheek. Shorten the hair steadily towards the brow, the eyes and the cheek, so that it runs into the face fur with no edge (20, 35, 43).
2. **Bare strip on top of the head.** Between the dark cap and the tan tuft behind it, grey skin shows, and the tuft stands up as a separate lump. Cover it and make one smooth line from forehead to nape.
3. **Ears:** tips are still sharp points, and the inside is sparse straw with pink skin between. Round the tips, fill the inside with short dense pale fur, lay longer soft tufts only along the front edge, and add the dark rim.
4. **Back of the neck:** the mane ends in two cliffs, one halfway down the neck and one at the shoulders. Let each layer thin out into the next. A slight ridge at the shoulders is real (15), a step is not.
5. **Eyes:** the heavy brow hangs over the inner half of the eye, so he looks angry. Point 1 will lift some of it; then open the inner half of the upper lid a little. A pale wedge shows at the outer corner of each eye: the amber should nearly fill the opening.
6. **Small:** a soft fringe of 3 to 5 cm under the belly, whose edge is a hard line now, and darker lines between the toes.

Photos used: 15, 20, 35 and 43 from the list in check 5.

## Check 5 (ac40c9b5, `wolfcheck/fur.jpg`): winter coat. Not passed

Compared with eight photographs of grey wolves, this time opened and measured here. He reads as a coyote. The ears are not the main cause: the fur on the cheeks, crown and neck is far too thin, and the eyes are too far apart.

Photos give no scale, so front views are compared as shares of the distance between the pupils, and side views as shares of shoulder height. Points were picked by eye: read each figure as good to about a tenth. The photos are three front views (20, 35, 43) with 33 and 57 as a second look, and two side views (15, 35).

| | Ours | Photos | What it means |
|---|---|---|---|
| Face width with cheek fur, in pupil distances | 1.9 | 3.0 to 3.2 | Cheek fur adds almost nothing now |
| Crown above the eyes | 0.8 | 1.3 to 1.4 (35, 43) | Crown too low and bare |
| Ear showing above the crown | 0.8 | 0.3 to 0.4 | Ears look twice as long as they are |
| Distance between ear tips | 1.6 | 1.6 to 3.0, mostly over 2.4 | Ears set too close and upright |
| Nose pad width | 0.44 | 0.54 to 0.65 | Points to the eyes being too far apart |
| Neck just behind the cheeks, in shoulder heights | 0.21 | 0.37 (15) | Neck and ruff about half as thick as they should be |
| Foreleg halfway down | 0.08 | 0.11 to 0.12 | Legs too thin by about a third |
| Chest depth with fur | 0.46 | 0.46 | Right |

Eye spacing was not measured in checks 1 to 4, so this was missed when the grey shape passed. In the mesh the eyeball centres are 8.2 cm apart, and the pupils further still because the eyes look outwards.

Published hair lengths: middle of the back 6 to 7 cm; shoulders up to 11 to 13, mostly under 9; long tufts on the cheeks; short, springy, dense hair on the legs (https://en.wikipedia.org/wiki/Grey_wolf). Wolves have ears small for the head with rounded tips and a broad, blocky head; coyotes have large pointed ears and a narrow head (https://wolf.org/wolf-info/basic-wolf-info/was-that-a-wolf/).

### To do, most important first

1. **Ruff and cheeks:** long fur standing out from the cheeks, round the throat and up to the nape, until the face is about 3 pupil distances wide and the neck behind the cheeks about 0.35 of shoulder height.
2. **Eyes:** pupils about a fifth closer together, looking more forward. Slant them, let the upper lid cut off the top of the iris, and draw the black rim down into a dark inner corner. Now they are round and staring.
3. **Ears:** keep the length, which matches published sizes. Raise the crown fur by 2 to 3 cm, bury the foot of the ear in it, set the ears wider, round the tips, and add a dark edge with pale tufts inside.
4. **Face markings:** dark cap down to the eyes, white cheeks and sides of the muzzle, tan bridge, pale spot above each eye. He is nearly one grey now.
5. **Body colour:** the dark back, tan band and grey belly have hard level edges. Blend them, with black-tipped hairs scattered over the back and shoulders, and less orange. A dark band behind a pale patch at the shoulder shows in 15, 20 and 35.
6. **Legs:** thicker with dense fur, and paler, cream to light tan, towards the feet.
7. **Fur surface:** the flank hair lies in leaf-shaped clumps like shingles. Real flanks are smooth, with fine guard hairs and a soft fringe under the belly.
8. **Feet:** shorter fur on the toes, a dark line between them, and dark claws standing clear of the fur by about 1 to 2 cm (35 and 43 show both).

**Right already:** hair runs back from the nose and down the legs as it should; dark back, pale throat and chest; black-tipped tail; amber iris with a round dark pupil; black, pebbled nose; dark lips.

Photos, from Google's Open Images, all marked CC BY 2.0 there: 14 Uwe, 15 Arne von Brill, 20 Max Goldberg, 33 Daniel Jolivet, 35 posted by zeusclawz but watermarked by another site, 43 Katerina Hlavata, 57 Harald Deischinger, 58 Superior National Forest. Links:
- 14: https://www.flickr.com/photos/bilder-galerie/3164298028
- 15: https://www.flickr.com/photos/countrybob69/6648184217
- 20: https://www.flickr.com/photos/max-goldberg/16342134213
- 33: https://www.flickr.com/photos/sybarite48/4064879823
- 35: https://www.flickr.com/photos/26745290@N05/2650168212
- 43: https://www.flickr.com/photos/kachnch/16364273038
- 57: https://www.flickr.com/photos/deischi/12594013615
- 58: https://www.flickr.com/photos/superiornationalforest/5062239619/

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
