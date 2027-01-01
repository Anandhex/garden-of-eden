# Robin: check results

Real sizes and their sources are in `REFERENCE.md`. All lengths in mm.

## Check 6 (fa956879): the redrawn grey shape and the second trial feathers both pass

**Grey shape: still passes.** This is the version to put up for approval. I compared its `robin.npz` point by point with the one passed at 40c2b133. Body, head, eyes, bill, legs, feet, claws and tail have not moved at all. In the wing, only the hidden roots of the longest feathers (up to 2.5) and some covers (up to 0.6) moved. All sizes came out the same as in check 4, apart from the wing lying closer to the body, 0.9 at most (was 1.5). The gap at the lowest covers is smaller than before.

**Feathers: pass as a trial.**

| From check 5 | State |
|---|---|
| 1. Cheek | Fixed: the orange ends 2.0 to 2.1 eye widths behind the middle of the eye, about one eye width below it (asked for 2 to 2.5). Level with the eye it is unchanged |
| 2. Eyes | Fixed: 28 of 255 (was 47), darker than the bill, one small bright spot. The line of the ground shows only in the close view and can stay |
| 3. Gaps along the wing | Fixed: the slit is down to a speck. Of the pale strip only a short sliver is left at the middle of the wing's inner edge, which does not show at normal size |
| Small: pale half of the tail | Fixed: both halves the same brown |

Nothing else got worse: the forehead, eye ring, white belly, grey sides and body feathers are as they were.

## Check 5 (f2e816a3, `robincheck/feathers.jpg`): trial feathers. Very close, three things to fix

He reads as a real robin from every side. This is a trial: the grey shape (40c2b133) is still waiting for approval.

| From check 4 | State |
|---|---|
| 1. Orange too high and too far back | Forehead fixed. Below the eye it is now too narrow, see 1 below |
| 2. Pale ring round the eye | Fixed: thin and buff, as in 52 |
| 3. See-through tail edge | Solid now, but one half shines pale, see small points |
| 4. Notch at the wing covers | Partly: a black slit is still there from behind |
| 5. Line under the chin | Good enough; 52 shows a soft fold there too |

**The wing still looks right.** I laid the new picture over the one from check 4: covers, long feathers and wing tip, from the side and from behind, sit in the same place to within a pixel (about 0.3 mm). So the change is hidden under the covers, and no new `robin.npz` is needed for this. When the feathers are final, run `measure.py` once more on the final mesh.

### To do

1. **Cheek.** Orange should reach further back below the eye. In eye widths behind the middle of the eye, at about one eye width below it: ours 1.1, photos about 3 (42, 52) and about 2 (12, 31). Bring it to 2 to 2.5, in a soft rounded patch, and narrow the grey to match. Level with the eye and above it, leave it as it is. My note in check 4 said "a little behind the eye", which was true only for the part level with the eye.
2. **Eyes are dark grey** (about 47 of 255, no darker than the bill) with a line across the middle where the ground is mirrored. Real ones are nearly black with one small bright spot, in every photo used. Darken the eyeball to nearly black-brown and mirror less.
3. **Gaps along the wing from behind.** The black slit at the lowest covers, about 6 mm long, and a pale grey strip between the wing's inner edge and the back. Let body feathers of the back and flank lie over both.

Small, if easy: the right half of the tail shines pale from behind; make the feathers duller. A few tiny buff spots at the tips of the long covers, as in 14, 31 and 52, would be a nice touch, but many robins lack them.

Leave the rest: the orange, grey, brown and white, the size of the body feathers, the soft edges, and the legs.

Photos used: 12, 14, 19, 31, 42 and 52 from the list in check 1.

## Check 4 (40c2b133, fourth grey shape): passed

The grey shape is right and can go for approval. All sizes were measured again with `measure.py` and with my own rulers, and he was compared with the photos from the side, front, back and above.

| From check 3 | Now | State |
|---|---|---|
| Eyes in a pocket | Skin behind the eye 11.7 to 12.0 from the middle line, eyeball 12.0; the same on both sides; eyes still 18.3 apart | Fixed |
| Square rump, groove | 40 wide at z = -25, 25 at z = -34, then into the tail; the middle of the back is its highest line all the way | Fixed (25 against the 28 asked for looks right from above and behind) |
| Dip above the forehead | One smooth curve from bill to crown | Fixed |

