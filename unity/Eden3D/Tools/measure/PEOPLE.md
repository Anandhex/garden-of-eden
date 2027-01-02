# People mixed from the base faces: check results

## Check 9: winter clothes, moving and own colours, at c8d411af. Much better, three faults left at normal distance

From `winter-clothes-3.jpg`, `winter-people-3.jpg`, `people-moving.jpg`, `people-own-colours.jpg`, `townspeople-close-3.jpg`, `belt-and-cloak-3.png` and the models. Faults in pictures: `model-checks/winter-clothes-3-faults.png`.

**Right now:** the fur reads as fur; the cloak closes at the shoulders and hangs in folds; the wool has weave, folds and real shadows; the toggles sit on one seam; the zigzag at the base of the neck is gone. Skin of face, arms and hands has one colour (blond man: forehead 201/169/121, arm 202/172/122). All 100 still match their approved person; closed lips 1.0 mm at most.

**Shows at normal distance: fix**

1. **Running in the fur coat: the trousers come through the coat** at the raised thigh, as a grey angular piece.
2. **Parts that do not take the colour of the cloth.** The turned-up cuffs stay blue-grey on a tan coat (119/111/97 against 159/141/116 on the sleeve beside it), and the rim of the hood stays green on a grey hood.
3. **Everyday clothes: the cloth below comes through the cowl.** On the old man's shoulder a patch of blue sleeve and gold trim, like a broken star; on the priest two pieces of blue robe at the collar. In check 8 the shirt had the colour of the cowl, so I did not see it.

**Small, or only close up**

4. A few dark specks in the man's fur collar near the front band; some hairs of the band over the belt.
5. Straight pieces along the edge of the man's wool collar, and a tiny light gap at his armpit.
6. The cloak's outline from behind is slightly angular. The belt stands off the coat at the sides.

**Robin (c3c941ce):** I drew the old and the new model in the same light from six sides. The step where head and body met, at the throat and the back of the head, is gone. Only points near that join moved; bill, eyes, wings, legs, tail and colours look the same. His approved look holds.

**Not checked:** the winter clothes on children, elves, dwarves, halflings, the orcs and the approved village woman, which were all fitted again; movement in between the poses shown.

## Check 8: the townspeople's fourth round, at 2d3b154e. The people pass in their everyday clothes, the winter clothes do not

From `townspeople-faces-4.jpg`, `-youngest-3.jpg`, `-smile-blink-1.jpg`, `-close-2.jpg`, `winter-clothes-2.jpg` and the models. Faults of the clothes: `model-checks/winter-clothes-2-faults.png`.

**The people: ready for approval**

- All 100 are nearest to their own approved person. Skin 95 in 100 within 2.0-2.2 mm; worst person 3.6, as before. Gaps between closed lips 1.0 mm at most.
- In the list only the ages of six people changed: 33, 40, 63, 79, 87 and 95 are now 56 to 63. Nobody under 40 has an old base face any more.
- By eye the youngest men (20 to 24) now look between 25 and 35, the bearded ones oldest. Round 3: about 40. The eye bags and forehead lines are faint. Good enough for their ages; the beards add the rest.
- The eyes close fully on all nine, the smiles are small and even, and the smith's open mouth is right.
- The priest's collar and the guard's helmet are whole. The patch by the old man's jaw is gone, the old woman's crease is softer.

Left, only close up: a light patch with a zigzag edge at the base of the neck (smith, guard); a stepped edge where the priest's undershirt meets his skin; lashes that look like beads when the eyes are shut; a slightly ragged edge on dark hair and beards.

**The winter clothes: not passed, all at normal distance**

1. Fur: broad flat chips in two tones, like straw or wood shavings. It needs thin, soft, overlapping strands. Some loose tips hang below the collar or float beside the shoulder.
2. Cloak: gaps at the shoulders by the apron straps, edges stiff like board.
3. Wool coats: smooth and puffed up, with no weave and hardly a fold. Hard-edged facets on collar and sleeves; the shoulder corner of the sleeve sticks up.
4. Black smudges by the toggles in place of shadows, and toggles that do not sit on the seam.

**Not checked:** people between the youngest and the oldest in pictures, the game's own hair and skin colours, moving, and speed after the change of the shader.

## Check 7: the townspeople's third round, at 17e40cc1. Mouths right, the young look too old

From `townspeople-faces-3.jpg`, `-mouths-2.jpg`, `-youngest-1.jpg`, `-close-1.jpg` and the models. Faults in pictures: `model-checks/townspeople-3-faults.png`.

