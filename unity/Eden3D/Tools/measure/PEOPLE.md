# People mixed from the base faces: check results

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