Nothing that was right has gone wrong: bill tip to tail tip 138, folded wing 71 (70 by my ruler), tail 34 past the wing tips, tail feathers 64, body 45 wide and 50 deep, eye to bill tip 21.7, bill 8.9, lower leg 1.6 thick, foot 33. Left and right match to about 0.5 everywhere.

### For the feather stage

These are not faults of the shape. They come from `feathers.jpg`, which is still a trial, so this is not a check of the feathers.

1. The orange goes too high and too far back. In the photos it covers only the front of the forehead, ends just above the eye and a little behind it, and grey-brown takes over from there.
2. The eye has no rim. Real ones have a thin, pale buff ring.
3. The outer tail feathers look see-through at the edge.
4. Close the small dark notch at the lower end of the wing covers, seen from behind.
5. The faint line under the chin should disappear under the feathers.

## Check 3 (578a554c, third grey shape): nearly there, two faults left

From the side he matches the photos. All sizes in the check 2 table were measured again: every one is inside the real range, and nothing that was right has gone wrong.

| From check 2 | Now | State |
|---|---|---|
| Wing 56, outline a shield | 71 from bend to tip (by my ruler 70 to 71), bend 35 behind and 11 below the bill tip, 19 at its widest, one narrow tip clear of the body | Fixed |
| Covers like a fence | Two rows lying along the wing, no gap; long feathers run to the tip | Fixed |
| Forehead a 45-degree slope | Rises about 7 in the first 4 back from the bill | Fixed, apart from a slight dip above it |
| Bill halves apart, torn | Meet in one line to a fine point, no ring | Fixed |
| Fold at the throat | Faint line left | Good enough; feathers will cover it |
| Tail past the wing tips 37 | 34 | Right |
| Tail feathers 61 | 64 | Right (52 to 69) |
| Bill tip to tail tip 135 | 138 | Right (125 to 140) |

### To do

1. **Eyes sit in a pocket.** The bare crescent behind the eye in `feathers.jpg` is in the shape too, on both sides, so feathers alone will not cure it. Just behind the eye the skin stands at 13.3 to 13.6 from the middle line, but the eyeball reaches only 12.0, so the face has a wall behind and below the eye. In check 2 that skin was at 12.6 to 13.0. Bring the skin round the eye in until it meets the eyeball with a thin, even rim, within about 0.5. Keep the eye spacing at 18.
2. **The rump is square.** Seen from above, the body stays 45 to 47 wide almost to the tail, then drops from 42 to 16 within 6. From behind it makes two lumps with a groove between them: the middle of the back is 1.3 lower than its sides halfway along, and 2.0 lower at the rump. Real robins narrow smoothly into the tail, and the back is rounded with its middle highest (52). Narrow it evenly, to about 38 wide at z = -25 and 28 at z = -34 in the mesh (mm), and raise the middle line. The wings will then also lie closer together over the rump. This was already there in check 2, hidden under the wider wings, and I missed it.
3. **Small:** fill the slight dip in the profile between forehead and crown, by about 0.5.

Photos used: 31, 42, 52 and 53 from the list in check 1.

## Check 2 (82708b48, second grey shape): much closer, not passed yet

The body, legs, feet, eyes and tail are right now, and he reads as a robin. One size went wrong on the way: **the folded wing shrank from 73 to 56**, and `measure.py` does not print it. Real wings are 70 to 77.