**Right now**

- Open mouths: a lens from corner to corner, widest in the middle, dark red inside, with a tongue and upper teeth, on the eight bodies that show it. The smith's picture cuts his mouth off. The jaw opens 8.9 mm at most (6.7 before).
- Lips at rest: gaps of 1.0 mm at most in the game, 0.75 on the approved heads by the same measure. One old woman (person 11) has the 1.0.
- The fold over the old woman's mouth corner, the chips in the hairline, the holes in the old man's beard, the black dabs, the white hair and the nick on the trader's forehead are gone.
- All 100 are nearest to their own approved person. Skin 95 in 100 within 2.0-2.2 mm, as before. Worst person 3.6, on the old woman.

**Shows at normal distance: fix**

1. **Six people under 40 have an old base face** (m5 or f5 for more than three quarters, with its folds and droop): 87 (aged 24), 95 (26), 79 (33) and 63 (35) among the men, 40 (26) and 33 (29) among the women. Smooth skin can't make these young. The shapes are approved, so change the number: give these six an age of 50 or more. It comes from the list in `people.json`; I passed that list in check 4 without comparing ages with faces.
2. **The other young men look about 40 too.** They have bags under the eyes, and a lined forehead on the trader of 23. `_Worn` in `Faces.cs` only flattens the bumps of the skin (to 0.4 of full depth at 20). The painted dark lines and the shape of the bags stay. Fade the painted lines and the shadow under the eye with age as well. The young women pass.
3. **Priest: bare skin through the collar**, a light patch with a cut edge. It shows on all five priests in the pictures.

**Only close up**

4. Guard: the band of the helmet is broken in the middle, and the rim below it has a notch.
5. Old man: a dark grey patch by the jaw, and a few small flecks.
6. Old woman: a brown crease beside one corner of the mouth.
7. Dark beards and hair have a ragged edge of single pixels against a light wall.

In the models a few triangles inside the mouth turn over on some faces (up to 74 mm2 on the old man, the tongue). They are behind closed lips. One on the old man's cheek by the jaw (1 to 19 mm2), as before, does not show.

**Not checked:** the smith's open mouth, winter clothes (known faults, in work), smiles and blinks of this version, the game's own hair and skin colours.

## Check 6: the townspeople's second round, at 1e792ae6. Most faults fixed, not passed yet

From `townspeople-faces-2.jpg`, `townspeople-mouths-1.jpg` and the models. Faults in pictures: `model-checks/townspeople-2-faults.png`.

**Fixed since check 5:** the two steps in the short hair; the holes beside the mouth in the beards; granny's open lips (1.0 mm at most, was 3.25; the other bodies 0.5 or less); the beaded creases; the nicks beside the fighter's nose; the neck cracks; the tufts by the women's ears; the old people's brows; eye colours that differ.

**Still right:** all 100 are nearest to their own approved person. Skin without the lips is as close as before, within 0.15 mm (95 in 100 points: men 2.0-2.2, women 2.0-2.2; worst person 3.6, on the granny, was 3.0). Head sizes are the same.

**Shows at normal distance: fix**

1. **The mouth opens as a black box.** The opening has square ends and takes only half to two thirds of the width of the lips (guard 185 of 380 pixels, fighter 185 of 325, man 200 of 305), while the corners stay shut. A real mouth opens from corner to corner, widest in the middle. Inside it is flat black, without a tongue.
2. **Granny: a fold of skin lies over one corner of the open mouth** and the teeth.
3. **Light and dark chips in the hairline** of man, trader and priest, in the middle of the forehead. The smith and gaffer are clean.
4. **Gaffer's beard has dark holes** scattered over it.

**Only close up**

5. Black dabs in the moustaches of smith and priest; a black sliver beside the man's mouth.
6. A straight white hair over the gaffer's lips.
7. The dark nick on the trader's forehead and the broken band of the guard's helmet, as before.
8. Jagged edge where the priest's shirt meets his chest. It was there in the first round and I did not name it.
9. Gaffer: one turned-over triangle of 1 to 19 mm2 on seven faces, as before. It does not show in the pictures.

**Not seen:** the skin of the young. The four people shown on each body are its oldest (the men 41 and up, the women 42 and up), so the smoother skin needs a picture of the youngest. Moles are hard to see at this size. Winter clothes and the game's own hair and skin colours are not checked.

## Check 5: the 100 people on nine dressed bodies in the game, at 43efbadf. Shapes passed, finish not passed

Measured from `person_hero_*.bytes` and `faces_hero_*.bytes` (scripts `townspeople-*.py` in the project files, `model-checks/scripts`), with `townspeople-faces-1.jpg` for the look in the game. Faults in pictures: `model-checks/townspeople-1-faults.png`. Numbers of people are 1 to 100, one more than `who` in the files.

**Passes**

- **Every face is the right person.** Each of the 100 is nearest to its own approved person; the next person is about twice as far off. Middle distance 0.54-0.63 mm. 95 in 100 points are within 1.4-1.6 mm on the men, 1.7 on the fighter, 1.95 on the maid and 2.0 on the granny. The worst person is on the granny, 2.9.
- **Head size:** men 7.4-7.7 heads tall, women 7.05-7.24. Believable. Men stand 1.69-1.78 m, women 1.46-1.54 m, like the approved dyer (1.53 m). Real women are about 13 cm shorter than men; here it is about 20.
- **No doubles in shape.** Closest pair on one body 1.76 mm (67/99, trader), against my limit of 1.5; then 1.80 (28/49), 1.84 (1/15, 20/27), 1.87 (53/97), 1.88 (23/45).
- **Blink:** lids shut fully on the 27 tried. Smile tears nothing. Necks meet the collars without gaps in the views I drew of all 100.
- **Turned-over triangles:** 0-9 a face, and the area is under 1 mm2 except on the gaffer: one triangle of 2-19 mm2 on seven of his eight faces.

**Shows at normal distance: fix before approval**

1. **Short hair still ends like a cap**, on all five men's bodies without a helmet. Two steps: the painted band at the forehead, then the scalloped edge of the solid hair about 2 to 3 cm behind it. On the gaffer the hair is 180 and the band 154 of 255; on the smith and trader the band is the lighter one.
2. **Holes in the beard** of smith, gaffer and priest, beside both corners of the mouth, in the solid beard itself. The strips cover them only partly, so dark patches show.
3. **Granny's lips do not close.** Gap at rest in mm (approved people 0.25-0.75): 11: 3.25, 4: 2.75, 18: 2.0, 8: 1.75, 2 and 16: 1.5; the rest 1.25 or less. The other eight bodies are 0.75 or less.
4. **Creases beside the nose are beaded**, strongest on the granny and gaffer. They are not in the colour picture, so they come from the bumps.
5. **Everyone on one body has the same eye colour, moles, wrinkles and brows.** With hair and skin left as painted, four in a row look like brothers. One skin also serves ages 18 to 52 (fighter), 20 to 60 (man), so a man of 20 has the eye bags of one of 50.

**Only close up**

6. Dark nicks: beside the nose on the fighter, on the trader's forehead, at the gaffer's hairline; thin dark cracks on the necks of fighter and maid. The neck cracks are in the colour picture.
7. Grey and black specks at the edge of the black beards, and a ragged black and white tuft by the women's ears.
8. Brows of the gaffer and granny are smooth blue-grey bands without hairs.
9. The band of the guard's helmet is broken at the front.

**Not checked:** teeth (no picture with the mouth open by the jaw), the winter clothes, and hair and skin colours as the game gives them out.

## Check 4: 100 people from all fifteen base faces, at a96127d0. Passed

A new set of 100 again, now with f7, m7 and m8 in the blend (used 17, 14 and 19 times). The base faces in it are the ones that passed. Sizes in mm, women | men.

- **Necks are columns.** Nobody's girth grows more than 5% from 16 to 32 mm below the chin. At 32 mm it runs 302–369 | 364–458, inside the real range (390 | 460 at most). Spread against real people 0.67 | 0.86; the women's is a little under the 0.7 target, which is mine.
- **No near-doubles.** Closest pair 1.71 (15/29) | 1.44 (81/89); next men's pair 1.49 (60/84). Mean of all pairs 4.00 | 3.56 (check 3: 3.81 | 3.69). The two men's pairs are just under my 1.5 target. Seen side by side, 81/89 look like brothers: same nose and eyes, but 81 has a much wider jaw and neck. 60/84 differ in face length.
- **Spread** 0.70 or more of real people's for every face size. Lowest: men's nose height 0.70 and outer eye corners 0.70.
- **Sizes** by the builder's own ruler are all inside the real ranges. By mine a few jaws are up to 4 outside (women from 94.1 against 98, men up to 140.7 against 140), because the two rulers pick slightly different points.
- **Close up:** lips are clean on the ten people seen close. Smile and blink work on the six people shown. No dent beside the eyes in any of the 100 side views.
- **Slit at the corner of the eye:** seen from the front, 11 of the 100 have a slit between eyeball and corner, 0.25 mm wide at most (91 and 1). The set that passed in check 3 had it on 9, up to 0.5 mm, which I had not measured then. Not worth a new version; a wet strip along the lid edge would cover it when the eyes are finished.
- **Men led by m7** (57, 65, 73, 81, 89, 97) have a soft fold where the jaw meets the neck. It is smooth up close and comes from the m7 base, so it reads as a heavy man's neck and not as a fault.