| | Check 1 | Now | Real | State |
|---|---|---|---|---|
| Bill tip to tail tip, standing | 150 | 135 | 125 to 140 | Right |
| Folded wing | 73 | 56 | 70 to 77 | Too short by 17 |
| Tail feathers | 46 | 61 | 52 to 69 | Right |
| Tail past the wing tips | 30 | 37 | 32 to 40 | Right |
| Lower leg (tarsus) | 31 | 26 | 25.2 ± 0.7 | Right |
| Lower leg, thickness | 2.2 | 1.6 | 1.4 to 2.0 | Right |
| Body width and depth | 64, 60 | 49, 49 | 46 and 48 asked for | Right |
| Eye centre to bill tip | 16.7 | 21.6 | 20 to 22 | Right |
| Between the eyes | 18.3 | 18.3 | keep 18 | Right |
| Crown width 5 and 8 above the eyes | 18, 13 | 21, 17 | 20, 17 | Right |
| Bill length, depth at the feathers | 6.5, 3.5 | 8.8, 2.8 | 8 to 9, 2.5 to 2.8 | Right |
| Foot, claw to claw | 30 | 33 | about 34 | Right |
| Wing off the skin | 3.5 to 6.6 | 0.8 to 2.6 | lies on the body | Right |

Claws are curved hooks, toes have joints, and the eyes lie flush: all fixed.

### To do, most important first

1. **Wing length and outline.** Make it 73 from the bend to the longest tip. The front edge slants the wrong way: its lowest corner is furthest forward and the top is set back. On real birds (8, 31, 42) the bend at the top is the foremost point, about 34 behind the bill tip and 10 below it. From there the lower edge runs back almost straight to one narrow pointed tip, which stands clear of the body beside the base of the tail. The whole wing is a long narrow leaf, 17 to 20 at its widest in the side view; ours is a rounded shield about 30 tall.
2. **Wing feathers.** The covers are one upright row of equal tiles, like a fence, with an open gap behind it. Turn them to lie along the wing, overlapping the long feathers with no gap, and close the black gaps between the top feathers. The long feathers should run nearly parallel to the tip and not fan down over the side.
3. **Forehead.** It falls in a straight slope of about 45 degrees into the bill, which gives him a pointed snout. Real foreheads are round and steep, rising about 6.5 in the first 3 to 4 back from the bill. Fill it out by about 2 to 3 between the bill and the crown.
4. **Bill.** The lower half stops 2 short of the tip, both tips look torn, and the halves stand apart as two tubes. Let them meet in one fine line, with the lower half ending less than 0.5 short. Smooth away the ring where the bill meets the face.
5. **Throat.** There is a fold under the chin and across the throat. Real feathers run in one smooth curve from chin to breast.

### The two leftovers asked about

- **Wings not meeting above the rump (9 to 14 apart):** need not be fixed for the grey shape. The back and rump feathers fill it. Check it again once point 1 is done.
- **Front edge of the covers not tucked in:** the tucking can wait for the feathers, but in the present `feathers.jpg` the edge still shows as a hard line, so it is not solved there either. The direction of that edge has to be right now (point 1).

Photos used: 8, 31, 42, 52 and 53 from the list in check 1.

## Check 1 (e40e3779, grey shape): not passed

**Do not shrink him as a whole.** The folded wing is already the right length (73 against 70 to 77) and so, nearly, is the eye. He measures 150 from bill to tail because the body is too big, while the head, bill and tail are too small. Shrinking everything would make the wing too short and the head smaller still.

Ringing studies give wing, tail and leg. For the rest I measured 13 photos of European robins. A photo has no scale, so side views are compared as shares of the straight line from bill tip to tail tip, and turned into mm by taking that line as 133 (on photo 8 the real leg length gives 131). Points were picked by eye: read the photo figures as good to about a tenth.

| | Ours | Real | Aim for | From |
|---|---|---|---|---|
| Bill tip to tail tip, standing | 150 | 125 to 140 | 133 | published total length |
| Folded wing | 73 | 70 to 77 | keep 73 | published |
| Tail feathers | 46 | 52 to 69 | 60 | published |
| Tail past the wing tips | 30 | 32 to 40 | 36 | photos 8, 12, 31, 42 |
| Lower leg (tarsus) | 31 | 25.2 ± 0.7 | 25 | published |
| Lower leg, thickness | 2.2 | 1.4 to 2.0 | 1.7 | photos 5, 8, 42 |
| Body width without wings | 64 | 40 to 52, feathers included | 46 under the feathers | photos 0, 5, 19, 22, 26 |
| Body depth, back to belly | 60 | 41 to 56, one very fluffed bird 66 | 48 under the feathers | photos 8, 12, 31, 42, 52 |
| Eye centre to bill tip | 16.7 | 20 to 22 | 21 | photos 8, 12, 31, 42 |
| Eye centre to forehead feathers, in eye widths | 1.5 to 2.1 | 2.2 to 3.2 | 2.7 | photos 14, 31, 42, 52, 53 |
| Bill, tip to feathers | 6.5 | 8 to 9 | 8.5 | photos 8, 12, 31, 42 |
| Bill depth at the feathers, as a share of its length | 0.55 | 0.3 | 2.5 to 2.8 mm | photos 31, 42 |
| Eye opening | 4.5 | 4.1 to 5.3 | 4.8 | photos 8, 12, 31, 42 |
| Between the eyes, in eye widths | 4.1 | 3.65 | keep 18 mm | photo 0, the one straight front view |
| Eye centre above the bill, in eye widths | 0.6 | 0.65 to 0.85 | raise 0.5 mm | photos 31, 42, 53 |
| Width of the crown 5 mm above the eyes, against eye spacing | 1.0 | 1.1 | 20 mm | photo 0 |
| Width of the crown 8 mm above the eyes, against eye spacing | 0.7 | 0.95 | 17 mm | photo 0 |
| Foot, back claw to front claw | 30 | about 34 | 33 | photo 8 |

By eye, against the photos:

1. **Head** looks a size too small for the body, and the crown comes to a point from the front. Real robins have a broad, round crown and almost no step between head and shoulders.
2. **Eyes** stand out like goggles, each on its own bump. Real ones lie flush in the face with a thin ring of bare skin. Spacing and size are close to right.
3. **Bill** is thick and blunt (1.5 mm across at the tip). It should be slim and end in a fine point, with the upper half curving down a little over the lower at the tip. Its left nostril has a torn hole.
4. **Wings** stand 3.5 to 6.6 off the skin, like shields hung on the sides. Real ones lie against the body, and the breast and flank feathers cover their front edge. Seen from above, the bare back between them is 57 wide; on real birds the folded wings reach up onto the back and nearly meet over the rump.
5. **Wing feathers**: four rows of equal, thick tiles cover the front half. On the real wing the small feathers at the shoulder are soft and blend with the back, then comes one row of clear covers, then long narrow feathers lying almost parallel to the wing tip.
6. **Claws** are broken: the front ones are stubs and the back one is a loose needle. Real ones are curved hooks, 3 to 4 long, the back one longest. Toes need their joints and pads.

Right already: wing length, eye spacing, upright slope of the back, the way the legs and tail are set, feet about the right size.

On the first colour picture (not up for approval): the body feathers are too few and too big, so he looks scaly. Real body feathers melt into one soft surface and only the wing and tail feathers can be counted.

Photos, from Google's Open Images, all marked CC BY 2.0 there (31 is mislabelled as a tailorbird, but is a robin):

- 0: Daniel Jolivet, https://www.flickr.com/photos/sybarite48/4356063942
- 5: Robert Dewar, https://www.flickr.com/photos/fremlin/2385346682/
- 8: John Goode, https://www.flickr.com/photos/johnnieb/2126611713
- 12: steve, https://www.flickr.com/photos/carnagevisors/8376737280
- 14: Barbara Walsh, https://www.flickr.com/photos/barbarawalsh/5512064756
- 19: Chris Paul, https://www.flickr.com/photos/rockyslayer/6952723317
- 22: Михал Орела, https://www.flickr.com/photos/mihalorel/7950637972
- 26: David Elliott, https://www.flickr.com/photos/drelliott0net/15105047819
- 31: Amila Tennakoon, https://www.flickr.com/photos/lakpura/15733890270
- 42: Gidzy, https://www.flickr.com/photos/gidzy/3160007169
- 51: Tim Watts, https://www.flickr.com/photos/tim27w/16011971118
- 52: Stuart Webster, https://www.flickr.com/photos/stuartwebster/4260727634
- 53: Paul Tomlin, https://www.flickr.com/photos/paultomlin/3966005678