Not checked or known: teeth, skin and colour; shut eyes by test rays (the builder reports a few get through, as before; none show in the pictures). Shapes are judged by eye, without reference photos.

## Check 3: 100 people at db1aac95. Passed

A new set of 100, so the numbers do not match check 2. Sizes in mm, women | men.

- **Necks are columns.** Tested one by one: nobody's girth grows more than 5% from 16 to 32 mm below the chin. At 32 mm it runs 303–370 | 362–452, inside the real range. Spread against real people 0.72 | 0.82.
- **The dent beside the eyes is gone** in all 50 women's side views and in the close-ups of 7, 13, 25, 37, 43 and 49.
- **No near-doubles.** Closest pair 1.55 (15/27 and 6/12) | 1.47 (68/98); mean of all pairs 3.81 | 3.69. 68/98 is a hair under the 1.5 target, which is mine; the two look like brothers.
- **Spread** 0.69 or more of real people's for every size. Lowest: men's face width 0.69 and nose height 0.70.
- **Sizes** by the builder's own ruler are all inside the real ranges. By mine a few jaws are up to 2.6 outside (women 96.5–127.6 against 98–125, men up to 142.0 against 140), because the two rulers pick slightly different points.
- **Close up:** eyes and lips are clean on eight people; smile and blink work on all seven tested, with no gaps in the shut lids.

Not checked or known: teeth (the smile is closed), the men's short hair is coarse clumps, skin and colour. f7, m7 and m8 are not in the blend yet, so a set mixed from all fifteen needs its own check. Shapes are judged by eye, without reference photos.

## Check 2: 100 people at 089fa8f0. Two faults left: thick necks, and a dent on woman 7

Sizes in mm, women | men.

**Passes now**

- Near-doubles are gone. Closest pair over the face 1.55 (2/26) | 1.50 (65/77); mean of all pairs 3.76 | 3.54 (was 2.22 | 2.53; the twelve bases 4.07). Nobody is under 1.5. The closest pairs look like relatives, not one person.
- Spread is 0.71 or more of real people's for every size except men's jaw and head length (both 0.67) and men's nose height (0.69). Close enough to the 0.7 target, which is mine.
- Every size the builder limits is inside its real range, head breadth and length included. Nose depth is a straight line now (17.6–25.0 | 17.8–26.0; checked by hand on six men).
- Profile 164–177° for both, so some are less straight now.
- Eyes and mouths are clean on the eight people seen close up. In the six smile and blink tests the cheeks and lower lids lift, the V in the upper lip is gone, and the lids shut.

**Fails: thick necks are slopes, not necks.** The thick neck is made by widening a cone from jaw to shoulder, so it is measured only at its narrowest place, right under the jaw. A real neck stays nearly the same for 3 to 5 cm. Girth by distance below the chin (`neck.py`):

| | 16 | 24 | 32 | 40 | 48 |
| --- | --- | --- | --- | --- | --- |
| women, check 1 (mean) | 309 | 308 | 308 | 320 | 387 |
| women, check 2 (mean) | 335 | 349 | 368 | 398 | 458 |
| men, check 1 (mean) | 368 | 366 | 371 | 385 | 409 |
| men, check 2 (mean) | 390 | 404 | 425 | 453 | 489 |

At 32 mm, 18 women are over 390 and 17 men over 460, the top of the real range. Women 3, 6, 8, 11, 13, 16, 19, 20, 24, 26, 29, 30, 31, 34, 38, 44, 45, 48; men 54, 57, 59, 60, 68, 69, 71, 74, 75, 76, 79, 85, 87, 91, 94, 99, 100. In pictures the shoulders of the thickest start at the jaw.

Asked for: widen the neck as a column, so that the girth at 32 mm is within about 5% of that at 16 mm, and flare only below that; measure at 32 mm as well as at the narrowest place.

**Fails: woman 7 has a dent** beside and below the outer corner of each eye, with a visible edge. Likely cause: the width and cheek sliders stop at the edge of the eye zone (`f=1-lid`), so a face made narrower leaves a step there. Woman 13 has a faint one. Asked for: a softer, wider edge there.

## Check 1: 100 people at e57d3cae. Not passed

Measured from `villager/peoplecheck/people.npz` (women 1–50, men 51–100). Real sizes are in `REFERENCE.md`. mm unless stated; women | men.

**Passes: each face on its own is believable.**

- Eye spacing: pupils 58.7–64.3 | 59.7–68.8, inner corners 27.7–33.7 | 28.9–38.5, eye width 30.5–33.2 | 28.1–30.9.
- Profile: 170–176° | 170–177°. Believable, but all on the straight side (real about 166 ± 4, from one young group, so a guide only).
- Jaw against neck: 1.10–1.28 | 0.81–0.93, inside the builder's own limits.
- Surface: no folds found, lids lie on the eyeballs and lips are shut on the six people seen close up.
- Blink closes fully; smile keeps the mouth closed and tears nothing.

**Slightly outside the real 5th–95th range:** jaw width of women 3, 21, 27 (up to 126.7, limit 125) and men 75, 77 (up to 140.3, limit 140); head breadth of women 9, 10, 12, 18, 23, 32, 33, 39, 48 (up to 161, limit 156) and men 68, 75, 80, 100 (up to 168, limit 163); head length of some men (up to 212, limit 210). Head breadth and length have no limit in `facemix.py`.

**Fails: too many are nearly the same person.** Average distance between two faces over the face alone, eyes lined up:

| | women | men |
| --- | --- | --- |
| all pairs, mean (the twelve bases: 4.08) | 2.22 | 2.53 |
| pairs under 1.0 | 22 | 20 |
| people with such a near-double | 27 of 50 | 23 of 50 |
| pairs under 1.5 (of 1,225) | 185 | 170 |

Closest women: 30/46 0.43, 15/46 0.61, 15/30 0.67, 10/30 0.70, 11/12 0.72, 16/33 0.73, 21/45 0.73. Closest men: 66/71 0.70, 70/100 0.74, 52/92 0.74, 69/74 0.74, 57/85 0.76, 57/75 0.78. In pictures 30/46/15, 11/12, 21/45, 66/71, 69/74 and 57/75 read as one person.

**Fails: too little spread.** Spread of each size as a share of the spread among real people:

| | women | men | | women | men |
| --- | --- | --- | --- | --- | --- |
| neck | .16 | .16 | face height | .50 | .64 |
| eye width | .27 | .32 | nose width | .56 | .58 |
| profile | .27 | .39 | ears | .57 | .32 |
| mouth | .35 | .44 | nose height | .63 | .54 |
| pupils | .38 | .53 | jaw | .69 | .58 |
| face width | .49 | .56 | head breadth | .76 | .82 |

**Causes read in `facemix.py`**

- A blend of near-equal parents lands near the average face, and the sliders are too small to bring it back out.
- No slider changes the neck, and `necked()` only lifts thin necks to the bottom limit (302 | 360), so nearly everyone ends at that limit. Real: 340 ± 31 | 407 ± 33.
- `nose_out` is the level distance from tip to foot, but the survey it is compared with measures a straight line with a sliding caliper (Anthrotech report, appendix A; read through a summary, not the page itself). On the twelve bases the straight line is 22–25.5 where the level one is 15–18.6. Too many good faces were thrown away and the noses kept narrow.

**Corrections asked for**

1. Reject a new person closer than 1.5 to anyone already kept (same sex, face only); aim for a mean of 3.5 or more.
2. Let one parent lead, or push the blend away from the average; use the six bases evenly.
3. Widen the sliders until each size reaches at least 0.7 of the real spread, above all mouth, eye width, pupils, profile (some at 163–169°) and men's ears.
4. Add a neck slider tied to build and age: about 300–385 | 360–455.
5. Measure the nose tip to foot in a straight line, against the same limits.
6. Limit head breadth (137–156 | 144–163) and head length (175–199 | 185–210).

The figures 1.5, 3.5 and 0.7 are my own targets, not published ones.

**By eye only:** the smile moves the mouth but hardly the cheeks or lower lids, and the men's upper lip dips to a V in the middle; the closed upper lid is a little lumpy at the inner corner; the women share one brow, eye and neck and read rather alike.
